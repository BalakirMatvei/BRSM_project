import hashlib
import hmac
import json
import re
import secrets
import time
from urllib.parse import parse_qsl

from flask import Flask, jsonify, request
from pyodide.ffi import run_sync
from werkzeug.exceptions import HTTPException
from workers import wsgi

app = Flask(__name__)
app.json.ensure_ascii = False
app.json.sort_keys = False

FIELDS = ['full_name', 'course', 'faculty', 'group_name', 'brsm_ticket', 'phone']
FACULTIES = {
    'Военный',
    'Инженерный',
    'Педагогический',
    'Биологии и экологии',
    'Искусств и дизайна',
    'Истории, коммуникации и туризма',
    'Математики и информатики',
    'Психологии',
    'Физической культуры',
    'Экономики и управления',
    'Физико-технический',
    'Филологический',
    'Юридический',
}
INIT_DATA_MAX_AGE = 24 * 60 * 60  # initData старше суток не принимаем
PBKDF2_ITERATIONS = 120_000
SESSION_TTL = 30 * 24 * 60 * 60  # сессия по логину/паролю живёт 30 дней
ACHIEVEMENT_RULES = {
    'first': ('attended', 1),
    'five': ('attended', 5),
    'ten': ('attended', 10),
    'vet': ('attended', 25),
    'streak': ('streak', 3),
    'vol': ('volunteer', 3),
    'team': ('invited', 3),
    'flag': ('attended', 50),
}
MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 15 * 60  # блокировка после 5 неудачных попыток — 15 минут


def _env():
    """Доступ к окружению Worker (привязки D1, секреты)."""
    return request.environ['workers.env']


def _db():
    """D1-база, привязанная как binding DB в wrangler.jsonc."""
    return _env().DB


def _verify_init_data(init_data, bot_token):
    """Проверяет подпись Telegram WebApp initData и возвращает tg_id."""
    if not init_data or not bot_token:
        return None

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop('hash', '')
    if not received_hash:
        return None

    check_string = '\n'.join(f'{k}={v}' for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b'WebAppData', bot_token.encode(), hashlib.sha256).digest()
    calculated_hash = hmac.new(secret_key, check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calculated_hash, received_hash):
        return None

    try:
        auth_date = int(pairs.get('auth_date', '0'))
    except ValueError:
        return None
    if time.time() - auth_date > INIT_DATA_MAX_AGE:
        return None

    try:
        user = json.loads(pairs.get('user', '{}'))
    except json.JSONDecodeError:
        return None
    tg_id = user.get('id')
    if not isinstance(tg_id, int):
        return None
    return tg_id


def _current_tg_id():
    """tg_id из проверенного initData (tma) или активной сессии (Bearer)."""
    header = request.headers.get('Authorization', '')
    if header.startswith('tma '):
        bot_token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
        return _verify_init_data(header[4:].strip(), bot_token)
    if header.startswith('Bearer '):
        token = header[7:].strip()
        if not token:
            return None
        token_hash = hashlib.sha256(token.encode('utf-8')).hexdigest()
        row = run_sync(
            _db()
            .prepare('SELECT tg_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
            .bind(token_hash, int(time.time()))
            .first()
        )
        if row is None:
            return None
        return getattr(row, 'tg_id', None)
    return None


def _clean(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip()


def _validate_phone(phone):
    digits = re.sub(r'\D', '', phone)
    return len(digits) == 12 and digits.startswith('375')


def _validate_ticket(ticket):
    return re.fullmatch(r'\d{6}', ticket) is not None


def _validate_login(login):
    return re.fullmatch(r'[a-z0-9_.-]{3,32}', login) is not None


def _hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, PBKDF2_ITERATIONS)
    return f'pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}'


def _verify_password(password, stored):
    try:
        algo, iterations, salt_hex, digest_hex = str(stored).split('$')
        if algo != 'pbkdf2_sha256':
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _token_hash(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


@app.errorhandler(HTTPException)
def _http_error(err):
    return jsonify({'ok': False, 'error': err.name}), err.code


@app.errorhandler(Exception)
def _unhandled_error(_err):
    return jsonify({'ok': False, 'error': 'Внутренняя ошибка сервера'}), 500


@app.get('/healthz')
def healthz():
    return jsonify({'status': 'ok'})


@app.post('/api/login')
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        data = {}
    login_name = str(data.get('login', '')).strip().lower()
    raw_password = data.get('password')
    password = raw_password if isinstance(raw_password, str) else ''

    if not login_name or not password:
        return jsonify({'ok': False, 'error': 'Введите логин и пароль'}), 400

    now = int(time.time())
    attempts = run_sync(
        _db()
        .prepare('SELECT failed_count, locked_until FROM login_attempts WHERE login = ?')
        .bind(login_name)
        .first()
    )
    failed_count = 0
    if attempts is not None:
        locked_until = int(getattr(attempts, 'locked_until', 0) or 0)
        if locked_until > now:
            minutes = max(1, (locked_until - now + 59) // 60)
            response = jsonify({
                'ok': False,
                'error': f'Слишком много попыток входа. Повторите через {minutes} мин.',
            })
            response.headers['Retry-After'] = str(locked_until - now)
            return response, 429
        if locked_until:
            # срок блокировки истёк — начинаем счёт заново
            run_sync(_db().prepare('DELETE FROM login_attempts WHERE login = ?').bind(login_name).run())
        else:
            failed_count = int(getattr(attempts, 'failed_count', 0) or 0)

    row = run_sync(
        _db()
        .prepare('SELECT tg_id, password_hash FROM profiles WHERE login = ?')
        .bind(login_name)
        .first()
    )
    stored_hash = getattr(row, 'password_hash', None) if row is not None else None
    if not stored_hash or not _verify_password(password, stored_hash):
        failed_count += 1
        if failed_count >= MAX_LOGIN_ATTEMPTS:
            locked_until = now + LOGIN_LOCK_SECONDS
            run_sync(
                _db()
                .prepare(
                    """
                    INSERT INTO login_attempts (login, failed_count, locked_until)
                    VALUES (?, ?, ?)
                    ON CONFLICT(login) DO UPDATE SET
                        failed_count = excluded.failed_count,
                        locked_until = excluded.locked_until
                    """
                )
                .bind(login_name, failed_count, locked_until)
                .run()
            )
            response = jsonify({
                'ok': False,
                'error': 'Слишком много попыток входа. Повторите через 15 мин.',
            })
            response.headers['Retry-After'] = str(LOGIN_LOCK_SECONDS)
            return response, 429
        run_sync(
            _db()
            .prepare(
                """
                INSERT INTO login_attempts (login, failed_count, locked_until)
                VALUES (?, ?, 0)
                ON CONFLICT(login) DO UPDATE SET
                    failed_count = excluded.failed_count,
                    locked_until = 0
                """
            )
            .bind(login_name, failed_count)
            .run()
        )
        left = MAX_LOGIN_ATTEMPTS - failed_count
        return jsonify({
            'ok': False,
            'error': f'Неверный логин или пароль. Осталось попыток: {left}',
        }), 401

    run_sync(_db().prepare('DELETE FROM login_attempts WHERE login = ?').bind(login_name).run())
    token = secrets.token_urlsafe(32)
    run_sync(_db().prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run())
    run_sync(
        _db()
        .prepare('INSERT INTO sessions (token_hash, tg_id, expires_at) VALUES (?, ?, ?)')
        .bind(_token_hash(token), getattr(row, 'tg_id'), now + SESSION_TTL)
        .run()
    )
    return jsonify({'ok': True, 'token': token})


@app.post('/api/logout')
def logout():
    header = request.headers.get('Authorization', '')
    if header.startswith('Bearer '):
        token = header[7:].strip()
        if token:
            run_sync(
                _db().prepare('DELETE FROM sessions WHERE token_hash = ?').bind(_token_hash(token)).run()
            )
    return jsonify({'ok': True})


@app.get('/api/achievements')
def get_achievements():
    tg_id = _current_tg_id()
    if tg_id is None:
        return jsonify({'ok': False, 'error': 'Откройте приложение через Telegram'}), 401

    row = run_sync(
        _db()
        .prepare('SELECT attended, streak, volunteer, invited, featured FROM activity_stats WHERE tg_id = ?')
        .bind(tg_id)
        .first()
    )
    stats = {'attended': 0, 'streak': 0, 'volunteer': 0, 'invited': 0, 'featured': None}
    if row is not None:
        for key in ('attended', 'streak', 'volunteer', 'invited'):
            try:
                stats[key] = max(0, int(getattr(row, key, 0) or 0))
            except (TypeError, ValueError):
                pass
        featured = getattr(row, 'featured', None)
        stats['featured'] = str(featured) if featured is not None else None
    return jsonify(stats)


@app.post('/api/achievements/featured')
def set_featured_achievement():
    tg_id = _current_tg_id()
    if tg_id is None:
        return jsonify({'ok': False, 'error': 'Откройте приложение через Telegram'}), 401

    data = request.get_json(silent=True)
    raw_id = data.get('achievement_id', '') if isinstance(data, dict) else ''
    achievement_id = '' if raw_id is None else str(raw_id).strip()

    if achievement_id == '':
        featured = ''
    else:
        rule = ACHIEVEMENT_RULES.get(achievement_id)
        if rule is None:
            return jsonify({'ok': False, 'error': 'Неизвестное достижение'}), 400
        stat_key, need = rule
        row = run_sync(
            _db()
            .prepare('SELECT attended, streak, volunteer, invited FROM activity_stats WHERE tg_id = ?')
            .bind(tg_id)
            .first()
        )
        have = 0
        if row is not None:
            try:
                have = max(0, int(getattr(row, stat_key, 0) or 0))
            except (TypeError, ValueError):
                have = 0
        if have < need:
            return jsonify({'ok': False, 'error': 'Достижение ещё не получено'}), 400
        featured = achievement_id

    run_sync(
        _db()
        .prepare(
            """
            INSERT INTO activity_stats (tg_id, featured) VALUES (?, ?)
            ON CONFLICT(tg_id) DO UPDATE SET featured = excluded.featured
            """
        )
        .bind(tg_id, featured)
        .run()
    )
    return jsonify({'ok': True, 'featured': featured})


@app.get('/api/profile')
def get_profile():
    tg_id = _current_tg_id()
    if tg_id is None:
        return jsonify({'ok': False, 'error': 'Откройте приложение через Telegram'}), 401

    row = run_sync(_db().prepare('SELECT * FROM profiles WHERE tg_id = ?').bind(tg_id).first())
    if row is None:
        return jsonify({})
    result = {f: getattr(row, f, None) for f in FIELDS}
    result['login'] = getattr(row, 'login', None)
    result['has_password'] = bool(getattr(row, 'password_hash', None))
    return jsonify(result)


@app.post('/api/profile')
def save_profile():
    tg_id = _current_tg_id()
    if tg_id is None:
        return jsonify({'ok': False, 'error': 'Откройте приложение через Telegram'}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        data = {}

    values = {
        'full_name': _clean(data.get('full_name')),
        'course': str(data.get('course', '')).strip(),
        'group_name': _clean(data.get('group_name')),
        'faculty': _clean(data.get('faculty')),
        'brsm_ticket': _clean(data.get('brsm_ticket')),
        'phone': re.sub(r'\D', '', str(data.get('phone', ''))),
    }
    login = str(data.get('login', '')).strip().lower()
    raw_password = data.get('password')
    password = raw_password if isinstance(raw_password, str) else ''
    raw_current = data.get('current_password')
    current_password = raw_current if isinstance(raw_current, str) else ''

    if not all(values.values()) or not login:
        return jsonify({'ok': False, 'error': 'Заполните все поля'}), 400
    if data.get('consent') is not True:
        return jsonify({'ok': False, 'error': 'Необходимо согласие на обработку персональных данных'}), 400
    if not values['course'].isdigit() or not 1 <= int(values['course']) <= 4:
        return jsonify({'ok': False, 'error': 'Курс должен быть от 1 до 4'}), 400
    if len(values['full_name'].split()) < 2:
        return jsonify({'ok': False, 'error': 'Введите фамилию и имя'}), 400
    if values['faculty'] not in FACULTIES:
        return jsonify({'ok': False, 'error': 'Выберите факультет из списка'}), 400
    if not _validate_ticket(values['brsm_ticket']):
        return jsonify({'ok': False, 'error': 'Номер билета должен состоять из 6 цифр'}), 400
    if not _validate_phone(values['phone']):
        return jsonify({'ok': False, 'error': 'Введите номер полностью'}), 400
    if any(len(v) > 200 for v in values.values()):
        return jsonify({'ok': False, 'error': 'Слишком длинное значение'}), 400
    if not _validate_login(login):
        return jsonify({'ok': False, 'error': 'Логин: 3–32 символа (латиница, цифры, . _ -)'}), 400

    existing = run_sync(
        _db().prepare('SELECT password_hash FROM profiles WHERE tg_id = ?').bind(tg_id).first()
    )
    existing_hash = getattr(existing, 'password_hash', None) if existing is not None else None

    if password:
        if not 8 <= len(password) <= 72:
            return jsonify({'ok': False, 'error': 'Пароль должен быть от 8 до 72 символов'}), 400
        if existing_hash:
            if not current_password:
                return jsonify({'ok': False, 'error': 'Введите текущий пароль'}), 400
            if not _verify_password(current_password, existing_hash):
                return jsonify({'ok': False, 'error': 'Неверный текущий пароль'}), 400
        password_hash = _hash_password(password)
    elif existing_hash:
        password_hash = existing_hash
    else:
        return jsonify({'ok': False, 'error': 'Придумайте пароль (минимум 8 символов)'}), 400

    course = int(values['course'])
    params = [tg_id] + [
        course if f == 'course' else values[f]
        for f in FIELDS
    ] + [login, password_hash]
    try:
        run_sync(
            _db()
            .prepare(
                """
                INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(tg_id) DO UPDATE SET
                    full_name = excluded.full_name,
                    course = excluded.course,
                    faculty = excluded.faculty,
                    group_name = excluded.group_name,
                    brsm_ticket = excluded.brsm_ticket,
                    phone = excluded.phone,
                    login = excluded.login,
                    password_hash = excluded.password_hash
                """
            )
            .bind(*params)
            .run()
        )
        if password:
            # при смене пароля старые сессии по паролю становятся недействительными
            run_sync(_db().prepare('DELETE FROM sessions WHERE tg_id = ?').bind(tg_id).run())
    except Exception as exc:
        text = str(exc)
        if 'UNIQUE' in text.upper():
            if 'LOGIN' in text.upper():
                return jsonify({'ok': False, 'error': 'Этот логин уже занят'}), 409
            return jsonify({'ok': False, 'error': 'Этот номер билета уже привязан к другому профилю'}), 409
        raise

    return jsonify({'ok': True})


# Точка входа Cloudflare Python Worker (WSGI-адаптер)
Default = wsgi.entrypoint(app)
