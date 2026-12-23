import hashlib
import hmac
import json
import sys
import time
import unittest
from pathlib import Path
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_events as base

worker = base.worker


def signed_init_data(tg_id, token=base.BOT_TOKEN, auth_date=None):
    pairs = {
        'auth_date': str(int(time.time()) if auth_date is None else auth_date),
        'user': json.dumps({'id': tg_id}, separators=(',', ':')),
    }
    check = '\n'.join(f'{k}={v}' for k, v in sorted(pairs.items()))
    secret = hmac.new(b'WebAppData', token.encode(), hashlib.sha256).digest()
    pairs['hash'] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(pairs)


class SecurityApiTest(unittest.TestCase):
    def setUp(self):
        self.db = base.FakeD1()
        self.env = base.FakeEnv(self.db)
        worker._env = lambda: self.env
        worker.app.testing = True
        self.client = worker.app.test_client()
        self.headers_a = {'X-Init-Data': signed_init_data(base.USER_A)}
        self.headers_b = {'X-Init-Data': signed_init_data(base.USER_B)}
        self.headers_admin = {'X-Init-Data': signed_init_data(base.ADMIN_ID)}
        self.db.conn.execute(
            "INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, role) "
            "VALUES (?, 'Администратор Тест', 1, 'Инженерный', 'ИИ-11', '999999', '375291234567', 'admin_sec', 'hash', 'admin')",
            (base.ADMIN_ID,),
        )
        self.db.conn.commit()

    def tearDown(self):
        self.db.conn.close()

    def insert_profile(self, tg_id, full_name, ticket, login, phone='375291234567'):
        self.db.conn.execute(
            'INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (tg_id, full_name, 2, 'Инженерный', 'ИИ-21', ticket, phone, login, 'hash', 1, '2026-12-01T10:00:00Z'),
        )
        self.db.conn.commit()

    def create_event(self, **overrides):
        payload = {
            'title': 'Тестовое событие',
            'description': 'Описание',
            'location': 'Зал',
            'starts_at': base.iso(base.future(3)),
            'ends_at': base.iso(base.future(5)),
            'capacity': 10,
        }
        payload.update(overrides)
        return self.client.post('/api/admin/events', json=payload, headers=self.headers_admin)

    def valid_profile(self, **overrides):
        payload = {
            'full_name': 'Иванов Иван Иванович',
            'course': 2,
            'faculty': 'Инженерный',
            'group_name': 'ИИ-21',
            'brsm_ticket': '123456',
            'phone': '+375291234567',
            'birth_date': '2004-05-10',
            'login': 'ivanov.i',
            'password': 'password123',
            'consent': True,
        }
        payload.update(overrides)
        return payload

    def test_auth_variants_and_expired(self):
        self.assertEqual(self.client.get('/api/me').status_code, 401)
        no_auth = self.client.get('/api/me').get_json()
        self.assertEqual(no_auth['code'], 'unauthorized')
        valid_init = signed_init_data(base.USER_A)
        ok = self.client.get('/api/me', headers={'X-Init-Data': valid_init})
        self.assertEqual(ok.status_code, 200)
        forged = valid_init.replace('hash=', 'hash=0')
        self.assertEqual(self.client.get('/api/me', headers={'X-Init-Data': forged}).status_code, 401)
        other_token = signed_init_data(base.USER_A, token='other-token')
        self.assertEqual(self.client.get('/api/me', headers={'X-Init-Data': other_token}).status_code, 401)
        expired = signed_init_data(base.USER_A, auth_date=int(time.time()) - 7 * 3600)
        expired_res = self.client.get('/api/me', headers={'X-Init-Data': expired})
        self.assertEqual(expired_res.status_code, 401)
        body = expired_res.get_json()
        self.assertEqual(body['code'], 'init_data_expired')
        self.assertIn('истекла', body['error'])
        future = signed_init_data(base.USER_A, auth_date=int(time.time()) + 3600)
        self.assertEqual(self.client.get('/api/me', headers={'X-Init-Data': future}).status_code, 401)
        legacy = self.client.get('/api/me', headers={'Authorization': 'tma ' + valid_init})
        self.assertEqual(legacy.status_code, 200)

    def test_security_headers_cors_and_fetch_site(self):
        res = self.client.get('/api/me', headers=self.headers_a)
        self.assertEqual(res.status_code, 200)
        self.assertIn("default-src 'self'", res.headers['Content-Security-Policy'])
        self.assertIn("script-src 'self' https://telegram.org", res.headers['Content-Security-Policy'])
        self.assertIn("style-src 'self'", res.headers['Content-Security-Policy'])
        self.assertNotIn('X-Frame-Options', res.headers)
        self.assertEqual(res.headers['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(res.headers['Referrer-Policy'], 'no-referrer')
        self.assertIn('max-age=31536000', res.headers['Strict-Transport-Security'])
        self.assertIn('camera=()', res.headers['Permissions-Policy'])
        self.assertNotIn('Access-Control-Allow-Origin', res.headers)
        preflight = self.client.options('/api/me', headers={'Origin': 'https://evil.example', 'Access-Control-Request-Method': 'GET'})
        self.assertIn(preflight.status_code, (403, 405))
        self.assertNotIn('Access-Control-Allow-Origin', preflight.headers)
        foreign = self.client.get('/api/me', headers=dict(self.headers_a, Origin='https://evil.example'))
        self.assertEqual(foreign.status_code, 403)
        cross = self.client.get('/api/me', headers=dict(self.headers_a, **{'Sec-Fetch-Site': 'cross-site'}))
        self.assertEqual(cross.status_code, 403)
        same = self.client.get('/api/me', headers=dict(self.headers_a, **{'Sec-Fetch-Site': 'same-origin'}))
        self.assertEqual(same.status_code, 200)
        self.assertNotIn('Set-Cookie', same.headers)

    def test_body_validation_depth_size_type(self):
        self.assertEqual(self.client.post('/api/profile', data='hello', content_type='text/plain', headers=self.headers_a).status_code, 415)
        big = json.dumps({'full_name': 'x' * 12000})
        self.assertEqual(self.client.post('/api/profile', data=big, content_type='application/json', headers=self.headers_a).status_code, 413)
        bad_json = self.client.post('/api/profile', data='{bad', content_type='application/json', headers=self.headers_a)
        self.assertEqual(bad_json.status_code, 400)
        deep = {'a': {'b': {'c': {'d': {'e': {'f': {'g': 1}}}}}}}
        self.assertEqual(self.client.post('/api/profile', json=deep, headers=self.headers_a).status_code, 400)
        for overrides in (
            {'full_name': ['Иванов', 'Иван']},
            {'login': 123},
            {'phone': 375291234567},
            {'consent': 'true'},
            {'can_notify': 'yes'},
            {'course': True},
            {'birth_date': '10.05.2004'},
            {'birth_date': '2004-02-30'},
            {'birth_date': '2999-01-01'},
            {'birth_date': 20040510},
            {'birth_date': '1899-12-31'},
        ):
            res = self.client.post('/api/profile', json=self.valid_profile(**overrides), headers=self.headers_a)
            self.assertEqual(res.status_code, 400, overrides)
        self.insert_profile(base.USER_B, 'Петров Пётр', '654321', 'petrov.p')
        payload = self.valid_profile(tg_id=base.USER_B, is_admin=True, extra='ignored')
        res = self.client.post('/api/profile', json=payload, headers=self.headers_a)
        self.assertEqual(res.status_code, 200)
        me = self.client.get('/api/me', headers=self.headers_a).get_json()
        self.assertEqual(me['login'], 'ivanov.i')
        self.assertFalse(me['is_admin'])
        other = self.client.get('/api/me', headers=self.headers_b).get_json()
        self.assertEqual(other['login'], 'petrov.p')

    def test_sql_injection_stored_as_text(self):
        payload = self.valid_profile(
            full_name="О'Брайен Иван; DROP TABLE profiles; --",
            group_name="x' OR 1=1 --",
        )
        res = self.client.post('/api/profile', json=payload, headers=self.headers_a)
        self.assertEqual(res.status_code, 200)
        saved = self.client.get('/api/profile', headers=self.headers_a).get_json()
        self.assertEqual(saved['full_name'], "О'Брайен Иван; DROP TABLE profiles; --")
        self.assertEqual(saved['group_name'], "x' OR 1=1 --")
        self.assertEqual(saved['birth_date'], '2004-05-10')
        create = self.create_event(
            title="'; DROP TABLE events; --",
            description="<script>alert(1)</script>'; DROP TABLE profiles; --",
            location="' OR 1=1 --",
        )
        self.assertEqual(create.status_code, 201)
        event = create.get_json()['event']
        self.assertEqual(event['title'], "'; DROP TABLE events; --")
        self.assertEqual(event['location'], "' OR 1=1 --")
        second = self.client.get('/api/me', headers=self.headers_a)
        self.assertEqual(second.status_code, 200)
        tables = {row[0] for row in self.db.conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        self.assertTrue({'profiles', 'events', 'event_signups', 'admins', 'admin_audit'} <= tables)

    def test_idor_and_admin_ownership(self):
        self.insert_profile(base.USER_A, 'Иванов Иван', '111111', 'ivanov.i')
        self.insert_profile(base.USER_B, 'Петров Пётр', '222222', 'petrov.p')
        event_id = self.create_event().get_json()['event']['id']
        self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_b)
        self.client.delete(f'/api/events/{event_id}/signup', headers=self.headers_a)
        count_b = self.db.conn.execute('SELECT COUNT(*) AS c FROM event_signups WHERE event_id = ? AND tg_id = ?', (event_id, base.USER_B)).fetchone()['c']
        self.assertEqual(count_b, 1)
        export_a = self.client.get('/api/me/export', headers=self.headers_a).get_json()
        self.assertEqual(export_a['profile']['full_name'], 'Иванов Иван')
        export_a2 = self.client.get('/api/me/export?tg_id=' + str(base.USER_B), headers=self.headers_a).get_json()
        self.assertEqual(export_a2['profile']['full_name'], 'Иванов Иван')
        forbidden = [
            ('post', '/api/admin/events', {'title': 'x', 'location': 'Зал', 'starts_at': base.iso(base.future(2))}),
            ('patch', f'/api/admin/events/{event_id}', {'title': 'Взлом'}),
            ('post', f'/api/admin/events/{event_id}/cancel', None),
            ('get', f'/api/admin/events/{event_id}/signups', None),
        ]
        for method, path, payload in forbidden:
            res = getattr(self.client, method)(path, json=payload, headers=self.headers_a)
            self.assertEqual(res.status_code, 403, path)
        self.db.conn.execute("UPDATE profiles SET role = 'organizer' WHERE tg_id = ?", (base.USER_B,))
        self.db.conn.execute("INSERT INTO user_roles (tg_id, role, granted_by, granted_at) VALUES (?, 'organizer', ?, '2026-12-01T10:00:00Z')", (base.USER_B, base.ADMIN_ID))
        self.db.conn.commit()
        not_owner = self.client.patch(f'/api/admin/events/{event_id}', json={'title': 'Чужая правка'}, headers=self.headers_b)
        self.assertEqual(not_owner.status_code, 404)
        not_owner_signups = self.client.get(f'/api/admin/events/{event_id}/signups', headers=self.headers_b)
        self.assertEqual(not_owner_signups.status_code, 404)
        missing = self.client.patch('/api/admin/events/99999', json={'title': 'Нет'}, headers=self.headers_b)
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(not_owner.get_json(), missing.get_json())
        super_tg = base.USER_B + 1
        self.db.conn.execute(
            "INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, role) "
            "VALUES (?, 'Супер Админ', 1, 'Инженерный', 'ИИ-11', '999998', '375291234567', 'super_admin', 'hash', 'admin')",
            (super_tg,),
        )
        self.db.conn.commit()
        super_headers = {'X-Init-Data': signed_init_data(super_tg)}
        super_patch = self.client.patch(f'/api/admin/events/{event_id}', json={'title': 'Правка админа'}, headers=super_headers)
        self.assertEqual(super_patch.status_code, 200)
        signups = self.client.get(f'/api/admin/events/{event_id}/signups', headers=self.headers_admin)
        self.assertEqual(signups.status_code, 200)
        self.assertEqual(signups.get_json()['signups'][0]['full_name'], 'Петров Пётр')
        audit = self.db.conn.execute('SELECT action FROM admin_audit ORDER BY id').fetchall()
        actions = [row['action'] for row in audit]
        self.assertIn('event.create', actions)
        self.assertIn('event.update', actions)
        self.assertIn('event.signups_view', actions)

    def test_export_consent_delete_account(self):
        self.insert_profile(base.USER_A, 'Иванов Иван', '111111', 'ivanov.i')
        self.insert_profile(base.USER_B, 'Петров Пётр', '222222', 'petrov.p')
        event_id = self.create_event().get_json()['event']['id']
        self.client.post(f'/api/events/{event_id}/signup', headers=self.headers_a)
        self.db.conn.execute('INSERT INTO activity_stats (tg_id, attended, featured) VALUES (?, 4, NULL)', (base.USER_A,))
        self.db.conn.commit()
        export = self.client.get('/api/me/export', headers=self.headers_a).get_json()
        self.assertEqual(export['profile']['full_name'], 'Иванов Иван')
        self.assertNotIn('password_hash', export['profile'])
        self.assertNotIn('token_hash', json.dumps(export))
        self.assertEqual(len(export['signups']), 1)
        self.assertEqual(export['achievements']['attended'], 4)
        deleted = self.client.delete('/api/me', headers=self.headers_a)
        self.assertEqual(deleted.status_code, 200)
        self.assertIsNone(self.db.conn.execute('SELECT 1 FROM profiles WHERE tg_id = ?', (base.USER_A,)).fetchone())
        self.assertEqual(self.db.conn.execute('SELECT COUNT(*) AS c FROM event_signups WHERE tg_id = ?', (base.USER_A,)).fetchone()['c'], 0)
        self.assertIsNone(self.db.conn.execute('SELECT 1 FROM activity_stats WHERE tg_id = ?', (base.USER_A,)).fetchone())
        self.assertIsNotNone(self.db.conn.execute('SELECT 1 FROM profiles WHERE tg_id = ?', (base.USER_B,)).fetchone())
        anon = self.db.conn.execute("SELECT value FROM anonymous_stats WHERE metric = 'deleted_accounts'").fetchone()
        self.assertEqual(anon['value'], 1)
        fresh_headers = {'X-Init-Data': signed_init_data(777001)}
        res = self.client.post('/api/profile', json=self.valid_profile(brsm_ticket='444444', login='fresh.user'), headers=fresh_headers)
        self.assertEqual(res.status_code, 200)
        profile = self.client.get('/api/profile', headers=fresh_headers).get_json()
        self.assertTrue(profile['consent_at'])

    def test_rate_limit_returns_429_and_retry_after(self):
        for _ in range(120):
            res = self.client.get('/api/me', headers=self.headers_a)
            self.assertEqual(res.status_code, 200)
        limited = self.client.get('/api/me', headers=self.headers_a)
        self.assertEqual(limited.status_code, 429)
        retry = limited.headers.get('Retry-After')
        self.assertIsNotNone(retry)
        self.assertGreater(int(retry), 0)
        self.assertFalse(limited.get_json()['ok'])

    def test_errors_do_not_leak_internals(self):
        res = self.client.get('/api/unknown', headers=self.headers_a)
        body = res.get_json()
        self.assertEqual(res.status_code, 404)
        text = json.dumps(body, ensure_ascii=False)
        for needle in ('Traceback', 'sqlite', 'SELECT', 'profiles', 'Flask', 'D1'):
            self.assertNotIn(needle, text)
        wrong = self.client.post('/api/login', data='{"login": 1}', content_type='application/json')
        self.assertEqual(wrong.status_code, 400)
        self.assertNotIn('Traceback', wrong.get_data(as_text=True))


if __name__ == '__main__':
    unittest.main()
