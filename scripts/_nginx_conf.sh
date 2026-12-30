#!/usr/bin/env bash
#
# ★ 宿主机 Nginx 反代配置生成 —— 被 scripts/server-init.sh source。
#
#   单独拆出来是因为同一份配置有两个用途：
#     1. server-init.sh 安装时写进 /etc/nginx/conf.d/erp.conf
#     2. `server-init.sh --print-nginx-conf` 直接打到 stdout，
#        供「nginx 部署在别处」或「先 nginx -t 验证」使用
#
#   用到的变量（调用方负责准备好）：
#     SSL_MODE     self-signed | letsencrypt | none
#     DOMAIN       站点域名，空表示不按域名跳转（用 IP/hosts 访问）
#     HTTP_PORT    宿主 nginx 的 HTTP 端口
#     HTTPS_PORT   宿主 nginx 的 HTTPS 端口
#     WEB_PORT     web 容器在宿主上的端口（反代目标）
#     CERTBOT_DIR  ACME webroot 目录（宿主路径）
#     SSL_DIR      自签证书存放目录
#     ROOT         仓库根目录
#   输出：
#     CERT_FILE / KEY_FILE   证书与私钥路径
#     NGINX_CONF             完整的 nginx 配置文本

# 证书路径只取决于 SSL_MODE 和 DOMAIN
resolve_cert_paths() {
  case "$SSL_MODE" in
    none)        CERT_FILE=""; KEY_FILE="" ;;
    self-signed) CERT_FILE="${SSL_DIR}/erp-selfsigned.crt"
                 KEY_FILE="${SSL_DIR}/erp-selfsigned.key" ;;
    letsencrypt) CERT_FILE="${ROOT}/deploy/certbot/conf/live/${DOMAIN}/fullchain.pem"
                 KEY_FILE="${ROOT}/deploy/certbot/conf/live/${DOMAIN}/privkey.pem" ;;
  esac
}

# 生成 NGINX_CONF
generate_nginx_conf() {
  local proxy_block acme_block

  # ★ 转发头处理（详见 frontend/nginx.conf.template 的说明）：
  #   X-Forwarded-For 必须**追加**（$proxy_add_x_forwarded_for）—— 后端用 native 策略，
  #   Tomcat 从 XFF 链从右往左剥掉受信地址、取最右的非受信地址当客户端 IP，
  #   客户端伪造的最左值会被自动忽略；覆盖会把链压成「反代自己的 IP」，
  #   Tomcat 找不到非受信地址 → 回落到 peer → 全员同一个 IP → 撞登录限流。
  #   Forwarded 必须清空（空串 = 不发给上游）：Tomcat 不消费它，
  #   而 ClientIpResolver 优先读它 —— 不清就留了一条伪造通道。
  #   X-Forwarded-Host / -Port 覆盖：Tomcat native 会用它们改写 serverName / serverPort。
  proxy_block="    location / {
        proxy_pass http://127.0.0.1:${WEB_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Port \$server_port;
        # 空串 = 不发给上游：清掉客户端自带的 Forwarded
        proxy_set_header Forwarded \"\";
        proxy_read_timeout 120s;
        client_max_body_size 100M;
    }"

  # ★ ACME 挑战路径必须由 nginx 从 webroot 目录直接提供文件 ——
  #   certbot 用 webroot 模式做 HTTP-01 验证，靠的就是这个 location。
  #   少了它，证书签不下来（certbot 会一直验证失败）。
  acme_block="    location /.well-known/acme-challenge/ {
        root ${CERTBOT_DIR};
        default_type \"text/plain\";
    }"

  if [ "$SSL_MODE" = "none" ]; then
    NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name ${DOMAIN:-_};

    ${acme_block}

${proxy_block}
}"
  elif [ -z "$DOMAIN" ]; then
    # 没给域名 —— 不做 https 跳转，直接用 IP/hosts 访问
    NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name _;

    ${acme_block}

${proxy_block}
}

server {
    listen ${HTTPS_PORT} ssl;
    server_name _;

    ssl_certificate     ${CERT_FILE};
    ssl_certificate_key ${KEY_FILE};
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:ERP:10m;
    ssl_session_timeout 1d;
    ssl_prefer_server_ciphers off;

${proxy_block}
}"
  else
    NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name ${DOMAIN};

    ${acme_block}

    location / {
        return 301 https://${DOMAIN}\$request_uri;
    }
}

server {
    listen ${HTTPS_PORT} ssl;
    server_name ${DOMAIN};

    ssl_certificate     ${CERT_FILE};
    ssl_certificate_key ${KEY_FILE};
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:ERP:10m;
    ssl_session_timeout 1d;
    ssl_prefer_server_ciphers off;

${proxy_block}
}"
  fi
}
