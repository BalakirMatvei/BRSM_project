import copy
import json
import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_events as base

worker = base.worker
bot_messages = worker.bot_messages
APP_URL = 'https://brsm-mini-app.matvicpetrof004.workers.dev'
SECRET = 'test-webhook-secret'
ADMIN_ID = base.ADMIN_ID
USER_A = base.USER_A
USER_B = base.USER_B


class BotTest(unittest.TestCase):
    def setUp(self):
        self.db = base.FakeD1()
        self.env = base.FakeEnv(self.db)
        self.env.WEBHOOK_SECRET = SECRET
        worker._env = lambda: self.env
        worker.app.testing = True
        self.client = worker.app.test_client()
        self.sent_messages = []
        self.sent_photos = []
        self.api_calls = []
        self.sleeps = []
        self.message_responses = []
        self.photo_responses = []
        self.originals = (
            worker._send_telegram_message,
            worker._send_telegram_photo,
            worker._bot_api_call,
            worker._async_sleep,
        )

        def fake_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            self.sent_messages.append({
                'chat_id': chat_id,
                'text': text,
                'parse_mode': parse_mode,
                'reply_markup': reply_markup,
            })
            if self.message_responses:
                return self.message_responses.pop(0)
            return 200, {'ok': True}

        def fake_photo(token, chat_id, photo, caption, base_url=None, parse_mode=None, reply_markup=None):
            self.sent_photos.append({
                'chat_id': chat_id,
                'photo': photo,
                'caption': caption,
                'parse_mode': parse_mode,
                'reply_markup': reply_markup,
            })
            if self.photo_responses:
                return self.photo_responses.pop(0)
            return 200, {'ok': True, 'result': {'photo': [{'file_id': 'welcome-file-id'}]}}

        def fake_api(method, payload, token=None, base_url=None):
            self.api_calls.append({'method': method, 'payload': copy.deepcopy(payload)})
            if method == 'getMe':
                return 200, {'ok': True, 'result': {'first_name': 'БРСМ ГРГУ', 'username': 'brsm_grsu_fami_bot'}}
            if method == 'getWebhookInfo':
                return 200, {
                    'ok': True,
                    'result': {
                        'url': APP_URL + '/bot/webhook',
                        'pending_update_count': 2,
                        'last_error_message': '',
                        'last_error_date': None,
                    },
                }
            return 200, {'ok': True, 'result': True}

        def fake_sleep(seconds):
            self.sleeps.append(seconds)
            return None

        worker._send_telegram_message = fake_send
        worker._send_telegram_photo = fake_photo
        worker._bot_api_call = fake_api
        worker._async_sleep = fake_sleep

    def tearDown(self):
        (
            worker._send_telegram_message,
            worker._send_telegram_photo,
            worker._bot_api_call,
            worker._async_sleep,
        ) = self.originals
        self.db.conn.close()

    def insert_profile(self, tg_id, full_name='Иванов Иван Иванович', ticket='123456', can_notify=1, notify_blocked=0, role='student'):
        self.db.conn.execute(
            'INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, notify_blocked, consent_at, role) '
            "VALUES (?, ?, 2, 'Инженерный', 'ИИ-21', ?, '375291234567', ?, 'hash', ?, ?, '2026-12-01T10:00:00Z', ?)",
            (tg_id, full_name, ticket, 'user' + str(tg_id), can_notify, notify_blocked, role),
        )
        self.db.conn.commit()

    def insert_event(self, title='Новогодний бал', location='Актовый зал', starts_at=None, event_id=None, status='published'):
        starts = starts_at or base.iso(base.future(2))
        if event_id is not None:
            self.db.conn.execute(
                "INSERT INTO events (id, title, description, location, starts_at, status, created_by) VALUES (?, ?, '', ?, ?, ?, ?)",
                (event_id, title, location, starts, status, ADMIN_ID),
            )
        else:
            self.db.conn.execute(
                "INSERT INTO events (title, description, location, starts_at, status, created_by) VALUES (?, '', ?, ?, ?, ?)",
                (title, location, starts, status, ADMIN_ID),
            )
        self.db.conn.commit()
        return self.db.conn.execute('SELECT id FROM events ORDER BY id DESC LIMIT 1').fetchone()['id']

    def post_update(self, update, secret=SECRET):
        headers = {'X-Telegram-Bot-Api-Secret-Token': secret, 'CF-Connecting-IP': '203.0.113.10'}
        return self.client.post('/bot/webhook', json=update, headers=headers)

    def message_update(self, tg_id, text, chat_type='private', first_name='Иван', is_bot=False):
        return {
            'update_id': 1,
            'message': {
                'message_id': 1,
                'from': {'id': tg_id, 'is_bot': is_bot, 'first_name': first_name},
                'chat': {'id': tg_id, 'type': chat_type},
                'date': int(time.time()),
                'text': text,
            },
        }

    def buttons(self, message):
        markup = message.get('reply_markup') or {}
        rows = markup.get('inline_keyboard') or []
        return [button for row in rows for button in row]

    def button_urls(self, message):
        return [item.get('web_app', {}).get('url') or item.get('url') for item in self.buttons(message)]

    def test_webhook_secret_and_error_handling(self):
        bad = self.post_update(self.message_update(USER_A, '/help'), secret='wrong')
        self.assertEqual(bad.status_code, 403)
        self.assertNotIn(SECRET, bad.get_data(as_text=True))
        original = worker._process_bot_update

        def broken(_update):
            raise RuntimeError('boom')

        worker._process_bot_update = broken
        try:
            res = self.post_update({'update_id': 1})
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.get_json()['ok'])
        finally:
            worker._process_bot_update = original
        not_json = self.client.post('/bot/webhook', data='not json', headers={'X-Telegram-Bot-Api-Secret-Token': SECRET, 'Content-Type': 'application/json'})
        self.assertEqual(not_json.status_code, 200)

    def test_setup_requires_secret_and_calls_methods_in_order(self):
        bad = self.client.post('/bot/setup', headers={'X-Setup-Secret': 'wrong'})
        self.assertEqual(bad.status_code, 403)
        self.assertEqual(self.api_calls, [])
        headers = {'X-Setup-Secret': SECRET, 'CF-Connecting-IP': '203.0.113.11'}
        res = self.client.post('/bot/setup', headers=headers)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data['ok'])
        methods = [call['method'] for call in self.api_calls]
        self.assertEqual(methods, ['setWebhook', 'setMyCommands', 'setChatMenuButton', 'setMyName', 'setMySettings'])
        self.assertNotIn('setMyShortDescription', methods)
        self.assertNotIn('setMyDescription', methods)
        webhook = self.api_calls[0]['payload']
        self.assertEqual(webhook['url'], APP_URL + '/bot/webhook')
        self.assertEqual(webhook['secret_token'], SECRET)
        self.assertEqual(webhook['allowed_updates'], ['message', 'callback_query', 'my_chat_member'])
        self.assertTrue(webhook['drop_pending_updates'])
        self.assertEqual(self.api_calls[1]['payload']['commands'], bot_messages.COMMANDS)
        menu = self.api_calls[2]['payload']['menu_button']
        self.assertEqual(menu['type'], 'web_app')
        self.assertEqual(menu['text'], 'Мой билет БРСМ')
        self.assertEqual(menu['web_app']['url'], APP_URL)
        self.assertEqual(self.api_calls[3]['payload']['name'], 'БРСМ ГРГУ')
        self.assertEqual(self.api_calls[4]['payload'], {'can_join_groups': False})
        self.assertNotIn(SECRET, json.dumps(data, ensure_ascii=False))
        self.api_calls.clear()
        again = self.client.post('/bot/setup', headers=headers)
        self.assertEqual(again.status_code, 200)
        self.assertEqual([call['method'] for call in self.api_calls], methods)

    def test_status_requires_secret_and_returns_summary(self):
        bad = self.client.get('/bot/status', headers={'X-Setup-Secret': 'wrong'})
        self.assertEqual(bad.status_code, 403)
        res = self.client.get('/bot/status', headers={'X-Setup-Secret': SECRET, 'CF-Connecting-IP': '203.0.113.12'})
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['username'], 'brsm_grsu_fami_bot')
        self.assertEqual(data['name'], 'БРСМ ГРГУ')
        self.assertEqual(data['webhook']['url'], APP_URL + '/bot/webhook')
        self.assertEqual(data['webhook']['pending_update_count'], 2)
        self.assertIn('last_error_message', data['webhook'])
        self.assertIn('last_error_date', data['webhook'])
        text = json.dumps(data, ensure_ascii=False)
        self.assertNotIn(base.BOT_TOKEN, text)
        self.assertNotIn(SECRET, text)

    def test_start_guest_photo_cache_and_fallback(self):
        res = self.post_update(self.message_update(USER_A, '/start'))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(self.sent_photos), 1)
        photo = self.sent_photos[0]
        self.assertEqual(photo['photo'], APP_URL + '/assets/bot-welcome.png')
        self.assertEqual(photo['caption'], bot_messages.WELCOME_GUEST_CAPTION)
        self.assertEqual(photo['parse_mode'], 'HTML')
        buttons = self.buttons(photo)
        self.assertEqual(buttons[0]['text'], 'Оформить билет')
        self.assertEqual(buttons[0]['web_app']['url'], APP_URL + '/?go=register')
        cached = self.db.conn.execute("SELECT value FROM bot_cache WHERE key = 'welcome_photo'").fetchone()
        self.assertEqual(cached['value'], 'welcome-file-id')
        self.post_update(self.message_update(USER_A, '/start'))
        self.assertEqual(self.sent_photos[1]['photo'], 'welcome-file-id')
        self.photo_responses.append((400, {'ok': False, 'description': 'Bad Request: wrong URL'}))
        self.db.conn.execute("DELETE FROM bot_cache WHERE key = 'welcome_photo'")
        self.db.conn.commit()
        self.post_update(self.message_update(USER_B, '/start'))
        self.assertEqual(len(self.sent_messages), 1)
        self.assertEqual(self.sent_messages[0]['text'], bot_messages.WELCOME_GUEST_CAPTION)
        self.assertEqual(self.buttons(self.sent_messages[0])[0]['text'], 'Оформить билет')

    def test_start_registered_default_and_event_param(self):
        self.insert_profile(USER_A, full_name='Иванов Иван Иванович')
        self.assertEqual(bot_messages.format_minsk_datetime('2026-12-19T11:00:00Z'), '19 декабря 2026, 14:00')
        starts_at = base.iso(base.future(2))
        self.insert_event(title='Новогодний бал', location='Актовый зал', starts_at=starts_at, event_id=12)
        self.post_update(self.message_update(USER_A, '/start', first_name='Иван'))
        msg = self.sent_messages[-1]
        self.assertIn('С возвращением, <b>Иван</b>!', msg['text'])
        self.assertIn('<b>Новогодний бал</b>', msg['text'])
        self.assertIn(bot_messages.format_minsk_datetime(starts_at), msg['text'])
        self.assertIn('Актовый зал', msg['text'])
        urls = self.button_urls(msg)
        self.assertIn(APP_URL + '/?go=cabinet', urls)
        self.assertIn(APP_URL + '/?go=support', urls)
        self.assertEqual([b['text'] for b in self.buttons(msg)], ['Открыть кабинет', 'Поддержка'])
        self.post_update(self.message_update(USER_A, '/start event_12', first_name='Иван'))
        msg2 = self.sent_messages[-1]
        self.assertIn('Новогодний бал', msg2['text'])
        self.assertIn(APP_URL + '/?go=event&id=12', self.button_urls(msg2))
        self.assertEqual(self.buttons(msg2)[0]['text'], 'Открыть мероприятие')
        self.post_update(self.message_update(USER_A, '/start event_0', first_name='Иван'))
        self.assertNotIn(APP_URL + '/?go=event&id=0', self.button_urls(self.sent_messages[-1]))

    def test_html_escaping_and_events_limit(self):
        self.insert_profile(USER_A, full_name='<b>Иванов</b> & Co', ticket='123456')
        titles = ['<b>Первое</b> & <script>alert(1)</script>', 'Второе', 'Третье', 'Четвёртое не должно попасть']
        for index, title in enumerate(titles):
            self.insert_event(title=title, location='Зал <script>', starts_at=base.iso(base.future(index + 1)))
        self.post_update(self.message_update(USER_A, '/events'))
        msg = self.sent_messages[-1]
        self.assertIn('&lt;b&gt;Первое&lt;/b&gt; &amp; &lt;script&gt;alert(1)&lt;/script&gt;', msg['text'])
        self.assertNotIn('<script>', msg['text'])
        self.assertIn('Зал &lt;script&gt;', msg['text'])
        self.assertIn('Первое', msg['text'])
        self.assertIn('Третье', msg['text'])
        self.assertNotIn('Четвёртое не должно попасть', msg['text'])
        self.assertEqual(self.button_urls(msg)[0], APP_URL + '/?go=events')
        self.assertEqual(self.buttons(msg)[0]['text'], 'Все мероприятия')
        self.post_update(self.message_update(USER_A, '/start', first_name='<Иван & Co>'))
        self.assertIn('С возвращением, <b>&lt;Иван &amp; Co&gt;</b>!', self.sent_messages[-1]['text'])

    def test_commands_unregistered_and_registered(self):
        self.post_update(self.message_update(USER_A, '/ticket'))
        self.assertEqual(self.sent_messages[-1]['text'], bot_messages.need_register_message()[0])
        self.assertEqual(self.sent_messages[-1]['text'], 'Сначала оформите билет')
        self.assertEqual(self.button_urls(self.sent_messages[-1])[0], APP_URL + '/?go=register')
        self.post_update(self.message_update(USER_A, '/support'))
        msg_support = self.sent_messages[-1]
        self.assertEqual(msg_support['text'], 'Нужна помощь? Напишите нам')
        self.assertEqual([b['text'] for b in self.buttons(msg_support)], ['Написать в приложении', 'Написать в Telegram'])
        self.assertEqual(self.button_urls(msg_support)[0], APP_URL + '/?go=support')
        self.assertEqual(self.button_urls(msg_support)[1], 'https://t.me/brsm_grsu')
        self.post_update(self.message_update(USER_A, '/help'))
        help_msg = self.sent_messages[-1]
        for command in ('/start', '/ticket', '/events', '/achievements', '/support', '/help'):
            self.assertIn(command, help_msg['text'])
        self.assertEqual(self.button_urls(help_msg)[0], APP_URL + '/?go=cabinet')
        self.insert_profile(USER_A, ticket='123456')
        self.post_update(self.message_update(USER_A, '/events'))
        self.assertEqual(self.sent_messages[-1]['text'], 'Пока нет запланированных мероприятий. Загляните позже')
        self.assertEqual(self.button_urls(self.sent_messages[-1])[0], APP_URL + '/?go=events')
        self.post_update(self.message_update(USER_A, '/ticket'))
        ticket_msg = self.sent_messages[-1]
        self.assertEqual(ticket_msg['text'], 'Ваш членский билет')
        self.assertEqual(self.buttons(ticket_msg)[0]['text'], 'Показать QR')
        self.assertEqual(self.button_urls(ticket_msg)[0], APP_URL + '/?go=ticket')

    def test_achievements_command_and_progress(self):
        self.insert_profile(USER_A)
        event_id = self.insert_event(title='Прошедшее', starts_at=base.iso(base.future(-2)))
        self.db.conn.execute(
            "INSERT INTO attendance (event_id, tg_id, checked_at, checked_by, method) VALUES (?, ?, ?, ?, 'manual')",
            (event_id, USER_A, base.iso(base.future(0)), ADMIN_ID),
        )
        self.db.conn.commit()
        self.post_update(self.message_update(USER_A, '/achievements'))
        msg = self.sent_messages[-1]
        self.assertIn('Получено 1 из 16', msg['text'])
        self.assertIn('Ближайшая медаль', msg['text'])
        self.assertIn('Активист', msg['text'])
        self.assertIn('Прогресс: 1 из 5', msg['text'])
        self.assertEqual(self.buttons(msg)[0]['text'], 'Открыть достижения')
        self.assertEqual(self.button_urls(msg)[0], APP_URL + '/?go=achievements')

    def test_unknown_message_cooldown_and_group_ignored(self):
        self.post_update(self.message_update(USER_A, 'привет'))
        self.assertEqual(len(self.sent_messages), 1)
        msg = self.sent_messages[-1]
        self.assertIn('Я пока понимаю только команды. Вот что я умею', msg['text'])
        self.assertEqual(self.button_urls(msg)[0], APP_URL + '/?go=cabinet')
        self.post_update(self.message_update(USER_A, 'ещё раз'))
        self.assertEqual(len(self.sent_messages), 1)
        self.db.conn.execute("UPDATE bot_user_state SET value = ? WHERE tg_id = ? AND key = 'unknown_last'", (str(int(time.time()) - 11), USER_A))
        self.db.conn.commit()
        self.post_update(self.message_update(USER_A, 'ещё раз'))
        self.assertEqual(len(self.sent_messages), 2)
        self.post_update(self.message_update(USER_A, '/help', chat_type='group'))
        self.post_update(self.message_update(USER_A, 'фото', chat_type='supergroup'))
        self.assertEqual(len(self.sent_messages), 2)

    def test_command_rate_limit_twenty_per_minute(self):
        for _ in range(21):
            self.post_update(self.message_update(USER_A, '/help'))
        self.assertEqual(len(self.sent_messages), 20)

    def test_my_chat_member_updates_can_notify(self):
        self.insert_profile(USER_A, can_notify=0, notify_blocked=1)
        self.post_update({
            'update_id': 1,
            'my_chat_member': {
                'chat': {'id': USER_A, 'type': 'private'},
                'from': {'id': USER_A},
                'new_chat_member': {'status': 'member'},
            },
        })
        row = self.db.conn.execute('SELECT can_notify, notify_blocked FROM profiles WHERE tg_id = ?', (USER_A,)).fetchone()
        self.assertEqual(row['can_notify'], 1)
        self.assertEqual(row['notify_blocked'], 0)
        self.post_update({
            'update_id': 2,
            'my_chat_member': {
                'chat': {'id': USER_A, 'type': 'private'},
                'from': {'id': USER_A},
                'new_chat_member': {'status': 'kicked'},
            },
        })
        row = self.db.conn.execute('SELECT can_notify, notify_blocked FROM profiles WHERE tg_id = ?', (USER_A,)).fetchone()
        self.assertEqual(row['can_notify'], 0)
        self.assertEqual(row['notify_blocked'], 1)

    def test_organizer_and_admin_commands_and_scopes(self):
        self.insert_profile(USER_A, ticket='123451')
        self.insert_profile(USER_B, ticket='123452')
        self.insert_profile(ADMIN_ID, ticket='123453', role='admin')
        headers = {'X-Init-Data': base.init_data_for(ADMIN_ID), 'CF-Connecting-IP': '203.0.113.13'}
        grant = self.client.post('/api/admin/organizers', json={'tg_id': USER_A}, headers=headers)
        self.assertEqual(grant.status_code, 200)
        scoped = [call for call in self.api_calls if call['method'] == 'setMyCommands' and call['payload'].get('scope', {}).get('chat_id') == USER_A]
        self.assertTrue(scoped)
        command_names = [item['command'] for item in scoped[-1]['payload']['commands']]
        self.assertIn('scan', command_names)
        self.assertNotIn('admin', command_names)
        self.post_update(self.message_update(USER_A, '/scan'))
        self.assertEqual(self.buttons(self.sent_messages[-1])[0]['text'], 'Открыть сканер')
        self.assertEqual(self.button_urls(self.sent_messages[-1])[0], APP_URL + '/?go=scanner')
        self.post_update(self.message_update(USER_B, '/scan'))
        self.assertIn('только организаторам', self.sent_messages[-1]['text'])
        self.db.conn.execute("DELETE FROM bot_user_state WHERE tg_id = ? AND key = 'role_commands'", (USER_A,))
        self.db.conn.commit()
        self.api_calls.clear()
        self.post_update(self.message_update(USER_A, '/start'))
        self.assertTrue(any(call['method'] == 'setMyCommands' and call['payload'].get('scope', {}).get('chat_id') == USER_A for call in self.api_calls))
        self.api_calls.clear()
        self.post_update(self.message_update(USER_A, '/start'))
        self.assertFalse(any(call['method'] == 'setMyCommands' for call in self.api_calls))
        self.post_update(self.message_update(ADMIN_ID, '/admin'))
        self.assertEqual(self.buttons(self.sent_messages[-1])[0]['text'], 'Открыть панель')
        self.assertEqual(self.button_urls(self.sent_messages[-1])[0], APP_URL + '/?go=admin')
        self.post_update(self.message_update(USER_B, '/admin'))
        self.assertIn('только администраторам', self.sent_messages[-1]['text'])
        self.api_calls.clear()
        revoke = self.client.delete(f'/api/admin/organizers/{USER_A}', headers=headers)
        self.assertEqual(revoke.status_code, 200)
        self.assertTrue(any(call['method'] == 'deleteMyCommands' and call['payload'].get('scope', {}).get('chat_id') == USER_A for call in self.api_calls))

    def test_admin_start_sets_admin_and_scan_commands(self):
        self.insert_profile(ADMIN_ID, ticket='123453', role='admin')
        self.post_update(self.message_update(ADMIN_ID, '/start'))
        scoped = [call for call in self.api_calls if call['method'] == 'setMyCommands' and call['payload'].get('scope', {}).get('chat_id') == ADMIN_ID]
        self.assertTrue(scoped)
        names = [item['command'] for item in scoped[-1]['payload']['commands']]
        self.assertIn('scan', names)
        self.assertIn('admin', names)

    def test_reminder_format_dedup_and_delivery_errors(self):
        self.insert_profile(USER_A, ticket='123451', can_notify=1)
        self.insert_profile(USER_B, ticket='123452', can_notify=1)
        self.insert_profile(12345, ticket='123454', can_notify=1)
        event_24 = self.insert_event(title='<Сутки> & завтра', location='Зал <1>', starts_at=base.iso(base.future(23.5)))
        event_1 = self.insert_event(title='Через час', location='Зал 2', starts_at=base.iso(base.future(0.5)))
        for event_id in (event_24, event_1):
            for tg_id in (USER_A, USER_B, 12345):
                self.db.conn.execute(
                    'INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)',
                    (event_id, tg_id, base.iso(base.future(0))),
                )
        self.db.conn.commit()
        calls = []

        def custom_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            calls.append((chat_id, text, reply_markup, parse_mode))
            if chat_id == 12345:
                return 403, {'ok': False, 'description': 'Forbidden: bot was blocked by the user'}
            return 200, {'ok': True}

        worker._send_telegram_message = custom_send
        worker._send_event_reminders(self.env)
        self.assertEqual(len(calls), 6)
        texts = [item[1] for item in calls]
        self.assertTrue(any('🗓 Мероприятие скоро' in t and '<b>&lt;Сутки&gt; &amp; завтра</b>' in t and 'Завтра' in t for t in texts))
        self.assertTrue(any('🗓 Мероприятие скоро' in t and 'Через 1 час' in t for t in texts))
        self.assertTrue(all(item[3] == 'HTML' for item in calls))
        markup = next(item[2] for item in calls if item[0] == USER_A and 'Через 1 час' in item[1])
        self.assertEqual(markup['inline_keyboard'][0][0]['text'], 'Открыть мероприятие')
        self.assertEqual(markup['inline_keyboard'][0][0]['web_app']['url'], APP_URL + f'/?go=event&id={event_1}')
        blocked = self.db.conn.execute('SELECT can_notify FROM profiles WHERE tg_id = 12345').fetchone()
        self.assertEqual(blocked['can_notify'], 0)
        reminders = self.db.conn.execute('SELECT COUNT(*) AS c FROM event_reminders').fetchone()['c']
        self.assertEqual(reminders, 6)
        worker._send_event_reminders(self.env)
        self.assertEqual(len(calls), 6)

    def test_reminder_429_retry_and_other_error_continue(self):
        self.insert_profile(USER_A, ticket='123451', can_notify=1)
        self.insert_profile(USER_B, ticket='123452', can_notify=1)
        event_id = self.insert_event(title='Событие', starts_at=base.iso(base.future(0.5)))
        for tg_id in (USER_A, USER_B):
            self.db.conn.execute(
                'INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (?, ?, ?)',
                (event_id, tg_id, base.iso(base.future(0))),
            )
        self.db.conn.commit()
        attempts = {USER_A: 0, USER_B: 0}

        def custom_send(token, chat_id, text, base_url=None, parse_mode=None, reply_markup=None):
            attempts[chat_id] += 1
            if chat_id == USER_A:
                if attempts[chat_id] == 1:
                    return 429, {'ok': False, 'parameters': {'retry_after': 1}}
                return 200, {'ok': True}
            return 500, {'ok': False, 'description': 'Internal error'}

        worker._send_telegram_message = custom_send
        worker._send_event_reminders(self.env)
        self.assertEqual(attempts[USER_A], 2)
        self.assertEqual(attempts[USER_B], 1)
        self.assertEqual(self.sleeps, [1])
        rows = {row['tg_id']: row for row in self.db.conn.execute('SELECT event_id, tg_id FROM event_reminders').fetchall()}
        self.assertIn(USER_A, rows)
        self.assertNotIn(USER_B, rows)
        can_notify_b = self.db.conn.execute('SELECT can_notify FROM profiles WHERE tg_id = ?', (USER_B,)).fetchone()['can_notify']
        self.assertEqual(can_notify_b, 1)

    def test_achievement_notification_format_and_403(self):
        self.insert_profile(USER_A, ticket='123451', can_notify=1)
        worker._notify_achievement(USER_A, 'first')
        msg = self.sent_messages[-1]
        self.assertIn('🏅 Новая медаль', msg['text'])
        self.assertIn('<b>Первый шаг</b>', msg['text'])
        self.assertIn('Посетите своё первое мероприятие БРСМ.', msg['text'])
        self.assertEqual(self.buttons(msg)[0]['text'], 'Мои достижения')
        self.assertEqual(self.button_urls(msg)[0], APP_URL + '/?go=achievements')
        self.message_responses.append((403, {'ok': False, 'description': 'Forbidden'}))
        worker._notify_achievement(USER_A, 'five')
        row = self.db.conn.execute('SELECT can_notify FROM profiles WHERE tg_id = ?', (USER_A,)).fetchone()
        self.assertEqual(row['can_notify'], 0)


if __name__ == '__main__':
    unittest.main()
