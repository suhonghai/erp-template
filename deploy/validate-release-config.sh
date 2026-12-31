#!/bin/sh
# ★ 发布配置校验 —— 全仓库**唯一**的一份权威脚本。
#   历史上 deploy/scripts/ 下有一份同名副本，内容更宽松（不校验 captcha、
#   SESSION_COOKIE_SECURE 缺省按 true 放行），且无人调用 —— 已删除。
#   要改校验规则就改这里，别再复制一份。
set -eu

ENV_FILE="${1:-.env.release}"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: env file not found: $ENV_FILE" >&2
  exit 1
fi

while IFS= read -r raw_line || [ -n "$raw_line" ]; do
  line=$(printf '%s' "$raw_line" | tr -d '\r')
  case "$line" in
    ""|\#*) continue ;;
  esac
  export "$line"
done < "$ENV_FILE"

errors=0
warnings=0

error() {
  errors=$((errors + 1))
  echo "ERROR: $*" >&2
}

warn() {
  warnings=$((warnings + 1))
  echo "WARN: $*" >&2
}

require_non_empty() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  if [ -z "$var_value" ]; then
    error "$var_name is required"
  fi
}

reject_values() {
  var_name="$1"
  shift
  eval "var_value=\${$var_name:-}"
  if [ -z "$var_value" ]; then
    return 0
  fi
  for bad in "$@"; do
    if [ "$var_value" = "$bad" ]; then
      error "$var_name still uses placeholder/default value: $bad"
      return 0
    fi
  done
}

# ★★ 按「形态」拒绝占位值，而不是继续往黑名单里加词条 ★★
#
#   为什么：黑名单永远追不上新写法 —— TODO_change_to_a_strong_admin_password、
#   change-me / ChangeMe!2026 / replace-me / your-password / xxxxx … 都能绕过，
#   校验形同虚设。改成按形态拦，一整类一次盖住。
#
#   正则刻意收窄：
#     · 占位词必须出现在**开头**（不是「包含」）—— 避免误伤真密码
#       （例如含 my / 中间出现 change / 开头是 yourDog 的正当口令都不该被拦）
#     · change / replace 只认「后面接分隔符或 me / this」——
#       change-me ✓、ChangeMe!2026 ✓、replacement-key ✗（不拦）
#     · your 只认「后面接分隔符或 password/secret/key/token 一类词」
#     · x{3,} 要求整串都是 x
PLACEHOLDER_PATTERN='^(todo([_-]|$)|change([_-]|me([^a-z]|$)|this)|replace([_-]|me([^a-z]|$)|this)|your([_-]|(password|passwd|pwd|secret|key|token|credential|user|username))|placeholder|dummy|x{3,})'

reject_placeholder_form() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  if [ -z "$var_value" ]; then
    return 0
  fi
  if printf '%s' "$var_value" | grep -Eiq "$PLACEHOLDER_PATTERN"; then
    error "$var_name still looks like a placeholder (未替换的示例值): $var_value"
  fi
}

validate_url() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  if [ -z "$var_value" ]; then
    return 0
  fi
  case "$var_value" in
    http://*|https://*) ;;
    *) error "$var_name must start with http:// or https://" ;;
  esac
}

validate_no_trailing_slash() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  case "$var_value" in
    */) error "$var_name must not have a trailing slash" ;;
  esac
}

validate_boolean() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  case "$var_value" in
    ""|true|false) ;;
    *) error "$var_name must be true or false" ;;
  esac
}

validate_port() {
  var_name="$1"
  eval "var_value=\${$var_name:-}"
  if [ -z "$var_value" ]; then
    return 0
  fi
  case "$var_value" in
    *[!0-9]*|"") error "$var_name must be numeric" ;;
    *)
      if [ "$var_value" -lt 1 ] || [ "$var_value" -gt 65535 ]; then
        error "$var_name must be between 1 and 65535"
      fi
      ;;
  esac
}

require_non_empty ERP_PUBLIC_BASE_URL
validate_url ERP_PUBLIC_BASE_URL
validate_no_trailing_slash ERP_PUBLIC_BASE_URL

reject_values POSTGRES_PASSWORD "change-this-postgres-password" "replace-me-postgres-password" "erp_demo" "erp_dev"
reject_values ERP_BOOTSTRAP_ADMIN_PASSWORD "replace-this-admin-password" "replace-me-admin-password" "ChangeMe!2026" "Admin@2026" "Admin@12345"

# ★ 按形态拦占位值（黑名单之外的那一层）—— 见上面 PLACEHOLDER_PATTERN 的说明。
#   这些变量都是「密码 / 密钥 / 凭据」类：值只要还是示例形态就绝不能上线。
reject_placeholder_form POSTGRES_PASSWORD
reject_placeholder_form ERP_BOOTSTRAP_ADMIN_PASSWORD
# ★ S3 的占位检查不在这里做 —— provider=local 时 S3 参数根本没被用到，
#   模板里保留 replace-me 是正常的；只有 provider=s3 时才检查（见下面的 s3 分支）。
reject_placeholder_form MAIL_USERNAME
reject_placeholder_form MAIL_PASSWORD
reject_placeholder_form OAUTH2_GITHUB_CLIENT_ID
reject_placeholder_form OAUTH2_GITHUB_CLIENT_SECRET
reject_placeholder_form OAUTH2_GITLAB_CLIENT_ID
reject_placeholder_form OAUTH2_GITLAB_CLIENT_SECRET

if [ "${ERP_BOOTSTRAP_ADMIN_ENABLED:-false}" = "true" ]; then
  require_non_empty ERP_BOOTSTRAP_ADMIN_PASSWORD
fi
validate_boolean SESSION_COOKIE_SECURE
validate_boolean ERP_BOOTSTRAP_ADMIN_ENABLED
validate_boolean ERP_STORAGE_S3_FORCE_PATH_STYLE
validate_boolean ERP_STORAGE_S3_AUTO_CREATE_BUCKET
validate_boolean ERP_AUTH_CAPTCHA_ENABLED

validate_port POSTGRES_PORT
validate_port REDIS_PORT
validate_port API_PORT
validate_port WEB_PORT

# ---------- 端口一致性（不一致就 error 退出，不只是告警） ----------
# ★ nginx 容器是通过 ERP_API_UPSTREAM 访问**后端容器**的，所以上游 URL 里的端口
#   必须是后端**实际监听**的端口（默认 8090：application.yml 的 server.port、
#   docker-compose.release.yml 的容器端口、k8s 的 containerPort 三处一致）。
#   历史事故：.env.release.example 里写的是 http://server:8080 —— 照抄之后
#   nginx 反代到没人监听的端口，表现为「容器全绿但页面全 502」。
#   这里从后端自己的配置文件里读出真实端口（读不到时回落到 8090），
#   两边对不上直接判错，防止以后再漂。
extract_url_port() {
  url="$1"
  case "$url" in
    *://*) ;;
    *) return 0 ;;
  esac
  scheme="${url%%://*}"
  rest="${url#*://}"
  rest="${rest%%/*}"
  rest="${rest##*@}"
  case "$rest" in
    *:*)
      printf '%s' "${rest##*:}"
      ;;
    *)
      case "$scheme" in
        https) printf '%s' "443" ;;
        *) printf '%s' "80" ;;
      esac
      ;;
  esac
}

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
backend_port=8090
backend_yml="$script_dir/../backend/erp-app/src/main/resources/application.yml"
if [ -f "$backend_yml" ]; then
  detected_port="$(awk '
    /^server:/ { in_server = 1; next }
    /^[^[:space:]#]/ { in_server = 0 }
    in_server && /^[[:space:]]+port:[[:space:]]*[0-9]/ {
      gsub(/[^0-9]/, "", $2); print $2; exit
    }
  ' "$backend_yml")"
  case "$detected_port" in
    ""|*[!0-9]*) ;;
    *) backend_port="$detected_port" ;;
  esac
fi
api_port="${API_PORT:-8090}"

if [ -n "${ERP_API_UPSTREAM:-}" ]; then
  upstream_port="$(extract_url_port "$ERP_API_UPSTREAM")"
  case "$upstream_port" in
    ""|*[!0-9]*)
      warn "cannot parse the port of ERP_API_UPSTREAM ($ERP_API_UPSTREAM) — skipped the port consistency check"
      ;;
    *)
      if [ "$upstream_port" != "$backend_port" ]; then
        error "ERP_API_UPSTREAM port ($upstream_port) must be $backend_port (the port the backend actually listens on) — a mismatch makes nginx return 502 for every request"
      fi
      # API_PORT 是**宿主**暴露端口（compose 映射 host:API_PORT -> container:<后端端口>），
      # 默认与后端端口相同。允许它不同（对外换宿主端口），
      # 但 ERP_API_UPSTREAM 仍然必须写容器内的 $backend_port。
      if [ "$api_port" != "$backend_port" ]; then
        warn "API_PORT ($api_port) differs from the backend port ($backend_port) — that is the host-published port and may differ, but ERP_API_UPSTREAM must still use $backend_port"
      fi
      ;;
  esac
fi

# ---------- HTTPS（deploy/docker-compose.https.yml 用到） ----------
# ★ 这三个变量**只有走「容器内 nginx 终止 TLS」那条路线才需要**，
#   所以没设时只警告、不报错 —— 纯 HTTP 部署不该被拦下。
if [ -n "${ERP_SSL_DOMAIN:-}" ]; then
  require_non_empty ERP_SSL_DOMAIN
  reject_values ERP_SSL_DOMAIN "your-domain.com" "example.com" "domain.com"
  if [ -z "${ERP_SSL_SERVER_NAME:-}" ]; then
    error "ERP_SSL_SERVER_NAME is required when ERP_SSL_DOMAIN is set (use _ for IP access)"
  fi
  if [ -n "${WEB_HTTPS_PORT:-}" ]; then
    validate_port WEB_HTTPS_PORT
  fi
  # ★ 证书路径是按域名拼出来的 —— 域名里的路径分隔符会让路径跑偏
  case "${ERP_SSL_DOMAIN}" in
    */*) error "ERP_SSL_DOMAIN must be a bare hostname (no path, no slash)" ;;
  esac
else
  warn "HTTPS vars (ERP_SSL_DOMAIN / ERP_SSL_SERVER_NAME / WEB_HTTPS_PORT) are not set — fine for plain HTTP; required by deploy/docker-compose.https.yml"
fi

require_non_empty POSTGRES_DB
require_non_empty POSTGRES_USER
require_non_empty POSTGRES_PASSWORD

# ★ 镜像三件套（deploy.sh 默认 pull 预构建镜像）：为空/占位值时 compose 会退化成
#   `erp-server:latest` 去 Docker Hub 拉，报错要到「步骤 4 拉取镜像」才出现，而且报错看不懂。
#   这里提前拦下，在「步骤 2 校验 env」就失败。
require_non_empty ERP_SERVER_IMAGE
require_non_empty ERP_WEB_IMAGE
require_non_empty ERP_VERSION
reject_placeholder_form ERP_SERVER_IMAGE
reject_placeholder_form ERP_WEB_IMAGE
reject_placeholder_form ERP_VERSION

storage_provider="${ERP_STORAGE_PROVIDER:-}"
case "$storage_provider" in
  s3)
    # replace-me 这类占位由下面的 reject_placeholder_form 按形态拦，不再单列白名单
    reject_placeholder_form ERP_STORAGE_S3_ACCESS_KEY
    reject_placeholder_form ERP_STORAGE_S3_SECRET_KEY
    require_non_empty ERP_STORAGE_S3_ENDPOINT
    require_non_empty ERP_STORAGE_S3_BUCKET
    require_non_empty ERP_STORAGE_S3_ACCESS_KEY
    require_non_empty ERP_STORAGE_S3_SECRET_KEY
    require_non_empty ERP_STORAGE_S3_REGION
    validate_url ERP_STORAGE_S3_ENDPOINT
    validate_url ERP_STORAGE_S3_PUBLIC_ENDPOINT
    ;;
  local)
    warn "ERP_STORAGE_PROVIDER=local is only suitable for non-production or temporary validation"
    ;;
  "")
    error "ERP_STORAGE_PROVIDER is required"
    ;;
  *)
    error "ERP_STORAGE_PROVIDER must be either local or s3"
    ;;
esac

if [ -n "${ERP_WEB_API_BASE_URL:-}" ]; then
  validate_url ERP_WEB_API_BASE_URL
  validate_no_trailing_slash ERP_WEB_API_BASE_URL
fi

if [ -n "${DEVICE_AUTH_VERIFICATION_URI:-}" ]; then
  validate_url DEVICE_AUTH_VERIFICATION_URI
fi

# ★ SESSION_COOKIE_SECURE 有两种「不安全」状态，**分开告警**，不能一律按兜底默认值算：
#   · **未配置** —— 编排的兜底是 false（docker-compose.release.yml 只出 HTTP），
#     浏览器直连 http:// 时带 Secure 的 cookie 不会被回传（登录后立刻掉线），
#     而且生产走 HTTPS（docs/deploy.md 第五节两条路线）**必须显式**设 true，
#     不能靠兜底 —— 兜底值只在纯 HTTP 部署里才是对的。
#   · **显式 false** —— 同样告警（只有纯 HTTP 部署才可接受）。
if [ -z "${SESSION_COOKIE_SECURE:-}" ]; then
  warn "SESSION_COOKIE_SECURE is not set — 生产按 HTTPS 部署应显式设 true（只有纯 HTTP 部署才用 false）"
elif [ "$SESSION_COOKIE_SECURE" != "true" ]; then
  warn "SESSION_COOKIE_SECURE is not true — 生产按 HTTPS 部署应设 true（只有纯 HTTP 部署才用 false）"
fi

# ★ 图形验证码是挡撞库的第一道防线，生产必须开着；
#   只有本地 HTTP 调试才允许关 —— 那条路不走这个发布校验。
if [ "${ERP_AUTH_CAPTCHA_ENABLED:-true}" != "true" ]; then
  error "ERP_AUTH_CAPTCHA_ENABLED must be true in production"
fi

if [ "${POSTGRES_BIND_ADDRESS:-127.0.0.1}" != "127.0.0.1" ]; then
  warn "POSTGRES_BIND_ADDRESS is not 127.0.0.1; confirm database exposure is intended"
fi

if [ "${REDIS_BIND_ADDRESS:-127.0.0.1}" != "127.0.0.1" ]; then
  warn "REDIS_BIND_ADDRESS is not 127.0.0.1; confirm Redis exposure is intended"
fi

oauth_id="${OAUTH2_GITHUB_CLIENT_ID:-}"
oauth_secret="${OAUTH2_GITHUB_CLIENT_SECRET:-}"
if [ -n "$oauth_id" ] && [ -z "$oauth_secret" ]; then
  error "OAUTH2_GITHUB_CLIENT_SECRET is required when OAUTH2_GITHUB_CLIENT_ID is set"
fi
if [ -n "$oauth_secret" ] && [ -z "$oauth_id" ]; then
  error "OAUTH2_GITHUB_CLIENT_ID is required when OAUTH2_GITHUB_CLIENT_SECRET is set"
fi

if [ "$errors" -gt 0 ]; then
  echo "Release config validation failed: $errors error(s), $warnings warning(s)." >&2
  exit 1
fi

echo "Release config validation passed with $warnings warning(s)."
