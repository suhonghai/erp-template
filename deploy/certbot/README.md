# HTTPS 证书（certbot 容器化）

webroot 模式：证书落盘到 `conf/`，nginx 直接读；续期由 cron 驱动。

## 首次申请

```bash
# 1) 域名解析到本机，确认 80 端口可达
# 2) 先用一个只监听 80 的 nginx 把 webroot 目录暴露出去（ACME 校验用）
# 3) 申请证书
docker compose -f deploy/certbot/docker-compose.certbot.yml run --rm certbot \
  certonly --webroot --webroot-path /var/www/certbot \
  -d your-domain.com -d www.your-domain.com \
  --email you@example.com --agree-tos --no-eff-email
```

证书在 `deploy/certbot/conf/live/your-domain.com/`（`cert.pem` + `privkey.pem`）。

## nginx 配置

改 `deploy/nginx.conf.template`：

```nginx
listen 443 ssl;
ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
```

并把 80 端口改成 301 跳转到 443（ACME 校验除外）。

## 自动续期

```bash
crontab -e
0 3,15 * * * /path/to/erpTemplate/deploy/certbot/renew.sh >> /path/to/erpTemplate/deploy/certbot/renew.log 2>&1
```

certbot 只在证书到期前 30 天内才真正续期，跑得勤不浪费。
