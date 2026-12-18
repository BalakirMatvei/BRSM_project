import hashlib
import hmac
import json
import logging
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl, urlparse

from flask import Flask, g, jsonify, request
from pyodide.ffi import run_sync
from werkzeug.exceptions import HTTPException
from workers import wsgi

app = Flask(__name__)
_log = logging.getLogger('brsm')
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
}
MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 15 * 60
MAX_BODY_BYTES = 10 * 1024
MAX_JSON_DEPTH = 6
MAX_DAILY_SIGNUPS = 20
RATE_LIMITS = {'read': 120, 'write': 20, 'admin': 30}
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
        limited = _rate_limit_check('ip:' + ip_key, kind)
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
    if len(achievement_id) > 32:
        return jsonify({'ok': False, 'error': 'Неизвестное достижение'}), 400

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

    for key in ('full_name', 'faculty', 'group_name', 'brsm_ticket', 'phone', 'login'):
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
    }
    login = data.get('login').strip().lower()
    password = data.get('password') or ''
    current_password = data.get('current_password') or ''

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
        _db().prepare('SELECT password_hash, can_notify, consent_at FROM profiles WHERE tg_id = ?').bind(tg_id).first()
    )
    existing_hash = getattr(existing, 'password_hash', None) if existing is not None else None
    existing_consent_at = getattr(existing, 'consent_at', None) if existing is not None else None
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
    consent_at = existing_consent_at or _iso_utc(_now_utc())
    params = [tg_id] + [
        course if f == 'course' else values[f]
        for f in FIELDS
    ] + [login, password_hash, can_notify, consent_at]
    try:
        run_sync(
            _db()
            .prepare(
                """
                INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(tg_id) DO UPDATE SET
                    full_name = excluded.full_name,
                    course = excluded.course,
                    faculty = excluded.faculty,
                    group_name = excluded.group_name,
                    brsm_ticket = excluded.brsm_ticket,
                    phone = excluded.phone,
                    login = excluded.login,
                    password_hash = excluded.password_hash,
                    can_notify = excluded.can_notify,
                    consent_at = excluded.consent_at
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
SELECT e.id, e.title, e.description, e.location, e.starts_at, e.ends_at, e.capacity, e.status,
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


def _is_admin(tg_id):
    row = run_sync(_db().prepare('SELECT 1 AS ok FROM admins WHERE tg_id = ?').bind(tg_id).first())
    return row is not None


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
        'status': getattr(row, 'status', 'published') or 'published',
    }


def _auth_required():
    tg_id, auth_error = _current_auth()
    if tg_id is None:
        return None, _auth_error_response(auth_error)
    limited = _rate_limit_check('tg:' + str(tg_id), getattr(g, 'rate_bucket', 'read'))
    if limited is not None:
        return None, limited
    return tg_id, None


def _admin_role(tg_id):
    row = run_sync(_db().prepare('SELECT role FROM admins WHERE tg_id = ?').bind(tg_id).first())
    if row is None:
        return None
    return str(getattr(row, 'role', 'organizer') or 'organizer')


def _admin_required():
    tg_id, err = _auth_required()
    if err is not None:
        return None, err
    if _admin_role(tg_id) is None:
        return None, (jsonify({'ok': False, 'error': 'Недостаточно прав'}), 403)
    return tg_id, None


def _can_manage_event(tg_id, event_id):
    role = _admin_role(tg_id)
    if role is None:
        return False
    if role in ('admin', 'superadmin'):
        return True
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
    result = {'is_admin': _is_admin(tg_id), 'profile_exists': False, 'can_notify': False}
    row = run_sync(
        _db()
        .prepare(
            'SELECT full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at '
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
        'admin_role': _admin_role(tg_id),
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
    return jsonify({'ok': True})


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


@app.post('/api/admin/events')
def admin_create_event():
    tg_id, err = _admin_required()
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
            INSERT INTO events (title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?)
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
    tg_id, err = _admin_required()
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
    fields = [key for key in ('title', 'description', 'location', 'starts_at', 'ends_at', 'capacity') if key in payload]
    if fields:
        assignments = ', '.join(f'{key} = ?' for key in fields)
        params = [payload[key] for key in fields] + [event_id]
        run_sync(_db().prepare(f'UPDATE events SET {assignments} WHERE id = ?').bind(*params).run())
    _audit(tg_id, 'event.update', 'event', event_id)
    return jsonify({'ok': True, 'event': _fetch_event(event_id, tg_id)})


@app.post('/api/admin/events/<int:event_id>/cancel')
def admin_cancel_event(event_id):
    tg_id, err = _admin_required()
    if err is not None:
        return err
    existing = _fetch_event(event_id, tg_id)
    if existing is None or not _can_manage_event(tg_id, event_id):
        return jsonify({'ok': False, 'error': 'Мероприятие не найдено'}), 404
    run_sync(_db().prepare("UPDATE events SET status = 'cancelled' WHERE id = ?").bind(event_id).run())
    _audit(tg_id, 'event.cancel', 'event', event_id)
    return jsonify({'ok': True, 'event': _fetch_event(event_id, tg_id)})


@app.get('/api/admin/events/<int:event_id>/signups')
def admin_event_signups(event_id):
    tg_id, err = _admin_required()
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
            'phone': getattr(row, 'phone', None),
        })
    return jsonify({'ok': True, 'event_id': event_id, 'signups': signups})


def _format_reminder_time(starts_at):
    parsed = _parse_utc(starts_at)
    if parsed is None:
        return ''
    minsk = parsed.astimezone(timezone(timedelta(hours=3)))
    return minsk.strftime('%d.%m в %H:%M')


async def _async_sleep(seconds):
    import asyncio

    await asyncio.sleep(seconds)


async def _send_telegram_message(token, chat_id, text, base_url=None):
    from workers import fetch as workers_fetch

    base = (base_url or 'https://api.telegram.org').rstrip('/')
    url = f'{base}/bot{token}/sendMessage'
    response = await workers_fetch(
        url,
        method='POST',
        headers={'Content-Type': 'application/json'},
        body=json.dumps({'chat_id': chat_id, 'text': text}, ensure_ascii=False),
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


def _send_event_reminders(env):
    token = str(getattr(env, 'BOT_TOKEN', '') or '')
    if not token:
        return
    db = env.DB
    base_url = str(getattr(env, 'BOT_API_BASE', '') or '')
    now = _now_utc()
    now_iso = _iso_utc(now)
    queue = []
    for kind, hours, label in (('24h', 24, 'через 24 часа'), ('1h', 1, 'через 1 час')):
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
            event_id = getattr(row, 'event_id', None)
            recipient = getattr(row, 'tg_id', None)
            title = getattr(row, 'title', '') or ''
            location = getattr(row, 'location', '') or ''
            when_text = _format_reminder_time(getattr(row, 'starts_at', ''))
            text = f'Напоминаем: мероприятие «{title}» начнётся {when_text} ({label}). Место: {location}.'
            queue.append((event_id, recipient, kind, text))

    batch_size = 20
    for index, (event_id, recipient, kind, text) in enumerate(queue):
        status = 0
        payload = {}
        attempt = 0
        while True:
            try:
                status, payload = run_sync(
                    _send_telegram_message(token, recipient, text, base_url or None)
                )
            except Exception as exc:
                _log.warning('Telegram sendMessage failed for %s: %s', recipient, exc)
                status = 0
                payload = {}
                break
            if status == 429:
                delay = _retry_after_seconds(payload)
                if attempt < 3:
                    attempt += 1
                    if delay > 0:
                        try:
                            run_sync(_async_sleep(delay))
                        except Exception:
                            pass
                    continue
                _log.warning('Telegram rate limit exceeded for %s after retries', recipient)
                break
            break

        if status == 200:
            run_sync(
                db.prepare(
                    'INSERT OR IGNORE INTO event_reminders (event_id, tg_id, kind, sent_at) VALUES (?, ?, ?, ?)'
                )
                .bind(event_id, recipient, kind, now_iso)
                .run()
            )
        elif status == 403:
            _log.warning('Telegram blocked by user %s, marking unavailable', recipient)
            run_sync(
                db.prepare('UPDATE profiles SET notify_blocked = 1 WHERE tg_id = ?').bind(recipient).run()
            )
            run_sync(
                db.prepare(
                    'INSERT OR IGNORE INTO event_reminders (event_id, tg_id, kind, sent_at) VALUES (?, ?, ?, ?)'
                )
                .bind(event_id, recipient, kind, now_iso)
                .run()
            )
        else:
            description = payload.get('description') if isinstance(payload, dict) else ''
            _log.warning(
                'Telegram sendMessage error for %s: status=%s %s',
                recipient,
                status,
                description or '',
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
