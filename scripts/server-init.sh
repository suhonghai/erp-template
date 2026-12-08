#!/usr/bin/env bash
#
# ★ ERP 服务器首次初始化
#
# 用法：
#   sudo bash scripts/server-init.sh --dry-run
#   sudo bash scripts/server-init.sh
#   sudo bash scripts/server-init.sh --domain erp.example.com --email ops@example.com --ssl letsencrypt
#
# 常用参数：
#   --domain <域名>       站点域名（letsencrypt 模式必填）
#   --email <邮箱>        证书联系人（letsencrypt 模式必填）
#   --ssl <模式>          self-signed | letsencrypt | none（默认 self-signed）
#   --deploy-dir <目录>   代码部署目录（默认 /opt/erp）
#   --data-dir <目录>     数据目录（默认 /var/lib/erp）
#   --backup-dir <目录>   备份根目录（默认 /var/backups/erp）
#   --http-port <端口>    宿主 nginx 对外 HTTP 端口（默认 80）
#   --https-port <端口>   宿主 nginx 对外 HTTPS 端口（默认 443）
#   --web-port <端口>     web 容器对外端口（默认读 deploy/.env，取 80）
#   --api-port <端口>     server 容器对外端口（默认读 deploy/.env，取 8080）
#   --ssh-port <端口>     SSH 端口（防火墙放行用，默认 22）
#   --skip-docker         跳过 Docker 安装
#   --skip-nginx          跳过 Nginx 安装
#   --skip-firewall       跳过防火墙配置
#   --skip-swap           跳过 swap 创建
#   --skip-sysctl         跳过内核参数调优
#   --skip-cert           跳过证书准备
#   --yes                 所有确认一律跳过（★ 破坏性操作会直接执行）
#   --dry-run             只打印将要执行的命令，不真执行
#   -h, --help            显示本帮助
#
# 环境变量：
#   ERP_INIT_DOMAIN / ERP_INIT_EMAIL / ERP_INIT_SSL
#   ERP_INIT_DEPLOY_DIR / ERP_INIT_DATA_DIR / ERP_INIT_BACKUP_DIR
#   ERP_INIT_HTTP_PORT / ERP_INIT_HTTPS_PORT / ERP_INIT_SSH_PORT
#
# 依赖：bash、curl、openssl（自签证书）、systemctl（systemd 发行版）
# ★ 本脚本不硬编码任何密码 / 密钥；证书私钥只落在本机，权限 600。
# ★ 本脚本不会改你的业务代码，只改服务器环境。
# ★ 端口：web / server 容器端口跟 deploy/.env.release.example 一致（WEB_PORT=80、API_PORT=8080），
#   但宿主 nginx 要占 80 / 443 —— 两者不能撞。装宿主 nginx 前请把 deploy/.env 的
#   WEB_PORT 改成空闲端口（比如 8092），脚本会检查并拦下来。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/_common.sh
. "$ROOT/scripts/_common.sh"

ENV_FILE="${ERP_ENV_FILE:-$ROOT/deploy/.env}"
CERTBOT_COMPOSE="$ROOT/deploy/certbot/docker-compose.certbot.yml"

DOMAIN="${ERP_INIT_DOMAIN:-}"
EMAIL="${ERP_INIT_EMAIL:-}"
SSL_MODE="${ERP_INIT_SSL:-self-signed}"
DEPLOY_DIR="${ERP_INIT_DEPLOY_DIR:-/opt/erp}"
DATA_DIR="${ERP_INIT_DATA_DIR:-/var/lib/erp}"
BACKUP_DIR="${ERP_INIT_BACKUP_DIR:-/var/backups/erp}"
CERTBOT_DIR="${ERP_INIT_CERTBOT_DIR:-$ROOT/deploy/certbot/webroot}"
SSL_DIR="${ERP_INIT_SSL_DIR:-/etc/nginx/ssl}"
NGINX_CONF_DIR="/etc/nginx/conf.d"
NGINX_SITE_CONF="${NGINX_CONF_DIR}/erp.conf"
HTTP_PORT="${ERP_INIT_HTTP_PORT:-80}"
HTTPS_PORT="${ERP_INIT_HTTPS_PORT:-443}"
SSH_PORT="${ERP_INIT_SSH_PORT:-22}"
WEB_PORT=""
API_PORT=""
ASSUME_YES=false
SKIP_DOCKER=false
SKIP_NGINX=false
SKIP_FIREWALL=false
SKIP_SWAP=false
SKIP_SYSCTL=false
SKIP_CERT=false

usage() {
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

# ------------------------------------------------------------ 参数解析
while [ $# -gt 0 ]; do
  case "$1" in
    --domain)
      shift; [ $# -gt 0 ] || die "--domain 需要一个域名"
      DOMAIN="$1"
      ;;
    --email)
      shift; [ $# -gt 0 ] || die "--email 需要一个邮箱"
      EMAIL="$1"
      ;;
    --ssl)
      shift; [ $# -gt 0 ] || die "--ssl 需要 self-signed | letsencrypt | none"
      SSL_MODE="$1"
      ;;
    --deploy-dir)
      shift; [ $# -gt 0 ] || die "--deploy-dir 需要一个目录"
      DEPLOY_DIR="$1"
      ;;
    --data-dir)
      shift; [ $# -gt 0 ] || die "--data-dir 需要一个目录"
      DATA_DIR="$1"
      ;;
    --backup-dir)
      shift; [ $# -gt 0 ] || die "--backup-dir 需要一个目录"
      BACKUP_DIR="$1"
      ;;
    --certbot-dir)
      shift; [ $# -gt 0 ] || die "--certbot-dir 需要一个目录"
      CERTBOT_DIR="$1"
      ;;
    --http-port)
      shift; [ $# -gt 0 ] || die "--http-port 需要一个端口"
      HTTP_PORT="$1"
      ;;
    --https-port)
      shift; [ $# -gt 0 ] || die "--https-port 需要一个端口"
      HTTPS_PORT="$1"
      ;;
    --web-port)
      shift; [ $# -gt 0 ] || die "--web-port 需要一个端口"
      WEB_PORT="$1"
      ;;
    --api-port)
      shift; [ $# -gt 0 ] || die "--api-port 需要一个端口"
      API_PORT="$1"
      ;;
    --ssh-port)
      shift; [ $# -gt 0 ] || die "--ssh-port 需要一个端口"
      SSH_PORT="$1"
      ;;
    --skip-docker)   SKIP_DOCKER=true ;;
    --skip-nginx)    SKIP_NGINX=true ;;
    --skip-firewall) SKIP_FIREWALL=true ;;
    --skip-swap)     SKIP_SWAP=true ;;
    --skip-sysctl)   SKIP_SYSCTL=true ;;
    --skip-cert)     SKIP_CERT=true ;;
    --yes|-y)        ASSUME_YES=true ;;
    --dry-run)       DRY_RUN=true ;;
    -h|--help)       usage; exit 0 ;;
    *)               err "未知参数：$1"; usage; exit 1 ;;
  esac
  shift
done

case "$SSL_MODE" in
  self-signed|letsencrypt|none) ;;
  *) die "--ssl 只接受 self-signed | letsencrypt | none，收到：${SSL_MODE}" ;;
esac

for p in "$HTTP_PORT" "$HTTPS_PORT" "$SSH_PORT"; do
  case "$p" in
    ""|*[!0-9]*) die "端口必须是数字，收到：${p}" ;;
  esac
done

if [ -z "$WEB_PORT" ]; then
  WEB_PORT=$(env_get WEB_PORT 80)
fi
if [ -z "$API_PORT" ]; then
  API_PORT=$(env_get API_PORT 8080)
fi

# 宿主 nginx 和 web 容器不能抢同一个端口（抢了 nginx 会把请求转回自己，死循环）
if [ "$WEB_PORT" = "$HTTP_PORT" ] || [ "$WEB_PORT" = "$HTTPS_PORT" ]; then
  if is_dry; then
    warn "WEB_PORT=${WEB_PORT} 跟宿主 nginx 的端口撞了"
    info "★ 实际部署前请把 deploy/.env 里的 WEB_PORT 改成空闲端口（比如 8092）"
  else
    die "WEB_PORT=${WEB_PORT} 跟宿主 nginx 的端口冲突（宿主 nginx 要占 ${HTTP_PORT}/${HTTPS_PORT}）。
     请先改 deploy/.env：WEB_PORT=8092（任意空闲端口），再重跑本脚本。
     （WEB_PORT 默认 80 跟 .env.release.example 一致，那是给「不装宿主 nginx、只用容器自带
       nginx」的部署方式用的；装宿主 nginx 就必须让开 80/443）"
  fi
fi

if [ "$SSL_MODE" = "letsencrypt" ] && [ "$SKIP_CERT" = false ]; then
  [ -n "$DOMAIN" ] || die "--ssl letsencrypt 需要 --domain"
  [ -n "$EMAIL" ]  || die "--ssl letsencrypt 需要 --email"
fi

# ------------------------------------------------------------ 小工具
SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

# 破坏性操作前的确认；--yes 直接放行；dry-run 不打扰
need_confirm() {
  local prompt="$1"
  if is_dry; then
    printf '  %s[dry-run]%s 本来要问你：%s\n' "${C_YEL}" "${C_OFF}" "$prompt"
    return 0
  fi
  if [ "$ASSUME_YES" = true ]; then
    info "已用 --yes 跳过确认：${prompt}"
    return 0
  fi
  if confirm "${prompt} 输入 yes 继续："; then
    return 0
  fi
  die "已取消"
}

# 检测发行版包管理器
PKG_MGR=""
detect_pkg_mgr() {
  if command -v apt-get >/dev/null 2>&1; then
    PKG_MGR="apt"
  elif command -v dnf >/dev/null 2>&1; then
    PKG_MGR="dnf"
  elif command -v yum >/dev/null 2>&1; then
    PKG_MGR="yum"
  elif command -v apk >/dev/null 2>&1; then
    PKG_MGR="apk"
  fi
}

pkg_install() {
  local pkgs="$*" mgr="$PKG_MGR"
  if [ -z "$mgr" ]; then
    if is_dry; then
      warn "没识别到包管理器 —— 下面按 apt 打印，实际执行时请按你的发行版替换"
      mgr="apt"
    else
      die "没找到包管理器（apt/dnf/yum/apk），请手工安装：${pkgs}"
    fi
  fi
  case "$mgr" in
    apt)  run $SUDO apt-get update -y
          run $SUDO apt-get install -y $pkgs ;;
    dnf)  run $SUDO dnf install -y $pkgs ;;
    yum)  run $SUDO yum install -y $pkgs ;;
    apk)  run $SUDO apk add --no-cache $pkgs ;;
    *)    die "没找到包管理器（apt/dnf/yum/apk），请手工安装：${pkgs}" ;;
  esac
}

# 写文件（dry-run 只打印）
write_file() {
  local path="$1" content="$2" mode="${3:-644}"
  if is_dry; then
    printf '  %s[dry-run]%s 写入文件：%s\n' "${C_YEL}" "${C_OFF}" "$path"
    printf '%s\n' "$content" | sed 's/^/      | /'
    return 0
  fi
  printf '%s\n' "$content" > "$path"
  chmod "$mode" "$path"
  ok "已写入 ${path}"
}

os_release_field() {
  local key="$1"
  [ -f /etc/os-release ] || return 0
  sed -n "s/^${key}=//p" /etc/os-release | head -n 1 | tr -d '"'
}

# ------------------------------------------------------------ 步骤 0：环境自检
step "步骤 0/8 · 环境自检"

OS_NAME="$(os_release_field PRETTY_NAME)"
[ -n "$OS_NAME" ] || OS_NAME="$(uname -s)"

if is_dry; then
  info "[dry-run] 目标系统：${OS_NAME}"
else
  info "目标系统：${OS_NAME}"
  if [ "$(uname -s)" != "Linux" ]; then
    die "这个脚本只能在 Linux 服务器上跑（当前：$(uname -s)）"
  fi
  if [ "$(id -u)" -ne 0 ] && [ -z "$SUDO" ]; then
    die "需要 root 权限（或装个 sudo）。请用 sudo bash scripts/server-init.sh 重跑"
  fi
  if [ "$(id -u)" -ne 0 ]; then
    info "当前不是 root，将用 sudo 执行特权命令"
  fi
fi

detect_pkg_mgr
if [ -n "$PKG_MGR" ]; then
  ok "包管理器：${PKG_MGR}"
else
  warn "没识别到包管理器（apt/dnf/yum/apk），安装步骤可能需要手工做"
fi

if command -v systemctl >/dev/null 2>&1; then
  ok "systemd 可用"
else
  warn "没有 systemctl（非 systemd 发行版？服务自启命令可能要手工改）"
fi

if is_dry; then
  printf '\n  %s[dry-run]%s 下面只会打印命令，不会真的执行\n' "${C_YEL}" "${C_OFF}"
fi

# ------------------------------------------------------------ 步骤 1：基础工具
step "步骤 1/8 · 基础工具"
pkg_install curl ca-certificates tar
ok "基础工具就绪"

# ------------------------------------------------------------ 步骤 2：Docker
step "步骤 2/8 · 安装 Docker Engine + Compose v2"
if [ "$SKIP_DOCKER" = true ]; then
  info "--skip-docker：跳过"
elif command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  ok "Docker 已就绪（$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '版本未知')，$(compose_version)）"
else
  info "用 Docker 官方安装脚本装 Docker Engine + Compose Plugin"
  run_sh "curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh"
  run $SUDO systemctl enable --now docker
  if command -v docker >/dev/null 2>&1; then
    ok "Docker 已安装"
  else
    warn "Docker 还没出现在 PATH 里 —— 重新登录一次 shell 再试"
  fi
fi

if [ "$SKIP_DOCKER" = false ] && [ -n "$SUDO" ] && [ "$ASSUME_YES" = false ]; then
  # 让非 root 用户能用 docker（deploy.sh 需要）
  local_user="${SUDO_USER:-}"
  if [ -n "$local_user" ] && [ "$local_user" != "root" ]; then
    info "把 ${local_user} 加进 docker 组（免 sudo 跑 deploy.sh）"
    run $SUDO usermod -aG docker "$local_user"
    info "★ 需要重新登录（或执行 newgrp docker）才生效"
  fi
fi

# Docker 日志轮转（防止磁盘被日志撑爆）
if [ "$SKIP_DOCKER" = false ]; then
  DAEMON_JSON=/etc/docker/daemon.json
  if [ -f "$DAEMON_JSON" ] && ! is_dry; then
    info "已有 ${DAEMON_JSON}，不覆盖（要加日志轮转请手工改）"
  else
    write_file "$DAEMON_JSON" '{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}' 644
    run $SUDO systemctl restart docker
  fi
fi

# ------------------------------------------------------------ 步骤 3：Nginx
step "步骤 3/8 · 安装宿主机 Nginx（反代到容器）"
if [ "$SKIP_NGINX" = true ]; then
  info "--skip-nginx：跳过"
elif command -v nginx >/dev/null 2>&1; then
  ok "Nginx 已安装"
else
  pkg_install nginx
  ok "Nginx 已安装"
fi

# ------------------------------------------------------------ 步骤 4：目录
step "步骤 4/8 · 创建目录"
for d in "$DEPLOY_DIR" "$DATA_DIR" "$BACKUP_DIR" "$SSL_DIR"; do
  run $SUDO mkdir -p "$d"
  ok "目录：${d}"
done
case "$CERTBOT_DIR" in
  "$ROOT"/*) run mkdir -p "$CERTBOT_DIR" ;;
  *)         run $SUDO mkdir -p "$CERTBOT_DIR" ;;
esac
ok "目录：${CERTBOT_DIR}"
run $SUDO mkdir -p "$NGINX_CONF_DIR"

# ------------------------------------------------------------ 步骤 5：swap
step "步骤 5/8 · swap（内存不够时防 OOM）"
if [ "$SKIP_SWAP" = true ]; then
  info "--skip-swap：跳过"
elif is_dry; then
  info "[dry-run] 检查内存与 swap，必要时创建 ${DATA_DIR}/swapfile（2G）"
else
  mem_mb=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)
  swap_mb=$(awk '/SwapTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)
  if [ "${mem_mb:-0}" -lt 4096 ] && [ "${swap_mb:-0}" -eq 0 ]; then
    warn "内存 ${mem_mb}MB 且没有 swap —— 建一个 2G swap 文件"
    run_sh "fallocate -l 2G ${DATA_DIR}/swapfile || dd if=/dev/zero of=${DATA_DIR}/swapfile bs=1M count=2048"
    run $SUDO chmod 600 "${DATA_DIR}/swapfile"
    run $SUDO mkswap "${DATA_DIR}/swapfile"
    run $SUDO swapon "${DATA_DIR}/swapfile"
    grep -q "${DATA_DIR}/swapfile" /etc/fstab || run_sh "echo '${DATA_DIR}/swapfile none swap sw 0 0' >> /etc/fstab"
    ok "swap 已创建"
  else
    ok "内存 ${mem_mb}MB / swap ${swap_mb}MB —— 不需要额外 swap"
  fi
fi

# ------------------------------------------------------------ 步骤 6：内核参数
step "步骤 6/8 · 内核参数调优"
if [ "$SKIP_SYSCTL" = true ]; then
  info "--skip-sysctl：跳过"
else
  write_file /etc/sysctl.d/99-erp.conf 'net.core.somaxconn = 1024
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_max_syn_backlog = 2048
fs.file-max = 65535
fs.inotify.max_user_instances = 8192' 644
  run $SUDO sysctl --system
  ok "内核参数已生效"
fi

# ------------------------------------------------------------ 步骤 7：证书
CERT_FILE=""
KEY_FILE=""
step "步骤 7/8 · 准备 HTTPS 证书"

if [ "$SKIP_CERT" = true ]; then
  info "--skip-cert：跳过证书准备"
elif [ "$SSL_MODE" = "none" ]; then
  info "--ssl none：只跑 HTTP"
elif [ "$SSL_MODE" = "self-signed" ]; then
  CERT_FILE="${SSL_DIR}/erp-selfsigned.crt"
  KEY_FILE="${SSL_DIR}/erp-selfsigned.key"
  if [ -f "$CERT_FILE" ] && [ -f "$KEY_FILE" ] && ! is_dry; then
    ok "自签证书已存在：${CERT_FILE}"
  else
    if ! command -v openssl >/dev/null 2>&1; then
      pkg_install openssl
    fi
    info "生成 10 年有效期的自签证书（浏览器会提示不受信任，仅内网/测试用）"
    run_sh "openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
      -keyout ${KEY_FILE} -out ${CERT_FILE} \
      -subj '/C=CN/ST=Local/L=Local/O=ERP/CN=${DOMAIN:-localhost}' \
      -addext 'subjectAltName=DNS:${DOMAIN:-localhost},DNS:localhost,IP:127.0.0.1'"
    run $SUDO chmod 600 "$KEY_FILE"
    run $SUDO chmod 644 "$CERT_FILE"
    ok "自签证书已生成：${CERT_FILE}"
  fi
else
  # letsencrypt —— 走仓库里的 certbot 编排，证书落在 deploy/certbot/conf
  CERTBOT_CONF="$ROOT/deploy/certbot/conf"
  run mkdir -p "$CERTBOT_CONF"
  CERT_FILE="${CERTBOT_CONF}/live/${DOMAIN}/fullchain.pem"
  KEY_FILE="${CERTBOT_CONF}/live/${DOMAIN}/privkey.pem"
  if [ -f "$CERT_FILE" ] && [ -f "$KEY_FILE" ] && ! is_dry; then
    ok "证书已存在：${CERT_FILE}"
  else
    info "申请 Let's Encrypt 证书（webroot 模式，需要域名已解析到本机、${HTTP_PORT} 端口可达）"
    need_confirm "现在向 Let's Encrypt 申请 ${DOMAIN} 的证书？"
    if [ -f "$CERTBOT_COMPOSE" ]; then
      run_sh "docker compose -f ${CERTBOT_COMPOSE} run --rm certbot \
        certonly --webroot --webroot-path /var/www/certbot \
        -d ${DOMAIN} --email ${EMAIL} --agree-tos --no-eff-email"
    else
      warn "仓库里没有 deploy/certbot/docker-compose.certbot.yml，改用一次性 certbot 容器"
      run_sh "docker run --rm \
        -v ${CERTBOT_DIR}:/var/www/certbot \
        -v ${CERTBOT_CONF}:/etc/letsencrypt \
        certbot/certbot certonly --webroot --webroot-path /var/www/certbot \
        -d ${DOMAIN} --email ${EMAIL} --agree-tos --no-eff-email"
    fi
    ok "证书申请完成"
  fi
fi

# ------------------------------------------------------------ 步骤 8：Nginx 配置
step "步骤 8/8 · 生成宿主机 Nginx 反代配置"

PROXY_BLOCK="    location / {
        proxy_pass http://127.0.0.1:${WEB_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
        client_max_body_size 100M;
    }"

ACME_BLOCK="    location /.well-known/acme-challenge/ {
        root ${CERTBOT_DIR};
        default_type \"text/plain\";
    }"

if [ "$SSL_MODE" = "none" ]; then
  NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name ${DOMAIN:-_};

    ${ACME_BLOCK}

${PROXY_BLOCK}
}"
elif [ -z "$DOMAIN" ]; then
  # 没给域名 —— 不做 https 跳转，直接用 IP/hosts 访问
  NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name _;

    ${ACME_BLOCK}

${PROXY_BLOCK}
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

${PROXY_BLOCK}
}"
else
  NGINX_CONF="server {
    listen ${HTTP_PORT};
    server_name ${DOMAIN};

    ${ACME_BLOCK}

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

${PROXY_BLOCK}
}"
fi

write_file "$NGINX_SITE_CONF" "$NGINX_CONF" 644

# nginx 默认站点会占 80 端口，跟我们冲突
for f in /etc/nginx/sites-enabled/default /etc/nginx/conf.d/default.conf; do
  if [ -e "$f" ] && ! is_dry; then
    warn "停用默认站点（占用 80 端口）：${f}"
    run $SUDO mv "$f" "${f}.disabled"
  fi
done

if command -v nginx >/dev/null 2>&1; then
  if is_dry; then
    info "[dry-run] nginx -t 校验配置"
    info "[dry-run] systemctl reload nginx"
  else
    if $SUDO nginx -t; then
      run $SUDO systemctl enable --now nginx
      run $SUDO systemctl reload nginx
      ok "Nginx 配置已生效"
    else
      err "Nginx 配置校验失败 —— 新配置没生效，旧的还在跑"
      err "改完再跑：vi ${NGINX_SITE_CONF}"
      exit 1
    fi
  fi
fi

# ------------------------------------------------------------ 防火墙
step "附加 · 防火墙（只放行 SSH / HTTP / HTTPS）"
if [ "$SKIP_FIREWALL" = true ]; then
  info "--skip-firewall：跳过"
elif command -v ufw >/dev/null 2>&1; then
  info "用 ufw 放行 ${SSH_PORT} / ${HTTP_PORT} / ${HTTPS_PORT}（★ 不放行 5432 / 6379）"
  need_confirm "现在改防火墙规则？"
  run $SUDO ufw allow "${SSH_PORT}/tcp"
  run $SUDO ufw allow "${HTTP_PORT}/tcp"
  run $SUDO ufw allow "${HTTPS_PORT}/tcp"
  run $SUDO ufw --force enable
  ok "ufw 规则已生效"
elif command -v firewall-cmd >/dev/null 2>&1; then
  info "用 firewalld 放行 ssh / http / https"
  need_confirm "现在改防火墙规则？"
  run $SUDO firewall-cmd --permanent --add-service=ssh
  run $SUDO firewall-cmd --permanent --add-service=http
  run $SUDO firewall-cmd --permanent --add-service=https
  run $SUDO firewall-cmd --reload
  ok "firewalld 规则已生效"
else
  warn "没装 ufw / firewalld —— 请在云厂商安全组放行 ${SSH_PORT} / ${HTTP_PORT} / ${HTTPS_PORT}"
  info "★ 千万别把 5432 / 6379 暴露到公网"
fi

# ------------------------------------------------------------ 收尾
step "收尾 · 初始化流程结束"

printf '\n'
printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
if is_dry; then
  printf '%s  初始化流程预览完成（dry-run —— 什么都没改）%s\n' "${C_YEL}${C_BLD}" "${C_OFF}"
else
  printf '%s  服务器初始化完成%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
fi
printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
printf '\n'
printf '  部署目录：%s\n' "$DEPLOY_DIR"
printf '  数据目录：%s\n' "$DATA_DIR"
printf '  备份目录：%s\n' "$BACKUP_DIR"
printf '  Nginx 配置：%s\n' "$NGINX_SITE_CONF"
printf '  对外端口：HTTP %s / HTTPS %s\n' "$HTTP_PORT" "$HTTPS_PORT"
printf '  容器端口：web %s / server %s\n' "$WEB_PORT" "$API_PORT"
printf '\n'
printf '  接下来（在本仓库根目录执行）：\n'
printf '    # 1. 放代码\n'
printf '       rsync -a --exclude .git ./ %s/\n' "$DEPLOY_DIR"
printf '    # 2. 配置（密码自己填，脚本不碰）\n'
printf '       cp deploy/.env.release.example deploy/.env && vi deploy/.env\n'
printf '    # 3. 校验 + 部署\n'
printf '       bash scripts/deploy.sh --check\n'
printf '       bash scripts/deploy.sh\n'
printf '\n'
printf '  ★ 备份建议加到 crontab：\n'
printf '    0 2 * * * cd %s && bash scripts/backup.sh --keep 7 >> /var/log/erp-backup.log 2>&1\n' "$DEPLOY_DIR"
printf '\n'
