#!/bin/sh
# 证书续期 —— 放进 crontab 每天跑两次
#
# 安装：
#   crontab -e
#   0 3,15 * * * /path/to/erpTemplate/deploy/certbot/renew.sh >> /path/to/erpTemplate/deploy/certbot/renew.log 2>&1
#
# ★ certbot 的续期是「到期前 30 天内才真正续」，
#   所以跑得再勤也不浪费 —— 只是真正续期时会触发 nginx reload。
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "[$(date '+%F %T')] 开始检查证书续期"

if ! docker compose -f "$SCRIPT_DIR/docker-compose.certbot.yml" ps --status running 2>/dev/null | grep -q certbot; then
  # certbot 服务没起 → 用一次性容器跑 renew
  docker compose -f "$SCRIPT_DIR/docker-compose.certbot.yml" run --rm --entrypoint "certbot renew --webroot -w /var/www/certbot" certbot
else
  docker compose -f "$SCRIPT_DIR/docker-compose.certbot.yml" exec -T certbot certbot renew --webroot -w /var/www/certbot
fi

# 续期成功 → 重载 nginx 让新证书生效
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "web"; then
  docker restart "$(docker ps --format '{{.Names}}' | grep 'web' | head -1)" || true
  echo "[$(date '+%F %T')] 已重载 nginx"
fi

echo "[$(date '+%F %T')] 完成"
