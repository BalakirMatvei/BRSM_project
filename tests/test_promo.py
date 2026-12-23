import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_events as base

worker = base.worker


class PromoApiTest(unittest.TestCase):
    def setUp(self):
        self.db = base.FakeD1()
        self.env = base.FakeEnv(self.db)
        worker._env = lambda: self.env
        worker.app.testing = True
        self.client = worker.app.test_client()
        self.headers_a = {'Authorization': 'tma ' + base.init_data_for(base.USER_A)}
        self.headers_b = {'Authorization': 'tma ' + base.init_data_for(base.USER_B)}
        self.headers_admin = {'Authorization': 'tma ' + base.init_data_for(base.ADMIN_ID)}
        self.insert_profile(base.USER_A, 'Иванов Иван Иванович', 'user_a')
        self.insert_profile(base.USER_B, 'Петров Пётр Петрович', 'user_b')
        self.insert_profile(base.ADMIN_ID, 'Администратор Тест', 'admin_promo')
        self.db.conn.execute("UPDATE profiles SET role = 'admin' WHERE tg_id = ?", (base.ADMIN_ID,))
        self.db.conn.commit()
        self._orig_now = worker._now_utc

    def tearDown(self):
        worker._now_utc = self._orig_now
        self.db.conn.close()

    def insert_profile(self, tg_id, full_name, login):
        self.db.conn.execute(
            'INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (tg_id, full_name, 2, 'Инженерный', 'ИИ-21', str(100000 + tg_id)[-6:], '375291234567', login, 'hash'),
        )
        self.db.conn.commit()

    def set_now(self, *args):
        fixed = datetime(*args, tzinfo=timezone.utc)
        worker._now_utc = lambda: fixed

    def set_promo(self, code):
        return self.client.post('/api/admin/promo', json={'code': code}, headers=self.headers_admin)

    def points_row_count(self, tg_id):
        return self.db.conn.execute(
            'SELECT COUNT(*) FROM activity_points WHERE tg_id = ?', (tg_id,)
        ).fetchone()[0]

    def test_auth_and_admin_only(self):
        self.assertEqual(self.client.get('/api/promo').status_code, 401)
        self.assertEqual(self.client.post('/api/promo/redeem', json={'code': 'TEST'}).status_code, 401)
        self.assertEqual(self.client.get('/api/admin/promo').status_code, 401)
        self.assertEqual(self.client.post('/api/admin/promo', json={'code': 'TEST'}).status_code, 401)
        self.assertEqual(self.client.get('/api/admin/promo', headers=self.headers_a).status_code, 403)
        self.assertEqual(
            self.client.post('/api/admin/promo', json={'code': 'TEST'}, headers=self.headers_a).status_code,
            403,
        )

    def test_admin_sets_code_once_per_day_and_validates(self):
        self.set_now(2026, 12, 23, 10, 0, 0)
        for bad in ('', 'ab', 'AB CD', 'ABC$', None, 123):
            res = self.client.post('/api/admin/promo', json={'code': bad}, headers=self.headers_admin)
            self.assertEqual(res.status_code, 400, bad)

        res = self.set_promo('  winter-2026 ')
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertEqual(body['promo']['code'], 'WINTER-2026')
        self.assertEqual(body['promo']['day'], '2026-12-23')
        self.assertEqual(body['promo']['expires_at'], '2026-12-23T21:00:00Z')

        again = self.set_promo('OTHER')
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.get_json()['code'], 'promo_exists')

        info = self.client.get('/api/admin/promo', headers=self.headers_admin).get_json()
        self.assertEqual(info['today'], '2026-12-23')
        self.assertTrue(info['can_set'] is False)
        self.assertEqual(info['active']['code'], 'WINTER-2026')
        self.assertEqual(info['active']['redemptions'], 0)
        self.assertEqual(len(info['history']), 1)

        audit = self.db.conn.execute(
            "SELECT COUNT(*) FROM admin_audit WHERE action = 'promo.set'"
        ).fetchone()[0]
        self.assertEqual(audit, 1)

    def test_redeem_flow_and_uniqueness(self):
        self.set_now(2026, 12, 23, 10, 0, 0)
        res = self.client.post('/api/promo/redeem', json={'code': 'TEST'}, headers=self.headers_a)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.get_json()['code'], 'promo_inactive')
        self.assertFalse(self.client.get('/api/points', headers=self.headers_a).get_json()['promo']['active'])

        self.assertEqual(self.set_promo('test2026').status_code, 200)

        status_res = self.client.get('/api/promo', headers=self.headers_a)
        self.assertEqual(status_res.status_code, 200)
        status = status_res.get_json()['promo']
        self.assertTrue(status['active'])
        self.assertFalse(status['redeemed'])
        self.assertEqual(self.client.get('/api/points', headers=self.headers_a).get_json()['promo']['active'], True)

        wrong = self.client.post('/api/promo/redeem', json={'code': 'WRONG'}, headers=self.headers_a)
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(wrong.get_json()['code'], 'promo_wrong')
        self.assertEqual(self.points_row_count(base.USER_A), 0)

        empty = self.client.post('/api/promo/redeem', json={'code': '   '}, headers=self.headers_a)
        self.assertEqual(empty.status_code, 400)

        ok = self.client.post('/api/promo/redeem', json={'code': 'test2026'}, headers=self.headers_a)
        self.assertEqual(ok.status_code, 200)
        body = ok.get_json()
        self.assertEqual(body['added'], 1)
        self.assertEqual(body['total'], 1)
        self.assertTrue(body['promo']['redeemed'])
        self.assertEqual(self.points_row_count(base.USER_A), 1)

        row = self.db.conn.execute(
            'SELECT points, reason, awarded_by FROM activity_points WHERE tg_id = ?', (base.USER_A,)
        ).fetchone()
        self.assertEqual(row['points'], 1)
        self.assertEqual(row['reason'], 'Промокод дня')
        self.assertEqual(row['awarded_by'], base.USER_A)

        dup = self.client.post('/api/promo/redeem', json={'code': 'TEST2026'}, headers=self.headers_a)
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(dup.get_json()['code'], 'promo_used')
        self.assertEqual(self.points_row_count(base.USER_A), 1)

        points = self.client.get('/api/points', headers=self.headers_a).get_json()
        self.assertTrue(points['promo']['redeemed'])
        self.assertEqual(points['my_points'], 1)
        self.assertEqual(points['history'][0]['reason'], 'Промокод дня')

        ok_b = self.client.post('/api/promo/redeem', json={'code': 'TEST2026'}, headers=self.headers_b)
        self.assertEqual(ok_b.status_code, 200)
        self.assertEqual(self.points_row_count(base.USER_B), 1)

        info = self.client.get('/api/admin/promo', headers=self.headers_admin).get_json()
        self.assertEqual(info['active']['redemptions'], 2)

    def test_non_registered_user_cannot_redeem(self):
        self.set_now(2026, 12, 23, 10, 0, 0)
        self.assertEqual(self.set_promo('TEST2026').status_code, 200)
        other_headers = {'Authorization': 'tma ' + base.init_data_for(999999)}
        res = self.client.post('/api/promo/redeem', json={'code': 'TEST2026'}, headers=other_headers)
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.get_json()['code'], 'not_registered')

    def test_code_expires_at_minsk_midnight_and_new_day_allowed(self):
        # 23:59:59 по Минску 23 декабря
        self.set_now(2026, 12, 23, 20, 59, 59)
        self.assertEqual(self.set_promo('DAYONE').status_code, 200)
        ok = self.client.post('/api/promo/redeem', json={'code': 'DAYONE'}, headers=self.headers_a)
        self.assertEqual(ok.status_code, 200)

        # 00:00:00 по Минску 24 декабря — старый промокод больше не действует
        self.set_now(2026, 12, 23, 21, 0, 0)
        expired = self.client.post('/api/promo/redeem', json={'code': 'DAYONE'}, headers=self.headers_b)
        self.assertEqual(expired.status_code, 400)
        self.assertEqual(expired.get_json()['code'], 'promo_inactive')

        info = self.client.get('/api/admin/promo', headers=self.headers_admin).get_json()
        self.assertEqual(info['today'], '2026-12-24')
        self.assertIsNone(info['active'])
        self.assertTrue(info['can_set'])
        self.assertEqual(info['history'][0]['code'], 'DAYONE')
        self.assertEqual(info['history'][0]['redemptions'], 1)

        self.assertEqual(self.set_promo('DAYTWO').status_code, 200)
        # Тот же студент может активировать промокод нового дня
        ok_new = self.client.post('/api/promo/redeem', json={'code': 'daytwo'}, headers=self.headers_a)
        self.assertEqual(ok_new.status_code, 200)
        self.assertEqual(ok_new.get_json()['total'], 2)
        self.assertEqual(self.points_row_count(base.USER_A), 2)


if __name__ == '__main__':
    unittest.main()
