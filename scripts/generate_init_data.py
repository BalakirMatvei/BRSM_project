import argparse
import hashlib
import hmac
import json
import os
import time
from urllib.parse import urlencode


def generate_init_data(tg_id, bot_token, first_name='Тест', last_name='', username=None, start_param=None, auth_date=None):
    user = {'id': int(tg_id), 'first_name': first_name, 'last_name': last_name}
    if username:
        user['username'] = username
    pairs = {
        'auth_date': str(int(time.time()) if auth_date is None else auth_date),
        'query_id': f'AAH{int(tg_id) % 1000000}',
        'user': json.dumps(user, ensure_ascii=False, separators=(',', ':')),
    }
    if start_param:
        pairs['start_param'] = start_param
    check_string = '\n'.join(f'{key}={value}' for key, value in sorted(pairs.items()))
    secret_key = hmac.new(b'WebAppData', bot_token.encode('utf-8'), hashlib.sha256).digest()
    pairs['hash'] = hmac.new(secret_key, check_string.encode('utf-8'), hashlib.sha256).hexdigest()
    return urlencode(pairs)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--tg-id', type=int, required=True)
    parser.add_argument('--token', default=os.environ.get('BOT_TOKEN', ''))
    parser.add_argument('--first-name', default='Тест')
    parser.add_argument('--last-name', default='')
    parser.add_argument('--username', default=None)
    parser.add_argument('--start-param', default=None)
    args = parser.parse_args()
    if not args.token:
        raise SystemExit('BOT_TOKEN не задан')
    print(generate_init_data(args.tg_id, args.token, args.first_name, args.last_name, args.username, args.start_param))


if __name__ == '__main__':
    main()
