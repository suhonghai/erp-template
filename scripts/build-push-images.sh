#!/usr/bin/env bash
#
# ★ ERP 预构建镜像：本机/CI 构建并推送到镜像仓库
#
# 用法：
#   bash scripts/build-push-images.sh                          # 只构建（本地 tag）
#   bash scripts/build-push-images.sh --push                   # 构建并推送
#   bash scripts/build-push-images.sh --push --version v0.1.0  # 指定镜像 tag
#
# 参数：
#   --push                    构建完成后推送（需要先 docker login <registry>）
#   --version <tag>           镜像 tag（默认取 ERP_VERSION 环境变量，否则 git describe / v0.1.0）
#   --server-image <repo>     后端镜像仓库（默认 ghcr.io/suhonghai/erp-server）
#   --web-image <repo>        前端镜像仓库（默认 ghcr.io/suhonghai/erp-web）
#
# 环境变量：ERP_SERVER_IMAGE / ERP_WEB_IMAGE / ERP_VERSION（作用同对应参数）
#
# 推送完成后，服务器只需在 deploy/.env 里填同样的仓库与版本，再跑：
#   bash scripts/deploy.sh --env deploy/.env     # 默认就是 pull 预构建镜像
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/_common.sh
. "$ROOT/scripts/_common.sh"

SERVER_IMAGE="${ERP_SERVER_IMAGE:-ghcr.io/suhonghai/erp-server}"
WEB_IMAGE="${ERP_WEB_IMAGE:-ghcr.io/suhonghai/erp-web}"
VERSION="${ERP_VERSION:-}"
PUSH=false

# ★ 从第 2 行起逐行打印头部注释，遇到第一行非注释就停（别写死行号，理由见 backup.sh）
usage() { sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --push)         PUSH=true ;;
    --version)
      shift; [ $# -gt 0 ] || die "--version 需要一个 tag"
      VERSION="$1" ;;
    --server-image)
      shift; [ $# -gt 0 ] || die "--server-image 需要一个仓库地址"
      SERVER_IMAGE="$1" ;;
    --web-image)
      shift; [ $# -gt 0 ] || die "--web-image 需要一个仓库地址"
      WEB_IMAGE="$1" ;;
    -h|--help)      usage; exit 0 ;;
    *)              err "未知参数：$1"; usage; exit 1 ;;
  esac
  shift
done

if [ -z "$VERSION" ]; then
  # ★ 默认 tag 取「最近一个版本 tag」；仓库还没有 tag 时取 frontend/package.json 的版本号（vX.Y.Z），
  #   **不要用 `describe --always`** —— 它在无 tag 的仓库会返回裸 commit sha（实测 7c138c8），
  #   和 deploy/.env.release.example 里写的 ERP_VERSION=v0.1.0 对不上，服务器 pull 直接 404。
  VERSION="$(git -C "$ROOT" describe --tags --abbrev=0 2>/dev/null || true)"
  if [ -z "$VERSION" ]; then
    pkg_version="$(sed -nE 's/^[[:space:]]*"version":[[:space:]]*"([^"]+)".*/\1/p' "$ROOT/frontend/package.json" | head -1)"
    VERSION="v${pkg_version:-0.0.0}"
  fi
fi

command -v docker >/dev/null 2>&1 || die "找不到 docker"
docker info >/dev/null 2>&1 || die "docker 守护进程没跑"

step "1/3 · 构建后端镜像 ${SERVER_IMAGE}:${VERSION}"
docker build -t "${SERVER_IMAGE}:${VERSION}" "$ROOT/backend"
ok "后端镜像构建完成"

step "2/3 · 构建前端镜像 ${WEB_IMAGE}:${VERSION}"
docker build -t "${WEB_IMAGE}:${VERSION}" "$ROOT/frontend"
ok "前端镜像构建完成"

if [ "$PUSH" = true ]; then
  step "3/3 · 推送镜像到仓库"
  docker push "${SERVER_IMAGE}:${VERSION}"
  docker push "${WEB_IMAGE}:${VERSION}"
  ok "已推送："
  info "${SERVER_IMAGE}:${VERSION}"
  info "${WEB_IMAGE}:${VERSION}"
else
  step "3/3 · 跳过推送（未加 --push）"
  info "本地镜像已就绪：${SERVER_IMAGE}:${VERSION}、${WEB_IMAGE}:${VERSION}"
fi

printf '\n  服务器部署时在 deploy/.env 里配置：\n'
printf '    ERP_SERVER_IMAGE=%s\n' "$SERVER_IMAGE"
printf '    ERP_WEB_IMAGE=%s\n' "$WEB_IMAGE"
printf '    ERP_VERSION=%s\n' "$VERSION"
printf '\n  然后执行：bash scripts/deploy.sh --env deploy/.env\n\n'
