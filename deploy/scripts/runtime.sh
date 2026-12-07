#!/bin/sh

set -eu

COMMAND="up"
if [ "$#" -gt 0 ] && [ "${1#-}" = "$1" ]; then
  COMMAND="$1"
  shift
fi

ERP_REF="${ERP_REF:-main}"
ERP_HOME_DEFAULT="${TMPDIR:-/tmp}/erp-runtime"
ERP_HOME="${ERP_HOME:-$ERP_HOME_DEFAULT}"
ERP_VERSION_VALUE="${ERP_VERSION:-}"
ERP_PUBLIC_BASE_URL_VALUE="${ERP_PUBLIC_BASE_URL:-}"
ERP_ALIYUN_REGISTRY="${ERP_ALIYUN_REGISTRY:-crpi-ptu2rqimrigtq0qx.cn-hangzhou.personal.cr.aliyuncs.com}"
ERP_ALIYUN_NAMESPACE="${ERP_ALIYUN_NAMESPACE:-skill_hub}"
ERP_MIRROR_REGISTRY_VALUE="${ERP_MIRROR_REGISTRY:-}"
ERP_SERVER_IMAGE_VALUE="${ERP_SERVER_IMAGE:-}"
ERP_WEB_IMAGE_VALUE="${ERP_WEB_IMAGE:-}"
ERP_SCANNER_IMAGE_VALUE="${ERP_SCANNER_IMAGE:-}"
POSTGRES_IMAGE_VALUE="${POSTGRES_IMAGE:-}"
REDIS_IMAGE_VALUE="${REDIS_IMAGE:-}"
DISABLE_SCANNER=false
USE_ALIYUN=false

while [ "$#" -gt 0 ]; do
  case "$1" in
    --version)
      [ "$#" -ge 2 ] || { echo "Missing value for --version" >&2; exit 1; }
      ERP_VERSION_VALUE="$2"
      shift 2
      ;;
    --aliyun)
      if [ -z "$ERP_ALIYUN_REGISTRY" ] || [ -z "$ERP_ALIYUN_NAMESPACE" ]; then
        echo "ERP_ALIYUN_REGISTRY and ERP_ALIYUN_NAMESPACE must be configured for --aliyun" >&2
        exit 1
      fi
      ERP_MIRROR_REGISTRY_VALUE="${ERP_ALIYUN_REGISTRY%/}/${ERP_ALIYUN_NAMESPACE}"
      USE_ALIYUN=true
      shift
      ;;
    --mirror-registry)
      [ "$#" -ge 2 ] || { echo "Missing value for --mirror-registry" >&2; exit 1; }
      ERP_MIRROR_REGISTRY_VALUE="$2"
      shift 2
      ;;
    --home)
      [ "$#" -ge 2 ] || { echo "Missing value for --home" >&2; exit 1; }
      ERP_HOME="$2"
      shift 2
      ;;
    --ref)
      [ "$#" -ge 2 ] || { echo "Missing value for --ref" >&2; exit 1; }
      ERP_REF="$2"
      shift 2
      ;;
    --server-image)
      [ "$#" -ge 2 ] || { echo "Missing value for --server-image" >&2; exit 1; }
      ERP_SERVER_IMAGE_VALUE="$2"
      shift 2
      ;;
    --web-image)
      [ "$#" -ge 2 ] || { echo "Missing value for --web-image" >&2; exit 1; }
      ERP_WEB_IMAGE_VALUE="$2"
      shift 2
      ;;
    --postgres-image)
      [ "$#" -ge 2 ] || { echo "Missing value for --postgres-image" >&2; exit 1; }
      POSTGRES_IMAGE_VALUE="$2"
      shift 2
      ;;
    --redis-image)
      [ "$#" -ge 2 ] || { echo "Missing value for --redis-image" >&2; exit 1; }
      REDIS_IMAGE_VALUE="$2"
      shift 2
      ;;
    --scanner-image)
      [ "$#" -ge 2 ] || { echo "Missing value for --scanner-image" >&2; exit 1; }
      ERP_SCANNER_IMAGE_VALUE="$2"
      shift 2
      ;;
    --no-scanner)
      DISABLE_SCANNER=true
      shift
      ;;
    --public-url)
      [ "$#" -ge 2 ] || { echo "Missing value for --public-url" >&2; exit 1; }
      ERP_PUBLIC_BASE_URL_VALUE="$2"
      shift 2
      ;;
    --help|-h)
      cat <<EOF
Usage: sh runtime.sh [up|down|clean|ps|logs|pull] [options]

Options:
  --version <tag>       Use a specific image tag, for example v0.1.0
  --aliyun              Use the configured Aliyun mirror registry
  --mirror-registry <r> Use mirrored images from <registry>/<namespace>
  --home <dir>          Store runtime files in a specific directory
  --ref <git-ref>       Download runtime files from a specific Git ref
  --public-url <url>    Public access URL (e.g. https://skill.example.com)
  --server-image <img>  Override backend image repository
  --web-image <img>     Override frontend image repository
  --scanner-image <img> Override scanner image repository
  --postgres-image <i>  Override PostgreSQL image
  --redis-image <img>   Override Redis image
  --no-scanner          Do not start the skill-scanner service
EOF
      exit 0
      ;;
    *)
      echo "Unsupported argument: $1" >&2
      exit 1
      ;;
  esac
done

if [ "$USE_ALIYUN" = "true" ]; then
  ERP_RAW_BASE="${ERP_RAW_BASE:-https://imageless.oss-cn-beijing.aliyuncs.com}"
  echo "Using Aliyun OSS for runtime files: $ERP_RAW_BASE"
else
  ERP_RAW_BASE="${ERP_RAW_BASE:-https://raw.githubusercontent.com/suesea/erp/$ERP_REF}"
  echo "Using GitHub raw for runtime files: $ERP_RAW_BASE"
fi
COMPOSE_FILE="$ERP_HOME/compose.release.yml"
ENV_EXAMPLE_FILE="$ERP_HOME/.env.release.example"
ENV_FILE="$ERP_HOME/.env.release"

find_compose() {
  if docker compose version >/dev/null 2>&1; then
    echo "docker compose"
    return 0
  fi

  if command -v docker-compose >/dev/null 2>&1; then
    echo "docker-compose"
    return 0
  fi

  echo "Docker Compose is required." >&2
  exit 1
}

download_file() {
  src="$1"
  dest="$2"
  tmp="$dest.tmp"
  curl -fsSL "$src" -o "$tmp"
  mv "$tmp" "$dest"
}

set_env_value() {
  key="$1"
  value="$2"

  if [ ! -f "$ENV_FILE" ]; then
    return 0
  fi

  tmp="$ENV_FILE.tmp"
  if grep -q "^$key=" "$ENV_FILE"; then
    sed "s|^$key=.*|$key=$value|" "$ENV_FILE" >"$tmp"
  else
    cat "$ENV_FILE" >"$tmp"
    printf '%s=%s\n' "$key" "$value" >>"$tmp"
  fi
  mv "$tmp" "$ENV_FILE"
}

get_env_value() {
  key="$1"
  default_value="${2:-}"
  value="$(grep "^$key=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"

  if [ -n "$value" ]; then
    printf '%s' "$value"
  else
    printf '%s' "$default_value"
  fi
}

wait_for_postgres_ready() {
  postgres_user="$1"
  postgres_db="$2"
  attempt=1

  while [ "$attempt" -le 60 ]; do
    if run_compose exec -T postgres pg_isready -U "$postgres_user" -d "$postgres_db" >/dev/null 2>&1; then
      return 0
    fi

    attempt=$((attempt + 1))
    sleep 2
  done

  echo "PostgreSQL did not become ready in time." >&2
  run_compose logs postgres >&2 || true
  exit 1
}

ensure_postgres_password_matches_env() {
  postgres_user="$(get_env_value "POSTGRES_USER" "erp")"
  postgres_db="$(get_env_value "POSTGRES_DB" "erp")"
  postgres_password="$(get_env_value "POSTGRES_PASSWORD" "erp_demo")"

  if [ -z "$postgres_password" ]; then
    echo "POSTGRES_PASSWORD must not be empty." >&2
    exit 1
  fi

  wait_for_postgres_ready "$postgres_user" "$postgres_db"

  run_compose exec -T postgres \
    psql -U "$postgres_user" -d "$postgres_db" \
    -v ON_ERROR_STOP=1 \
    -v password="$postgres_password" <<'SQL' >/dev/null
SELECT format('ALTER ROLE %I WITH PASSWORD %L', current_user, :'password');
\gexec
SQL

  run_compose exec -T -e "PGPASSWORD=$postgres_password" postgres \
    psql -h 127.0.0.1 -U "$postgres_user" -d "$postgres_db" \
    -v ON_ERROR_STOP=1 \
    -c 'select current_user;' >/dev/null
}

prepare_runtime_files() {
  mkdir -p "$ERP_HOME"
  download_file "$ERP_RAW_BASE/compose.release.yml" "$COMPOSE_FILE"
  download_file "$ERP_RAW_BASE/.env.release.example" "$ENV_EXAMPLE_FILE"

  if [ ! -f "$ENV_FILE" ]; then
    cp "$ENV_EXAMPLE_FILE" "$ENV_FILE"
  fi

  if [ -n "$ERP_MIRROR_REGISTRY_VALUE" ]; then
    mirror_registry="${ERP_MIRROR_REGISTRY_VALUE%/}"
    if [ -z "$POSTGRES_IMAGE_VALUE" ]; then
      POSTGRES_IMAGE_VALUE="$mirror_registry/postgres:16-alpine"
    fi
    if [ -z "$REDIS_IMAGE_VALUE" ]; then
      REDIS_IMAGE_VALUE="$mirror_registry/redis:7-alpine"
    fi
    if [ -z "$ERP_SERVER_IMAGE_VALUE" ]; then
      ERP_SERVER_IMAGE_VALUE="$mirror_registry/erp-server"
    fi
    if [ -z "$ERP_WEB_IMAGE_VALUE" ]; then
      ERP_WEB_IMAGE_VALUE="$mirror_registry/erp-web"
    fi
    if [ -z "$ERP_SCANNER_IMAGE_VALUE" ]; then
      ERP_SCANNER_IMAGE_VALUE="$mirror_registry/erp-scanner"
    fi
  fi

  if [ -n "$ERP_VERSION_VALUE" ]; then
    set_env_value "ERP_VERSION" "$ERP_VERSION_VALUE"
  fi

  if [ -n "$POSTGRES_IMAGE_VALUE" ]; then
    set_env_value "POSTGRES_IMAGE" "$POSTGRES_IMAGE_VALUE"
  fi

  if [ -n "$REDIS_IMAGE_VALUE" ]; then
    set_env_value "REDIS_IMAGE" "$REDIS_IMAGE_VALUE"
  fi

  if [ -n "$ERP_SERVER_IMAGE_VALUE" ]; then
    set_env_value "ERP_SERVER_IMAGE" "$ERP_SERVER_IMAGE_VALUE"
  fi

  if [ -n "$ERP_WEB_IMAGE_VALUE" ]; then
    set_env_value "ERP_WEB_IMAGE" "$ERP_WEB_IMAGE_VALUE"
  fi

  if [ -n "$ERP_SCANNER_IMAGE_VALUE" ]; then
    set_env_value "ERP_SCANNER_IMAGE" "$ERP_SCANNER_IMAGE_VALUE"
  fi

  if [ -n "$ERP_PUBLIC_BASE_URL_VALUE" ]; then
    set_env_value "ERP_PUBLIC_BASE_URL" "$ERP_PUBLIC_BASE_URL_VALUE"
  fi
}

run_compose() {
  compose_cmd="$(find_compose)"
  # shellcheck disable=SC2086
  $compose_cmd --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

prepare_runtime_files

case "$COMMAND" in
  up)
    run_compose up -d postgres
    ensure_postgres_password_matches_env
    if [ "$DISABLE_SCANNER" = "true" ]; then
      ERP_SECURITY_SCANNER_ENABLED=false run_compose up -d --scale skill-scanner=0
    else
      run_compose up -d
    fi
    PUBLIC_URL="${ERP_PUBLIC_BASE_URL_VALUE:-http://localhost}"
    HOME_ARG=""
    if [ "$ERP_HOME" != "$ERP_HOME_DEFAULT" ]; then
      HOME_ARG=" --home $ERP_HOME"
    fi
    cat <<EOF
Erp runtime started.
Web UI: $PUBLIC_URL
Backend API: http://localhost:8080
Runtime dir: $ERP_HOME
Stop with:
  curl -fsSL $ERP_RAW_BASE/scripts/runtime.sh | sh -s -- down$HOME_ARG
EOF
    ;;
  down)
    run_compose down
    ;;
  clean)
    run_compose down
    rm -rf "$ERP_HOME"
    ;;
  ps)
    run_compose ps
    ;;
  logs)
    run_compose logs -f
    ;;
  pull)
    run_compose pull
    ;;
  *)
    echo "Unsupported command: $COMMAND" >&2
    echo "Usage: sh runtime.sh [up|down|clean|ps|logs|pull] [options]" >&2
    exit 1
    ;;
esac
