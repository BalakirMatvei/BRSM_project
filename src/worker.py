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

FIELDS = ['full_name', 'course', 'group_name', 'specialty', 'brsm_ticket', 'phone']
INIT_DATA_MAX_AGE = 24 * 60 * 60  # initData старше суток не принимаем
PBKDF2_ITERATIONS = 120_000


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
    """tg_id берётся только из проверенного заголовка Authorization: tma <initData>."""
    header = request.headers.get('Authorization', '')
    if not header.startswith('tma '):
        return None
    bot_token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
    return _verify_init_data(header[4:].strip(), bot_token)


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


@app.errorhandler(HTTPException)
def _http_error(err):
    return jsonify({'ok': False, 'error': err.name}), err.code


@app.errorhandler(Exception)
def _unhandled_error(_err):
    return jsonify({'ok': False, 'error': 'Внутренняя ошибка сервера'}), 500


@app.get('/healthz')
def healthz():
    return jsonify({'status': 'ok'})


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
        'specialty': _clean(data.get('specialty')),
        'brsm_ticket': _clean(data.get('brsm_ticket')),
        'phone': re.sub(r'\D', '', str(data.get('phone', ''))),
    }
    login = str(data.get('login', '')).strip().lower()
    raw_password = data.get('password')
    password = raw_password if isinstance(raw_password, str) else ''

    if not all(values.values()) or not login:
        return jsonify({'ok': False, 'error': 'Заполните все поля'}), 400
    if not values['course'].isdigit() or not 1 <= int(values['course']) <= 4:
        return jsonify({'ok': False, 'error': 'Курс должен быть от 1 до 4'}), 400
    if len(values['full_name'].split()) < 2:
        return jsonify({'ok': False, 'error': 'Введите фамилию и имя'}), 400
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
                INSERT INTO profiles (tg_id, full_name, course, group_name, specialty, brsm_ticket, phone, login, password_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(tg_id) DO UPDATE SET
                    full_name = excluded.full_name,
                    course = excluded.course,
                    group_name = excluded.group_name,
                    specialty = excluded.specialty,
                    brsm_ticket = excluded.brsm_ticket,
                    phone = excluded.phone,
                    login = excluded.login,
                    password_hash = excluded.password_hash
                """
            )
            .bind(*params)
            .run()
        )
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
