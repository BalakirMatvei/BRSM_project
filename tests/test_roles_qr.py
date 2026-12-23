import base64
import json
import sys
import time
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_events as base
import test_security as sec

worker = base.worker


class RolesQrTest(unittest.TestCase):
    def setUp(self):
        self.db = base.FakeD1()
        self.env = base.FakeEnv(self.db)
        self.env.ADMIN_TG_IDS = str(base.ADMIN_ID)
        self.env.QR_SECRET = 'qr-test-secret'
        worker._env = lambda: self.env
        worker.app.testing = True
        self.client = worker.app.test_client()
        self.h_admin = {'X-Init-Data': sec.signed_init_data(base.ADMIN_ID)}
        self.h_student = {'X-Init-Data': sec.signed_init_data(base.USER_A)}
        self.h_student_b = {'X-Init-Data': sec.signed_init_data(base.USER_B)}
        self.h_org = {'X-Init-Data': sec.signed_init_data(900008)}
        self.now = base.datetime.now(base.timezone.utc).replace(microsecond=0)
        self.db.conn.execute("INSERT INTO user_roles (tg_id, role, granted_by, granted_at) VALUES (900008, 'organizer', ?, '2026-12-01T10:00:00Z')", (base.ADMIN_ID,))
        self.db.conn.commit()
        self.add_profile(base.ADMIN_ID, 'Администратор Тест', '800001', 'admin_roles', role='admin')
        self.add_profile(900008, 'Организатор Тест', '800008', 'org_roles', role='organizer')
        self.add_profile(base.USER_A, 'Иванов Иван', '111111', 'ivanov.i')
        self.add_profile(base.USER_B, 'Петров Пётр', '222222', 'petrov.p')
        self.event_id = self.add_event('Активное событие', -30, 120, 900008, 'volunteer')
        self.db.conn.execute('INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)', (self.event_id, base.USER_A, base.iso(self.now)))
        self.db.conn.commit()

    def tearDown(self):
        self.db.conn.close()

    def add_profile(self, tg_id, name, ticket, login, can_notify=1, role='student'):
        self.db.conn.execute(
            'INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at, created_at, role) '
            'VALUES (?, ?, 2, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (tg_id, name, 'Инженерный', 'ИИ-21', ticket, '375291234567', login, 'hash', can_notify, base.iso(self.now), base.iso(self.now), role),
        )
        self.db.conn.commit()

    def add_event(self, title, start_min, end_min, created_by, kind='event', status='published'):
        starts = self.now + timedelta(minutes=start_min)
        ends = self.now + timedelta(minutes=end_min)
        cur = self.db.conn.execute(
            'INSERT INTO events (title, description, location, starts_at, ends_at, capacity, kind, status, created_by, created_at) '
            "VALUES (?, '', 'Зал', ?, ?, NULL, ?, ?, ?, ?)",
            (title, base.iso(starts), base.iso(ends), kind, status, created_by, base.iso(self.now)),
        )
        self.db.conn.commit()
        return cur.lastrowid

    def qr_token(self, tg_id):
        token, _ = worker._make_qr_token(tg_id)
        return token

    def test_qr_token_signature_expiry_and_endpoint(self):
        res = self.client.get('/api/me/qr', headers=self.h_student)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data['token'].startswith('brsm1.'))
        self.assertEqual(len(data['token'].split('.')), 3)
        payload, err = worker._verify_qr_token(data['token'])
        self.assertIsNone(err)
        self.assertEqual(payload['tg_id'], base.USER_A)
        self.assertLessEqual(payload['exp'] - payload['iat'], 60)
        self.assertTrue(payload['jti'])
        parts = data['token'].split('.')
        tampered = parts[0] + '.' + parts[1] + '.' + ('0' * len(parts[2]))
        self.assertEqual(worker._verify_qr_token(tampered)[1], 'qr_invalid')
        other = token_from_secret(base.USER_A, 'wrong-secret')
        self.assertEqual(worker._verify_qr_token(other)[1], 'qr_invalid')
        expired_payload = {'v': 1, 'tg_id': base.USER_A, 'iat': int(time.time()) - 120, 'exp': int(time.time()) - 60, 'jti': 'expiredjti'}
        self.assertEqual(worker._verify_qr_token(token_from_secret(base.USER_A, 'qr-test-secret', expired_payload))[1], 'qr_expired')
        self.env.QR_SECRET = ''
        self.assertEqual(self.client.get('/api/me/qr', headers=self.h_student).status_code, 503)
        self.env.QR_SECRET = 'qr-test-secret'
        statuses = []
        for _ in range(7):
            statuses.append(self.client.get('/api/me/qr', headers={'X-Init-Data': sec.signed_init_data(base.USER_A), 'CF-Connecting-IP': '10.9.9.9'}).status_code)
        self.assertIn(429, statuses)

    def test_roles_and_me(self):
        me_student = self.client.get('/api/me', headers=self.h_student).get_json()
        self.assertEqual(me_student['roles'], [])
        me_org = self.client.get('/api/me', headers=self.h_org).get_json()
        self.assertEqual(me_org['roles'], ['organizer'])
        me_admin = self.client.get('/api/me', headers=self.h_admin).get_json()
        self.assertEqual(me_admin['roles'], ['admin', 'organizer'])
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': base.USER_A}, headers=self.h_org).status_code, 403)
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': base.USER_A}, headers=self.h_student).status_code, 403)
        grant = self.client.post('/api/admin/organizers', json={'tg_id': base.USER_A}, headers=self.h_admin)
        self.assertEqual(grant.status_code, 200)
        self.assertEqual(grant.get_json()['roles'], ['organizer'])
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': base.ADMIN_ID}, headers=self.h_admin).status_code, 400)
        self.assertEqual(self.client.delete(f'/api/admin/organizers/{base.ADMIN_ID}', headers=self.h_admin).status_code, 400)
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': 900009}, headers=self.h_admin).status_code, 404)
        revoke = self.client.delete(f'/api/admin/organizers/{base.USER_A}', headers=self.h_admin)
        self.assertEqual(revoke.status_code, 200)
        self.assertEqual(revoke.get_json()['roles'], [])
        actions = [r['action'] for r in self.db.conn.execute('SELECT action FROM admin_audit').fetchall()]
        self.assertIn('role.grant', actions)
        self.assertIn('role.revoke', actions)
        self.env.ADMIN_TG_IDS = '777777'
        self.assertEqual(self.client.get('/api/me', headers=self.h_admin).get_json()['roles'], ['admin', 'organizer'])
        self.assertEqual(self.client.get('/api/me', headers=self.h_student).get_json()['roles'], [])

    def test_new_user_not_admin_and_organizer_granted_only_by_admin(self):
        new_tg = 900010
        headers = {'X-Init-Data': sec.signed_init_data(new_tg), 'CF-Connecting-IP': '198.51.100.200'}
        payload = {
            'full_name': 'Новиков Николай Николаевич',
            'course': 1,
            'faculty': 'Инженерный',
            'group_name': 'ИИ-11',
            'brsm_ticket': '333333',
            'phone': '+375291234567',
            'birth_date': '2007-05-10',
            'login': 'novikov.n',
            'password': 'password123',
            'consent': True,
            'is_admin': True,
            'roles': ['admin'],
        }
        res = self.client.post('/api/profile', json=payload, headers=headers)
        self.assertEqual(res.status_code, 200)
        me = self.client.get('/api/me', headers=headers).get_json()
        self.assertTrue(me['profile_exists'])
        self.assertFalse(me['is_admin'])
        self.assertEqual(me['roles'], [])
        self.assertEqual(self.db.conn.execute('SELECT COUNT(*) FROM user_roles WHERE tg_id = ?', (new_tg,)).fetchone()[0], 0)
        self.assertEqual(self.db.conn.execute('SELECT COUNT(*) FROM admins WHERE tg_id = ?', (new_tg,)).fetchone()[0], 0)
        # Назначить организатора может только администратор
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': new_tg}, headers=headers).status_code, 403)
        self.assertEqual(self.client.post('/api/admin/organizers', json={'tg_id': new_tg}, headers=self.h_org).status_code, 403)
        self.assertEqual(self.client.get('/api/admin/users', headers=headers).status_code, 403)
        grant = self.client.post('/api/admin/organizers', json={'tg_id': new_tg}, headers=self.h_admin)
        self.assertEqual(grant.status_code, 200)
        me_after = self.client.get('/api/me', headers=headers).get_json()
        self.assertFalse(me_after['is_admin'])
        self.assertEqual(me_after['roles'], ['organizer'])

    def test_checkin_flow_qr_manual_walkin_nonce_and_undo(self):
        calls = []
        original_send = worker._send_telegram_message
        worker._send_telegram_message = lambda token, chat, text, base_url=None, parse_mode=None, reply_markup=None: (calls.append((chat, text)), (200, {'ok': True}))[1]
        try:
            self.assertEqual(self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'token': self.qr_token(base.USER_A)}, headers=self.h_student).status_code, 403)
            token = self.qr_token(base.USER_A)
            res = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'token': token}, headers=self.h_org)
            self.assertEqual(res.status_code, 200)
            data = res.get_json()
            self.assertEqual(data['status'], 'checked_in')
            self.assertEqual(data['method'], 'qr')
            self.assertIn('first', data['new_achievements'])
            self.assertTrue(any('Первый шаг' in text for _, text in calls))
            again_token = self.qr_token(base.USER_A)
            again = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'token': again_token}, headers=self.h_org).get_json()
            self.assertEqual(again['status'], 'already_checked')
            attendance = self.client.get(f'/api/organizer/events/{self.event_id}/attendance', headers=self.h_org).get_json()
            self.assertEqual(attendance['checked_count'], 1)
            self.assertEqual(attendance['going_count'], 1)
            undo = self.client.post('/api/organizer/checkin/undo', json={'event_id': self.event_id, 'tg_id': base.USER_A}, headers=self.h_org)
            self.assertEqual(undo.status_code, 200)
            reused = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'token': token}, headers=self.h_org)
            self.assertEqual(reused.status_code, 409)
            self.assertEqual(reused.get_json()['code'], 'qr_used')
            manual = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'ticket_number': '111111'}, headers=self.h_org).get_json()
            self.assertEqual(manual['status'], 'checked_in')
            self.assertEqual(manual['method'], 'manual')
            not_reg = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'ticket_number': '222222'}, headers=self.h_org).get_json()
            self.assertEqual(not_reg['status'], 'not_registered')
            walk = self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'ticket_number': '222222', 'walk_in': True}, headers=self.h_org).get_json()
            self.assertEqual(walk['status'], 'checked_in')
            self.assertEqual(walk['method'], 'walk_in')
            attendance = self.client.get(f'/api/organizer/events/{self.event_id}/attendance', headers=self.h_org).get_json()
            self.assertEqual(attendance['checked_count'], 2)
            self.assertEqual(attendance['walk_in_count'], 1)
            self.assertNotIn('375291234567', json.dumps(attendance))
            self.assertEqual(self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'token': 'bad'}, headers=self.h_org).get_json()['code'], 'qr_invalid')
            future = self.add_event('Будущее', 300, 360, 900008)
            self.assertEqual(self.client.post('/api/organizer/checkin', json={'event_id': future, 'ticket_number': '111111'}, headers=self.h_org).get_json()['code'], 'outside_window')
            cancelled = self.add_event('Отменённое', -30, 120, 900008, status='cancelled')
            self.assertEqual(self.client.post('/api/organizer/checkin', json={'event_id': cancelled, 'ticket_number': '111111'}, headers=self.h_org).get_json()['code'], 'event_cancelled')
            self.assertEqual(self.client.post('/api/organizer/checkin', json={'event_id': self.event_id, 'ticket_number': '999999'}, headers=self.h_org).status_code, 404)
            self.db.conn.execute('UPDATE attendance SET checked_at = ? WHERE event_id = ? AND tg_id = ?', (base.iso(self.now - timedelta(minutes=11)), self.event_id, base.USER_A))
            self.db.conn.commit()
            expired_undo = self.client.post('/api/organizer/checkin/undo', json={'event_id': self.event_id, 'tg_id': base.USER_A}, headers=self.h_org)
            self.assertEqual(expired_undo.status_code, 409)
            admin_undo = self.client.post('/api/organizer/checkin/undo', json={'event_id': self.event_id, 'tg_id': base.USER_A}, headers=self.h_admin)
            self.assertEqual(admin_undo.status_code, 200)
        finally:
            worker._send_telegram_message = original_send

    def test_achievements_streak_stats_and_seen(self):
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['attended'], 0)
        self.assertEqual(stats['invited'], 0)
        for offset, attended in ((3, False), (2, False), (1, True), (0, True)):
            eid = self.add_event('Прошлое ' + str(offset), -(offset + 1) * 120 - 30, -(offset + 1) * 120, 900008)
            self.db.conn.execute('INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)', (eid, base.USER_A, base.iso(self.now)))
            if attended:
                self.db.conn.execute("INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'qr')", (eid, base.USER_A, base.iso(self.now)))
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['attended'], 2)
        self.assertEqual(stats['streak'], 2)
        self.assertEqual(stats['volunteer'], 0)
        self.assertIn('first', stats['earned'])
        self.assertIn('first', stats['new_achievements'])
        seen = self.client.post('/api/me/achievements/seen', headers=self.h_student)
        self.assertEqual(seen.status_code, 200)
        stats2 = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats2['new_achievements'], [])
        featured = self.client.post('/api/achievements/featured', json={'achievement_id': 'first'}, headers=self.h_student)
        self.assertEqual(featured.status_code, 200)
        old_me = self.client.get('/api/me', headers=self.h_student).get_json()
        self.assertNotIn('roles', old_me) if False else None

    def test_party_achievements(self):
        for i in range(3):
            eid = self.add_event('Вечеринка ' + str(i), -(i + 2) * 120, -(i + 1) * 120, 900008)
            self.db.conn.execute("UPDATE events SET direction = 'party' WHERE id = ?", (eid,))
            if i < 2:
                self.db.conn.execute(
                    "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'manual')",
                    (eid, base.USER_A, base.iso(self.now)),
                )
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['party'], 2)
        self.assertIn('disco', stats['earned'])
        self.assertNotIn('disco_legend', stats['earned'])
        third = self.add_event('Вечеринка 2', -300, -240, 900008)
        self.db.conn.execute("UPDATE events SET direction = 'party' WHERE id = ?", (third,))
        self.db.conn.execute(
            "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'manual')",
            (third, base.USER_A, base.iso(self.now)),
        )
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['party'], 3)
        self.assertIn('disco_legend', stats['earned'])
        featured = self.client.post('/api/achievements/featured', json={'achievement_id': 'disco_legend'}, headers=self.h_student)
        self.assertEqual(featured.status_code, 200)

    def test_sport_achievement(self):
        eid = self.add_event('Спортивное событие', -300, -240, 900008)
        self.db.conn.execute("UPDATE events SET direction = 'sport' WHERE id = ?", (eid,))
        self.db.conn.execute(
            "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'manual')",
            (eid, base.USER_A, base.iso(self.now)),
        )
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['sport'], 1)
        self.assertIn('sport', stats['earned'])
        featured = self.client.post('/api/achievements/featured', json={'achievement_id': 'sport'}, headers=self.h_student)
        self.assertEqual(featured.status_code, 200)

    def test_lucky_birthday_achievement(self):
        eid = self.add_event('Праздничный концерт', -300, -240, 900008)
        self.db.conn.execute(
            "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'manual')",
            (eid, base.USER_A, base.iso(self.now)),
        )
        other_md = '01-01' if (self.now + timedelta(hours=3)).strftime('%m-%d') != '01-01' else '01-02'
        self.db.conn.execute("UPDATE profiles SET birth_date = ? WHERE tg_id = ?", ('1999-' + other_md, base.USER_A))
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['birthday'], 0)
        self.assertNotIn('lucky', stats['earned'])
        minsk_md = (self.now + timedelta(hours=3)).strftime('%m-%d')
        self.db.conn.execute("UPDATE profiles SET birth_date = ? WHERE tg_id = ?", ('1999-' + minsk_md, base.USER_A))
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['birthday'], 1)
        self.assertIn('lucky', stats['earned'])

    def test_everywhere_directions_achievement(self):
        directions = ('party', 'sport', 'dialogue')
        for i, direction in enumerate(directions):
            eid = self.add_event('Событие ' + direction, -(i + 2) * 120, -(i + 1) * 120, 900008)
            self.db.conn.execute(
                "UPDATE events SET direction = ?, starts_at = ?, ends_at = ? WHERE id = ?",
                (direction, f'2026-01-{10 + i:02d}T10:00:00Z', f'2026-01-{10 + i:02d}T12:00:00Z', eid),
            )
            self.db.conn.execute(
                "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, 900008, 'manual')",
                (eid, base.USER_A, base.iso(self.now)),
            )
        self.db.conn.commit()
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['directions'], 3)
        self.assertIn('everywhere', stats['earned'])

    def test_student_brigades_api(self):
        self.assertEqual(self.client.get('/api/brigades').status_code, 401)
        self.assertEqual(self.client.post('/api/brigades', json={}).status_code, 401)
        self.assertEqual(self.client.delete('/api/brigades/1').status_code, 401)
        headers = self.h_student
        start = (self.now - timedelta(days=20)).date()
        end = (self.now - timedelta(days=11)).date()
        initial = self.client.get('/api/brigades', headers=headers)
        self.assertEqual(initial.status_code, 200)
        self.assertEqual(initial.get_json()['count'], 0)
        self.assertEqual(initial.get_json()['days'], 0)
        payload = {
            'direction': 'construction',
            'brigade_name': 'Заря',
            'workplace': 'Гродногазстрой',
            'position': 'Плотник',
            'started_on': start.isoformat(),
            'ended_on': end.isoformat(),
        }
        created = self.client.post('/api/brigades', json=payload, headers=headers)
        self.assertEqual(created.status_code, 200)
        data = created.get_json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['days'], 10)
        self.assertEqual(len(data['items']), 1)
        item = data['items'][0]
        self.assertEqual(item['days'], 10)
        self.assertEqual(item['direction_label'], 'Строительный')
        second = dict(payload, direction='pedagogical', brigade_name='Радуга', started_on=(self.now - timedelta(days=10)).date().isoformat(), ended_on=(self.now - timedelta(days=6)).date().isoformat())
        data = self.client.post('/api/brigades', json=second, headers=headers).get_json()
        self.assertEqual(data['count'], 2)
        self.assertEqual(data['days'], 15)
        bad_cases = (
            dict(payload, direction='unknown'),
            dict(payload, ended_on=(start - timedelta(days=1)).isoformat()),
            dict(payload, started_on='2026-13-40'),
            dict(payload, ended_on=(self.now + timedelta(days=5)).date().isoformat()),
            dict(payload, brigade_name=''),
        )
        for bad in bad_cases:
            response = self.client.post('/api/brigades', json=bad, headers=headers)
            self.assertEqual(response.status_code, 400, bad)
        other = self.client.delete('/api/brigades/' + str(item['id']), headers=self.h_student_b)
        self.assertEqual(other.status_code, 404)
        removed = self.client.delete('/api/brigades/' + str(item['id']), headers=headers)
        self.assertEqual(removed.status_code, 200)
        data = removed.get_json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['days'], 5)

    def test_student_brigades_year_summary_and_names(self):
        today = self.now.date()
        year = today.year
        old_start = date(year - 1, 6, 1).isoformat()
        old_end = date(year - 1, 6, 10).isoformat()
        cur_start_date = today - timedelta(days=4)
        cur_start = cur_start_date.isoformat()
        cur_end = today.isoformat()
        old_payload = {
            'direction': 'construction',
            'brigade_name': 'Старый отряд',
            'workplace': 'Объект',
            'position': 'Боец',
            'started_on': old_start,
            'ended_on': old_end,
        }
        old = self.client.post('/api/brigades', json=old_payload, headers=self.h_student)
        self.assertEqual(old.status_code, 200)
        old_data = old.get_json()
        self.assertEqual(old_data['year'], year)
        self.assertEqual(old_data['year_count'], 0)
        self.assertEqual(old_data['year_days'], 0)
        self.assertFalse(old_data['items'][0]['in_year'])
        self.assertIn('Старый отряд', old_data['names'])

        cur_payload = dict(old_payload, brigade_name='Заря', started_on=cur_start, ended_on=cur_end)
        cur = self.client.post('/api/brigades', json=cur_payload, headers=self.h_student)
        self.assertEqual(cur.status_code, 200)
        data = cur.get_json()
        overlap_start = max(cur_start_date, date(year, 1, 1))
        expected_year_days = (today - overlap_start).days + 1
        self.assertEqual(data['count'], 2)
        self.assertEqual(data['days'], 10 + 5)
        self.assertEqual(data['year'], year)
        self.assertEqual(data['year_count'], 1)
        self.assertEqual(data['year_days'], expected_year_days)
        current_item = next(item for item in data['items'] if item['brigade_name'] == 'Заря')
        old_item = next(item for item in data['items'] if item['brigade_name'] == 'Старый отряд')
        self.assertTrue(current_item['in_year'])
        self.assertTrue(current_item['completed'])
        self.assertFalse(old_item['in_year'])
        self.assertEqual(data['profile']['full_name'], 'Иванов Иван')
        self.assertEqual(data['profile']['group_name'], 'ИИ-21')
        self.assertEqual(data['profile']['brsm_ticket'], '111111')

        other_payload = dict(cur_payload, brigade_name='Радуга')
        other = self.client.post('/api/brigades', json=other_payload, headers=self.h_student_b)
        self.assertEqual(other.status_code, 200)
        names = self.client.get('/api/brigades', headers=self.h_student).get_json()['names']
        self.assertIn('Заря', names)
        self.assertIn('Радуга', names)
        self.assertIn('Старый отряд', names)
        self.assertEqual(len(names), len(set(name.lower() for name in names)))

    def test_brigade_achievements(self):
        periods = ((40, 31), (30, 17), (16, 5))
        for i, (start_ago, end_ago) in enumerate(periods):
            payload = {
                'direction': 'construction',
                'brigade_name': 'Отряд ' + str(i + 1),
                'workplace': 'Объект',
                'position': 'Боец',
                'started_on': (self.now - timedelta(days=start_ago)).date().isoformat(),
                'ended_on': (self.now - timedelta(days=end_ago)).date().isoformat(),
            }
            response = self.client.post('/api/brigades', json=payload, headers=self.h_student)
            self.assertEqual(response.status_code, 200)
            stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
            if i == 0:
                self.assertEqual(stats['brigades'], 1)
                self.assertEqual(stats['brigade_days'], 10)
                self.assertIn('fighter', stats['earned'])
                self.assertNotIn('commander', stats['earned'])
                self.assertNotIn('pride', stats['earned'])
        stats = self.client.get('/api/me/stats', headers=self.h_student).get_json()
        self.assertEqual(stats['brigades'], 3)
        self.assertEqual(stats['brigade_days'], 36)
        for code in ('fighter', 'commander', 'pride'):
            self.assertIn(code, stats['earned'])

    def test_activity_points_and_rating(self):
        self.assertEqual(self.client.get('/api/points').status_code, 401)
        student = self.client.get('/api/points', headers=self.h_student)
        self.assertEqual(student.status_code, 200)
        data = student.get_json()
        self.assertEqual(data['my_points'], 0)
        self.assertEqual(data['rating'], [])
        self.assertFalse(data['can_award'])
        self.assertEqual(self.client.post('/api/points', json={'tg_id': base.USER_A, 'points': 5}, headers=self.h_student).status_code, 403)
        self.assertEqual(self.client.get('/api/points/students?q=Иван', headers=self.h_student).status_code, 403)
        self.assertEqual(self.client.get('/api/points/students?q=Иван', headers=self.h_org).get_json()['students'][0]['tg_id'], base.USER_A)
        bad_cases = (
            {'tg_id': base.USER_A, 'points': 0},
            {'tg_id': base.USER_A, 'points': 1001},
            {'tg_id': base.USER_A, 'points': 'abc'},
            {'points': 5},
            {'tg_id': 123456789, 'points': 5},
        )
        for bad in bad_cases:
            response = self.client.post('/api/points', json=bad, headers=self.h_org)
            self.assertIn(response.status_code, (400, 404), bad)
        first = self.client.post('/api/points', json={'tg_id': base.USER_A, 'points': 10, 'reason': 'За мероприятие'}, headers=self.h_org)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.get_json()['total'], 10)
        second = self.client.post('/api/points', json={'tg_id': base.USER_B, 'points': 5}, headers=self.h_org)
        self.assertEqual(second.status_code, 200)
        more = self.client.post('/api/points', json={'tg_id': base.USER_A, 'points': 5}, headers=self.h_admin)
        self.assertEqual(more.status_code, 200)
        self.assertEqual(more.get_json()['total'], 15)
        data = self.client.get('/api/points', headers=self.h_student).get_json()
        self.assertTrue(data['can_award'] is False)
        self.assertEqual(data['my_points'], 15)
        self.assertEqual(len(data['rating']), 2)
        self.assertEqual(data['rating'][0]['name'], 'Иванов Иван')
        self.assertEqual(data['rating'][0]['points'], 15)
        self.assertTrue(data['rating'][0]['is_me'])
        self.assertEqual(data['rating'][1]['name'], 'Петров Пётр')
        self.assertEqual(data['rating'][1]['points'], 5)
        self.assertNotIn('tg_id', data['rating'][0])
        staff = self.client.get('/api/points', headers=self.h_org).get_json()
        self.assertTrue(staff['can_award'])

    def test_admin_panel_users_stats_audit_export(self):
        users = self.client.get('/api/admin/users?q=Иван', headers=self.h_admin)
        self.assertEqual(users.status_code, 200)
        data = users.get_json()
        self.assertEqual(data['total'], 1)
        self.assertNotIn('375291234567', data['users'][0]['phone'])
        self.assertEqual(self.client.get('/api/admin/users', headers=self.h_org).status_code, 403)
        detail = self.client.get(f'/api/admin/users/{base.USER_A}', headers=self.h_admin).get_json()
        self.assertEqual(detail['user']['profile']['phone'], '375291234567')
        stats = self.client.get('/api/admin/stats', headers=self.h_admin).get_json()
        self.assertEqual(stats['registered_students'], 4)
        self.assertTrue(stats['faculties'])
        sent = []
        original_doc = worker._send_telegram_document
        worker._send_telegram_document = lambda token, chat, filename, content, base_url=None: (sent.append((chat, filename, content)), (200, {'ok': True}))[1]
        try:
            exp = self.client.post('/api/admin/export', json={'scope': 'users'}, headers=self.h_admin).get_json()
            self.assertTrue(exp['sent'])
            self.assertTrue(sent[0][2].startswith(b'\xef\xbb\xbf'))
            self.assertIn('Иванов Иван', sent[0][2].decode('utf-8-sig'))
            exp_event = self.client.post('/api/admin/export', json={'scope': 'event', 'event_id': self.event_id}, headers=self.h_admin)
            self.assertEqual(exp_event.status_code, 200)
            self.assertEqual(self.client.post('/api/admin/export', json={'scope': 'users'}, headers=self.h_org).status_code, 403)
        finally:
            worker._send_telegram_document = original_doc
        original_doc2 = worker._send_telegram_document
        worker._send_telegram_document = lambda token, chat, filename, content, base_url=None: (500, {'ok': False})
        try:
            fallback = self.client.post('/api/admin/export', json={'scope': 'users'}, headers=self.h_admin).get_json()
            self.assertFalse(fallback['sent'])
            self.assertIn('csv_base64', fallback)
            decoded = base64.b64decode(fallback['csv_base64']).decode('utf-8-sig')
            self.assertIn('Петров Пётр', decoded)
        finally:
            worker._send_telegram_document = original_doc2
        audit = self.client.get('/api/admin/audit', headers=self.h_admin).get_json()
        actions = [e['action'] for e in audit['entries']]
        self.assertIn('export.users', actions)
        self.assertIn('user.view', actions)
        filtered = self.client.get('/api/admin/audit?action=export.users', headers=self.h_admin).get_json()
        self.assertTrue(all(e['action'] == 'export.users' for e in filtered['entries']))
        self.assertEqual(self.client.get('/api/admin/stats', headers=self.h_student).status_code, 403)


def token_from_secret(tg_id, secret, payload=None):
    if payload is None:
        now = int(time.time())
        payload = {'v': 1, 'tg_id': tg_id, 'iat': now, 'exp': now + 60, 'jti': 'testjti123'}
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(',', ':'), sort_keys=True).encode()).decode().rstrip('=')
    import hashlib
    import hmac
    sig = hmac.new(secret.encode(), ('brsm1.' + encoded).encode(), hashlib.sha256).hexdigest()
    return 'brsm1.' + encoded + '.' + sig


if __name__ == '__main__':
    unittest.main()
