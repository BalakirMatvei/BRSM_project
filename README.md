# БРСМ — Telegram Mini App (Cloudflare Workers + D1)

Регистрация и личный кабинет участников БРСМ: Flask на Cloudflare Python Workers, данные в Cloudflare D1, статика через Workers Static Assets.

## Структура

- `src/worker.py` — Flask-приложение для Cloudflare Python Workers (WSGI-адаптер `workers-runtime-sdk`):
  - `GET /api/profile`, `POST /api/profile` — чтение/сохранение профиля; `tg_id` берётся только из подписанного Telegram `initData` (`Authorization: tma <initData>`), D1 binding `DB`;
  - `GET /healthz` — проверка работоспособности;
  - серверная валидация: ФИО (минимум 2 слова), билет строго 6 цифр, телефон `375XXXXXXXXX`, курс 1–4, уникальность номера билета.
- `public/register.html` — страница регистрации (`/register`), после сохранения переходит в `/cabinet`.
- `public/cabinet.html` — личный кабинет зарегистрированного пользователя (`/cabinet`): билет, данные профиля, кнопка редактирования.
- `public/_redirects` — корень `/` перенаправляет на `/register`.
- `schema.sql` — схема D1 (`profiles` + уникальный индекс по билету).
- `wrangler.jsonc`, `pyproject.toml`, `package.json` — конфигурация и скрипты.
- `app.py`, `templates/*.html`, `brsm.db` — старая локальная версия для просмотра вёрстки, в деплое не участвует.

## Деплой на Cloudflare (один раз настроить)

Нужны: [Node.js](https://nodejs.org), [uv](https://docs.astral.sh/uv/), аккаунт Cloudflare и токен бота из @BotFather.

```sh
npm install
uv sync
uv run pywrangler login

# 1. Создать D1-базу
uv run pywrangler d1 create brsm
# взять database_id из вывода и заменить им "00000000-0000-0000-0000-000000000000" в wrangler.jsonc

# 2. Применить схему к удалённой базе
uv run pywrangler d1 execute brsm --remote --file=schema.sql

# 3. Токен бота как секрет Worker'а
uv run pywrangler secret put BOT_TOKEN

# 4. Выложить
uv run pywrangler deploy
```

После деплоя приложение доступно по адресу `https://brsm-mini-app.<subdomain>.workers.dev` (или свой домен в настройках Worker):
- `/` → редирект на `/register`;
- `/register` — регистрация;
- `/cabinet` — личный кабинет.

Этот HTTPS-адрес укажи в @BotFather как URL Mini App / кнопки меню бота. Авторизация (`initData`) работает для любого устройства — данные привязаны к `tg_id` пользователя в D1, а не к устройству.

## Локальная разработка (рантайм Cloudflare)

```sh
cp .dev.vars.example .dev.vars   # вписать свой BOT_TOKEN
npm run db:init:local
npm run dev                      # http://localhost:8787
```

Проверка API без Telegram: `curl http://localhost:8787/healthz` → `{"status":"ok"}`, а `curl http://localhost:8787/api/profile` без подписи → `401`. Полный сценарий (регистрация → кабинет) тестируется в Telegram после деплоя: вне Telegram `initData` отсутствует, и страницы показывают «Откройте приложение через Telegram».

## Просмотр вёрстки без Cloudflare

```sh
.venv/bin/python app.py
```

`http://127.0.0.1:5001/register` и `/cabinet` — только локальный Flask старой версии (без Telegram-авторизации и D1).
