import html
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

APP_URL = 'https://brsm-mini-app.matvicpetrof004.workers.dev'
SUPPORT_USERNAME = 'brsm_grsu'
BOT_NAME = 'БРСМ ГРГУ'
MENU_BUTTON_TEXT = 'Мой билет БРСМ'
WELCOME_IMAGE_URL = APP_URL + '/assets/bot-welcome.png'
MAX_TEXT = 4096
COMMANDS = [
    {'command': 'start', 'description': 'Открыть личный кабинет'},
    {'command': 'ticket', 'description': 'Мой членский билет и QR-код'},
    {'command': 'events', 'description': 'Ближайшие мероприятия'},
    {'command': 'achievements', 'description': 'Мои медали и достижения'},
    {'command': 'support', 'description': 'Написать в поддержку'},
    {'command': 'help', 'description': 'Что умеет бот'},
]
SCAN_COMMAND = {'command': 'scan', 'description': 'Открыть сканер QR'}
ADMIN_COMMAND = {'command': 'admin', 'description': 'Панель администратора'}
ACHIEVEMENT_CONDITIONS = {
    'first': 'Посетите своё первое мероприятие БРСМ.',
    'five': 'Посетите 5 мероприятий.',
    'ten': 'Посетите 10 мероприятий.',
    'vet': 'Посетите 25 мероприятий.',
    'streak': 'Придите на 3 мероприятия подряд, не пропустив ни одного.',
    'vol': 'Поучаствуйте в 3 волонтёрских акциях.',
    'team': 'Приведите на мероприятия 3 друзей из своей группы.',
    'flag': 'Посетите 50 мероприятий. Так держать!',
    'disco': 'Посетите вечеринку БРСМ.',
    'disco_legend': 'Посетите 3 вечеринки БРСМ.',
    'sport': 'Посетите спортивное мероприятие БРСМ.',
    'lucky': 'Посетите мероприятие в свой день рождения.',
    'everywhere': 'Посетите мероприятия трёх разных направлений за один месяц.',
    'fighter': 'Отработайте один студенческий отряд.',
    'commander': 'Отработайте три студенческих отряда.',
    'pride': 'Отработайте 36 календарных дней в студенческих отрядах.',
}
WELCOME_GUEST_CAPTION = 'Здравствуйте! Это бот БРСМ ГРГУ. Оформите цифровой членский билет, записывайтесь на мероприятия и собирайте медали'
MONTHS_GENITIVE = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
]


def escape(value):
    return html.escape(str(value if value is not None else ''), quote=True)


def app_link(go=None, event_id=None):
    if not go:
        return APP_URL + '/'
    if go == 'event' and isinstance(event_id, int) and not isinstance(event_id, bool) and event_id > 0:
        return f'{APP_URL}/?go=event&id={event_id}'
    return f'{APP_URL}/?go={quote(str(go), safe="")}'


def web_app_button(text, go, event_id=None):
    return {'text': text, 'web_app': {'url': app_link(go, event_id)}}


def url_button(text, url):
    return {'text': text, 'url': url}


def keyboard(rows):
    return {'inline_keyboard': rows}


def truncate_message(text, limit=MAX_TEXT):
    if len(text) <= limit:
        return text
    cut = text[:limit - 1]
    last_lt = cut.rfind('<')
    last_gt = cut.rfind('>')
    if last_lt > last_gt:
        cut = cut[:last_lt]
    amp = cut.rfind('&')
    semi = cut.rfind(';')
    if amp > semi:
        tail = cut[amp:]
        if ' ' not in tail and '<' not in tail:
            cut = cut[:amp]
    return cut.rstrip() + '…'


def parse_utc(value):
    text = str(value or '').strip()
    if not text:
        return None
    if text.endswith('Z'):
        text = text[:-1] + '+00:00'
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def format_minsk_datetime(value):
    parsed = parse_utc(value)
    if parsed is None:
        return escape(value)
    minsk = parsed.astimezone(timezone(timedelta(hours=3)))
    return f'{minsk.day} {MONTHS_GENITIVE[minsk.month - 1]} {minsk.year}, {minsk:%H:%M}'


def commands_for(roles):
    result = [dict(item) for item in COMMANDS]
    if 'organizer' in roles or 'admin' in roles:
        result.append(dict(SCAN_COMMAND))
    if 'admin' in roles:
        result.append(dict(ADMIN_COMMAND))
    return result


def commands_text(commands):
    return '\n'.join(f'/{item["command"]} — {escape(item["description"])}' for item in commands)


def event_block(event):
    title = escape(event.get('title', ''))
    starts = format_minsk_datetime(event.get('starts_at', ''))
    location = escape(event.get('location', ''))
    return f'<b>{title}</b>\n📅 {starts}\n📍 {location}'


def welcome_guest_message():
    return WELCOME_GUEST_CAPTION, keyboard([[web_app_button('Оформить билет', 'register')]])


def welcome_registered_message(name, nearest_event=None, event_id=None):
    text = f'С возвращением, <b>{escape(name)}</b>!'
    rows = []
    if event_id:
        if nearest_event:
            text += '\n\nВы открыли мероприятие:\n' + event_block(nearest_event)
        else:
            text += '\n\nОткрываем выбранное мероприятие в приложении.'
        rows.append([web_app_button('Открыть мероприятие', 'event', event_id)])
        rows.append([web_app_button('Открыть кабинет', 'cabinet'), web_app_button('Поддержка', 'support')])
    else:
        if nearest_event:
            text += '\n\nБлижайшее мероприятие:\n' + event_block(nearest_event)
        else:
            text += '\n\nСейчас нет запланированных мероприятий. Загляните в приложение, чтобы записаться на новые.'
        rows.append([web_app_button('Открыть кабинет', 'cabinet'), web_app_button('Поддержка', 'support')])
    return truncate_message(text), keyboard(rows)


def ticket_message():
    return 'Ваш членский билет', keyboard([[web_app_button('Показать QR', 'ticket')]])


def events_message(events):
    rows = [[web_app_button('Все мероприятия', 'events')]]
    if not events:
        return 'Пока нет запланированных мероприятий. Загляните позже', keyboard(rows)
    blocks = [event_block(event) for event in events[:3]]
    text = 'Ближайшие мероприятия:\n\n' + '\n\n'.join(blocks)
    return truncate_message(text), keyboard(rows)


def achievements_message(earned_count, total, upcoming=None):
    text = f'Получено {earned_count} из {total}'
    if upcoming:
        text += '\n\nБлижайшая медаль:\n<b>' + escape(upcoming.get('title', '')) + '</b>'
        condition = escape(upcoming.get('condition', ''))
        if condition:
            text += '\n' + condition
        text += f'\nПрогресс: {int(upcoming.get("have", 0))} из {int(upcoming.get("need", 0))}'
    else:
        text += '\n\nВсе медали получены!'
    return truncate_message(text), keyboard([[web_app_button('Открыть достижения', 'achievements')]])


def support_message():
    rows = [
        [web_app_button('Написать в приложении', 'support')],
        [url_button('Написать в Telegram', 'https://t.me/' + SUPPORT_USERNAME)],
    ]
    return 'Нужна помощь? Напишите нам', keyboard(rows)


def help_message(commands):
    text = 'Что умеет бот:\n\n' + commands_text(commands)
    return truncate_message(text), keyboard([[web_app_button('Открыть кабинет', 'cabinet')]])


def unknown_message(commands):
    text = 'Я пока понимаю только команды. Вот что я умею\n\n' + commands_text(commands)
    return truncate_message(text), keyboard([[web_app_button('Открыть кабинет', 'cabinet')]])


def need_register_message():
    return 'Сначала оформите билет', keyboard([[web_app_button('Оформить билет', 'register')]])


def scan_message():
    return 'Сканер QR-кодов', keyboard([[web_app_button('Открыть сканер', 'scanner')]])


def admin_message():
    return 'Панель администратора', keyboard([[web_app_button('Открыть панель', 'admin')]])


def no_access_message(role):
    text = 'Команда доступна только администраторам' if role == 'admin' else 'Команда доступна только организаторам'
    return text, keyboard([[web_app_button('Открыть кабинет', 'cabinet')]])


def reminder_message(event, kind):
    title = escape(event.get('title', ''))
    when_line = 'Через 1 час' if kind == '1h' else 'Завтра'
    starts = format_minsk_datetime(event.get('starts_at', ''))
    location = escape(event.get('location', ''))
    text = f'🗓 Мероприятие скоро\n\n<b>{title}</b>\n📅 {starts}\n📍 {location}\n{when_line}'
    event_id = event.get('id')
    rows = []
    if isinstance(event_id, int) and not isinstance(event_id, bool) and event_id > 0:
        rows.append([web_app_button('Открыть мероприятие', 'event', event_id)])
    return truncate_message(text), keyboard(rows)


def achievement_message(code, title):
    condition = escape(ACHIEVEMENT_CONDITIONS.get(code, ''))
    text = f'🏅 Новая медаль\n\n<b>{escape(title)}</b>'
    if condition:
        text += '\n' + condition
    return truncate_message(text), keyboard([[web_app_button('Мои достижения', 'achievements')]])


def _event_action_keyboard(event):
    event_id = event.get('id')
    rows = []
    if isinstance(event_id, int) and not isinstance(event_id, bool) and event_id > 0:
        rows.append([web_app_button('Открыть мероприятие', 'event', event_id)])
    return keyboard(rows)


def team_signup_message(event, captain_name=None):
    text = '🎟 Вас записали на мероприятие\n\n' + event_block(event)
    if captain_name:
        text += f'\n👤 Записал(а): <b>{escape(captain_name)}</b>'
    return truncate_message(text), _event_action_keyboard(event)


def team_removed_message(event, captain_name=None):
    text = '🚫 Вы больше не записаны на мероприятие\n\n' + event_block(event)
    if captain_name:
        text += f'\n👤 Убрал(а): <b>{escape(captain_name)}</b>'
    return truncate_message(text), _event_action_keyboard(event)
