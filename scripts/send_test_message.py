import json
import os
import sys
from urllib.request import Request, urlopen


def main():
    token = os.environ.get('BOT_TOKEN', '').strip()
    chat_id = os.environ.get('CHAT_ID', '').strip()
    if not token or not chat_id:
        print('Не заданы переменные окружения BOT_TOKEN и CHAT_ID', file=sys.stderr)
        sys.exit(2)
    text = os.environ.get('MESSAGE', 'Тестовое напоминание БРСМ: мероприятие начнётся через 1 час.')
    payload = json.dumps({'chat_id': chat_id, 'text': text}, ensure_ascii=False).encode('utf-8')
    request = Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=payload,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urlopen(request, timeout=15) as response:
            body = response.read().decode('utf-8', 'replace')
            print(body)
            data = json.loads(body)
            sys.exit(0 if data.get('ok') else 1)
    except Exception as exc:
        print(f'Ошибка отправки: {exc}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
