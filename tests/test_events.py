import hashlib
import hmac
import json
import sqlite3
import sys
import time
import types
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'src'))

pyodide_mod = types.ModuleType('pyodide')
ffi_mod = types.ModuleType('pyodide.ffi')
ffi_mod.run_sync = lambda value: value
pyodide_mod.ffi = ffi_mod
sys.modules.setdefault('pyodide', pyodide_mod)
sys.modules.setdefault('pyodide.ffi', ffi_mod)

workers_mod = types.ModuleType('workers')
wsgi_mod = types.ModuleType('workers.wsgi')


class _BaseDefault:
    def __init__(self, ctx=None, env=None):
        self.ctx = ctx
        self.env = env


wsgi_mod.entrypoint = lambda app: _BaseDefault
wsgi_mod.fetch = None
workers_mod.wsgi = wsgi_mod
workers_mod.WorkerEntrypoint = _BaseDefault
sys.modules.setdefault('workers', workers_mod)
sys.modules.setdefault('workers.wsgi', wsgi_mod)

import worker

BOT_TOKEN = 'test-token'
ADMIN_ID = 1001
USER_A = 2002
USER_B = 2003


class FakeRow:
    def __init__(self, data):
        self._data = dict(data)

    def __getattr__(self, name):
        if name in self._data:
            return self._data[name]
        raise AttributeError(name)


class FakeAll:
    def __init__(self, rows):
        self.results = rows


class FakeRun:
    def __init__(self, changes, last_row_id):
        self.meta = {'changes': changes, 'last_row_id': last_row_id}


class FakeStatement:
    def __init__(self, db, sql, params=()):
        self.db = db
        self.sql = sql
        self.params = params

    def bind(self, *params):
        return FakeStatement(self.db, self.sql, params)

    def _execute(self):
        return self.db.conn.execute(self.sql, self.params)

    def first(self):
        row = self._execute().fetchone()
        self.db.conn.commit()
        return FakeRow(row) if row is not None else None

    def all(self):
        rows = self._execute().fetchall()
        return FakeAll([FakeRow(row) for row in rows])

    def run(self):
        cursor = self._execute()
        self.db.conn.commit()
        return FakeRun(cursor.rowcount, cursor.lastrowid)


class FakeD1:
    def __init__(self):
        self.conn = sqlite3.connect(':memory:')
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript((ROOT / 'schema.sql').read_text(encoding='utf-8'))

    def prepare(self, sql):
        return FakeStatement(self, sql)


class FakeEnv:
    def __init__(self, db):
        self.DB = db
        self.BOT_TOKEN = BOT_TOKEN
        self.ADMIN_TG_IDS = str(ADMIN_ID)
        self.QR_SECRET = 'test-qr-secret'
        self.IP_HASH_SALT = 'test-ip-salt'


def init_data_for(tg_id, auth_date=None):
    pairs = {
        'auth_date': str(int(time.time()) if auth_date is None else auth_date),
        'user': json.dumps({'id': tg_id}, separators=(',', ':')),
    }
    check = '\n'.join(f'{key}={value}' for key, value in sorted(pairs.items()))
    secret = hmac.new(b'WebAppData', BOT_TOKEN.encode(), hashlib.sha256).digest()
    pairs['hash'] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(pairs)


def future(hours=2):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).replace(microsecond=0)


def iso(dt):
    return dt.strftime('%Y-%m-%dT%H:%M:%SZ')


class EventsApiTest(unittest.TestCase):
    def setUp(self):
        self.db = FakeD1()
        self.env = FakeEnv(self.db)
        worker._env = lambda: self.env
        worker.app.testing = True
        self.client = worker.app.test_client()
        self.headers_a = {'Authorization': 'tma ' + init_data_for(USER_A)}
        self.headers_b = {'Authorization': 'tma ' + init_data_for(USER_B)}
        self.headers_admin = {'Authorization': 'tma ' + init_data_for(ADMIN_ID)}
        self.db.conn.execute(
            "INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, role) "
            "VALUES (?, 'Администратор Тест', 1, 'Инженерный', 'ИИ-11', '900010', '375291234567', 'admin_test', 'hash', 'admin')",
            (ADMIN_ID,),
        )
        self.db.conn.commit()

    def tearDown(self):
        self.db.conn.close()

    def _create(self, **overrides):
        payload = {
            'title': 'Новогодний бал',
            'description': 'Праздничный вечер',
            'location': 'Актовый зал',
            'starts_at': iso(future(2)),
            'ends_at': iso(future(4)),
            'capacity': 10,
        }
        payload.update(overrides)
        return self.client.post('/api/admin/events', json=payload, headers=self.headers_admin)

    def _insert_profile(self, tg_id, full_name, group_name, course, phone):
        self.db.conn.execute(
            """
            INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (tg_id, full_name, course, 'Инженерный', group_name, str(100000 + tg_id)[-6:], phone, f'user{tg_id}', 'hash'),
        )
        self.db.conn.commit()

    def test_auth_required(self):
        for method, path in (
            ('get', '/api/me'),
            ('get', '/api/events'),
            ('get', '/api/events/1'),
            ('post', '/api/events/1/signup'),
            ('delete', '/api/events/1/signup'),
            ('get', '/api/events/1/team-signup'),
            ('post', '/api/events/1/team-signup'),
            ('delete', '/api/events/1/team-signup/123456'),
            ('post', '/api/admin/events'),
            ('patch', '/api/admin/events/1'),
            ('post', '/api/admin/events/1/cancel'),
            ('get', '/api/admin/events/1/signups'),
        ):
            response = getattr(self.client, method)(path, json={})
            self.assertEqual(response.status_code, 401, path)
            self.assertFalse(response.get_json()['ok'])

    def test_me_returns_is_admin(self):
        response = self.client.get('/api/me', headers=self.headers_a)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.get_json()['is_admin'])
        response = self.client.get('/api/me', headers=self.headers_admin)
        self.assertTrue(response.get_json()['is_admin'])

    def test_admin_endpoints_forbidden_for_user(self):
        event_id = self._create().get_json()['event']['id']
        cases = (
            ('post', '/api/admin/events', {'title': 'Событие', 'location': 'Зал', 'starts_at': iso(future(3))}),
            ('patch', f'/api/admin/events/{event_id}', {'title': 'Другое'}),
            ('post', f'/api/admin/events/{event_id}/cancel', None),
            ('get', f'/api/admin/events/{event_id}/signups', None),
        )
        for method, path, payload in cases:
            response = getattr(self.client, method)(path, json=payload, headers=self.headers_a)
            self.assertEqual(response.status_code, 403, path)
            self.assertFalse(response.get_json()['ok'])

    def test_create_event_and_validation(self):
        response = self._create()
        self.assertEqual(response.status_code, 201)
        event = response.get_json()['event']
        self.assertEqual(event['title'], 'Новогодний бал')
        self.assertEqual(event['status'], 'published')
        self.assertEqual(event['going_count'], 0)
        self.assertFalse(event['i_am_going'])

        invalid_cases = (
            {'title': 'Аб'},
            {'title': 'x' * 101},
            {'description': 'x' * 1001},
            {'location': 'A'},
            {'location': 'x' * 121},
            {'starts_at': iso(future(-2))},
            {'starts_at': 'not-a-date'},
            {'ends_at': iso(future(1))},
            {'capacity': 0},
            {'capacity': 5001},
            {'capacity': 'abc'},
        )
        for override in invalid_cases:
            response = self._create(**override)
            self.assertEqual(response.status_code, 400, override)
            self.assertFalse(response.get_json()['ok'])

    def test_signup_idempotent_and_capacity(self):
        event_id = self._create(capacity=1).get_json()['event']['id']
        first = self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_a)
        self.assertEqual(first.status_code, 200)
        self.assertTrue(first.get_json()['event']['i_am_going'])
        self.assertEqual(first.get_json()['event']['going_count'], 1)

        repeat = self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_a)
        self.assertEqual(repeat.status_code, 200)
        self.assertEqual(repeat.get_json()['event']['going_count'], 1)
        self.assertTrue(repeat.get_json()['event']['i_am_going'])

        full = self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_b)
        self.assertEqual(full.status_code, 409)
        self.assertIn('мест', full.get_json()['error'].lower())

    def test_cancel_signup(self):
        event_id = self._create().get_json()['event']['id']
        self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_a)
        response = self.client.delete(f'/api/events/{event_id}/signup', headers=self.headers_a)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.get_json()['event']['i_am_going'])
        self.assertEqual(response.get_json()['event']['going_count'], 0)
        repeat = self.client.delete(f'/api/events/{event_id}/signup', headers=self.headers_a)
        self.assertEqual(repeat.status_code, 200)

    def test_signup_cancelled_and_past_events(self):
        cancelled_id = self._create().get_json()['event']['id']
        self.client.post(f'/api/admin/events/{cancelled_id}/cancel', headers=self.headers_admin)
        response = self.client.post(f'/api/events/{cancelled_id}/signup', headers=self.headers_a)
        self.assertEqual(response.status_code, 409)
        self.assertIn('отменено', response.get_json()['error'].lower())

        past_start = iso(future(-3))
        self.db.conn.execute(
            """
            INSERT INTO events (title, description, location, starts_at, status, created_by)
            VALUES ('Прошедшее', '', 'Зал', ?, 'published', ?)
            """,
            (past_start, ADMIN_ID),
        )
        self.db.conn.commit()
        past_id = self.db.conn.execute('SELECT id FROM events WHERE title = ?', ('Прошедшее',)).fetchone()['id']
        response = self.client.post(f'/api/events/{past_id}/signup', headers=self.headers_a)
        self.assertEqual(response.status_code, 409)

    def test_scope_filters(self):
        upcoming_id = self._create(title='Будущее событие', starts_at=iso(future(5)), ends_at=iso(future(7))).get_json()['event']['id']
        other_id = self._create(title='Другое будущее', starts_at=iso(future(8)), ends_at=iso(future(9))).get_json()['event']['id']
        cancelled_id = self._create(title='Отменённое', starts_at=iso(future(1)), ends_at=iso(future(2))).get_json()['event']['id']
        self.client.post(f'/api/admin/events/{cancelled_id}/cancel', headers=self.headers_admin)
        self.db.conn.execute(
            """
            INSERT INTO events (title, description, location, starts_at, status, created_by)
            VALUES ('Прошедшее', '', 'Зал', ?, 'published', ?)
            """,
            (iso(future(-1)), ADMIN_ID),
        )
        self.db.conn.commit()
        self.client.post(f'/api/events/{upcoming_id}/signup', headers=self.headers_a)

        upcoming = self.client.get('/api/events?scope=upcoming', headers=self.headers_a).get_json()['events']
        self.assertEqual([e['id'] for e in upcoming], [upcoming_id, other_id])
        self.assertTrue(upcoming[0]['i_am_going'])
        self.assertFalse(upcoming[1]['i_am_going'])

        mine = self.client.get('/api/events?scope=mine', headers=self.headers_a).get_json()['events']
        self.assertEqual([e['id'] for e in mine], [upcoming_id])

        past = self.client.get('/api/events?scope=past', headers=self.headers_a).get_json()['events']
        self.assertEqual([e['title'] for e in past], ['Прошедшее'])

        bad = self.client.get('/api/events?scope=unknown', headers=self.headers_a)
        self.assertEqual(bad.status_code, 400)

    def test_admin_patch_cancel_and_signups(self):
        event_id = self._create().get_json()['event']['id']
        self._insert_profile(USER_A, 'Иванов Иван', 'СДП-ИИ-261', 2, '375291234567')
        self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_a)

        patched = self.client.patch(
            f'/api/admin/events/{event_id}',
            json={'title': 'Новое название', 'location': 'Корпус 2', 'capacity': None},
            headers=self.headers_admin,
        )
        self.assertEqual(patched.status_code, 200)
        event = patched.get_json()['event']
        self.assertEqual(event['title'], 'Новое название')
        self.assertEqual(event['location'], 'Корпус 2')
        self.assertIsNone(event['capacity'])

        bad_patch = self.client.patch(
            f'/api/admin/events/{event_id}',
            json={'ends_at': iso(future(1))},
            headers=self.headers_admin,
        )
        self.assertEqual(bad_patch.status_code, 400)

        signups = self.client.get(f'/api/admin/events/{event_id}/signups', headers=self.headers_admin)
        self.assertEqual(signups.status_code, 200)
        rows = signups.get_json()['signups']
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['full_name'], 'Иванов Иван')
        self.assertEqual(rows[0]['group_name'], 'СДП-ИИ-261')
        self.assertEqual(rows[0]['course'], 2)
        self.assertEqual(rows[0]['phone'], '+375 (***) ***-**-67')

        cancelled = self.client.post(f'/api/admin/events/{event_id}/cancel', headers=self.headers_admin)
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.get_json()['event']['status'], 'cancelled')

        single = self.client.get(f'/api/events/{event_id}', headers=self.headers_a)
        self.assertEqual(single.status_code, 200)
        self.assertTrue(single.get_json()['event']['i_am_going'])
        self.assertEqual(single.get_json()['event']['status'], 'cancelled')
        missing = self.client.get('/api/events/99999', headers=self.headers_a)
        self.assertEqual(missing.status_code, 404)

    def test_cron_reminders_24h_and_1h_with_dedup(self):
        sent = []
        original = worker._send_telegram_message
        original_sleep = worker._async_sleep

        def fake_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            sent.append((chat_id, text))
            return 200, {'ok': True}

        def fake_sleep(seconds):
            return None

        worker._send_telegram_message = fake_send
        worker._async_sleep = fake_sleep
        try:
            self._insert_profile(USER_A, 'Иванов Иван', 'СДП-ИИ-261', 2, '375291234567')
            self._insert_profile(USER_B, 'Петров Пётр', 'ФК-21', 1, '375331112233')
            self.db.conn.execute('UPDATE profiles SET can_notify = 1 WHERE tg_id = ?', (USER_A,))
            self.db.conn.commit()
            for title, hours in (('Событие за сутки', 24), ('Событие через час', 1)):
                self.db.conn.execute(
                    """
                    INSERT INTO events (title, description, location, starts_at, status, created_by)
                    VALUES (?, '', 'Зал', ?, 'published', ?)
                    """,
                    (title, iso(future(hours)), ADMIN_ID),
                )
            self.db.conn.commit()
            rows = self.db.conn.execute('SELECT id, title FROM events').fetchall()
            for row in rows:
                self.db.conn.execute(
                    'INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)',
                    (row['id'], USER_A, iso(future(0))),
                )
                self.db.conn.execute(
                    'INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)',
                    (row['id'], USER_B, iso(future(0))),
                )
            self.db.conn.commit()
            worker._send_event_reminders(self.env)
            self.assertEqual(len(sent), 2)
            texts = [text for _, text in sent]
            self.assertTrue(any('Событие за сутки' in t and 'Завтра' in t for t in texts))
            self.assertTrue(any('Событие через час' in t and 'Через 1 час' in t for t in texts))
            self.assertTrue(all('🗓 Мероприятие скоро' in t for t in texts))
            self.assertTrue(all(chat == USER_A for chat, _ in sent))
            worker._send_event_reminders(self.env)
            self.assertEqual(len(sent), 2)
        finally:
            worker._send_telegram_message = original
            worker._async_sleep = original_sleep

    def test_cron_handles_403_429_and_errors(self):
        self._insert_profile(USER_A, 'Иванов Иван', 'СДП-ИИ-261', 2, '375291234567')
        self._insert_profile(USER_B, 'Петров Пётр', 'ФК-21', 1, '375331112233')
        self.db.conn.execute('UPDATE profiles SET can_notify = 1')
        self.db.conn.execute(
            """
            INSERT INTO events (title, description, location, starts_at, status, created_by)
            VALUES ('Событие через час', '', 'Зал', ?, 'published', ?)
            """,
            (iso(future(1)), ADMIN_ID),
        )
        self.db.conn.commit()
        event_id = self.db.conn.execute('SELECT id FROM events').fetchone()['id']
        for tg_id in (USER_A, USER_B):
            self.db.conn.execute(
                'INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)',
                (event_id, tg_id, iso(future(0))),
            )
        self.db.conn.commit()
        original = worker._send_telegram_message
        original_sleep = worker._async_sleep
        calls = []

        def fake_sleep(seconds):
            return None

        def fake_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            calls.append(chat_id)
            if chat_id == USER_A:
                statuses = [429, 200]
                status = statuses[min(len([c for c in calls if c == USER_A]) - 1, 1)]
                if status == 429:
                    return 429, {'ok': False, 'parameters': {'retry_after': 1}}
                return 200, {'ok': True}
            return 403, {'ok': False, 'description': 'Forbidden: bot was blocked by the user'}

        worker._send_telegram_message = fake_send
        worker._async_sleep = fake_sleep
        try:
            worker._send_event_reminders(self.env)
            self.assertEqual(calls.count(USER_A), 2)
            self.assertEqual(calls.count(USER_B), 1)
            blocked = self.db.conn.execute('SELECT can_notify, notify_blocked FROM profiles WHERE tg_id = ?', (USER_B,)).fetchone()
            self.assertEqual(blocked['notify_blocked'], 1)
            self.assertEqual(blocked['can_notify'], 0)
            reminders = self.db.conn.execute('SELECT COUNT(*) AS c FROM event_reminders').fetchone()['c']
            self.assertEqual(reminders, 2)
            worker._send_event_reminders(self.env)
            self.assertEqual(calls.count(USER_B), 1)
        finally:
            worker._send_telegram_message = original
            worker._async_sleep = original_sleep

    def test_event_direction_create_update_and_display(self):
        created = self._create(direction='quiz')
        self.assertEqual(created.status_code, 201)
        event = created.get_json()['event']
        self.assertEqual(event['direction'], 'quiz')
        event_id = event['id']
        detail = self.client.get(f'/api/events/{event_id}', headers=self.headers_a).get_json()['event']
        self.assertEqual(detail['direction'], 'quiz')
        listing = self.client.get('/api/events?scope=upcoming', headers=self.headers_a).get_json()['events']
        listed = next(item for item in listing if item['id'] == event_id)
        self.assertEqual(listed['direction'], 'quiz')
        updated = self.client.patch(f'/api/admin/events/{event_id}', json={'direction': 'sport'}, headers=self.headers_admin)
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()['event']['direction'], 'sport')
        admin_list = self.client.get('/api/admin/events', headers=self.headers_admin).get_json()['events']
        admin_item = next(item for item in admin_list if item['id'] == event_id)
        self.assertEqual(admin_item['direction'], 'sport')
        cleared = self.client.patch(f'/api/admin/events/{event_id}', json={'direction': ''}, headers=self.headers_admin)
        self.assertEqual(cleared.status_code, 200)
        self.assertIsNone(cleared.get_json()['event']['direction'])
        invalid_create = self._create(direction='unknown')
        self.assertEqual(invalid_create.status_code, 400)
        invalid_patch = self.client.patch(f'/api/admin/events/{event_id}', json={'direction': 'важное'}, headers=self.headers_admin)
        self.assertEqual(invalid_patch.status_code, 400)
        invalid_type = self.client.patch(f'/api/admin/events/{event_id}', json={'direction': 123}, headers=self.headers_admin)
        self.assertEqual(invalid_type.status_code, 400)

    def test_cancel_finished_event_forbidden(self):
        finished_id = self._create(title='Завершённое', starts_at=iso(future(2)), ends_at=iso(future(4))).get_json()['event']['id']
        self.db.conn.execute(
            'UPDATE events SET starts_at = ?, ends_at = ? WHERE id = ?',
            (iso(future(-3)), iso(future(-1)), finished_id),
        )
        self.db.conn.commit()
        response = self.client.post(f'/api/admin/events/{finished_id}/cancel', headers=self.headers_admin)
        self.assertEqual(response.status_code, 409)
        self.assertIn('завершённое', response.get_json()['error'].lower())
        status = self.db.conn.execute('SELECT status FROM events WHERE id = ?', (finished_id,)).fetchone()['status']
        self.assertEqual(status, 'published')
        no_end_id = self._create(title='Завершённое без конца', starts_at=iso(future(2)), ends_at=None).get_json()['event']['id']
        self.db.conn.execute('UPDATE events SET starts_at = ? WHERE id = ?', (iso(future(-1)), no_end_id))
        self.db.conn.commit()
        no_end = self.client.post(f'/api/admin/events/{no_end_id}/cancel', headers=self.headers_admin)
        self.assertEqual(no_end.status_code, 409)
        ongoing_id = self._create(title='Идущее', starts_at=iso(future(2)), ends_at=iso(future(4))).get_json()['event']['id']
        self.db.conn.execute(
            'UPDATE events SET starts_at = ?, ends_at = ? WHERE id = ?',
            (iso(future(-1)), iso(future(1)), ongoing_id),
        )
        self.db.conn.commit()
        ongoing = self.client.post(f'/api/admin/events/{ongoing_id}/cancel', headers=self.headers_admin)
        self.assertEqual(ongoing.status_code, 200)
        self.assertEqual(ongoing.get_json()['event']['status'], 'cancelled')

    def test_team_signup_flow(self):
        event_id = self._create(capacity=5).get_json()['event']['id']
        self._insert_profile(USER_B, 'Петров Пётр', 'ФК-21', 1, '375331112233')
        self._insert_profile(2004, 'Сидоров Сидор', 'ИИ-21', 2, '375291112244')
        response = self.client.post(
            f'/api/events/{event_id}/team-signup',
            json={'tickets': ['102003', '102004', '102003']},
            headers=self.headers_a,
        )
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data['ok'])
        self.assertEqual(data['added'], 3)
        self.assertEqual(data['already'], 0)
        self.assertEqual(data['event']['going_count'], 3)
        self.assertTrue(data['event']['i_am_going'])
        for tg_id in (USER_A, USER_B, 2004):
            row = self.db.conn.execute(
                'SELECT 1 FROM event_signups WHERE event_id = ? AND tg_id = ?',
                (event_id, tg_id),
            ).fetchone()
            self.assertIsNotNone(row)
        mine_b = self.client.get('/api/events?scope=mine', headers=self.headers_b).get_json()['events']
        team_event = next(item for item in mine_b if item['id'] == event_id)
        self.assertTrue(team_event['i_am_going'])
        repeat = self.client.post(
            f'/api/events/{event_id}/team-signup',
            json={'tickets': '102003'},
            headers=self.headers_a,
        )
        self.assertEqual(repeat.status_code, 200)
        repeat_data = repeat.get_json()
        self.assertEqual(repeat_data['added'], 0)
        self.assertEqual(repeat_data['already'], 2)
        self.assertEqual(repeat_data['event']['going_count'], 3)
        for payload in (
            {'tickets': []},
            {'tickets': ['12345']},
            {'tickets': ['999999']},
            {'tickets': [102003]},
            {'tickets': '12 34'},
            {'tickets': ['1'] * 21},
        ):
            bad = self.client.post(f'/api/events/{event_id}/team-signup', json=payload, headers=self.headers_a)
            self.assertEqual(bad.status_code, 400, payload)
        missing = self.client.post(
            f'/api/events/{event_id}/team-signup',
            json={'tickets': ['999999']},
            headers=self.headers_a,
        )
        self.assertIn('999999', missing.get_json()['error'])
        small_event = self._create(capacity=1, title='Маленькое событие').get_json()['event']['id']
        full = self.client.post(
            f'/api/events/{small_event}/team-signup',
            json={'tickets': ['102003']},
            headers=self.headers_a,
        )
        self.assertEqual(full.status_code, 409)
        self.assertIn('мест', full.get_json()['error'])
        count = self.db.conn.execute(
            'SELECT COUNT(*) AS c FROM event_signups WHERE event_id = ?',
            (small_event,),
        ).fetchone()['c']
        self.assertEqual(count, 0)
        cancelled_event = self._create(title='Отменённое событие').get_json()['event']['id']
        self.client.post(f'/api/admin/events/{cancelled_event}/cancel', headers=self.headers_admin)
        cancelled = self.client.post(
            f'/api/events/{cancelled_event}/team-signup',
            json={'tickets': ['102003']},
            headers=self.headers_a,
        )
        self.assertEqual(cancelled.status_code, 409)
        past_event = self._create(title='Прошедшее событие').get_json()['event']['id']
        self.db.conn.execute(
            'UPDATE events SET starts_at = ? WHERE id = ?',
            (iso(future(-2)), past_event),
        )
        self.db.conn.commit()
        past = self.client.post(
            f'/api/events/{past_event}/team-signup',
            json={'tickets': ['102003']},
            headers=self.headers_a,
        )
        self.assertEqual(past.status_code, 409)

    def test_team_signup_notifications_and_removal(self):
        calls = []
        original_send = worker._send_telegram_message

        def fake_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            calls.append({'chat_id': chat_id, 'text': text, 'markup': reply_markup})
            return 200, {'ok': True}

        worker._send_telegram_message = fake_send
        try:
            event_id = self._create(capacity=5).get_json()['event']['id']
            self._insert_profile(USER_A, 'Иванов Иван Иванович', 'ИИ-21', 2, '375291112201')
            self._insert_profile(USER_B, 'Петров Пётр Петрович', 'ФК-21', 1, '375331112233')
            self._insert_profile(2004, 'Сидоров Сидор Сидорович', 'ЭУ-21', 2, '375291112244')
            self._insert_profile(2005, 'Молчанов Олег Олегович', 'ФТ-21', 3, '375291112255')
            self.db.conn.execute(
                'UPDATE profiles SET can_notify = 1 WHERE tg_id IN (?, ?, ?)',
                (USER_B, 2004, 2005),
            )
            self.db.conn.commit()

            response = self.client.post(
                f'/api/events/{event_id}/team-signup',
                json={'tickets': ['102003', '102004']},
                headers=self.headers_a,
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json()['added'], 3)
            self.assertEqual(len(calls), 2)
            self.assertEqual({item['chat_id'] for item in calls}, {USER_B, 2004})
            for item in calls:
                self.assertIn('Вас записали на мероприятие', item['text'])
                self.assertIn('Новогодний бал', item['text'])
                self.assertIn('Иванов Иван Иванович', item['text'])
                button = item['markup']['inline_keyboard'][0][0]
                self.assertEqual(button['text'], 'Открыть мероприятие')
                self.assertIn('go=event&id=' + str(event_id), button['web_app']['url'])

            roster = self.client.get(f'/api/events/{event_id}/team-signup', headers=self.headers_a).get_json()
            self.assertEqual({item['brsm_ticket'] for item in roster['participants']}, {'102003', '102004'})
            roster_b = self.client.get(f'/api/events/{event_id}/team-signup', headers=self.headers_b).get_json()
            self.assertEqual(roster_b['participants'], [])

            not_owner = self.client.delete(f'/api/events/{event_id}/team-signup/102004', headers=self.headers_b)
            self.assertEqual(not_owner.status_code, 404)
            remove_self = self.client.delete(
                f'/api/events/{event_id}/team-signup/102002', headers=self.headers_a
            )
            self.assertEqual(remove_self.status_code, 400)

            calls.clear()
            removed = self.client.delete(f'/api/events/{event_id}/team-signup/102003', headers=self.headers_a)
            self.assertEqual(removed.status_code, 200)
            data = removed.get_json()
            self.assertTrue(data['removed'])
            self.assertEqual(data['event']['going_count'], 2)
            self.assertEqual([item['brsm_ticket'] for item in data['participants']], ['102004'])
            self.assertEqual(len(calls), 1)
            self.assertEqual(calls[0]['chat_id'], USER_B)
            self.assertIn('больше не записаны', calls[0]['text'])
            self.assertIn('Иванов Иван Иванович', calls[0]['text'])
            mine_b = self.client.get('/api/events?scope=mine', headers=self.headers_b).get_json()['events']
            self.assertFalse(any(item['id'] == event_id for item in mine_b))
            repeat = self.client.delete(f'/api/events/{event_id}/team-signup/102003', headers=self.headers_a)
            self.assertEqual(repeat.status_code, 404)

            self_signed_event = self._create(title='Самостоятельная запись').get_json()['event']['id']
            self.assertEqual(
                self.client.post(f'/api/events/{self_signed_event}/signup', headers=self.headers_b).status_code,
                200,
            )
            self.assertEqual(
                self.client.post(
                    f'/api/events/{self_signed_event}/team-signup',
                    json={'tickets': ['102003']},
                    headers=self.headers_a,
                ).status_code,
                200,
            )
            self.assertEqual(
                self.client.delete(
                    f'/api/events/{self_signed_event}/team-signup/102003', headers=self.headers_a
                ).status_code,
                404,
            )

            calls.clear()
            muted_event = self._create(title='Без уведомлений').get_json()['event']['id']
            self.db.conn.execute(
                'UPDATE profiles SET can_notify = 0, notify_blocked = 1 WHERE tg_id = ?', (2005,)
            )
            self.db.conn.commit()
            self.assertEqual(
                self.client.post(
                    f'/api/events/{muted_event}/team-signup',
                    json={'tickets': ['102005']},
                    headers=self.headers_a,
                ).status_code,
                200,
            )
            self.assertEqual(calls, [])
            self.assertEqual(
                self.client.delete(f'/api/events/{muted_event}/team-signup/12345', headers=self.headers_a).status_code,
                400,
            )
            self.assertEqual(
                self.client.delete(f'/api/events/{muted_event}/team-signup/999999', headers=self.headers_a).status_code,
                404,
            )
        finally:
            worker._send_telegram_message = original_send

    def test_profile_can_notify_persists(self):
        payload = {
            'full_name': 'Иванов Иван Иванович',
            'course': 2,
            'faculty': 'Инженерный',
            'group_name': 'СДП-ИИ-261',
            'brsm_ticket': '123456',
            'phone': '+375291234567',
            'birth_date': '2004-05-10',
            'login': 'ivanov.i',
            'password': 'password123',
            'consent': True,
            'can_notify': True,
        }
        response = self.client.post('/api/profile', json=payload, headers=self.headers_a)
        self.assertEqual(response.status_code, 200)
        me = self.client.get('/api/me', headers=self.headers_a).get_json()
        self.assertTrue(me['profile_exists'])
        self.assertTrue(me['can_notify'])
        self.assertEqual(me['birth_date'], '2004-05-10')
        payload['can_notify'] = False
        payload.pop('password')
        response = self.client.post('/api/profile', json=payload, headers=self.headers_a)
        self.assertEqual(response.status_code, 200)
        me = self.client.get('/api/me', headers=self.headers_a).get_json()
        self.assertFalse(me['can_notify'])


if __name__ == '__main__':
    unittest.main()
