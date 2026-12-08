#!/bin/sh
# ★ 渲染 nginx 配置 —— 按「证书在不在」在 HTTP / HTTPS 两套模板之间选。
#
#   为什么自己写而不用 nginx 官方 entrypoint 的 envsubst：
#     官方那个会把 /etc/nginx/templates/ 下所有 .template 渲染进 conf.d/，
#     两套模板会同时生效（80 和 443 都监听，行为不可控）。
#     所以模板放在 /etc/nginx/tpl/ 下（官方不碰），由本脚本挑一套渲染。
#
#   ★ envsubst 必须显式列出变量名 —— 不列的话它会把 nginx 自己的
#     $host / $uri / $remote_addr 也替换掉，配置直接失效。

set -eu

TPL_DIR="${NGINX_TPL_DIR:-/etc/nginx/tpl}"
OUT="${NGINX_CONF_OUT:-/etc/nginx/conf.d/default.conf}"

: "${ERP_API_UPSTREAM:=http://server:8080}"
: "${ERP_SSL_CERT_PATH:=}"
: "${ERP_SSL_KEY_PATH:=}"
: "${ERP_SSL_SERVER_NAME:=_}"

VARS='${ERP_API_UPSTREAM} ${ERP_SSL_CERT_PATH} ${ERP_SSL_KEY_PATH} ${ERP_SSL_SERVER_NAME}'

if [ -n "$ERP_SSL_CERT_PATH" ] && [ -n "$ERP_SSL_KEY_PATH" ] \
   && [ -f "$ERP_SSL_CERT_PATH" ] && [ -f "$ERP_SSL_KEY_PATH" ]; then
  SRC="$TPL_DIR/https.conf.template"
  echo "31-nginx-conf.sh: 找到证书，启用 HTTPS（证书 $ERP_SSL_CERT_PATH）"
else
  SRC="$TPL_DIR/http.conf.template"
  if [ -n "$ERP_SSL_CERT_PATH" ] || [ -n "$ERP_SSL_KEY_PATH" ]; then
    echo "31-nginx-conf.sh: ★ 配了证书路径但文件不存在，回退到 HTTP" >&2
    echo "  证书路径: ${ERP_SSL_CERT_PATH:-（空）}" >&2
    echo "  ★ 首次签发证书前本来就只有 HTTP —— 用 certbot 签完再重建 web 容器即可。" >&2
  else
    echo "31-nginx-conf.sh: 未配置证书，使用 HTTP"
  fi
fi

if [ ! -f "$SRC" ]; then
  echo "31-nginx-conf.sh: 找不到模板 $SRC" >&2
  exit 1
fi

envsubst "$VARS" < "$SRC" > "$OUT"

# 渲染结果里如果还残留未替换的 ${...}，说明有变量漏了 —— 直接失败，
# 免得 nginx 拿着字面量 ${...} 去解析，报错还看不出根因。
if grep -q '\${' "$OUT"; then
  echo "31-nginx-conf.sh: ★ 渲染后仍有未替换的变量：" >&2
  grep -o '\${[A-Za-z_]*}' "$OUT" | sort -u >&2
  exit 1
fi

echo "31-nginx-conf.sh: 已生成 $OUT"
