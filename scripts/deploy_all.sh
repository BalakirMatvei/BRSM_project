#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ -d /opt/homebrew/bin ]; then
  export PATH="/opt/homebrew/bin:$PATH"
fi

fail() {
  printf 'Ошибка: %s\n' "$1" >&2
  exit 1
}

for tool in node npx uv python3 curl; do
  command -v "$tool" >/dev/null 2>&1 || fail "Не найден инструмент $tool. Установите его и повторите запуск"
done

if ! npx --yes wrangler whoami --json >/dev/null 2>&1; then
  printf 'Не удалось авторизоваться в Cloudflare.\nВыполните: npx wrangler login\nИли задайте переменные CLOUDFLARE_API_TOKEN и CLOUDFLARE_ACCOUNT_ID.\n' >&2
  exit 1
fi

DB_NAME="$(node -e 'const fs=require("fs");let s=fs.readFileSync("wrangler.jsonc","utf8").replace(/\/\/.*$/gm,"");const c=JSON.parse(s);const d=c.d1_databases&&c.d1_databases[0];if(!d||!d.database_name)process.exit(1);process.stdout.write(d.database_name);')" || fail "Не удалось прочитать имя базы из wrangler.jsonc"
APP_URL="$(python3 -c 'import re,sys; t=open("src/bot_messages.py",encoding="utf-8").read(); m=re.search(r"APP_URL\s*=\s*[\x27\"]([^\x27\"]+)[\x27\"]",t); sys.stdout.write((m.group(1) if m else "").rstrip("/"))')" || fail "Не удалось прочитать APP_URL из src/bot_messages.py"
[ -n "$APP_URL" ] || fail "APP_URL не найден в src/bot_messages.py"

WEBHOOK_SECRET_VALUE="${WEBHOOK_SECRET:-}"
QR_SECRET_VALUE=""
cleanup() {
  unset WEBHOOK_SECRET_VALUE QR_SECRET_VALUE 2>/dev/null || true
}
trap cleanup EXIT

raw_secrets="$(npx --yes wrangler secret list --format json 2>/dev/null)" || fail "Не удалось получить список секретов Worker"
secret_names="$(printf '%s' "$raw_secrets" | node -e '
let s = "";
process.stdin.on("data", d => { s += d; }).on("end", () => {
  const i = s.indexOf("[");
  const j = s.lastIndexOf("]");
  try {
    const data = JSON.parse(i >= 0 && j > i ? s.slice(i, j + 1) : s);
    if (!Array.isArray(data)) process.exit(1);
    process.stdout.write(data.map(item => item && item.name ? item.name : "").filter(Boolean).join("\n"));
  } catch (err) {
    process.exit(1);
  }
});
')" || fail "Не удалось разобрать список секретов Worker"

has_secret() {
  printf '%s\n' "$secret_names" | grep -Fxq "$1"
}

put_secret() {
  local name="$1"
  local value="$2"
  printf '%s\n' "$value" | npx --yes wrangler secret put "$name" >/dev/null 2>&1 || fail "Не удалось сохранить секрет $name"
}

if has_secret WEBHOOK_SECRET; then
  if [ -n "$WEBHOOK_SECRET_VALUE" ]; then
    if [ "${UPDATE_WEBHOOK_SECRET:-0}" = "1" ]; then
      put_secret WEBHOOK_SECRET "$WEBHOOK_SECRET_VALUE"
      printf 'Секрет WEBHOOK_SECRET обновлён\n'
    else
      printf 'Секрет WEBHOOK_SECRET уже задан, используется значение из окружения\n'
    fi
  else
    WEBHOOK_SECRET_VALUE="$(python3 -c 'import secrets;print(secrets.token_urlsafe(32))')"
    put_secret WEBHOOK_SECRET "$WEBHOOK_SECRET_VALUE"
    printf 'Секрет WEBHOOK_SECRET обновлён для текущего запуска\n'
  fi
else
  if [ -z "$WEBHOOK_SECRET_VALUE" ]; then
    WEBHOOK_SECRET_VALUE="$(python3 -c 'import secrets;print(secrets.token_urlsafe(32))')"
  fi
  put_secret WEBHOOK_SECRET "$WEBHOOK_SECRET_VALUE"
  printf 'Секрет WEBHOOK_SECRET создан\n'
fi
[ -n "$WEBHOOK_SECRET_VALUE" ] || fail "Не удалось получить WEBHOOK_SECRET"

if has_secret QR_SECRET; then
  printf 'Секрет QR_SECRET уже задан, не изменяю\n'
else
  QR_SECRET_VALUE="$(python3 -c 'import secrets;print(secrets.token_urlsafe(32))')"
  put_secret QR_SECRET "$QR_SECRET_VALUE"
  printf 'Секрет QR_SECRET создан\n'
fi
unset QR_SECRET_VALUE

printf 'Применение миграций к базе %s\n' "$DB_NAME"
for file in "$ROOT"/migrations/*.sql; do
  [ -e "$file" ] || continue
  name="$(basename "$file")"
  output=""
  if output="$(npx --yes wrangler d1 execute "$DB_NAME" --remote --file="$file" --yes 2>&1)"; then
    printf 'Миграция %s: применена\n' "$name"
  else
    if printf '%s' "$output" | grep -qiE 'duplicate column name|already exists'; then
      printf 'Миграция %s: уже применена\n' "$name"
    else
      printf '%s\n' "$output" >&2
      fail "Не удалось применить миграцию $name"
    fi
  fi
done

printf 'Деплой Worker\n'
uv run pywrangler deploy || fail "Деплой Worker не выполнен"

setup_ok=0
setup_attempts=15
attempt=1
while [ "$attempt" -le "$setup_attempts" ]; do
  response="$(curl -sS -m 20 -w '\n%{http_code}' -X POST "$APP_URL/bot/setup" -H "X-Setup-Secret: $WEBHOOK_SECRET_VALUE" -H 'Content-Type: application/json' -d '{}' 2>/dev/null || true)"
  http_code="${response##*$'\n'}"
  response_body="${response%$'\n'*}"
  if [ "$http_code" = "200" ]; then
    if printf '%s' "$response_body" | node -e '
let s = "";
process.stdin.on("data", d => { s += d; }).on("end", () => {
  try {
    const data = JSON.parse(s);
    process.exit(data && data.ok === true ? 0 : 1);
  } catch (err) {
    process.exit(1);
  }
});
'; then
      setup_ok=1
      break
    fi
  fi
  if [ "$attempt" -lt "$setup_attempts" ]; then
    sleep 2
  fi
  attempt=$((attempt + 1))
done

if [ "$setup_ok" -ne 1 ]; then
  printf 'Ответ /bot/setup: %s\n' "$(printf '%s' "$response_body" | head -c 600)" >&2
  fail "Не удалось настроить бота после $setup_attempts попыток"
fi
printf 'Настройка бота выполнена\n'

status_body="$(curl -sS -m 20 "$APP_URL/bot/status" -H "X-Setup-Secret: $WEBHOOK_SECRET_VALUE" 2>/dev/null)" || fail "Не удалось получить статус бота"
printf '%s' "$status_body" | node -e '
let s = "";
process.stdin.on("data", d => { s += d; }).on("end", () => {
  let data;
  try {
    data = JSON.parse(s);
  } catch (err) {
    console.error("Не удалось разобрать ответ /bot/status");
    process.exit(1);
  }
  if (!data || !data.ok) {
    console.error("Статус бота недоступен");
    process.exit(1);
  }
  const webhook = data.webhook || {};
  const name = (data.name || "") + (data.username ? " (@" + data.username + ")" : "");
  console.log("Бот: " + (name || "неизвестно"));
  console.log("Webhook: " + (webhook.url || "не задан"));
  console.log("Ожидающих обновлений: " + (webhook.pending_update_count || 0));
  if (webhook.last_error_message) {
    const date = webhook.last_error_date ? " (" + new Date(webhook.last_error_date * 1000).toISOString() + ")" : "";
    console.log("Ошибка: " + webhook.last_error_message + date);
  } else {
    console.log("Ошибки webhook: нет");
  }
});
' || fail "Не удалось вывести статус бота"
