import base64
import csv
import hashlib
import hmac
import io
import json
import logging
import re
import secrets
import time
from datetime import date, datetime, timedelta, timezone
from urllib.parse import parse_qsl, urlparse

from flask import Flask, g, jsonify, request
from pyodide.ffi import run_sync
from werkzeug.exceptions import HTTPException
from workers import wsgi

import bot_messages

app = Flask(__name__)
_log = logging.getLogger('brsm')
app.json.ensure_ascii = False
app.json.sort_keys = False

FIELDS = ['full_name', 'course', 'faculty', 'group_name', 'brsm_ticket', 'phone', 'birth_date']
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
DEFAULT_INIT_DATA_TTL = 6 * 60 * 60
MIN_INIT_DATA_TTL = 300
MAX_INIT_DATA_TTL = 24 * 60 * 60
PBKDF2_ITERATIONS = 120_000
SESSION_TTL = 30 * 24 * 60 * 60
ACHIEVEMENT_RULES = {
    'first': ('attended', 1),
    'five': ('attended', 5),
    'ten': ('attended', 10),
    'vet': ('attended', 25),
    'streak': ('streak', 3),
    'vol': ('volunteer', 3),
    'team': ('invited', 3),
    'flag': ('attended', 50),
    'disco': ('party', 1),
    'disco_legend': ('party', 3),
    'sport': ('sport', 1),
    'lucky': ('birthday', 1),
    'everywhere': ('directions', 3),
    'fighter': ('brigades', 1),
    'commander': ('brigades', 3),
    'pride': ('brigade_days', 36),
}
MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 15 * 60
MAX_BODY_BYTES = 10 * 1024
MAX_JSON_DEPTH = 6
MAX_DAILY_SIGNUPS = 20
MAX_TEAM_SIZE = 20
RATE_LIMITS = {'read': 120, 'write': 20, 'admin': 30, 'organizer': 30, 'qr': 6}
QR_TTL = 60
EVENT_KINDS = ('event', 'volunteer')
EVENT_DIRECTIONS = {
    'volunteer': 'Волонтёрство',
    'dialogue': 'Диалог',
    'quiz': 'Викторина',
    'sport': 'Спорт',
    'party': 'Вечеринка',
}
BRIGADE_DIRECTIONS = {
    'construction': 'Строительный',
    'pedagogical': 'Педагогический',
    'production': 'Производственный',
    'agricultural': 'Сельскохозяйственный',
    'ecological': 'Экологический',
    'service': 'Сервисный',
    'other': 'Другой',
}
MAX_BRIGADES = 20
BRIGADE_STATUSES = ('pending', 'approved', 'rejected')
PROMO_POINTS = 1
PROMO_REASON = 'Промокод дня'
PROMO_CODE_RE = re.compile(r'[0-9A-ZА-ЯЁ_-]{3,32}')
ACHIEVEMENT_TITLES = {
    'first': 'Первый шаг',
    'five': 'Активист',
    'ten': 'Десятка',
    'vet': 'Ветеран',
    'streak': 'В огне',
    'vol': 'Волонтёр',
    'team': 'Команда',
    'flag': 'Знаменосец',
    'disco': 'Звезда дискотеки',
    'disco_legend': 'Диско-легенда',
    'sport': 'Спортивный дух',
    'lucky': 'Счастливый билет',
    'everywhere': 'Везде успел',
    'fighter': 'Боец',
    'commander': 'Будущий командир',
    'pride': 'Гордость движения',
}
SECURITY_CSP = (
    "default-src 'self'; "
    "script-src 'self' https://telegram.org; "
    "style-src 'self'; "
    "img-src 'self' data: https://t.me; "
    "connect-src 'self'; "
    "font-src 'self'; "
    "frame-ancestors https://web.telegram.org https://telegram.org https://*.telegram.org; "
    "base-uri 'self'; form-action 'self'; object-src 'none'; frame-src 'none'"
)


def _env():
    return request.environ['workers.env']


def _db():
    return _env().DB


def _init_data_ttl():
    raw = getattr(_env(), 'INIT_DATA_TTL', None)
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return DEFAULT_INIT_DATA_TTL
    return max(MIN_INIT_DATA_TTL, min(MAX_INIT_DATA_TTL, value))


def _verify_init_data(init_data, bot_token, max_age=None):
    if not init_data or not bot_token:
        return None, 'invalid'
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop('hash', '')
    if not received_hash:
        return None, 'invalid'
    check_string = '\n'.join(f'{k}={v}' for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b'WebAppData', bot_token.encode(), hashlib.sha256).digest()
    calculated_hash = hmac.new(secret_key, check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calculated_hash, received_hash):
        return None, 'invalid'
    try:
        auth_date = int(pairs.get('auth_date', '0'))
    except ValueError:
        return None, 'invalid'
    now = int(time.time())
    ttl = max_age if max_age is not None else DEFAULT_INIT_DATA_TTL
    if auth_date <= 0 or auth_date > now + 60:
        return None, 'invalid'
    if now - auth_date > ttl:
        return None, 'expired'
    try:
        user = json.loads(pairs.get('user', '{}'))
    except json.JSONDecodeError:
        return None, 'invalid'
    if not isinstance(user, dict):
        return None, 'invalid'
    tg_id = user.get('id')
    if not isinstance(tg_id, int) or isinstance(tg_id, bool):
        return None, 'invalid'
    return tg_id, None


def _session_tg_id():
    header = request.headers.get('Authorization', '')
    if not header.startswith('Bearer '):
        return None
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


def _current_auth():
    init_header = request.headers.get('X-Init-Data', '').strip()
    if init_header:
        bot_token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
        return _verify_init_data(init_header, bot_token, _init_data_ttl())
    legacy = request.headers.get('Authorization', '')
    if legacy.startswith('tma '):
        bot_token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
        return _verify_init_data(legacy[4:].strip(), bot_token, _init_data_ttl())
    if legacy.startswith('Bearer '):
        tg_id = _session_tg_id()
        if tg_id is None:
            return None, 'invalid'
        return tg_id, None
    return None, 'missing'


def _current_tg_id():
    tg_id, _ = _current_auth()
    return tg_id


def _json_depth(value, depth=0):
    if depth > MAX_JSON_DEPTH:
        return depth
    if isinstance(value, dict):
        return max([depth] + [_json_depth(item, depth + 1) for item in value.values()])
    if isinstance(value, list):
        return max([depth] + [_json_depth(item, depth + 1) for item in value])
    return depth


def _read_json_object():
    if request.mimetype != 'application/json':
        return None, (jsonify({'ok': False, 'error': 'Ожидается JSON'}), 415)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify({'ok': False, 'error': 'Некорректный JSON'}), 400)
    if _json_depth(data) > MAX_JSON_DEPTH:
        return None, (jsonify({'ok': False, 'error': 'Слишком сложный JSON'}), 400)
    return data, None


def _ip_hash():
    ip = (request.headers.get('CF-Connecting-IP') or '').strip()
    if not ip:
        forwarded = request.headers.get('X-Forwarded-For', '')
        ip = forwarded.split(',')[0].strip()
    if not ip:
        ip = request.remote_addr or ''
    if not ip:
        return ''
    salt = str(getattr(_env(), 'IP_HASH_SALT', '') or '') or str(getattr(_env(), 'BOT_TOKEN', '') or '')
    if not salt:
        return ''
    return hmac.new(salt.encode('utf-8'), ip.encode('utf-8'), hashlib.sha256).hexdigest()[:40]


def _request_bucket():
    if request.path.startswith('/api/admin/'):
        return 'admin'
    if request.path.startswith('/api/organizer/checkin'):
        return 'organizer'
    if request.method in ('GET', 'HEAD'):
        return 'read'
    return 'write'


def _rate_limit_check(bucket_key, kind):
    if not bucket_key:
        return None
    limit = RATE_LIMITS.get(kind, RATE_LIMITS['read'])
    now = int(time.time())
    window = now // 60
    try:
        row = run_sync(
            _db()
            .prepare(
                'INSERT INTO rate_limits (bucket_key, window_start, count) VALUES (?, ?, 1) '
                'ON CONFLICT(bucket_key, window_start) DO UPDATE SET count = count + 1 RETURNING count'
            )
            .bind(bucket_key, window)
            .first()
        )
        count = int(getattr(row, 'count', 1) or 1)
        if count == 1:
            run_sync(
                _db()
                .prepare('DELETE FROM rate_limits WHERE window_start < ?')
                .bind(window - 1)
                .run()
            )
    except Exception:
        _log.warning('Rate limit check failed')
        return (jsonify({'ok': False, 'error': 'Сервис временно недоступен'}), 503)
    if count > limit:
        response = jsonify({'ok': False, 'error': 'Слишком много запросов. Попробуйте позже'})
        response.headers['Retry-After'] = str(max(1, 60 - (now % 60)))
        return response, 429
    return None


def _auth_error_response(code):
    if code == 'expired':
        return (
            jsonify({
                'ok': False,
                'error': 'Сессия Telegram истекла. Откройте приложение заново через бота',
                'code': 'init_data_expired',
            }),
            401,
        )
    return jsonify({'ok': False, 'error': 'Откройте приложение через Telegram', 'code': 'unauthorized'}), 401


def _audit(tg_id, action, object_type, object_id):
    run_sync(
        _db()
        .prepare(
            'INSERT INTO admin_audit (actor_tg_id, action, object_type, object_id, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(tg_id, action, object_type, str(object_id), _iso_utc(_now_utc()))
        .run()
    )


def _clean(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip()


def _validate_phone(phone):
    digits = re.sub(r'\D', '', phone)
    return len(digits) == 12 and digits.startswith('375')


def _validate_ticket(ticket):
    return re.fullmatch(r'\d{6}', ticket) is not None


def _validate_login(login):
    return re.fullmatch(r'[a-z0-9_.-]{3,32}', login) is not None


def _validate_birth_date(value):
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value or ''):
        return False
    try:
        parsed = datetime.strptime(value, '%Y-%m-%d').date()
    except ValueError:
        return False
    today = _now_utc().astimezone(timezone(timedelta(hours=3))).date()
    return datetime(1900, 1, 1).date() <= parsed <= today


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
    return jsonify({'ok': False, 'error': 'Запрос не выполнен'}), err.code


@app.errorhandler(Exception)
def _unhandled_error(_err):
    return jsonify({'ok': False, 'error': 'Внутренняя ошибка сервера'}), 500


@app.after_request
def _security_headers(response):
    response.headers['Content-Security-Policy'] = SECURITY_CSP
    response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    response.headers.pop('X-Frame-Options', None)
    return response


@app.before_request
def _guard_request():
    if request.method == 'OPTIONS':
        return jsonify({'ok': False, 'error': 'Запрос отклонён'}), 403
    if not request.path.startswith('/api/'):
        return None
    origin = request.headers.get('Origin')
    if origin:
        try:
            origin_host = urlparse(origin).netloc.lower()
        except ValueError:
            origin_host = ''
        if origin_host != request.host.lower():
            return jsonify({'ok': False, 'error': 'Запрос отклонён'}), 403
    fetch_site = request.headers.get('Sec-Fetch-Site')
    if fetch_site and fetch_site not in ('same-origin', 'none'):
        return jsonify({'ok': False, 'error': 'Запрос отклонён'}), 403
    length = request.content_length or 0
    if length > MAX_BODY_BYTES:
        return jsonify({'ok': False, 'error': 'Слишком большой запрос'}), 413
    raw = request.get_data(cache=True)
    if len(raw) > MAX_BODY_BYTES:
        return jsonify({'ok': False, 'error': 'Слишком большой запрос'}), 413
    if raw and request.mimetype != 'application/json':
        return jsonify({'ok': False, 'error': 'Ожидается JSON'}), 415
    kind = _request_bucket()
    g.rate_bucket = kind
    ip_key = _ip_hash()
    if ip_key:
        limited = _rate_limit_check('ip:' + ip_key + ':' + kind, kind)
        if limited is not None:
            return limited
    return None


@app.get('/healthz')
def healthz():
    return jsonify({'status': 'ok'})


@app.post('/api/login')
def login():
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw_login = data.get('login')
    raw_password = data.get('password')
    if not isinstance(raw_login, str) or not isinstance(raw_password, str):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    login_name = raw_login.strip().lower()
    password = raw_password
    if not login_name or not password:
        return jsonify({'ok': False, 'error': 'Введите логин и пароль'}), 400
    if len(login_name) > 64 or len(password) > 200:
        return jsonify({'ok': False, 'error': 'Слишком длинные данные'}), 400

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
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify(_achievement_payload(tg_id))


@app.post('/api/achievements/featured')
def set_featured_achievement():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw_id = data.get('achievement_id', '')
    if raw_id is not None and not isinstance(raw_id, str):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    achievement_id = '' if raw_id is None else raw_id.strip()
    if achievement_id == '':
        featured = ''
    else:
        if achievement_id not in ACHIEVEMENT_RULES:
            return jsonify({'ok': False, 'error': 'Неизвестное достижение'}), 400
        earned = _achievement_payload(tg_id)['earned']
        if achievement_id not in earned:
            return jsonify({'ok': False, 'error': 'Достижение ещё не получено'}), 400
        featured = achievement_id
    run_sync(
        _db()
        .prepare(
            'INSERT INTO activity_stats (tg_id, featured) VALUES (?, ?) '
            'ON CONFLICT(tg_id) DO UPDATE SET featured = excluded.featured'
        )
        .bind(tg_id, featured)
        .run()
    )
    return jsonify({'ok': True, 'featured': featured})


@app.get('/api/profile')
def get_profile():
    tg_id, err = _auth_required()
    if err is not None:
        return err

    row = run_sync(_db().prepare('SELECT * FROM profiles WHERE tg_id = ?').bind(tg_id).first())
    if row is None:
        return jsonify({})
    result = {f: getattr(row, f, None) for f in FIELDS}
    result['login'] = getattr(row, 'login', None)
    result['has_password'] = bool(getattr(row, 'password_hash', None))
    result['can_notify'] = bool(getattr(row, 'can_notify', 0))
    result['consent_at'] = getattr(row, 'consent_at', None)
    return jsonify(result)


@app.post('/api/profile')
def save_profile():
    tg_id, err = _auth_required()
    if err is not None:
        return err

    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error

    for key in ('full_name', 'faculty', 'group_name', 'brsm_ticket', 'phone', 'birth_date', 'login'):
        if not isinstance(data.get(key), str):
            return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    raw_course = data.get('course')
    if isinstance(raw_course, bool) or not isinstance(raw_course, (str, int)):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    for key in ('password', 'current_password'):
        if key in data and data.get(key) is not None and not isinstance(data.get(key), str):
            return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    if 'can_notify' in data and not isinstance(data.get('can_notify'), bool):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400

    values = {
        'full_name': _clean(data.get('full_name')),
        'course': str(raw_course).strip(),
        'group_name': _clean(data.get('group_name')),
        'faculty': _clean(data.get('faculty')),
        'brsm_ticket': _clean(data.get('brsm_ticket')),
        'phone': re.sub(r'\D', '', data.get('phone')),
        'birth_date': _clean(data.get('birth_date')),
    }
    login = data.get('login').strip().lower()
    password = data.get('password') or ''
    current_password = data.get('current_password') or ''

    if not all(values.values()) or not login:
        return jsonify({'ok': False, 'error': 'Заполните все поля'}), 400
    if data.get('consent') is not True:
        return jsonify({'ok': False, 'error': 'Необходимо согласие на обработку персональных данных'}), 400
    if not values['course'].isdigit() or not 1 <= int(values['course']) <= 5:
        return jsonify({'ok': False, 'error': 'Курс должен быть от 1 до 5'}), 400
    if len(values['full_name'].split()) < 2:
        return jsonify({'ok': False, 'error': 'Введите фамилию и имя'}), 400
    if values['faculty'] not in FACULTIES:
        return jsonify({'ok': False, 'error': 'Выберите факультет из списка'}), 400
    if not _validate_ticket(values['brsm_ticket']):
        return jsonify({'ok': False, 'error': 'Номер билета должен состоять из 6 цифр'}), 400
    if not _validate_phone(values['phone']):
        return jsonify({'ok': False, 'error': 'Введите номер полностью'}), 400
    if not _validate_birth_date(values['birth_date']):
        return jsonify({'ok': False, 'error': 'Укажите корректную дату рождения'}), 400
    if any(len(v) > 200 for v in values.values()):
        return jsonify({'ok': False, 'error': 'Слишком длинное значение'}), 400
    if not _validate_login(login):
        return jsonify({'ok': False, 'error': 'Логин: 3–32 символа (латиница, цифры, . _ -)'}), 400

    existing = run_sync(
        _db().prepare('SELECT password_hash, can_notify, consent_at, created_at FROM profiles WHERE tg_id = ?').bind(tg_id).first()
    )
    existing_hash = getattr(existing, 'password_hash', None) if existing is not None else None
    existing_consent_at = getattr(existing, 'consent_at', None) if existing is not None else None
    existing_created_at = getattr(existing, 'created_at', None) if existing is not None else None
    if 'can_notify' in data:
        can_notify = 1 if data.get('can_notify') is True else 0
    elif existing is not None:
        can_notify = 1 if bool(getattr(existing, 'can_notify', 0)) else 0
    else:
        can_notify = 0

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
    now_iso = _iso_utc(_now_utc())
    consent_at = existing_consent_at or now_iso
    created_at = existing_created_at or now_iso
    params = [tg_id] + [
        course if f == 'course' else values[f]
        for f in FIELDS
    ] + [login, password_hash, can_notify, consent_at, created_at]
    try:
        run_sync(
            _db()
            .prepare(
                """
                INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, birth_date, login, password_hash, can_notify, consent_at, created_at, role)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'student')
                ON CONFLICT(tg_id) DO UPDATE SET
                    full_name = excluded.full_name,
                    course = excluded.course,
                    faculty = excluded.faculty,
                    group_name = excluded.group_name,
                    brsm_ticket = excluded.brsm_ticket,
                    phone = excluded.phone,
                    birth_date = excluded.birth_date,
                    login = excluded.login,
                    password_hash = excluded.password_hash,
                    can_notify = excluded.can_notify,
                    consent_at = excluded.consent_at,
                    created_at = excluded.created_at
                """
            )
            .bind(*params)
            .run()
        )
        if password:
            run_sync(_db().prepare('DELETE FROM sessions WHERE tg_id = ?').bind(tg_id).run())
    except Exception as exc:
        text = str(exc)
        if 'UNIQUE' in text.upper():
            return jsonify({'ok': False, 'error': 'Логин или номер билета уже используются'}), 409
        raise

    return jsonify({'ok': True})


EVENT_SELECT = """
SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at, e.capacity, e.kind, e.direction, e.status,
    (SELECT COUNT(*) FROM event_signups s WHERE s.event_id = e.id) AS going_count,
    EXISTS(SELECT 1 FROM event_signups s WHERE s.event_id = e.id AND s.tg_id = ?) AS i_am_going
FROM events e
"""


def _now_utc():
    return datetime.now(timezone.utc).replace(microsecond=0)


def _parse_utc(value):
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    if text.endswith('Z') or text.endswith('z'):
        text = text[:-1] + '+00:00'
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).replace(microsecond=0)


def _iso_utc(dt):
    return dt.strftime('%Y-%m-%dT%H:%M:%SZ')


def _minsk_tz():
    return timezone(timedelta(hours=3))


def _promo_day(now=None):
    return (now or _now_utc()).astimezone(_minsk_tz()).strftime('%Y-%m-%d')


def _promo_day_expires(day_str):
    day = datetime.strptime(day_str, '%Y-%m-%d').date()
    start = datetime(day.year, day.month, day.day, tzinfo=_minsk_tz())
    return (start + timedelta(days=1)).astimezone(timezone.utc)


PROFILE_ROLES = ('student', 'organizer', 'admin')


def _profile_role(tg_id):
    row = run_sync(_db().prepare('SELECT role FROM profiles WHERE tg_id = ?').bind(int(tg_id)).first())
    role = str(getattr(row, 'role', '') or 'student') if row is not None else 'student'
    return role if role in PROFILE_ROLES else 'student'


def _is_admin(tg_id):
    return _profile_role(tg_id) == 'admin'


def _is_organizer(tg_id):
    return _profile_role(tg_id) in ('organizer', 'admin')


def _roles_for(tg_id):
    role = _profile_role(tg_id)
    if role == 'admin':
        return ['admin', 'organizer']
    if role == 'organizer':
        return ['organizer']
    return []


def _fetch_event(event_id, tg_id):
    row = run_sync(
        _db().prepare(EVENT_SELECT + ' WHERE e.id = ?').bind(tg_id, event_id).first()
    )
    if row is None:
        return None
    capacity = getattr(row, 'capacity', None)
    ends_at = getattr(row, 'ends_at', None)
    return {
        'id': int(getattr(row, 'id', 0)),
        'title': getattr(row, 'title', '') or '',
        'description': getattr(row, 'description', '') or '',
        'location': getattr(row, 'location', '') or '',
        'starts_at': getattr(row, 'starts_at', '') or '',
        'ends_at': ends_at if ends_at else None,
        'capacity': int(capacity) if capacity is not None else None,
        'going_count': int(getattr(row, 'going_count', 0) or 0),
        'i_am_going': bool(int(getattr(row, 'i_am_going', 0) or 0)),
        'kind': getattr(row, 'kind', 'event') or 'event',
        'direction': getattr(row, 'direction', None) or None,
        'status': getattr(row, 'status', 'published') or 'published',
    }


def _profile_display_name(tg_id):
    row = run_sync(_db().prepare('SELECT full_name FROM profiles WHERE tg_id = ?').bind(tg_id).first())
    if row is None:
        return ''
    return _clean(getattr(row, 'full_name', ''))


def _notify_event_team(tg_id, event, captain_name, removed=False):
    if tg_id is None or event is None:
        return
    try:
        profile = run_sync(
            _db()
            .prepare('SELECT can_notify, notify_blocked FROM profiles WHERE tg_id = ?')
            .bind(tg_id)
            .first()
        )
        if profile is None:
            return
        if bool(getattr(profile, 'notify_blocked', 0)):
            return
        if removed:
            text, markup = bot_messages.team_removed_message(event, captain_name)
        else:
            text, markup = bot_messages.team_signup_message(event, captain_name)
        _bot_send_text(tg_id, text, markup)
    except Exception as exc:
        _log.warning('Team signup notification failed: %s', type(exc).__name__)


def _team_participants(event_id, captain_id):
    res = run_sync(
        _db()
        .prepare(
            """
            SELECT p.brsm_ticket, p.full_name, p.group_name, p.course
            FROM event_signups s
            JOIN profiles p ON p.tg_id = s.tg_id
            WHERE s.event_id = ? AND s.added_by = ? AND s.tg_id != ?
            ORDER BY s.created_at ASC
            """
        )
        .bind(event_id, captain_id, captain_id)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    participants = []
    for row in rows:
        course = getattr(row, 'course', None)
        participants.append({
            'brsm_ticket': str(getattr(row, 'brsm_ticket', '') or ''),
            'full_name': getattr(row, 'full_name', '') or '',
            'group_name': getattr(row, 'group_name', '') or '',
            'course': int(course) if course is not None else None,
        })
    return participants


def _auth_required():
    tg_id, auth_error = _current_auth()
    if tg_id is None:
        return None, _auth_error_response(auth_error)
    kind = getattr(g, 'rate_bucket', 'read')
    limited = _rate_limit_check('tg:' + str(tg_id) + ':' + kind, kind)
    if limited is not None:
        return None, limited
    return tg_id, None


def _organizer_required():
    tg_id, err = _auth_required()
    if err is not None:
        return None, err
    if not _is_organizer(tg_id):
        return None, (jsonify({'ok': False, 'error': 'Недостаточно прав'}), 403)
    return tg_id, None


def _admin_required():
    tg_id, err = _auth_required()
    if err is not None:
        return None, err
    if not _is_admin(tg_id):
        return None, (jsonify({'ok': False, 'error': 'Недостаточно прав'}), 403)
    return tg_id, None


def _can_manage_event(tg_id, event_id):
    if _is_admin(tg_id):
        return True
    if not _is_organizer(tg_id):
        return False
    row = run_sync(
        _db().prepare('SELECT created_by FROM events WHERE id = ?').bind(event_id).first()
    )
    if row is None:
        return False
    return int(getattr(row, 'created_by', 0) or 0) == int(tg_id)


def _parse_event_payload(data, existing=None):
    if not isinstance(data, dict):
        data = {}
    is_patch = existing is not None
    result = {}

    if not is_patch or 'title' in data:
        raw_title = data.get('title')
        if not isinstance(raw_title, str):
            return None, 'Некорректные данные'
        title = _clean(raw_title)
        if not 3 <= len(title) <= 100:
            return None, 'Название должно содержать от 3 до 100 символов'
        result['title'] = title

    if not is_patch or 'description' in data:
        raw = data.get('description', '')
        if raw is not None and not isinstance(raw, str):
            return None, 'Некорректные данные'
        description = (raw or '').strip()
        if len(description) > 1000:
            return None, 'Описание не должно превышать 1000 символов'
        result['description'] = description

    if not is_patch or 'location' in data:
        raw_location = data.get('location')
        if not isinstance(raw_location, str):
            return None, 'Некорректные данные'
        location = _clean(raw_location)
        if not 2 <= len(location) <= 120:
            return None, 'Место должно содержать от 2 до 120 символов'
        result['location'] = location

    if not is_patch or 'starts_at' in data:
        starts = _parse_utc(data.get('starts_at'))
        if starts is None:
            return None, 'Укажите корректные дату и время начала'
        if not is_patch and starts <= _now_utc():
            return None, 'Дата начала должна быть в будущем'
        result['starts_at'] = _iso_utc(starts)

    if not is_patch or 'ends_at' in data:
        raw_end = data.get('ends_at')
        if raw_end is None or raw_end == '':
            result['ends_at'] = None
        else:
            ends = _parse_utc(raw_end)
            if ends is None:
                return None, 'Укажите корректные дату и время окончания'
            result['ends_at'] = _iso_utc(ends)

    if not is_patch or 'capacity' in data:
        raw_cap = data.get('capacity')
        if raw_cap is None or raw_cap == '':
            result['capacity'] = None
        else:
            if isinstance(raw_cap, bool) or not isinstance(raw_cap, (str, int)):
                return None, 'Число мест должно быть от 1 до 5000'
            cap_text = str(raw_cap).strip()
            if not cap_text.isdigit():
                return None, 'Число мест должно быть от 1 до 5000'
            cap_int = int(cap_text)
            if not 1 <= cap_int <= 5000:
                return None, 'Число мест должно быть от 1 до 5000'
            result['capacity'] = cap_int

    if not is_patch or 'kind' in data:
        raw_kind = data.get('kind', 'event')
        if not isinstance(raw_kind, str) or raw_kind not in EVENT_KINDS:
            return None, 'Некорректный тип мероприятия'
        result['kind'] = raw_kind
    elif not is_patch:
        result['kind'] = 'event'

    if not is_patch or 'direction' in data:
        raw_direction = data.get('direction')
        if raw_direction is None or raw_direction == '':
            result['direction'] = None
        elif not isinstance(raw_direction, str) or raw_direction not in EVENT_DIRECTIONS:
            return None, 'Некорректное направление мероприятия'
        else:
            result['direction'] = raw_direction
    elif not is_patch:
        result['direction'] = None

    starts_final = result.get('starts_at') if 'starts_at' in result else existing.get('starts_at')
    ends_final = result.get('ends_at') if 'ends_at' in result else existing.get('ends_at')
    if ends_final and starts_final and ends_final <= starts_final:
        return None, 'Окончание должно быть позже начала'
    return result, None


@app.get('/api/me')
def api_me():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    roles = _roles_for(tg_id)
    result = {'is_admin': _is_admin(tg_id), 'roles': roles, 'profile_exists': False, 'can_notify': False}
    row = run_sync(
        _db()
        .prepare(
            'SELECT full_name, course, faculty, group_name, brsm_ticket, phone, birth_date, login, password_hash, can_notify, consent_at '
            'FROM profiles WHERE tg_id = ?'
        )
        .bind(tg_id)
        .first()
    )
    if row is not None:
        result['profile_exists'] = True
        for field in FIELDS:
            result[field] = getattr(row, field, None)
        result['login'] = getattr(row, 'login', None)
        result['has_password'] = bool(getattr(row, 'password_hash', None))
        result['can_notify'] = bool(getattr(row, 'can_notify', 0))
        result['consent_at'] = getattr(row, 'consent_at', None)
    return jsonify(result)


@app.get('/api/me/export')
def export_me():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    profile_row = run_sync(_db().prepare('SELECT * FROM profiles WHERE tg_id = ?').bind(tg_id).first())
    profile = None
    if profile_row is not None:
        profile = {field: getattr(profile_row, field, None) for field in FIELDS}
        profile['login'] = getattr(profile_row, 'login', None)
        profile['has_password'] = bool(getattr(profile_row, 'password_hash', None))
        profile['can_notify'] = bool(getattr(profile_row, 'can_notify', 0))
        profile['consent_at'] = getattr(profile_row, 'consent_at', None)
    stats_row = run_sync(
        _db()
        .prepare('SELECT attended, streak, volunteer, invited, featured FROM activity_stats WHERE tg_id = ?')
        .bind(tg_id)
        .first()
    )
    stats = None
    if stats_row is not None:
        stats = {
            'attended': int(getattr(stats_row, 'attended', 0) or 0),
            'streak': int(getattr(stats_row, 'streak', 0) or 0),
            'volunteer': int(getattr(stats_row, 'volunteer', 0) or 0),
            'invited': int(getattr(stats_row, 'invited', 0) or 0),
            'featured': getattr(stats_row, 'featured', None),
        }
    res = run_sync(
        _db()
        .prepare(
            'SELECT s.event_id, s.created_at, e.title, e.starts_at FROM event_signups s '
            'LEFT JOIN events e ON e.id = s.event_id WHERE s.tg_id = ? ORDER BY s.created_at ASC'
        )
        .bind(tg_id)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    signups = [
        {
            'event_id': int(getattr(row, 'event_id', 0) or 0),
            'title': getattr(row, 'title', None),
            'starts_at': getattr(row, 'starts_at', None),
            'created_at': getattr(row, 'created_at', None),
        }
        for row in rows
    ]
    return jsonify({
        'ok': True,
        'exported_at': _iso_utc(_now_utc()),
        'profile': profile,
        'achievements': stats,
        'signups': signups,
        'is_admin': _is_admin(tg_id),
        'roles': _roles_for(tg_id),
    })


@app.delete('/api/me')
def delete_me():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    db = _db()
    profile_row = run_sync(
        db.prepare('SELECT login FROM profiles WHERE tg_id = ?').bind(tg_id).first()
    )
    login_name = getattr(profile_row, 'login', None) if profile_row is not None else None
    stats_row = run_sync(
        db.prepare('SELECT attended FROM activity_stats WHERE tg_id = ?').bind(tg_id).first()
    )
    attended = int(getattr(stats_row, 'attended', 0) or 0) if stats_row is not None else 0
    run_sync(
        db.prepare(
            'INSERT INTO anonymous_stats (metric, value) VALUES (?, ?) '
            'ON CONFLICT(metric) DO UPDATE SET value = value + excluded.value'
        )
        .bind('deleted_accounts', 1)
        .run()
    )
    if attended > 0:
        run_sync(
            db.prepare(
                'INSERT INTO anonymous_stats (metric, value) VALUES (?, ?) '
                'ON CONFLICT(metric) DO UPDATE SET value = value + excluded.value'
            )
            .bind('visited_events_total', attended)
            .run()
        )
    run_sync(db.prepare('DELETE FROM event_signups WHERE tg_id = ?').bind(tg_id).run())
    run_sync(db.prepare('DELETE FROM event_reminders WHERE tg_id = ?').bind(tg_id).run())
    run_sync(db.prepare('DELETE FROM activity_stats WHERE tg_id = ?').bind(tg_id).run())
    run_sync(db.prepare('DELETE FROM sessions WHERE tg_id = ?').bind(tg_id).run())
    if login_name:
        run_sync(db.prepare('DELETE FROM login_attempts WHERE login = ?').bind(login_name).run())
    run_sync(db.prepare('DELETE FROM profiles WHERE tg_id = ?').bind(tg_id).run())
    run_sync(db.prepare('DELETE FROM rate_limits WHERE bucket_key = ?').bind('tg:' + str(tg_id)).run())
    run_sync(db.prepare('DELETE FROM rate_limits WHERE bucket_key = ?').bind('bot:cmd:' + str(tg_id)).run())
    run_sync(db.prepare('DELETE FROM bot_user_state WHERE tg_id = ?').bind(tg_id).run())
    return jsonify({'ok': True})


def _parse_brigade_date_only(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        return None
    try:
        return datetime.strptime(value, '%Y-%m-%d').date()
    except ValueError:
        return None


def _brigades_payload(tg_id):
    db = _db()
    res = run_sync(
        db.prepare(
            'SELECT id, direction, brigade_name, workplace, position, started_on, ended_on, days, created_at, '
            'status, reviewed_at, reject_reason '
            'FROM student_brigades WHERE tg_id = ? ORDER BY started_on DESC, id DESC'
        )
        .bind(tg_id)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    today = _now_utc().astimezone(timezone(timedelta(hours=3))).date()
    year = today.year
    year_start = date(year, 1, 1)
    year_end = date(year, 12, 31)
    items = []
    year_count = 0
    year_days = 0
    approved_count = 0
    approved_days = 0
    for row in rows:
        direction = str(getattr(row, 'direction', '') or '')
        started_raw = getattr(row, 'started_on', '') or ''
        ended_raw = getattr(row, 'ended_on', '') or ''
        status = str(getattr(row, 'status', '') or 'pending')
        if status not in BRIGADE_STATUSES:
            status = 'pending'
        approved = status == 'approved'
        started = _parse_brigade_date_only(started_raw)
        ended = _parse_brigade_date_only(ended_raw)
        in_year = False
        days = int(getattr(row, 'days', 0) or 0)
        if approved:
            approved_count += 1
            approved_days += days
        if approved and started is not None and ended is not None:
            overlap_start = max(started, year_start)
            overlap_end = min(ended, year_end)
            if overlap_start <= overlap_end:
                in_year = True
                year_count += 1
                year_days += (overlap_end - overlap_start).days + 1
        items.append({
            'id': int(getattr(row, 'id', 0) or 0),
            'direction': direction,
            'direction_label': BRIGADE_DIRECTIONS.get(direction, direction),
            'brigade_name': getattr(row, 'brigade_name', '') or '',
            'workplace': getattr(row, 'workplace', '') or '',
            'position': getattr(row, 'position', '') or '',
            'started_on': started_raw,
            'ended_on': ended_raw,
            'days': days,
            'status': status,
            'in_year': in_year,
            'completed': bool(ended is not None and ended <= today),
            'created_at': getattr(row, 'created_at', None),
            'reviewed_at': getattr(row, 'reviewed_at', None),
            'reject_reason': (getattr(row, 'reject_reason', '') or '') if status == 'rejected' else '',
        })
    names_res = run_sync(
        db.prepare(
            "SELECT brigade_name, COUNT(*) AS c FROM student_brigades "
            "WHERE status = 'approved' AND brigade_name <> '' "
            "GROUP BY brigade_name ORDER BY c DESC, brigade_name ASC LIMIT 200"
        ).all()
    )
    names = []
    seen_names = set()
    for row in (getattr(names_res, 'results', names_res) or []):
        name = _clean(getattr(row, 'brigade_name', ''))
        key = name.lower()
        if not name or key in seen_names:
            continue
        seen_names.add(key)
        names.append(name)
        if len(names) >= 100:
            break
    profile_row = run_sync(
        db.prepare(
            'SELECT full_name, group_name, course, faculty, brsm_ticket FROM profiles WHERE tg_id = ?'
        )
        .bind(tg_id)
        .first()
    )
    profile = {}
    if profile_row is not None:
        course = getattr(profile_row, 'course', None)
        profile = {
            'full_name': getattr(profile_row, 'full_name', '') or '',
            'group_name': getattr(profile_row, 'group_name', '') or '',
            'course': int(course) if course is not None else None,
            'faculty': getattr(profile_row, 'faculty', '') or '',
            'brsm_ticket': getattr(profile_row, 'brsm_ticket', '') or '',
        }
    return {
        'ok': True,
        'count': approved_count,
        'days': approved_days,
        'year': year,
        'year_count': year_count,
        'year_days': year_days,
        'names': names,
        'profile': profile,
        'items': items,
    }


def _attendance_points_reason(event_title):
    title = _clean(event_title)
    return ('За посещение мероприятия ' + title).strip()[:200]


def _short_student_name(full_name):
    parts = _clean(full_name).split()
    if len(parts) >= 2:
        return parts[0] + ' ' + parts[1]
    return parts[0] if parts else 'Без имени'


def _normalize_promo_code(raw):
    if not isinstance(raw, str):
        return ''
    return raw.strip().upper()


def _promo_code_valid(code):
    return bool(code) and PROMO_CODE_RE.fullmatch(code) is not None


def _promo_row_for_day(day):
    if not day:
        return None
    return run_sync(
        _db()
        .prepare('SELECT id, day, code, created_by, created_at, expires_at FROM daily_promo_codes WHERE day = ?')
        .bind(day)
        .first()
    )


def _promo_status_for(tg_id, now=None):
    now = now or _now_utc()
    today = _promo_day(now)
    base_status = {
        'active': False,
        'redeemed': False,
        'redeemed_at': None,
        'day': today,
        'expires_at': None,
        'points': PROMO_POINTS,
    }
    row = _promo_row_for_day(today)
    if row is None:
        return base_status
    expires_at = getattr(row, 'expires_at', '') or ''
    expires_dt = _parse_utc(expires_at)
    if expires_dt is None or expires_dt <= now:
        return base_status
    promo_id = int(getattr(row, 'id', 0) or 0)
    used = run_sync(
        _db()
        .prepare('SELECT redeemed_at FROM promo_code_redemptions WHERE promo_id = ? AND tg_id = ?')
        .bind(promo_id, tg_id)
        .first()
    )
    return {
        'active': True,
        'redeemed': used is not None,
        'redeemed_at': (getattr(used, 'redeemed_at', '') or '') if used is not None else None,
        'day': today,
        'expires_at': expires_at,
        'points': PROMO_POINTS,
    }


def _promo_admin_item(row):
    return {
        'id': int(getattr(row, 'id', 0) or 0),
        'day': getattr(row, 'day', '') or '',
        'code': getattr(row, 'code', '') or '',
        'created_by': int(getattr(row, 'created_by', 0) or 0),
        'created_at': getattr(row, 'created_at', '') or '',
        'expires_at': getattr(row, 'expires_at', '') or '',
        'redemptions': int(getattr(row, 'redemptions', 0) or 0),
    }


def _points_rating(tg_id):
    db = _db()
    own_row = run_sync(
        db.prepare('SELECT COALESCE(SUM(points), 0) AS s FROM activity_points WHERE tg_id = ?').bind(tg_id).first()
    )
    my_points = int(getattr(own_row, 's', 0) or 0)
    res = run_sync(
        db.prepare(
            'SELECT p.tg_id, p.full_name, SUM(a.points) AS total '
            'FROM profiles p JOIN activity_points a ON a.tg_id = p.tg_id '
            'GROUP BY p.tg_id HAVING SUM(a.points) > 0 '
            'ORDER BY total DESC, p.full_name ASC LIMIT 100'
        )
        .all()
    )
    rows = getattr(res, 'results', res) or []
    rating = []
    for row in rows:
        row_tg_id = int(getattr(row, 'tg_id', 0) or 0)
        rating.append({
            'name': _short_student_name(getattr(row, 'full_name', '')),
            'points': int(getattr(row, 'total', 0) or 0),
            'is_me': row_tg_id == tg_id,
        })
    hist_res = run_sync(
        db.prepare(
            'SELECT id, points, reason, created_at FROM activity_points '
            'WHERE tg_id = ? ORDER BY id DESC LIMIT 100'
        ).bind(tg_id).all()
    )
    hist_rows = getattr(hist_res, 'results', hist_res) or []
    history = []
    for row in hist_rows:
        created = str(getattr(row, 'created_at', '') or '').strip()
        if re.fullmatch(r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}', created):
            created = created.replace(' ', 'T') + 'Z'
        history.append({
            'id': int(getattr(row, 'id', 0) or 0),
            'points': int(getattr(row, 'points', 0) or 0),
            'reason': getattr(row, 'reason', '') or '',
            'created_at': created,
        })
    return {'ok': True, 'my_points': my_points, 'rating': rating, 'history': history, 'can_award': _is_organizer(tg_id), 'promo': _promo_status_for(tg_id)}


@app.get('/api/points')
def list_points():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify(_points_rating(tg_id))


@app.get('/api/points/students')
def search_points_students():
    actor, err = _organizer_required()
    if err is not None:
        return err
    q = _clean(request.args.get('q') or '')[:100]
    if len(q) < 2:
        return jsonify({'ok': True, 'students': []})
    like = '%' + q + '%'
    res = run_sync(
        _db()
        .prepare(
            'SELECT tg_id, full_name, group_name FROM profiles '
            'WHERE full_name LIKE ? OR brsm_ticket LIKE ? OR group_name LIKE ? '
            'ORDER BY full_name ASC LIMIT 15'
        )
        .bind(like, like, like)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    students = [
        {
            'tg_id': int(getattr(row, 'tg_id', 0) or 0),
            'full_name': getattr(row, 'full_name', '') or '',
            'group_name': getattr(row, 'group_name', '') or '',
        }
        for row in rows
    ]
    return jsonify({'ok': True, 'students': students})


@app.post('/api/points')
def add_points():
    actor, err = _organizer_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw_tg_id = data.get('tg_id')
    if isinstance(raw_tg_id, bool) or not isinstance(raw_tg_id, int) or raw_tg_id <= 0:
        return jsonify({'ok': False, 'error': 'Выберите студента'}), 400
    raw_points = data.get('points')
    if isinstance(raw_points, str) and re.fullmatch(r'-?\d{1,5}', raw_points.strip()):
        points = int(raw_points.strip())
    elif isinstance(raw_points, int) and not isinstance(raw_points, bool):
        points = raw_points
    else:
        return jsonify({'ok': False, 'error': 'Некорректное количество баллов'}), 400
    if not 1 <= points <= 1000:
        return jsonify({'ok': False, 'error': 'Баллы должны быть от 1 до 1000'}), 400
    raw_reason = data.get('reason', '')
    if raw_reason is None:
        raw_reason = ''
    if not isinstance(raw_reason, str):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    reason = _clean(raw_reason)
    if len(reason) > 200:
        return jsonify({'ok': False, 'error': 'Слишком длинный комментарий'}), 400
    db = _db()
    target = run_sync(
        db.prepare('SELECT tg_id, full_name FROM profiles WHERE tg_id = ?').bind(raw_tg_id).first()
    )
    if target is None:
        return jsonify({'ok': False, 'error': 'Студент не найден'}), 404
    now_iso = _iso_utc(_now_utc())
    run_sync(
        db.prepare(
            'INSERT INTO activity_points (tg_id, points, reason, awarded_by, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(raw_tg_id, points, reason, actor, now_iso)
        .run()
    )
    total_row = run_sync(
        db.prepare('SELECT COALESCE(SUM(points), 0) AS s FROM activity_points WHERE tg_id = ?').bind(raw_tg_id).first()
    )
    _audit(actor, 'points.add', 'user', f'{raw_tg_id}:{points}')
    return jsonify({
        'ok': True,
        'added': points,
        'total': int(getattr(total_row, 's', 0) or 0),
        'student': {
            'tg_id': raw_tg_id,
            'full_name': getattr(target, 'full_name', '') or '',
        },
    })


@app.get('/api/admin/promo')
def admin_promo_get():
    actor, err = _admin_required()
    if err is not None:
        return err
    res = run_sync(
        _db()
        .prepare(
            'SELECT p.id, p.day, p.code, p.created_by, p.created_at, p.expires_at, '
            '(SELECT COUNT(*) FROM promo_code_redemptions r WHERE r.promo_id = p.id) AS redemptions '
            'FROM daily_promo_codes p ORDER BY p.day DESC LIMIT 14'
        )
        .all()
    )
    rows = getattr(res, 'results', res) or []
    history = [_promo_admin_item(row) for row in rows]
    today = _promo_day()
    active = None
    for item in history:
        if item['day'] == today:
            active = item
            break
    return jsonify({
        'ok': True,
        'today': today,
        'active': active,
        'can_set': active is None,
        'history': history,
    })


@app.post('/api/admin/promo')
def admin_promo_set():
    actor, err = _admin_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    code = _normalize_promo_code(data.get('code'))
    if not _promo_code_valid(code):
        return jsonify({
            'ok': False,
            'error': 'Промокод: от 3 до 32 символов, буквы, цифры, дефис или подчёркивание',
        }), 400
    now = _now_utc()
    day = _promo_day(now)
    db = _db()
    if _promo_row_for_day(day) is not None:
        return jsonify({'ok': False, 'error': 'Промокод на сегодня уже задан', 'code': 'promo_exists'}), 409
    created_at = _iso_utc(now)
    expires_at = _iso_utc(_promo_day_expires(day))
    try:
        run_sync(
            db.prepare(
                'INSERT INTO daily_promo_codes (day, code, created_by, created_at, expires_at) '
                'VALUES (?, ?, ?, ?, ?)'
            )
            .bind(day, code, actor, created_at, expires_at)
            .run()
        )
    except Exception as exc:
        if 'UNIQUE' in str(exc).upper():
            return jsonify({'ok': False, 'error': 'Промокод на сегодня уже задан', 'code': 'promo_exists'}), 409
        raise
    _audit(actor, 'promo.set', 'promo', day)
    return jsonify({
        'ok': True,
        'today': day,
        'promo': {
            'day': day,
            'code': code,
            'created_at': created_at,
            'expires_at': expires_at,
            'redemptions': 0,
        },
    })


@app.get('/api/promo')
def promo_status():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify({'ok': True, 'promo': _promo_status_for(tg_id)})


@app.post('/api/promo/redeem')
def redeem_promo():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw = data.get('code')
    if not isinstance(raw, str) or not raw.strip():
        return jsonify({'ok': False, 'error': 'Введите промокод'}), 400
    code = _normalize_promo_code(raw)
    db = _db()
    profile = run_sync(db.prepare('SELECT 1 AS ok FROM profiles WHERE tg_id = ?').bind(tg_id).first())
    if profile is None:
        return jsonify({'ok': False, 'error': 'Сначала зарегистрируйтесь', 'code': 'not_registered'}), 403
    now = _now_utc()
    day = _promo_day(now)
    row = _promo_row_for_day(day)
    expires_dt = _parse_utc(getattr(row, 'expires_at', '')) if row is not None else None
    if row is None or expires_dt is None or expires_dt <= now:
        return jsonify({
            'ok': False,
            'error': 'Промокод дня сейчас не активен',
            'code': 'promo_inactive',
        }), 400
    stored = str(getattr(row, 'code', '') or '')
    if not _promo_code_valid(code) or not hmac.compare_digest(code.encode('utf-8'), stored.encode('utf-8')):
        return jsonify({'ok': False, 'error': 'Неверный промокод', 'code': 'promo_wrong'}), 400
    promo_id = int(getattr(row, 'id', 0) or 0)
    now_iso = _iso_utc(now)
    redeemed = run_sync(
        db.prepare(
            'INSERT OR IGNORE INTO promo_code_redemptions (promo_id, tg_id, redeemed_at) '
            'VALUES (?, ?, ?) RETURNING redeemed_at'
        )
        .bind(promo_id, tg_id, now_iso)
        .first()
    )
    if redeemed is None:
        return jsonify({
            'ok': False,
            'error': 'Вы уже использовали этот промокод',
            'code': 'promo_used',
        }), 409
    run_sync(
        db.prepare(
            'INSERT INTO activity_points (tg_id, points, reason, awarded_by, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(tg_id, PROMO_POINTS, PROMO_REASON, tg_id, now_iso)
        .run()
    )
    total_row = run_sync(
        db.prepare('SELECT COALESCE(SUM(points), 0) AS s FROM activity_points WHERE tg_id = ?').bind(tg_id).first()
    )
    return jsonify({
        'ok': True,
        'added': PROMO_POINTS,
        'total': int(getattr(total_row, 's', 0) or 0),
        'promo': _promo_status_for(tg_id, now),
    })


def _parse_brigade_date(value):
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value or ''):
        return None
    try:
        parsed = datetime.strptime(value, '%Y-%m-%d').date()
    except ValueError:
        return None
    today = _now_utc().astimezone(timezone(timedelta(hours=3))).date()
    if parsed < datetime(2000, 1, 1).date() or parsed > today:
        return None
    return parsed


@app.get('/api/brigades')
def list_brigades():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify(_brigades_payload(tg_id))


@app.post('/api/brigades')
def add_brigade():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    for key in ('direction', 'brigade_name', 'workplace', 'position', 'started_on', 'ended_on'):
        if not isinstance(data.get(key), str):
            return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    direction = data.get('direction').strip()
    brigade_name = _clean(data.get('brigade_name'))
    workplace = _clean(data.get('workplace'))
    position = _clean(data.get('position'))
    started_on = data.get('started_on').strip()
    ended_on = data.get('ended_on').strip()
    if direction not in BRIGADE_DIRECTIONS:
        return jsonify({'ok': False, 'error': 'Выберите направление отряда'}), 400
    if not all((brigade_name, workplace, position, started_on, ended_on)):
        return jsonify({'ok': False, 'error': 'Заполните все поля'}), 400
    if len(brigade_name) > 100 or len(workplace) > 120 or len(position) > 100:
        return jsonify({'ok': False, 'error': 'Слишком длинное значение'}), 400
    starts = _parse_brigade_date(started_on)
    ends = _parse_brigade_date(ended_on)
    if starts is None or ends is None:
        return jsonify({'ok': False, 'error': 'Укажите корректные даты начала и окончания'}), 400
    if ends < starts:
        return jsonify({'ok': False, 'error': 'Дата окончания не может быть раньше даты начала'}), 400
    days = (ends - starts).days + 1
    if days > 366:
        return jsonify({'ok': False, 'error': 'Слишком длительный срок работы'}), 400
    db = _db()
    count_row = run_sync(
        db.prepare('SELECT COUNT(*) AS c FROM student_brigades WHERE tg_id = ?').bind(tg_id).first()
    )
    if int(getattr(count_row, 'c', 0) or 0) >= MAX_BRIGADES:
        return jsonify({'ok': False, 'error': 'Достигнут лимит записей'}), 400
    now_iso = _iso_utc(_now_utc())
    run_sync(
        db.prepare(
            'INSERT INTO student_brigades '
            '(tg_id, direction, brigade_name, workplace, position, started_on, ended_on, days, status, created_at) '
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
        )
        .bind(tg_id, direction, brigade_name, workplace, position, started_on, ended_on, days, now_iso)
        .run()
    )
    return jsonify(_brigades_payload(tg_id))


@app.delete('/api/brigades/<int:brigade_id>')
def delete_brigade(brigade_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify({'ok': False, 'error': 'Записи отправлены на верификацию и не могут быть удалены'}), 403


def _brigade_admin_item(row):
    direction = str(getattr(row, 'direction', '') or '')
    status = str(getattr(row, 'status', '') or 'pending')
    if status not in BRIGADE_STATUSES:
        status = 'pending'
    course = getattr(row, 'course', None)
    return {
        'id': int(getattr(row, 'id', 0) or 0),
        'tg_id': int(getattr(row, 'tg_id', 0) or 0),
        'direction': direction,
        'direction_label': BRIGADE_DIRECTIONS.get(direction, direction),
        'brigade_name': getattr(row, 'brigade_name', '') or '',
        'workplace': getattr(row, 'workplace', '') or '',
        'position': getattr(row, 'position', '') or '',
        'started_on': getattr(row, 'started_on', '') or '',
        'ended_on': getattr(row, 'ended_on', '') or '',
        'days': int(getattr(row, 'days', 0) or 0),
        'status': status,
        'created_at': getattr(row, 'created_at', None),
        'reviewed_at': getattr(row, 'reviewed_at', None),
        'reject_reason': (getattr(row, 'reject_reason', '') or '') if status == 'rejected' else '',
        'full_name': getattr(row, 'full_name', '') or '',
        'group_name': getattr(row, 'group_name', '') or '',
        'course': int(course) if course is not None else None,
        'faculty': getattr(row, 'faculty', '') or '',
        'brsm_ticket': getattr(row, 'brsm_ticket', '') or '',
    }


@app.get('/api/admin/brigades')
def admin_brigades_list():
    actor, err = _admin_required()
    if err is not None:
        return err
    status_filter = (request.args.get('status') or 'pending').strip().lower()
    if status_filter not in BRIGADE_STATUSES + ('all',):
        return jsonify({'ok': False, 'error': 'Некорректный статус'}), 400
    db = _db()
    res = run_sync(
        db.prepare(
            'SELECT b.id, b.tg_id, b.direction, b.brigade_name, b.workplace, b.position, b.started_on, '
            'b.ended_on, b.days, b.status, b.created_at, b.reviewed_at, b.reject_reason, '
            'p.full_name, p.group_name, p.course, p.faculty, p.brsm_ticket '
            'FROM student_brigades b LEFT JOIN profiles p ON p.tg_id = b.tg_id '
            "WHERE (? = 'all' OR b.status = ?) "
            "ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, "
            'b.created_at DESC, b.id DESC LIMIT 300'
        )
        .bind(status_filter, status_filter)
        .all()
    )
    items = [_brigade_admin_item(row) for row in (getattr(res, 'results', res) or [])]
    counts_res = run_sync(
        db.prepare('SELECT status, COUNT(*) AS c FROM student_brigades GROUP BY status').all()
    )
    counts = {'pending': 0, 'approved': 0, 'rejected': 0, 'all': 0}
    for row in (getattr(counts_res, 'results', counts_res) or []):
        key = str(getattr(row, 'status', '') or 'pending')
        count = int(getattr(row, 'c', 0) or 0)
        if key in counts:
            counts[key] += count
            counts['all'] += count
        else:
            counts['pending'] += count
            counts['all'] += count
    return jsonify({'ok': True, 'items': items, 'counts': counts})


def _review_brigade(brigade_id, new_status, audit_action):
    actor, err = _admin_required()
    if err is not None:
        return err
    reject_reason = None
    if new_status == 'rejected':
        raw = request.get_json(silent=True)
        if raw is not None:
            if not isinstance(raw, dict):
                return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
            value = raw.get('reason')
            if value is not None and not isinstance(value, str):
                return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
            reject_reason = _clean(value or '')
            if len(reject_reason) > 500:
                return jsonify({'ok': False, 'error': 'Причина слишком длинная (до 500 символов)'}), 400
    db = _db()
    row = run_sync(
        db.prepare('SELECT id, tg_id FROM student_brigades WHERE id = ?').bind(brigade_id).first()
    )
    if row is None:
        return jsonify({'ok': False, 'error': 'Заявка не найдена'}), 404
    now_iso = _iso_utc(_now_utc())
    run_sync(
        db.prepare(
            'UPDATE student_brigades SET status = ?, reviewed_by = ?, reviewed_at = ?, reject_reason = ? WHERE id = ?'
        )
        .bind(new_status, actor, now_iso, reject_reason if new_status == 'rejected' else None, brigade_id)
        .run()
    )
    _audit(actor, audit_action, 'brigade', brigade_id)
    if new_status == 'approved':
        try:
            _sync_achievements(int(getattr(row, 'tg_id', 0) or 0), notify=True)
        except Exception as exc:
            _log.warning('Brigade achievements sync failed: %s', type(exc).__name__)
    payload = {'ok': True, 'id': brigade_id, 'status': new_status}
    if new_status == 'rejected':
        payload['reject_reason'] = reject_reason or ''
    return jsonify(payload)


@app.post('/api/admin/brigades/<int:brigade_id>/approve')
def admin_approve_brigade(brigade_id):
    return _review_brigade(brigade_id, 'approved', 'brigade.approve')


@app.post('/api/admin/brigades/<int:brigade_id>/reject')
def admin_reject_brigade(brigade_id):
    return _review_brigade(brigade_id, 'rejected', 'brigade.reject')


@app.get('/api/events')
def list_events():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    scope = (request.args.get('scope') or 'upcoming').strip().lower()
    if scope not in ('upcoming', 'mine', 'past'):
        return jsonify({'ok': False, 'error': 'Неизвестный фильтр мероприятий'}), 400
    db = _db()
    if scope == 'upcoming':
        now_iso = _iso_utc(_now_utc())
        stmt = db.prepare(
            EVENT_SELECT
            + " WHERE e.starts_at > ? AND e.status = 'published' ORDER BY e.starts_at ASC"
        ).bind(tg_id, now_iso)
    elif scope == 'mine':
        stmt = db.prepare(
            EVENT_SELECT
            + ' WHERE EXISTS (SELECT 1 FROM event_signups m WHERE m.event_id = e.id AND m.tg_id = ?) '
            'ORDER BY e.starts_at ASC'
        ).bind(tg_id, tg_id)
    else:
        now_iso = _iso_utc(_now_utc())
        stmt = db.prepare(
            EVENT_SELECT + ' WHERE e.starts_at <= ? ORDER BY e.starts_at DESC LIMIT 30'
        ).bind(tg_id, now_iso)
    res = run_sync(stmt.all())
    rows = getattr(res, 'results', res) or []
    items = []
    for row in rows:
        capacity = getattr(row, 'capacity', None)
        ends_at = getattr(row, 'ends_at', None)
        items.append({
            'id': int(getattr(row, 'id', 0)),
            'title': getattr(row, 'title', '') or '',
            'description': getattr(row, 'description', '') or '',
            'location': getattr(row, 'location', '') or '',
            'starts_at': getattr(row, 'starts_at', '') or '',
            'ends_at': ends_at if ends_at else None,
            'capacity': int(capacity) if capacity is not None else None,
            'going_count': int(getattr(row, 'going_count', 0) or 0),
            'i_am_going': bool(int(getattr(row, 'i_am_going', 0) or 0)),
            'status': getattr(row, 'status', 'published') or 'published',
            'kind': getattr(row, 'kind', 'event') or 'event',
            'direction': getattr(row, 'direction', None) or None,
        })
    return jsonify({'ok': True, 'events': items})


@app.get('/api/events/<int:event_id>')
def get_event(event_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    event = _fetch_event(event_id, tg_id)
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    return jsonify({'ok': True, 'event': event})


@app.post('/api/events/<int:event_id>/signup')
def signup_event(event_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    db = _db()
    existing = run_sync(
        db.prepare('SELECT 1 AS ok FROM event_signups WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, tg_id)
        .first()
    )
    if existing is not None:
        event = _fetch_event(event_id, tg_id)
        if event is None:
            return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
        return jsonify({'ok': True, 'event': event})

    now_dt = _now_utc()
    now_iso = _iso_utc(now_dt)
    day_start = now_dt.strftime('%Y-%m-%dT00:00:00Z')
    count_row = run_sync(
        db.prepare('SELECT COUNT(*) AS c FROM event_signups WHERE tg_id = ? AND created_at >= ?')
        .bind(tg_id, day_start)
        .first()
    )
    daily_count = int(getattr(count_row, 'c', 0) or 0)
    if daily_count >= MAX_DAILY_SIGNUPS:
        tomorrow = (now_dt + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        response = jsonify({'ok': False, 'error': 'Слишком много записей на сегодня'})
        response.headers['Retry-After'] = str(max(1, int((tomorrow - now_dt).total_seconds())))
        return response, 429
    run_sync(
        db.prepare(
            """
            INSERT OR IGNORE INTO event_signups (event_id, tg_id, created_at)
            SELECT ?, ?, ?
            WHERE EXISTS (
                SELECT 1 FROM events e
                WHERE e.id = ?
                  AND e.status = 'published'
                  AND e.starts_at > ?
                  AND (
                      e.capacity IS NULL
                      OR (SELECT COUNT(*) FROM event_signups s WHERE s.event_id = e.id) < e.capacity
                  )
            )
            """
        )
        .bind(event_id, tg_id, now_iso, event_id, now_iso)
        .run()
    )
    after = run_sync(
        db.prepare('SELECT 1 AS ok FROM event_signups WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, tg_id)
        .first()
    )
    event = _fetch_event(event_id, tg_id)
    if after is not None and event is not None:
        return jsonify({'ok': True, 'event': event})
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    if event['status'] == 'cancelled':
        return jsonify({'ok': False, 'error': 'Мероприятие отменено'}), 409
    if event['starts_at'] <= now_iso:
        return jsonify({'ok': False, 'error': 'Мероприятие уже прошло'}), 409
    if event['capacity'] is not None and event['going_count'] >= event['capacity']:
        return jsonify({'ok': False, 'error': 'Свободных мест не осталось'}), 409
    return jsonify({'ok': False, 'error': 'Не удалось записаться'}), 409


@app.delete('/api/events/<int:event_id>/signup')
def cancel_signup(event_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    run_sync(
        _db()
        .prepare('DELETE FROM event_signups WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, tg_id)
        .run()
    )
    event = _fetch_event(event_id, tg_id)
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    return jsonify({'ok': True, 'event': event})


@app.post('/api/events/<int:event_id>/team-signup')
def team_signup_event(event_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw = data.get('tickets')
    if isinstance(raw, str):
        parts = re.split(r'[\s,;]+', raw)
    elif isinstance(raw, list):
        if any(not isinstance(item, str) for item in raw):
            return jsonify({'ok': False, 'error': 'Некорректные номера билетов'}), 400
        parts = raw
    else:
        return jsonify({'ok': False, 'error': 'Введите номера билетов'}), 400
    tickets = []
    seen_tickets = set()
    for part in parts:
        value = str(part).strip()
        if not value:
            continue
        if not _validate_ticket(value):
            return jsonify({'ok': False, 'error': 'Номера билетов должны состоять из 6 цифр'}), 400
        if value not in seen_tickets:
            seen_tickets.add(value)
            tickets.append(value)
    if not tickets:
        return jsonify({'ok': False, 'error': 'Введите номера билетов'}), 400
    if len(tickets) > MAX_TEAM_SIZE:
        return jsonify({'ok': False, 'error': 'Слишком много участников: максимум ' + str(MAX_TEAM_SIZE)}), 400
    db = _db()
    event = _fetch_event(event_id, tg_id)
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    if event['status'] == 'cancelled':
        return jsonify({'ok': False, 'error': 'Мероприятие отменено'}), 409
    now_iso = _iso_utc(_now_utc())
    if event['starts_at'] <= now_iso:
        return jsonify({'ok': False, 'error': 'Мероприятие уже прошло'}), 409
    placeholders = ','.join(['?'] * len(tickets))
    rows = run_sync(
        db.prepare('SELECT tg_id, brsm_ticket FROM profiles WHERE brsm_ticket IN (' + placeholders + ')')
        .bind(*tickets)
        .all()
    )
    ticket_owners = {}
    for row in (getattr(rows, 'results', rows) or []):
        ticket_value = str(getattr(row, 'brsm_ticket', ''))
        if ticket_value:
            ticket_owners[ticket_value] = int(getattr(row, 'tg_id'))
    missing = [ticket for ticket in tickets if ticket not in ticket_owners]
    if missing:
        return jsonify({'ok': False, 'error': 'Билеты не найдены: ' + ', '.join(missing)}), 400
    participant_ids = []
    seen_ids = set()
    for participant in [tg_id] + [ticket_owners[ticket] for ticket in tickets]:
        if participant not in seen_ids:
            seen_ids.add(participant)
            participant_ids.append(participant)
    id_placeholders = ','.join(['?'] * len(participant_ids))
    existing_res = run_sync(
        db.prepare(
            'SELECT tg_id FROM event_signups WHERE event_id = ? AND tg_id IN (' + id_placeholders + ')'
        )
        .bind(event_id, *participant_ids)
        .all()
    )
    existing_ids = {int(getattr(row, 'tg_id')) for row in (getattr(existing_res, 'results', existing_res) or [])}
    new_ids = [participant for participant in participant_ids if participant not in existing_ids]
    capacity = event.get('capacity')
    if capacity is not None and int(event.get('going_count', 0) or 0) + len(new_ids) > int(capacity):
        return jsonify({'ok': False, 'error': 'Недостаточно свободных мест для команды'}), 409
    for participant in new_ids:
        added_by = None if participant == tg_id else tg_id
        run_sync(
            db.prepare(
                'INSERT OR IGNORE INTO event_signups (event_id, tg_id, created_at, added_by) VALUES (?, ?, ?, ?)'
            )
            .bind(event_id, participant, now_iso, added_by)
            .run()
        )
    updated = _fetch_event(event_id, tg_id)
    if updated is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    notified_ids = [participant for participant in new_ids if participant != tg_id]
    if notified_ids:
        captain_name = _profile_display_name(tg_id)
        for participant in notified_ids:
            _notify_event_team(participant, updated, captain_name)
    return jsonify({
        'ok': True,
        'event': updated,
        'added': len(new_ids),
        'already': len(participant_ids) - len(new_ids),
        'participants': len(participant_ids),
    })


@app.get('/api/events/<int:event_id>/team-signup')
def team_signup_list(event_id):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    event = _fetch_event(event_id, tg_id)
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    return jsonify({'ok': True, 'event_id': event_id, 'participants': _team_participants(event_id, tg_id)})


@app.delete('/api/events/<int:event_id>/team-signup/<ticket>')
def team_signup_remove(event_id, ticket):
    tg_id, err = _auth_required()
    if err is not None:
        return err
    if not _validate_ticket(ticket):
        return jsonify({'ok': False, 'error': 'Номер билета должен состоять из 6 цифр'}), 400
    db = _db()
    event = _fetch_event(event_id, tg_id)
    if event is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    owner = run_sync(db.prepare('SELECT tg_id FROM profiles WHERE brsm_ticket = ?').bind(ticket).first())
    if owner is None:
        return jsonify({'ok': False, 'error': 'Участник не найден'}), 404
    target_id = int(getattr(owner, 'tg_id', 0) or 0)
    if target_id == int(tg_id):
        return jsonify({'ok': False, 'error': 'Нельзя убрать себя из команды'}), 400
    existing = run_sync(
        db.prepare(
            'SELECT 1 AS ok FROM event_signups WHERE event_id = ? AND tg_id = ? AND added_by = ?'
        )
        .bind(event_id, target_id, tg_id)
        .first()
    )
    if existing is None:
        return jsonify({'ok': False, 'error': 'Участник не найден среди добавленных вами'}), 404
    run_sync(
        db.prepare('DELETE FROM event_signups WHERE event_id = ? AND tg_id = ? AND added_by = ?')
        .bind(event_id, target_id, tg_id)
        .run()
    )
    updated = _fetch_event(event_id, tg_id)
    if updated is None:
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    _notify_event_team(target_id, updated, _profile_display_name(tg_id), removed=True)
    return jsonify({
        'ok': True,
        'event': updated,
        'removed': True,
        'participants': _team_participants(event_id, tg_id),
    })


@app.post('/api/admin/events')
def admin_create_event():
    tg_id, err = _organizer_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    payload, error = _parse_event_payload(data)
    if error:
        return jsonify({'ok': False, 'error': error}), 400
    row = run_sync(
        _db()
        .prepare(
            """
            INSERT INTO events (title, description, location, starts_at, ends_at, capacity, kind, direction, status, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
            RETURNING id
            """
        )
        .bind(
            payload['title'],
            payload['description'],
            payload['location'],
            payload['starts_at'],
            payload['ends_at'],
            payload['capacity'],
            payload.get('kind', 'event'),
            payload.get('direction'),
            tg_id,
            _iso_utc(_now_utc()),
        )
        .first()
    )
    event_id = int(getattr(row, 'id'))
    _audit(tg_id, 'event.create', 'event', event_id)
    return jsonify({'ok': True, 'event': _fetch_event(event_id, tg_id)}), 201


@app.patch('/api/admin/events/<int:event_id>')
def admin_update_event(event_id):
    tg_id, err = _organizer_required()
    if err is not None:
        return err
    existing = _fetch_event(event_id, tg_id)
    if existing is None or not _can_manage_event(tg_id, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    payload, error = _parse_event_payload(data, existing=existing)
    if error:
        return jsonify({'ok': False, 'error': error}), 400
    fields = [key for key in ('title', 'description', 'location', 'starts_at', 'ends_at', 'capacity', 'kind', 'direction') if key in payload]
    if fields:
        assignments = ', '.join(f'{key} = ?' for key in fields)
        params = [payload[key] for key in fields] + [event_id]
        run_sync(_db().prepare(f'UPDATE events SET {assignments} WHERE id = ?').bind(*params).run())
    _audit(tg_id, 'event.update', 'event', event_id)
    return jsonify({'ok': True, 'event': _fetch_event(event_id, tg_id)})


def _event_finished(event, now=None):
    if not isinstance(event, dict):
        return False
    end_value = event.get('ends_at') or event.get('starts_at')
    parsed = _parse_utc(end_value)
    if parsed is None:
        return False
    return parsed <= (now or _now_utc())


@app.post('/api/admin/events/<int:event_id>/cancel')
def admin_cancel_event(event_id):
    tg_id, err = _organizer_required()
    if err is not None:
        return err
    existing = _fetch_event(event_id, tg_id)
    if existing is None or not _can_manage_event(tg_id, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    if existing['status'] == 'cancelled':
        return jsonify({'ok': True, 'event': existing})
    if _event_finished(existing):
        return jsonify({'ok': False, 'error': 'Нельзя отменить завершённое мероприятие'}), 409
    run_sync(_db().prepare("UPDATE events SET status = 'cancelled' WHERE id = ?").bind(event_id).run())
    _audit(tg_id, 'event.cancel', 'event', event_id)
    return jsonify({'ok': True, 'event': _fetch_event(event_id, tg_id)})


@app.get('/api/admin/events/<int:event_id>/signups')
def admin_event_signups(event_id):
    tg_id, err = _organizer_required()
    if err is not None:
        return err
    existing = _fetch_event(event_id, tg_id)
    if existing is None or not _can_manage_event(tg_id, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    _audit(tg_id, 'event.signups_view', 'event', event_id)
    res = run_sync(
        _db()
        .prepare(
            """
            SELECT p.full_name, p.group_name, p.course, p.phone, s.created_at
            FROM event_signups s
            LEFT JOIN profiles p ON p.tg_id = s.tg_id
            WHERE s.event_id = ?
            ORDER BY s.created_at ASC
            """
        )
        .bind(event_id)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    signups = []
    for row in rows:
        course = getattr(row, 'course', None)
        signups.append({
            'full_name': getattr(row, 'full_name', None),
            'group_name': getattr(row, 'group_name', None),
            'course': int(course) if course is not None else None,
            'phone': _mask_phone(getattr(row, 'phone', None)),
        })
    return jsonify({'ok': True, 'event_id': event_id, 'signups': signups})


def _mask_phone(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    if len(digits) == 12 and digits.startswith('375'):
        return '+375 (***) ***-**-' + digits[-2:]
    return '***'


def _b64url_encode(data):
    return base64.urlsafe_b64encode(data).decode('ascii').rstrip('=')


def _b64url_decode(text):
    padding = '=' * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode((text + padding).encode('ascii'))


def _qr_secret():
    return str(getattr(_env(), 'QR_SECRET', '') or '')


def _make_qr_token(tg_id):
    secret = _qr_secret()
    if not secret:
        return None, None
    now = int(time.time())
    exp = now + QR_TTL
    payload = {'v': 1, 'tg_id': int(tg_id), 'iat': now, 'exp': exp, 'jti': secrets.token_urlsafe(16)}
    encoded = _b64url_encode(json.dumps(payload, separators=(',', ':'), sort_keys=True).encode('utf-8'))
    signing_input = 'brsm1.' + encoded
    signature = hmac.new(secret.encode('utf-8'), signing_input.encode('ascii'), hashlib.sha256).hexdigest()
    expires_at = datetime.fromtimestamp(exp, tz=timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    return signing_input + '.' + signature, expires_at


def _verify_qr_token(token):
    secret = _qr_secret()
    if not secret or not isinstance(token, str):
        return None, 'qr_invalid'
    parts = token.strip().split('.')
    if len(parts) != 3 or parts[0] != 'brsm1':
        return None, 'qr_invalid'
    signing_input = parts[0] + '.' + parts[1]
    expected = hmac.new(secret.encode('utf-8'), signing_input.encode('ascii'), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, parts[2]):
        return None, 'qr_invalid'
    try:
        payload = json.loads(_b64url_decode(parts[1]).decode('utf-8'))
    except Exception:
        return None, 'qr_invalid'
    if not isinstance(payload, dict) or payload.get('v') != 1:
        return None, 'qr_invalid'
    tg_id = payload.get('tg_id')
    iat = payload.get('iat')
    exp = payload.get('exp')
    jti = payload.get('jti')
    if isinstance(tg_id, bool) or not isinstance(tg_id, int):
        return None, 'qr_invalid'
    if isinstance(iat, bool) or not isinstance(iat, int) or isinstance(exp, bool) or not isinstance(exp, int):
        return None, 'qr_invalid'
    if not isinstance(jti, str) or not 8 <= len(jti) <= 64:
        return None, 'qr_invalid'
    now = int(time.time())
    if exp <= now or iat > exp:
        return None, 'qr_expired'
    return payload, None


def _compute_stats(tg_id):
    db = _db()
    attended_row = run_sync(
        db.prepare('SELECT COUNT(*) AS c FROM attendance WHERE tg_id = ?').bind(tg_id).first()
    )
    attended = int(getattr(attended_row, 'c', 0) or 0)
    volunteer_row = run_sync(
        db.prepare(
            "SELECT COUNT(*) AS c FROM attendance a JOIN events e ON e.id = a.event_id "
            "WHERE a.tg_id = ? AND e.kind = 'volunteer'"
        )
        .bind(tg_id)
        .first()
    )
    volunteer = int(getattr(volunteer_row, 'c', 0) or 0)
    party_row = run_sync(
        db.prepare(
            "SELECT COUNT(*) AS c FROM attendance a JOIN events e ON e.id = a.event_id "
            "WHERE a.tg_id = ? AND e.direction = 'party'"
        )
        .bind(tg_id)
        .first()
    )
    party = int(getattr(party_row, 'c', 0) or 0)
    sport_row = run_sync(
        db.prepare(
            "SELECT COUNT(*) AS c FROM attendance a JOIN events e ON e.id = a.event_id "
            "WHERE a.tg_id = ? AND e.direction = 'sport'"
        )
        .bind(tg_id)
        .first()
    )
    sport = int(getattr(sport_row, 'c', 0) or 0)
    minsk = timezone(timedelta(hours=3))
    attendance_res = run_sync(
        db.prepare(
            'SELECT e.direction, e.starts_at, e.ends_at, a.checked_at '
            'FROM attendance a JOIN events e ON e.id = a.event_id WHERE a.tg_id = ?'
        )
        .bind(tg_id)
        .all()
    )
    attendance_rows = getattr(attendance_res, 'results', attendance_res) or []
    profile_row = run_sync(
        db.prepare('SELECT birth_date FROM profiles WHERE tg_id = ?').bind(tg_id).first()
    )
    birth_date = str(getattr(profile_row, 'birth_date', '') or '') if profile_row is not None else ''
    birth_md = birth_date[5:10] if re.fullmatch(r'\d{4}-\d{2}-\d{2}', birth_date) else ''
    birthday = 0
    month_directions = {}
    for row in attendance_rows:
        if birth_md:
            for raw_date in (
                getattr(row, 'starts_at', None),
                getattr(row, 'ends_at', None),
                getattr(row, 'checked_at', None),
            ):
                parsed = _parse_utc(raw_date)
                if parsed is not None and parsed.astimezone(minsk).strftime('%m-%d') == birth_md:
                    birthday = 1
                    break
        direction = str(getattr(row, 'direction', '') or '')
        if direction in EVENT_DIRECTIONS:
            starts = _parse_utc(getattr(row, 'starts_at', ''))
            if starts is not None:
                month_key = starts.astimezone(minsk).strftime('%Y-%m')
                month_directions.setdefault(month_key, set()).add(direction)
    directions = max((len(keys) for keys in month_directions.values()), default=0)
    brigade_row = run_sync(
        db.prepare(
            "SELECT COUNT(*) AS c, COALESCE(SUM(days), 0) AS d FROM student_brigades "
            "WHERE tg_id = ? AND status = 'approved'"
        )
        .bind(tg_id)
        .first()
    )
    brigades = int(getattr(brigade_row, 'c', 0) or 0)
    brigade_days = int(getattr(brigade_row, 'd', 0) or 0)
    now_iso = _iso_utc(_now_utc())
    res = run_sync(
        db.prepare(
            "SELECT e.id, EXISTS(SELECT 1 FROM attendance a WHERE a.event_id = e.id AND a.tg_id = ?) AS attended "
            "FROM events e JOIN event_signups s ON s.event_id = e.id AND s.tg_id = ? "
            "WHERE ((e.ends_at IS NOT NULL AND e.ends_at < ?) OR (e.ends_at IS NULL AND e.starts_at < ?)) "
            "ORDER BY e.starts_at DESC"
        )
        .bind(tg_id, tg_id, now_iso, now_iso)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    streak = 0
    for row in rows:
        if int(getattr(row, 'attended', 0) or 0):
            streak += 1
        else:
            break
    return {
        'attended': attended,
        'streak': streak,
        'volunteer': volunteer,
        'invited': 0,
        'party': party,
        'sport': sport,
        'birthday': birthday,
        'directions': directions,
        'brigades': brigades,
        'brigade_days': brigade_days,
    }


def _sync_achievements(tg_id, notify=False):
    stats = _compute_stats(tg_id)
    db = _db()
    rows = run_sync(db.prepare('SELECT code FROM user_achievements WHERE tg_id = ?').bind(tg_id).all())
    existing = {getattr(row, 'code', '') for row in (getattr(rows, 'results', rows) or [])}
    new_codes = []
    now_iso = _iso_utc(_now_utc())
    for code, (stat_key, need) in ACHIEVEMENT_RULES.items():
        if stats.get(stat_key, 0) >= need and code not in existing:
            run_sync(
                db.prepare(
                    'INSERT OR IGNORE INTO user_achievements (tg_id, code, unlocked_at, seen) VALUES (?, ?, ?, 0)'
                )
                .bind(tg_id, code, now_iso)
                .run()
            )
            new_codes.append(code)
            if notify:
                _notify_achievement(tg_id, code)
    return new_codes


def _notify_achievement(tg_id, code):
    token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
    if not token:
        return
    try:
        profile = run_sync(_db().prepare('SELECT can_notify FROM profiles WHERE tg_id = ?').bind(tg_id).first())
        if profile is None or not bool(getattr(profile, 'can_notify', 0)):
            return
        title = ACHIEVEMENT_TITLES.get(code, code)
        text, markup = bot_messages.achievement_message(code, title)
        _bot_send_text(tg_id, text, markup)
    except Exception as exc:
        _log.warning('Achievement notification failed: %s', type(exc).__name__)


def _achievement_payload(tg_id):
    stats = _compute_stats(tg_id)
    new_codes = _sync_achievements(tg_id, notify=False)
    rows = run_sync(
        _db()
        .prepare('SELECT code, unlocked_at, seen FROM user_achievements WHERE tg_id = ? ORDER BY unlocked_at ASC')
        .bind(tg_id)
        .all()
    )
    items = getattr(rows, 'results', rows) or []
    achievements = [
        {
            'code': getattr(row, 'code', ''),
            'unlocked_at': getattr(row, 'unlocked_at', None),
            'seen': bool(getattr(row, 'seen', 0)),
        }
        for row in items
    ]
    earned = [item['code'] for item in achievements]
    new_unseen = [item['code'] for item in achievements if not item['seen']]
    featured_row = run_sync(
        _db().prepare('SELECT featured FROM activity_stats WHERE tg_id = ?').bind(tg_id).first()
    )
    featured = getattr(featured_row, 'featured', None) if featured_row is not None else None
    result = dict(stats)
    result['featured'] = str(featured) if featured is not None else None
    result['earned'] = earned
    result['achievements'] = achievements
    result['new_achievements'] = new_unseen
    result['newly_unlocked'] = new_codes
    return result


def _event_active_window(event, now):
    starts = _parse_utc(event.get('starts_at'))
    if starts is None:
        return False
    ends = _parse_utc(event.get('ends_at')) if event.get('ends_at') else starts
    if ends is None:
        ends = starts
    return starts - timedelta(hours=2) <= now <= ends + timedelta(hours=2)


@app.get('/api/me/qr')
def my_qr():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    limited = _rate_limit_check('qr:' + str(tg_id), 'qr')
    if limited is not None:
        return limited
    if not _qr_secret():
        return jsonify({'ok': False, 'error': 'QR временно недоступен'}), 503
    token, expires_at = _make_qr_token(tg_id)
    return jsonify({'ok': True, 'token': token, 'expires_at': expires_at})


@app.get('/api/me/stats')
def my_stats():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    return jsonify(_achievement_payload(tg_id))


@app.post('/api/me/achievements/seen')
def mark_achievements_seen():
    tg_id, err = _auth_required()
    if err is not None:
        return err
    run_sync(_db().prepare('UPDATE user_achievements SET seen = 1 WHERE tg_id = ?').bind(tg_id).run())
    return jsonify({'ok': True})


@app.get('/api/organizer/events/active')
def organizer_active_events():
    tg_id, err = _organizer_required()
    if err is not None:
        return err
    now = _now_utc()
    plus = _iso_utc(now + timedelta(hours=2))
    minus = _iso_utc(now - timedelta(hours=2))
    db = _db()
    if _is_admin(tg_id):
        stmt = db.prepare(
            EVENT_SELECT
            + " WHERE e.status = 'published' AND e.starts_at <= ? AND COALESCE(e.ends_at, e.starts_at) >= ? ORDER BY e.starts_at ASC"
        ).bind(tg_id, plus, minus)
    else:
        stmt = db.prepare(
            EVENT_SELECT
            + " WHERE e.status = 'published' AND e.created_by = ? AND e.starts_at <= ? AND COALESCE(e.ends_at, e.starts_at) >= ? ORDER BY e.starts_at ASC"
        ).bind(tg_id, tg_id, plus, minus)
    res = run_sync(stmt.all())
    rows = getattr(res, 'results', res) or []
    events = []
    for row in rows:
        capacity = getattr(row, 'capacity', None)
        events.append({
            'id': int(getattr(row, 'id', 0)),
            'title': getattr(row, 'title', '') or '',
            'location': getattr(row, 'location', '') or '',
            'starts_at': getattr(row, 'starts_at', '') or '',
            'ends_at': getattr(row, 'ends_at', None) or None,
            'kind': getattr(row, 'kind', 'event') or 'event',
            'direction': getattr(row, 'direction', None) or None,
            'status': getattr(row, 'status', 'published') or 'published',
            'capacity': int(capacity) if capacity is not None else None,
            'going_count': int(getattr(row, 'going_count', 0) or 0),
        })
    return jsonify({'ok': True, 'events': events})


@app.post('/api/organizer/checkin')
def organizer_checkin():
    actor, err = _organizer_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw_event = data.get('event_id')
    if isinstance(raw_event, bool) or not isinstance(raw_event, (int, str)) or not str(raw_event).isdigit():
        return jsonify({'ok': False, 'error': 'Некорректное мероприятие', 'code': 'invalid_input'}), 400
    event_id = int(raw_event)
    token = data.get('token')
    ticket_number = data.get('ticket_number')
    walk_in = data.get('walk_in', False)
    if not isinstance(walk_in, bool):
        return jsonify({'ok': False, 'error': 'Некорректные данные', 'code': 'invalid_input'}), 400
    if token is not None and not isinstance(token, str):
        return jsonify({'ok': False, 'error': 'Некорректный QR', 'code': 'qr_invalid'}), 400
    if ticket_number is not None and not isinstance(ticket_number, str):
        return jsonify({'ok': False, 'error': 'Некорректный номер билета', 'code': 'invalid_input'}), 400
    has_token = bool(token)
    has_ticket = bool(ticket_number)
    if has_token == has_ticket:
        return jsonify({'ok': False, 'error': 'Передайте QR или номер билета', 'code': 'invalid_input'}), 400
    event = _fetch_event(event_id, actor)
    if event is None or not _can_manage_event(actor, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено', 'code': 'event_not_found'}), 404
    if event['status'] == 'cancelled':
        return jsonify({'ok': False, 'error': 'Мероприятие отменено', 'code': 'event_cancelled'}), 409
    now = _now_utc()
    if not _event_active_window(event, now):
        return jsonify({'ok': False, 'error': 'Отметка недоступна вне окна мероприятия', 'code': 'outside_window'}), 409
    student_tg = None
    jti = None
    nonce_exp = None
    source = 'qr' if has_token else 'manual'
    if has_token:
        payload, qr_error = _verify_qr_token(token)
        if qr_error == 'qr_expired':
            return jsonify({'ok': False, 'error': 'QR устарел, попросите обновить', 'code': 'qr_expired'}), 409
        if qr_error or payload is None:
            return jsonify({'ok': False, 'error': 'Это не билет БРСМ', 'code': 'qr_invalid'}), 400
        student_tg = payload['tg_id']
        jti = payload['jti']
        nonce_exp = int(payload['exp'])
        profile_row = run_sync(_db().prepare('SELECT * FROM profiles WHERE tg_id = ?').bind(student_tg).first())
    else:
        number = ticket_number.strip()
        if not re.fullmatch(r'\d{6}', number):
            return jsonify({'ok': False, 'error': 'Введите 6 цифр номера билета', 'code': 'invalid_input'}), 400
        profile_row = run_sync(
            _db().prepare('SELECT * FROM profiles WHERE brsm_ticket = ?').bind(number).first()
        )
        if profile_row is not None:
            student_tg = int(getattr(profile_row, 'tg_id'))
    if profile_row is None or student_tg is None:
        return jsonify({'ok': False, 'error': 'Билет не найден', 'code': 'ticket_not_found'}), 404
    student = {
        'tg_id': student_tg,
        'full_name': getattr(profile_row, 'full_name', '') or '',
        'group_name': getattr(profile_row, 'group_name', '') or '',
        'course': int(getattr(profile_row, 'course', 0) or 0),
    }
    db = _db()
    existing = run_sync(
        db.prepare('SELECT checked_at FROM attendance WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, student_tg)
        .first()
    )
    if existing is not None:
        return jsonify({
            'ok': True,
            'status': 'already_checked',
            'checked_at': getattr(existing, 'checked_at', None),
            'student': student,
        })
    signup = run_sync(
        db.prepare('SELECT 1 AS ok FROM event_signups WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, student_tg)
        .first()
    )
    is_signed = signup is not None
    if not is_signed and not walk_in:
        return jsonify({'ok': True, 'status': 'not_registered', 'student': student})
    if has_token:
        run_sync(db.prepare('DELETE FROM qr_nonces WHERE exp < ?').bind(int(time.time())).run())
        used = run_sync(db.prepare('SELECT 1 AS ok FROM qr_nonces WHERE jti = ?').bind(jti).first())
        if used is not None:
            return jsonify({'ok': False, 'error': 'QR уже использован', 'code': 'qr_used'}), 409
        run_sync(
            db.prepare('INSERT OR IGNORE INTO qr_nonces (jti, exp) VALUES (?, ?)').bind(jti, nonce_exp).run()
        )
    method = source if is_signed else 'walk_in'
    checked_at = _iso_utc(now)
    run_sync(
        db.prepare(
            'INSERT OR IGNORE INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(event_id, student_tg, checked_at, actor, method)
        .run()
    )
    saved = run_sync(
        db.prepare('SELECT checked_at, method FROM attendance WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, student_tg)
        .first()
    )
    saved_checked_at = getattr(saved, 'checked_at', checked_at) if saved is not None else checked_at
    points_awarded = 0
    if saved is not None and saved_checked_at == checked_at:
        reason = _attendance_points_reason(event.get('title'))
        run_sync(
            db.prepare(
                'INSERT INTO activity_points (tg_id, points, reason, awarded_by, created_at) '
                'SELECT ?, 1, ?, ?, ? WHERE EXISTS ('
                'SELECT 1 FROM attendance WHERE event_id = ? AND tg_id = ? AND checked_at = ?)'
            )
            .bind(student_tg, reason, actor, checked_at, event_id, student_tg, checked_at)
            .run()
        )
        points_awarded = 1
    _audit(actor, 'attendance.checkin', 'event', f'{event_id}:{student_tg}')
    new_codes = _sync_achievements(student_tg, notify=True)
    return jsonify({
        'ok': True,
        'status': 'checked_in',
        'method': getattr(saved, 'method', method) if saved is not None else method,
        'checked_at': saved_checked_at,
        'student': student,
        'new_achievements': new_codes,
        'points_awarded': points_awarded,
    })


@app.post('/api/organizer/checkin/undo')
def organizer_checkin_undo():
    actor, err = _organizer_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    try:
        event_id = int(data.get('event_id'))
        tg_id = int(data.get('tg_id'))
    except (TypeError, ValueError):
        return jsonify({'ok': False, 'error': 'Некорректные данные'}), 400
    db = _db()
    row = run_sync(
        db.prepare('SELECT checked_at, checked_by FROM attendance WHERE event_id = ? AND tg_id = ?')
        .bind(event_id, tg_id)
        .first()
    )
    if row is None:
        return jsonify({'ok': False, 'error': 'Отметка не найдена', 'code': 'attendance_not_found'}), 404
    if not _is_admin(actor):
        if int(getattr(row, 'checked_by', 0) or 0) != actor:
            return jsonify({'ok': False, 'error': 'Недостаточно прав', 'code': 'forbidden'}), 403
        checked_dt = _parse_utc(getattr(row, 'checked_at', ''))
        if checked_dt is None or _now_utc() - checked_dt > timedelta(minutes=10):
            return jsonify({'ok': False, 'error': 'Отменить отметку можно в течение 10 минут', 'code': 'undo_expired'}), 409
    event_row = run_sync(db.prepare('SELECT title FROM events WHERE id = ?').bind(event_id).first())
    reason = _attendance_points_reason(getattr(event_row, 'title', '') if event_row is not None else '')
    checked_at = getattr(row, 'checked_at', '') or ''
    run_sync(db.prepare('DELETE FROM attendance WHERE event_id = ? AND tg_id = ?').bind(event_id, tg_id).run())
    run_sync(
        db.prepare(
            'DELETE FROM activity_points WHERE id = ('
            'SELECT id FROM activity_points WHERE tg_id = ? AND reason = ? AND created_at = ? '
            'ORDER BY id DESC LIMIT 1)'
        )
        .bind(tg_id, reason, checked_at)
        .run()
    )
    _audit(actor, 'attendance.undo', 'event', f'{event_id}:{tg_id}')
    return jsonify({'ok': True})


@app.get('/api/organizer/events/<int:event_id>/attendance')
def organizer_attendance(event_id):
    actor, err = _organizer_required()
    if err is not None:
        return err
    event = _fetch_event(event_id, actor)
    if event is None or not _can_manage_event(actor, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    db = _db()
    res = run_sync(
        db.prepare(
            "SELECT a.tg_id, a.checked_at, a.checked_by, a.method, p.full_name, p.group_name, p.course, p.phone "
            "FROM attendance a LEFT JOIN profiles p ON p.tg_id = a.tg_id "
            "WHERE a.event_id = ? ORDER BY a.checked_at DESC"
        )
        .bind(event_id)
        .all()
    )
    rows = getattr(res, 'results', res) or []
    items = []
    for row in rows:
        course = getattr(row, 'course', None)
        items.append({
            'tg_id': int(getattr(row, 'tg_id', 0) or 0),
            'full_name': getattr(row, 'full_name', None),
            'group_name': getattr(row, 'group_name', None),
            'course': int(course) if course is not None else None,
            'phone': _mask_phone(getattr(row, 'phone', None)),
            'checked_at': getattr(row, 'checked_at', None),
            'checked_by': int(getattr(row, 'checked_by', 0) or 0),
            'method': getattr(row, 'method', 'qr'),
        })
    going = run_sync(
        db.prepare('SELECT COUNT(*) AS c FROM event_signups WHERE event_id = ?').bind(event_id).first()
    )
    walk_ins = run_sync(
        db.prepare(
            'SELECT COUNT(*) AS c FROM attendance a WHERE a.event_id = ? '
            'AND NOT EXISTS (SELECT 1 FROM event_signups s WHERE s.event_id = a.event_id AND s.tg_id = a.tg_id)'
        )
        .bind(event_id)
        .first()
    )
    _audit(actor, 'attendance.view', 'event', event_id)
    return jsonify({
        'ok': True,
        'event_id': event_id,
        'going_count': int(getattr(going, 'c', 0) or 0),
        'checked_count': len(items),
        'walk_in_count': int(getattr(walk_ins, 'c', 0) or 0),
        'attendance': items,
    })


async def _send_telegram_document(token, chat_id, filename, content, base_url=None):
    from workers import fetch as workers_fetch

    base = (base_url or 'https://api.telegram.org').rstrip('/')
    boundary = '----BRSM' + secrets.token_hex(8)
    body = b''
    body += ('--' + boundary + '\r\nContent-Disposition: form-data; name="chat_id"\r\n\r\n' + str(chat_id) + '\r\n').encode('utf-8')
    body += ('--' + boundary + '\r\nContent-Disposition: form-data; name="document"; filename="' + filename + '"\r\nContent-Type: text/csv\r\n\r\n').encode('utf-8')
    body += content
    body += ('\r\n--' + boundary + '--\r\n').encode('utf-8')
    response = await workers_fetch(
        f'{base}/bot{token}/sendDocument',
        method='POST',
        headers={'Content-Type': 'multipart/form-data; boundary=' + boundary},
        body=body,
    )
    try:
        status = int(getattr(response, 'status', 0) or 0)
    except (TypeError, ValueError):
        status = 0
    payload = {}
    try:
        raw = await response.text()
        if isinstance(raw, bytes):
            raw = raw.decode('utf-8', 'replace')
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            payload = parsed
    except Exception:
        payload = {}
    return status, payload


def _csv_bytes(rows):
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator='\r\n')
    for row in rows:
        writer.writerow(row)
    return ('\ufeff' + buffer.getvalue()).encode('utf-8')


@app.get('/api/admin/users')
def admin_users():
    actor, err = _admin_required()
    if err is not None:
        return err
    q = (request.args.get('q') or '').strip()[:100]
    try:
        page = max(1, int(request.args.get('page') or 1))
        limit = max(1, min(50, int(request.args.get('limit') or 20)))
    except ValueError:
        return jsonify({'ok': False, 'error': 'Некорректные параметры'}), 400
    digits = re.sub(r'\D', '', q)
    like = '%' + q + '%'
    digit_like = '%' + digits + '%' if digits else like
    db = _db()
    where = (
        'WHERE (? = \'\' OR full_name LIKE ? OR brsm_ticket LIKE ? OR group_name LIKE ? OR phone LIKE ? OR login LIKE ?)'
    )
    params = [q, like, like, like, digit_like, like]
    total_row = run_sync(db.prepare('SELECT COUNT(*) AS c FROM profiles ' + where).bind(*params).first())
    total = int(getattr(total_row, 'c', 0) or 0)
    offset = (page - 1) * limit
    res = run_sync(
        db.prepare('SELECT * FROM profiles ' + where + ' ORDER BY full_name ASC LIMIT ? OFFSET ?')
        .bind(*(params + [limit, offset]))
        .all()
    )
    rows = getattr(res, 'results', res) or []
    users = []
    for row in rows:
        tg_id = int(getattr(row, 'tg_id'))
        users.append({
            'tg_id': tg_id,
            'full_name': getattr(row, 'full_name', ''),
            'course': getattr(row, 'course', None),
            'faculty': getattr(row, 'faculty', ''),
            'group_name': getattr(row, 'group_name', ''),
            'brsm_ticket': getattr(row, 'brsm_ticket', ''),
            'phone': _mask_phone(getattr(row, 'phone', '')),
            'birth_date': getattr(row, 'birth_date', None),
            'login': getattr(row, 'login', None),
            'roles': _roles_for(tg_id),
        })
    _audit(actor, 'users.view', 'users', q or 'all')
    return jsonify({'ok': True, 'users': users, 'total': total, 'page': page, 'limit': limit})


@app.get('/api/admin/users/<int:user_id>')
def admin_user_detail(user_id):
    actor, err = _admin_required()
    if err is not None:
        return err
    db = _db()
    row = run_sync(db.prepare('SELECT * FROM profiles WHERE tg_id = ?').bind(user_id).first())
    profile = None
    if row is not None:
        profile = {field: getattr(row, field, None) for field in FIELDS}
        profile['login'] = getattr(row, 'login', None)
        profile['has_password'] = bool(getattr(row, 'password_hash', None))
        profile['can_notify'] = bool(getattr(row, 'can_notify', 0))
        profile['consent_at'] = getattr(row, 'consent_at', None)
        profile['created_at'] = getattr(row, 'created_at', None)
    attended_row = run_sync(db.prepare('SELECT COUNT(*) AS c FROM attendance WHERE tg_id = ?').bind(user_id).first())
    signups_res = run_sync(
        db.prepare(
            'SELECT s.event_id, s.created_at, e.title, e.starts_at FROM event_signups s '
            'LEFT JOIN events e ON e.id = s.event_id WHERE s.tg_id = ? ORDER BY s.created_at DESC'
        )
        .bind(user_id)
        .all()
    )
    signups = [
        {
            'event_id': int(getattr(item, 'event_id', 0) or 0),
            'title': getattr(item, 'title', None),
            'starts_at': getattr(item, 'starts_at', None),
            'created_at': getattr(item, 'created_at', None),
        }
        for item in (getattr(signups_res, 'results', signups_res) or [])
    ]
    if profile is None:
        return jsonify({'ok': False, 'error': 'Пользователь не найден'}), 404
    _audit(actor, 'user.view', 'user', user_id)
    return jsonify({
        'ok': True,
        'user': {
            'tg_id': user_id,
            'profile': profile,
            'roles': _roles_for(user_id),
            'attended': int(getattr(attended_row, 'c', 0) or 0),
            'signups': signups,
        },
    })


@app.get('/api/admin/organizers')
def admin_organizers():
    actor, err = _admin_required()
    if err is not None:
        return err
    res = run_sync(
        _db()
        .prepare(
            'SELECT p.tg_id, r.granted_by, r.granted_at, p.full_name, p.group_name, p.course, p.phone '
            'FROM profiles p LEFT JOIN user_roles r ON r.tg_id = p.tg_id '
            "WHERE p.role = 'organizer' ORDER BY COALESCE(r.granted_at, '') DESC, p.full_name ASC"
        )
        .all()
    )
    items = []
    for row in (getattr(res, 'results', res) or []):
        tg_id = int(getattr(row, 'tg_id'))
        items.append({
            'tg_id': tg_id,
            'full_name': getattr(row, 'full_name', None),
            'group_name': getattr(row, 'group_name', None),
            'course': getattr(row, 'course', None),
            'phone': _mask_phone(getattr(row, 'phone', None)),
            'granted_by': getattr(row, 'granted_by', None),
            'granted_at': getattr(row, 'granted_at', None),
            'roles': _roles_for(tg_id),
        })
    return jsonify({'ok': True, 'organizers': items})


@app.post('/api/admin/organizers')
def admin_grant_organizer():
    actor, err = _admin_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    raw_tg = data.get('tg_id')
    if isinstance(raw_tg, bool) or not isinstance(raw_tg, (int, str)) or not str(raw_tg).isdigit():
        return jsonify({'ok': False, 'error': 'Некорректный Telegram ID'}), 400
    target = int(raw_tg)
    if _is_admin(target):
        return jsonify({'ok': False, 'error': 'Администратор всегда имеет права организатора'}), 400
    db = _db()
    profile = run_sync(db.prepare('SELECT 1 AS ok FROM profiles WHERE tg_id = ?').bind(target).first())
    if profile is None:
        return jsonify({'ok': False, 'error': 'Пользователь не найден'}), 404
    now_iso = _iso_utc(_now_utc())
    run_sync(
        db.prepare("UPDATE profiles SET role = 'organizer' WHERE tg_id = ? AND role != 'admin'").bind(target).run()
    )
    run_sync(
        db.prepare(
            "INSERT INTO user_roles (tg_id, role, granted_by, granted_at) VALUES (?, 'organizer', ?, ?) "
            "ON CONFLICT(tg_id) DO UPDATE SET role = 'organizer', granted_by = excluded.granted_by, granted_at = excluded.granted_at"
        )
        .bind(target, actor, now_iso)
        .run()
    )
    _audit(actor, 'role.grant', 'user', target)
    _bot_sync_role_commands(target, _roles_for(target))
    return jsonify({'ok': True, 'roles': _roles_for(target)})


@app.delete('/api/admin/organizers/<int:user_id>')
def admin_revoke_organizer(user_id):
    actor, err = _admin_required()
    if err is not None:
        return err
    if _is_admin(user_id):
        return jsonify({'ok': False, 'error': 'Нельзя снять права организатора с администратора'}), 400
    db = _db()
    row = run_sync(
        db.prepare("SELECT 1 AS ok FROM profiles WHERE tg_id = ? AND role = 'organizer'").bind(user_id).first()
    )
    if row is None:
        return jsonify({'ok': False, 'error': 'Организатор не найден'}), 404
    run_sync(db.prepare("UPDATE profiles SET role = 'student' WHERE tg_id = ?").bind(user_id).run())
    run_sync(db.prepare('DELETE FROM user_roles WHERE tg_id = ?').bind(user_id).run())
    _audit(actor, 'role.revoke', 'user', user_id)
    _bot_clear_role_commands(user_id)
    return jsonify({'ok': True, 'roles': _roles_for(user_id)})


@app.get('/api/admin/events')
def admin_events_list():
    actor, err = _admin_required()
    if err is not None:
        return err
    res = run_sync(_db().prepare(EVENT_SELECT + ' ORDER BY e.starts_at DESC').bind(actor).all())
    rows = getattr(res, 'results', res) or []
    events = []
    for row in rows:
        capacity = getattr(row, 'capacity', None)
        ends_at = getattr(row, 'ends_at', None)
        events.append({
            'id': int(getattr(row, 'id', 0)),
            'title': getattr(row, 'title', '') or '',
            'description': getattr(row, 'description', '') or '',
            'location': getattr(row, 'location', '') or '',
            'starts_at': getattr(row, 'starts_at', '') or '',
            'ends_at': ends_at if ends_at else None,
            'capacity': int(capacity) if capacity is not None else None,
            'going_count': int(getattr(row, 'going_count', 0) or 0),
            'i_am_going': bool(int(getattr(row, 'i_am_going', 0) or 0)),
            'kind': getattr(row, 'kind', 'event') or 'event',
            'direction': getattr(row, 'direction', None) or None,
            'status': getattr(row, 'status', 'published') or 'published',
        })
    return jsonify({'ok': True, 'events': events})


@app.get('/api/admin/stats')
def admin_stats():
    actor, err = _admin_required()
    if err is not None:
        return err
    db = _db()
    students = run_sync(db.prepare('SELECT COUNT(*) AS c FROM profiles').bind().first())
    by_day = run_sync(
        db.prepare(
            "SELECT substr(COALESCE(created_at, consent_at), 1, 10) AS day, COUNT(*) AS c FROM profiles "
            "WHERE COALESCE(created_at, consent_at) IS NOT NULL GROUP BY day ORDER BY day DESC LIMIT 30"
        ).all()
    )
    by_faculty = run_sync(
        db.prepare('SELECT faculty, COUNT(*) AS c FROM profiles GROUP BY faculty ORDER BY c DESC').all()
    )
    by_course = run_sync(
        db.prepare('SELECT course, COUNT(*) AS c FROM profiles GROUP BY course ORDER BY course ASC').all()
    )
    attendance_res = run_sync(
        db.prepare(
            "SELECT e.id, e.title, e.starts_at, e.capacity, "
            "(SELECT COUNT(*) FROM event_signups s WHERE s.event_id = e.id) AS going, "
            "(SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id) AS attended "
            "FROM events e ORDER BY e.starts_at DESC LIMIT 50"
        ).all()
    )
    top_res = run_sync(
        db.prepare(
            "SELECT a.tg_id, p.full_name, p.group_name, COUNT(*) AS c FROM attendance a "
            "JOIN profiles p ON p.tg_id = a.tg_id GROUP BY a.tg_id ORDER BY c DESC LIMIT 10"
        ).all()
    )
    def rows_of(res):
        return getattr(res, 'results', res) or []
    return jsonify({
        'ok': True,
        'registered_students': int(getattr(students, 'c', 0) or 0),
        'registrations_by_day': [
            {'day': getattr(x, 'day', ''), 'count': int(getattr(x, 'c', 0) or 0)} for x in rows_of(by_day)
        ],
        'faculties': [
            {'faculty': getattr(x, 'faculty', ''), 'count': int(getattr(x, 'c', 0) or 0)} for x in rows_of(by_faculty)
        ],
        'courses': [
            {'course': getattr(x, 'course', None), 'count': int(getattr(x, 'c', 0) or 0)} for x in rows_of(by_course)
        ],
        'attendance_by_event': [
            {
                'event_id': int(getattr(x, 'id', 0) or 0),
                'title': getattr(x, 'title', ''),
                'starts_at': getattr(x, 'starts_at', ''),
                'going': int(getattr(x, 'going', 0) or 0),
                'attended': int(getattr(x, 'attended', 0) or 0),
            }
            for x in rows_of(attendance_res)
        ],
        'top_active': [
            {
                'tg_id': int(getattr(x, 'tg_id', 0) or 0),
                'full_name': getattr(x, 'full_name', ''),
                'group_name': getattr(x, 'group_name', ''),
                'attended': int(getattr(x, 'c', 0) or 0),
            }
            for x in rows_of(top_res)
        ],
    })


@app.get('/api/admin/audit')
def admin_audit_list():
    actor, err = _admin_required()
    if err is not None:
        return err
    action = (request.args.get('action') or '').strip()[:80]
    db = _db()
    if action:
        res = run_sync(
            db.prepare(
                'SELECT id, actor_tg_id, action, object_type, object_id, created_at FROM admin_audit '
                'WHERE action = ? ORDER BY id DESC LIMIT 200'
            )
            .bind(action)
            .all()
        )
    else:
        res = run_sync(
            db.prepare(
                'SELECT id, actor_tg_id, action, object_type, object_id, created_at FROM admin_audit '
                'ORDER BY id DESC LIMIT 200'
            ).all()
        )
    entries = [
        {
            'id': int(getattr(x, 'id', 0) or 0),
            'actor_tg_id': int(getattr(x, 'actor_tg_id', 0) or 0),
            'action': getattr(x, 'action', ''),
            'object_type': getattr(x, 'object_type', ''),
            'object_id': getattr(x, 'object_id', ''),
            'created_at': getattr(x, 'created_at', ''),
        }
        for x in (getattr(res, 'results', res) or [])
    ]
    actions_res = run_sync(db.prepare('SELECT DISTINCT action FROM admin_audit ORDER BY action ASC').all())
    actions = [getattr(x, 'action', '') for x in (getattr(actions_res, 'results', actions_res) or [])]
    return jsonify({'ok': True, 'entries': entries, 'actions': actions})


@app.get('/api/admin/export/file')
def admin_export_file():
    actor, err = _admin_required()
    if err is not None:
        return err
    scope = (request.args.get('scope') or 'users').strip()
    event_id = request.args.get('event_id', '')
    rows, filename = _build_export(scope, event_id)
    if rows is None:
        return jsonify({'ok': False, 'error': 'Событие не найдено'}), 404
    _audit(actor, 'export.' + scope, 'export', filename)
    from flask import Response
    return Response(_csv_bytes(rows), mimetype='text/csv; charset=utf-8', headers={
        'Content-Disposition': 'attachment; filename="' + filename + '"'
    })


def _build_export(scope, event_id):
    db = _db()
    if scope == 'event':
        try:
            eid = int(event_id)
        except (TypeError, ValueError):
            return None, None
        event = run_sync(db.prepare('SELECT id, title, starts_at FROM events WHERE id = ?').bind(eid).first())
        if event is None:
            return None, None
        res = run_sync(
            db.prepare(
                'SELECT a.tg_id, a.checked_at, a.checked_by, a.method, p.full_name, p.group_name, p.course, p.phone, p.brsm_ticket '
                'FROM attendance a LEFT JOIN profiles p ON p.tg_id = a.tg_id WHERE a.event_id = ? ORDER BY a.checked_at ASC'
            )
            .bind(eid)
            .all()
        )
        rows = [['event_id', 'event_title', 'checked_at', 'checked_by', 'method', 'tg_id', 'full_name', 'group_name', 'course', 'phone', 'brsm_ticket']]
        title = getattr(event, 'title', '')
        for x in (getattr(res, 'results', res) or []):
            rows.append([
                eid, title, getattr(x, 'checked_at', ''), getattr(x, 'checked_by', ''),
                getattr(x, 'method', ''), getattr(x, 'tg_id', ''), getattr(x, 'full_name', ''),
                getattr(x, 'group_name', ''), getattr(x, 'course', ''), getattr(x, 'phone', ''),
                getattr(x, 'brsm_ticket', ''),
            ])
        stamp = _now_utc().strftime('%Y%m%d-%H%M%S')
        return rows, f'event-{eid}-attendance-{stamp}.csv'
    res = run_sync(
        db.prepare(
            'SELECT tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, birth_date, login, consent_at, created_at FROM profiles ORDER BY tg_id ASC'
        ).all()
    )
    rows = [['tg_id', 'full_name', 'course', 'faculty', 'group_name', 'brsm_ticket', 'phone', 'birth_date', 'login', 'roles', 'consent_at', 'created_at']]
    for x in (getattr(res, 'results', res) or []):
        tg_id = int(getattr(x, 'tg_id', 0) or 0)
        rows.append([
            tg_id, getattr(x, 'full_name', ''), getattr(x, 'course', ''), getattr(x, 'faculty', ''),
            getattr(x, 'group_name', ''), getattr(x, 'brsm_ticket', ''), getattr(x, 'phone', ''),
            getattr(x, 'birth_date', ''), getattr(x, 'login', ''), ','.join(_roles_for(tg_id)),
            getattr(x, 'consent_at', ''), getattr(x, 'created_at', ''),
        ])
    stamp = _now_utc().strftime('%Y%m%d-%H%M%S')
    return rows, f'users-{stamp}.csv'


@app.post('/api/admin/export')
def admin_export():
    actor, err = _admin_required()
    if err is not None:
        return err
    data, body_error = _read_json_object()
    if body_error is not None:
        return body_error
    scope = data.get('scope')
    if scope not in ('users', 'event'):
        return jsonify({'ok': False, 'error': 'Некорректный тип экспорта'}), 400
    event_id = data.get('event_id')
    if scope == 'event' and (isinstance(event_id, bool) or not isinstance(event_id, (int, str)) or not str(event_id).isdigit()):
        return jsonify({'ok': False, 'error': 'Некорректное мероприятие'}), 400
    rows, filename = _build_export(scope, event_id)
    if rows is None:
        return jsonify({'ok': False, 'error': 'Событие не найдено'}), 404
    content = _csv_bytes(rows)
    token = str(getattr(_env(), 'BOT_TOKEN', '') or '')
    base_url = str(getattr(_env(), 'BOT_API_BASE', '') or '')
    sent = False
    if token:
        try:
            status, payload = run_sync(_send_telegram_document(token, actor, filename, content, base_url or None))
            sent = status == 200 and isinstance(payload, dict) and bool(payload.get('ok', True))
        except Exception:
            sent = False
    _audit(actor, 'export.' + scope, 'export', filename)
    result = {'ok': True, 'sent': sent, 'filename': filename}
    if not sent:
        result['csv_base64'] = base64.b64encode(content).decode('ascii')
        result['fallback'] = True
    return jsonify(result)



def _format_reminder_time(starts_at):
    parsed = _parse_utc(starts_at)
    if parsed is None:
        return ''
    minsk = parsed.astimezone(timezone(timedelta(hours=3)))
    return minsk.strftime('%d.%m в %H:%M')


async def _async_sleep(seconds):
    import asyncio

    await asyncio.sleep(seconds)


async def _bot_api_async(method_name, payload, token, base_url=None):
    from workers import fetch as workers_fetch

    if not token:
        return 0, {}
    base = (base_url or 'https://api.telegram.org').rstrip('/')
    url = f'{base}/bot{token}/{method_name}'
    try:
        response = await workers_fetch(
            url,
            method='POST',
            headers={'Content-Type': 'application/json'},
            body=json.dumps(payload, ensure_ascii=False),
        )
        status = int(getattr(response, 'status', 0) or 0)
        raw = await response.text()
        if isinstance(raw, bytes):
            raw = raw.decode('utf-8', 'replace')
        parsed = json.loads(raw)
        data = parsed if isinstance(parsed, dict) else {}
    except Exception:
        return 0, {}
    return status, data


def _bot_api_call(method_name, payload, token=None, base_url=None):
    tok = token if token is not None else _bot_token()
    base = base_url if base_url is not None else _bot_base_url()
    result = run_sync(_bot_api_async(method_name, payload, tok, base or None))
    if hasattr(result, 'close') and not isinstance(result, tuple):
        result.close()
        return 0, {}
    return result


async def _send_telegram_message(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
    payload = {'chat_id': chat_id, 'text': bot_messages.truncate_message(str(text or ''))}
    if parse_mode:
        payload['parse_mode'] = parse_mode
    if reply_markup is not None:
        payload['reply_markup'] = reply_markup
    return await _bot_api_async('sendMessage', payload, token, base_url)


async def _send_telegram_photo(token, chat_id, photo, caption, base_url=None, parse_mode=None, reply_markup=None):
    payload = {'chat_id': chat_id, 'photo': photo, 'caption': bot_messages.truncate_message(str(caption or ''))}
    if parse_mode:
        payload['parse_mode'] = parse_mode
    if reply_markup is not None:
        payload['reply_markup'] = reply_markup
    return await _bot_api_async('sendPhoto', payload, token, base_url)


def _retry_after_seconds(payload):
    if not isinstance(payload, dict):
        return 0
    params = payload.get('parameters')
    if not isinstance(params, dict):
        return 0
    try:
        value = int(params.get('retry_after', 0) or 0)
    except (TypeError, ValueError):
        return 0
    return max(0, min(value, 60))


def _bot_token():
    try:
        return str(getattr(_env(), 'BOT_TOKEN', '') or '')
    except Exception:
        return ''


def _bot_base_url():
    try:
        return str(getattr(_env(), 'BOT_API_BASE', '') or '')
    except Exception:
        return ''


def _webhook_secret():
    try:
        return str(getattr(_env(), 'WEBHOOK_SECRET', '') or '')
    except Exception:
        return ''


def _secret_matches(provided, expected):
    if not expected or not provided:
        return False
    return hmac.compare_digest(str(provided).encode('utf-8'), str(expected).encode('utf-8'))


def _bot_profile(tg_id):
    try:
        return run_sync(
            _db()
            .prepare('SELECT tg_id, full_name, group_name, brsm_ticket, can_notify FROM profiles WHERE tg_id = ?')
            .bind(tg_id)
            .first()
        )
    except Exception:
        return None


def _bot_set_can_notify(tg_id, allowed):
    try:
        if allowed:
            run_sync(
                _db()
                .prepare('UPDATE profiles SET can_notify = 1, notify_blocked = 0 WHERE tg_id = ?')
                .bind(tg_id)
                .run()
            )
        else:
            run_sync(
                _db()
                .prepare('UPDATE profiles SET can_notify = 0, notify_blocked = 1 WHERE tg_id = ?')
                .bind(tg_id)
                .run()
            )
    except Exception as exc:
        _log.warning('Bot notification status update failed: %s', type(exc).__name__)


def _bot_state_get(tg_id, key):
    try:
        row = run_sync(
            _db().prepare('SELECT value FROM bot_user_state WHERE tg_id = ? AND key = ?').bind(tg_id, key).first()
        )
        return getattr(row, 'value', None) if row is not None else None
    except Exception:
        return None


def _bot_state_set(tg_id, key, value):
    try:
        run_sync(
            _db()
            .prepare(
                'INSERT INTO bot_user_state (tg_id, key, value, updated_at) VALUES (?, ?, ?, ?) '
                'ON CONFLICT(tg_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
            )
            .bind(tg_id, key, str(value), int(time.time()))
            .run()
        )
    except Exception:
        pass


def _bot_state_delete(tg_id, key):
    try:
        run_sync(_db().prepare('DELETE FROM bot_user_state WHERE tg_id = ? AND key = ?').bind(tg_id, key).run())
    except Exception:
        pass


def _bot_cache_get(key):
    try:
        row = run_sync(_db().prepare('SELECT value FROM bot_cache WHERE key = ?').bind(key).first())
        return getattr(row, 'value', None) if row is not None else None
    except Exception:
        return None


def _bot_cache_set(key, value):
    try:
        run_sync(
            _db()
            .prepare(
                'INSERT INTO bot_cache (key, value, updated_at) VALUES (?, ?, ?) '
                'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
            )
            .bind(key, str(value), _iso_utc(_now_utc()))
            .run()
        )
    except Exception:
        pass


def _bot_command_allowed(tg_id):
    now = int(time.time())
    window = now // 60
    key = 'bot:cmd:' + str(tg_id)
    try:
        row = run_sync(
            _db()
            .prepare(
                'INSERT INTO rate_limits (bucket_key, window_start, count) VALUES (?, ?, 1) '
                'ON CONFLICT(bucket_key, window_start) DO UPDATE SET count = count + 1 RETURNING count'
            )
            .bind(key, window)
            .first()
        )
        count = int(getattr(row, 'count', 1) or 1)
        if count == 1:
            run_sync(_db().prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(window - 1).run())
        return count <= 20
    except Exception:
        _log.warning('Bot rate limit check failed')
        return True


def _bot_unknown_allowed(tg_id):
    now = int(time.time())
    last = _bot_state_get(tg_id, 'unknown_last')
    try:
        last_ts = int(last) if last is not None else 0
    except (TypeError, ValueError):
        last_ts = 0
    if last_ts and now - last_ts < 10:
        return False
    _bot_state_set(tg_id, 'unknown_last', now)
    return True


def _send_message_retry(token, chat_id, text, reply_markup=None, base_url=None):
    status = 0
    payload = {}
    attempt = 0
    while True:
        try:
            status, payload = run_sync(
                _send_telegram_message(
                    token, chat_id, text, base_url or None, parse_mode='HTML', reply_markup=reply_markup
                )
            )
        except Exception as exc:
            _log.warning('Telegram sendMessage failed: %s', type(exc).__name__)
            return 0, {}
        if status == 429 and attempt < 3:
            attempt += 1
            delay = _retry_after_seconds(payload)
            if delay > 0:
                try:
                    run_sync(_async_sleep(delay))
                except Exception:
                    pass
            continue
        break
    if status == 429:
        _log.warning('Telegram sendMessage rate limit exceeded after retries')
    elif status not in (200, 403):
        _log.warning('Telegram sendMessage error: status=%s', status)
    return status, payload


def _bot_send_text(tg_id, text, reply_markup=None):
    token = _bot_token()
    if not token:
        return 0, {}
    status, payload = _send_message_retry(token, tg_id, text, reply_markup, _bot_base_url() or None)
    if status == 403:
        _bot_set_can_notify(tg_id, False)
    return status, payload


def _bot_send_guest_welcome(tg_id):
    caption, markup = bot_messages.welcome_guest_message()
    token = _bot_token()
    if not token:
        return
    base = _bot_base_url() or None
    cached = _bot_cache_get('welcome_photo')
    photo = cached or bot_messages.WELCOME_IMAGE_URL
    status = 0
    payload = {}
    attempt = 0
    while True:
        try:
            status, payload = run_sync(
                _send_telegram_photo(token, tg_id, photo, caption, base, parse_mode='HTML', reply_markup=markup)
            )
        except Exception as exc:
            _log.warning('Telegram sendPhoto failed: %s', type(exc).__name__)
            status = 0
            payload = {}
            break
        if status == 429 and attempt < 3:
            attempt += 1
            delay = _retry_after_seconds(payload)
            if delay > 0:
                try:
                    run_sync(_async_sleep(delay))
                except Exception:
                    pass
            continue
        break
    if status == 200:
        if not cached:
            result = payload.get('result') if isinstance(payload, dict) else None
            photos = result.get('photo') if isinstance(result, dict) else None
            if isinstance(photos, list) and photos:
                last = photos[-1]
                file_id = last.get('file_id') if isinstance(last, dict) else ''
                if isinstance(file_id, str) and file_id:
                    _bot_cache_set('welcome_photo', file_id)
        return
    if status == 403:
        _bot_set_can_notify(tg_id, False)
        return
    if status == 429:
        _log.warning('Telegram sendPhoto rate limit exceeded after retries')
    elif status:
        _log.warning('Telegram sendPhoto error: status=%s', status)
    _bot_send_text(tg_id, caption, markup)


def _bot_event_dict(row):
    return {
        'id': int(getattr(row, 'id', 0) or 0),
        'title': getattr(row, 'title', '') or '',
        'location': getattr(row, 'location', '') or '',
        'starts_at': getattr(row, 'starts_at', '') or '',
    }


def _bot_nearest_event():
    now_iso = _iso_utc(_now_utc())
    try:
        row = run_sync(
            _db()
            .prepare(
                "SELECT id, title, location, starts_at FROM events "
                "WHERE status = 'published' AND starts_at > ? ORDER BY starts_at ASC LIMIT 1"
            )
            .bind(now_iso)
            .first()
        )
        return _bot_event_dict(row) if row is not None else None
    except Exception:
        return None


def _bot_upcoming_events(limit=3):
    now_iso = _iso_utc(_now_utc())
    try:
        res = run_sync(
            _db()
            .prepare(
                "SELECT id, title, location, starts_at FROM events "
                "WHERE status = 'published' AND starts_at > ? ORDER BY starts_at ASC LIMIT ?"
            )
            .bind(now_iso, limit)
            .all()
        )
        rows = getattr(res, 'results', res) or []
        return [_bot_event_dict(row) for row in rows]
    except Exception:
        return []


def _bot_event_by_id(event_id):
    try:
        row = run_sync(
            _db()
            .prepare('SELECT id, title, location, starts_at FROM events WHERE id = ?')
            .bind(event_id)
            .first()
        )
        return _bot_event_dict(row) if row is not None else None
    except Exception:
        return None


def _bot_achievement_summary(tg_id):
    payload = _achievement_payload(tg_id)
    earned = set(payload.get('earned') or [])
    total = len(ACHIEVEMENT_RULES)
    earned_count = sum(1 for code in ACHIEVEMENT_RULES if code in earned)
    upcoming = None
    best_pct = -1.0
    for code, (stat_key, need) in ACHIEVEMENT_RULES.items():
        if code in earned or need <= 0:
            continue
        have = min(max(int(payload.get(stat_key, 0) or 0), 0), need)
        pct = have / need
        if pct > best_pct:
            best_pct = pct
            upcoming = {
                'title': ACHIEVEMENT_TITLES.get(code, code),
                'condition': bot_messages.ACHIEVEMENT_CONDITIONS.get(code, ''),
                'have': have,
                'need': need,
            }
    return earned_count, total, upcoming


def _bot_apply_chat_commands(method_name, payload):
    token = _bot_token()
    if not token:
        return 0, {}
    return _bot_api_call(method_name, payload, token=token, base_url=_bot_base_url() or None)


def _bot_sync_role_commands(tg_id, roles):
    try:
        payload = {'commands': bot_messages.commands_for(roles), 'scope': {'type': 'chat', 'chat_id': tg_id}}
        status, _ = _bot_apply_chat_commands('setMyCommands', payload)
        if status == 200:
            _bot_state_set(tg_id, 'role_commands', ','.join(sorted(roles)))
    except Exception as exc:
        _log.warning('Bot role commands update failed: %s', type(exc).__name__)


def _bot_clear_role_commands(tg_id):
    try:
        _bot_apply_chat_commands('deleteMyCommands', {'scope': {'type': 'chat', 'chat_id': tg_id}})
        _bot_state_delete(tg_id, 'role_commands')
    except Exception as exc:
        _log.warning('Bot role commands clear failed: %s', type(exc).__name__)


def _bot_ensure_role_commands(tg_id, roles):
    if 'organizer' not in roles and 'admin' not in roles:
        return
    key = ','.join(sorted(roles))
    if _bot_state_get(tg_id, 'role_commands') == key:
        return
    _bot_sync_role_commands(tg_id, roles)


def _parse_bot_command(text):
    if not isinstance(text, str):
        return None, ''
    stripped = text.strip()
    if not stripped.startswith('/'):
        return None, ''
    parts = stripped.split(None, 1)
    command = parts[0][1:].split('@', 1)[0].lower()
    if not re.fullmatch(r'[a-z0-9_]{1,32}', command):
        return None, ''
    args = parts[1].strip() if len(parts) > 1 else ''
    return command, args


def _handle_bot_message(update):
    message = update.get('message')
    if not isinstance(message, dict):
        return
    chat = message.get('chat') or {}
    if not isinstance(chat, dict) or chat.get('type') != 'private':
        return
    sender = message.get('from') or {}
    if isinstance(sender, dict) and sender.get('is_bot'):
        return
    tg_id = chat.get('id')
    if not isinstance(tg_id, int) or isinstance(tg_id, bool):
        return
    cmd, args = _parse_bot_command(message.get('text'))
    known = {'start', 'ticket', 'events', 'achievements', 'support', 'help', 'scan', 'admin'}
    if not cmd or cmd not in known:
        if not _bot_unknown_allowed(tg_id):
            return
        roles = _roles_for(tg_id)
        out_text, markup = bot_messages.unknown_message(bot_messages.commands_for(roles))
        _bot_send_text(tg_id, out_text, markup)
        return
    if not _bot_command_allowed(tg_id):
        return
    profile = _bot_profile(tg_id)
    roles = _roles_for(tg_id)
    if cmd == 'start':
        _bot_ensure_role_commands(tg_id, roles)
        if profile is None:
            _bot_send_guest_welcome(tg_id)
            return
        event_id = None
        event = None
        match = re.match(r'^event_(\d+)(?:\s|$)', args or '')
        if match:
            candidate = int(match.group(1))
            if candidate > 0:
                event_id = candidate
                event = _bot_event_by_id(candidate)
        first_name = ''
        if isinstance(sender, dict):
            first_name = str(sender.get('first_name') or '').strip()
        if not first_name:
            first_name = str(getattr(profile, 'full_name', '') or '').split(' ')[0]
        nearest = event if event_id else _bot_nearest_event()
        out_text, markup = bot_messages.welcome_registered_message(first_name or 'друг', nearest, event_id)
        _bot_send_text(tg_id, out_text, markup)
        return
    if cmd in ('ticket', 'events', 'achievements'):
        if profile is None:
            out_text, markup = bot_messages.need_register_message()
            _bot_send_text(tg_id, out_text, markup)
            return
        if cmd == 'ticket':
            out_text, markup = bot_messages.ticket_message()
        elif cmd == 'events':
            out_text, markup = bot_messages.events_message(_bot_upcoming_events(3))
        else:
            earned_count, total, upcoming = _bot_achievement_summary(tg_id)
            out_text, markup = bot_messages.achievements_message(earned_count, total, upcoming)
        _bot_send_text(tg_id, out_text, markup)
        return
    if cmd == 'support':
        out_text, markup = bot_messages.support_message()
        _bot_send_text(tg_id, out_text, markup)
        return
    if cmd == 'help':
        out_text, markup = bot_messages.help_message(bot_messages.commands_for(roles))
        _bot_send_text(tg_id, out_text, markup)
        return
    if cmd == 'scan':
        if not _is_organizer(tg_id):
            out_text, markup = bot_messages.no_access_message('organizer')
        else:
            out_text, markup = bot_messages.scan_message()
        _bot_send_text(tg_id, out_text, markup)
        return
    if cmd == 'admin':
        if not _is_admin(tg_id):
            out_text, markup = bot_messages.no_access_message('admin')
        else:
            out_text, markup = bot_messages.admin_message()
        _bot_send_text(tg_id, out_text, markup)


def _process_bot_update(update):
    if not isinstance(update, dict):
        return
    mcm = update.get('my_chat_member')
    if isinstance(mcm, dict):
        chat = mcm.get('chat') or {}
        if not isinstance(chat, dict) or chat.get('type') != 'private':
            return
        tg_id = chat.get('id')
        if not isinstance(tg_id, int) or isinstance(tg_id, bool):
            return
        member = mcm.get('new_chat_member') or {}
        status = member.get('status') if isinstance(member, dict) else ''
        if status == 'kicked':
            _bot_set_can_notify(tg_id, False)
        elif status == 'member':
            _bot_set_can_notify(tg_id, True)
        return
    _handle_bot_message(update)


def _bot_setup_limited(bucket):
    ip_key = _ip_hash()
    if not ip_key:
        return None
    return _rate_limit_check('bot:' + bucket + ':' + ip_key, 'admin')


@app.post('/bot/webhook')
def bot_webhook():
    expected = _webhook_secret()
    provided = request.headers.get('X-Telegram-Bot-Api-Secret-Token', '')
    if not _secret_matches(provided, expected):
        return jsonify({'ok': False, 'error': 'Доступ запрещён'}), 403
    try:
        length = request.content_length or 0
        if length <= 1024 * 1024:
            update = request.get_json(silent=True, force=True)
            if isinstance(update, dict):
                _process_bot_update(update)
    except Exception as exc:
        _log.warning('Bot webhook processing failed: %s', type(exc).__name__)
    return jsonify({'ok': True}), 200


@app.post('/bot/setup')
def bot_setup():
    if not _secret_matches(request.headers.get('X-Setup-Secret', ''), _webhook_secret()):
        return jsonify({'ok': False, 'error': 'Доступ запрещён'}), 403
    limited = _bot_setup_limited('setup')
    if limited is not None:
        return limited
    token = _bot_token()
    secret = _webhook_secret()
    if not token or not secret:
        return jsonify({'ok': False, 'error': 'Бот не настроен'}), 503
    base = _bot_base_url() or None
    steps = []

    def run_step(method_name, payload):
        status, data = _bot_api_call(method_name, payload, token=token, base_url=base)
        ok = status == 200 and isinstance(data, dict) and data.get('ok') is True
        entry = {'method': method_name, 'ok': ok, 'status': status}
        if ok:
            entry['result'] = data.get('result')
        else:
            error_text = data.get('description') if isinstance(data, dict) else ''
            entry['error'] = str(error_text or '')[:200]
        steps.append(entry)
        return ok

    run_step(
        'setWebhook',
        {
            'url': bot_messages.APP_URL + '/bot/webhook',
            'secret_token': secret,
            'allowed_updates': ['message', 'callback_query', 'my_chat_member'],
            'drop_pending_updates': True,
        },
    )
    run_step('setMyCommands', {'commands': [dict(item) for item in bot_messages.COMMANDS]})
    run_step(
        'setChatMenuButton',
        {
            'menu_button': {
                'type': 'web_app',
                'text': bot_messages.MENU_BUTTON_TEXT,
                'web_app': {'url': bot_messages.APP_URL},
            }
        },
    )
    run_step('setMyName', {'name': bot_messages.BOT_NAME})
    run_step('setMySettings', {'can_join_groups': False})
    all_ok = all(step['ok'] for step in steps)
    return jsonify({'ok': all_ok, 'steps': steps}), (200 if all_ok else 502)


@app.get('/bot/status')
def bot_status():
    if not _secret_matches(request.headers.get('X-Setup-Secret', ''), _webhook_secret()):
        return jsonify({'ok': False, 'error': 'Доступ запрещён'}), 403
    limited = _bot_setup_limited('status')
    if limited is not None:
        return limited
    token = _bot_token()
    if not token:
        return jsonify({'ok': False, 'error': 'Бот не настроен'}), 503
    base = _bot_base_url() or None
    me_status, me_data = _bot_api_call('getMe', {}, token=token, base_url=base)
    info_status, info_data = _bot_api_call('getWebhookInfo', {}, token=token, base_url=base)
    me_ok = me_status == 200 and isinstance(me_data, dict) and me_data.get('ok') is True
    info_ok = info_status == 200 and isinstance(info_data, dict) and info_data.get('ok') is True
    me = me_data.get('result') if me_ok and isinstance(me_data.get('result'), dict) else {}
    info = info_data.get('result') if info_ok and isinstance(info_data.get('result'), dict) else {}
    result = {
        'ok': me_ok and info_ok,
        'name': str(me.get('first_name') or ''),
        'username': str(me.get('username') or ''),
        'webhook': {
            'url': str(info.get('url') or ''),
            'pending_update_count': int(info.get('pending_update_count') or 0),
            'last_error_message': str(info.get('last_error_message') or ''),
            'last_error_date': info.get('last_error_date'),
        },
    }
    return jsonify(result), (200 if me_ok and info_ok else 502)


def _send_event_reminders(env):
    token = str(getattr(env, 'BOT_TOKEN', '') or '')
    if not token:
        return
    db = env.DB
    base_url = str(getattr(env, 'BOT_API_BASE', '') or '')
    now = _now_utc()
    now_iso = _iso_utc(now)
    queue = []
    for kind, hours in (('24h', 24), ('1h', 1)):
        until = _iso_utc(now + timedelta(hours=hours))
        start_from = _iso_utc(now + timedelta(hours=hours - 1)) if kind == '24h' else now_iso
        res = run_sync(
            db.prepare(
                """
                SELECT e.id AS event_id, e.title, e.location, e.starts_at, s.tg_id
                FROM events e
                JOIN event_signups s ON s.event_id = e.id
                JOIN profiles p ON p.tg_id = s.tg_id
                WHERE e.status = 'published'
                  AND e.starts_at > ?
                  AND e.starts_at <= ?
                  AND p.can_notify = 1
                  AND p.notify_blocked = 0
                  AND NOT EXISTS (
                      SELECT 1 FROM event_reminders r
                      WHERE r.event_id = e.id AND r.tg_id = s.tg_id AND r.kind = ?
                  )
                ORDER BY e.starts_at ASC, s.tg_id ASC
                """
            )
            .bind(start_from, until, kind)
            .all()
        )
        rows = getattr(res, 'results', res) or []
        for row in rows:
            event_id = int(getattr(row, 'event_id', 0) or 0)
            recipient = getattr(row, 'tg_id', None)
            event = {
                'id': event_id,
                'title': getattr(row, 'title', '') or '',
                'location': getattr(row, 'location', '') or '',
                'starts_at': getattr(row, 'starts_at', '') or '',
            }
            text, markup = bot_messages.reminder_message(event, kind)
            queue.append((event_id, recipient, kind, text, markup))

    batch_size = 20
    for index, (event_id, recipient, kind, text, markup) in enumerate(queue):
        status, payload = _send_message_retry(token, recipient, text, markup, base_url or None)
        if status == 200:
            run_sync(
                db.prepare(
                    'INSERT OR IGNORE INTO event_reminders (event_id, tg_id, kind, sent_at) VALUES (?, ?, ?, ?)'
                )
                .bind(event_id, recipient, kind, now_iso)
                .run()
            )
        elif status == 403:
            run_sync(
                db.prepare('UPDATE profiles SET can_notify = 0, notify_blocked = 1 WHERE tg_id = ?')
                .bind(recipient)
                .run()
            )
            run_sync(
                db.prepare(
                    'INSERT OR IGNORE INTO event_reminders (event_id, tg_id, kind, sent_at) VALUES (?, ?, ?, ?)'
                )
                .bind(event_id, recipient, kind, now_iso)
                .run()
            )
        if (index + 1) % batch_size == 0 and index + 1 < len(queue):
            try:
                run_sync(_async_sleep(1.0))
            except Exception:
                pass


_DefaultBase = wsgi.entrypoint(app)


class Default(_DefaultBase):
    async def scheduled(self, controller, env=None, ctx=None):
        target_env = getattr(self, 'env', None)
        if target_env is None:
            target_env = env
        _send_event_reminders(target_env)
