# ---- Build Stage ----
FROM node:22-alpine AS build
WORKDIR /app

# ★ 国内镜像：corepack 下载 pnpm 与 pnpm install 都走 npmmirror
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com
RUN corepack enable && corepack prepare pnpm@9 --activate

# ★ 先只拷依赖清单 + 本地包（layouts 是 file: 本地依赖，必须一起拷，
#   否则 pnpm install 会找不到它）+ .npmrc（registry 指向 npmmirror）——
#   这样依赖层能被缓存，源码改动不用重装依赖。
COPY .npmrc package.json pnpm-lock.yaml ./
COPY layouts ./layouts
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# ---- Runtime Stage ----
FROM nginx:1.27-alpine

# ★ nginx 配置模板：两套（HTTP / HTTPS），由 31-nginx-conf.sh 按「证书在不在」二选一渲染。
#   ★ 放在 /etc/nginx/tpl/ 而不是官方 entrypoint 的 /etc/nginx/templates/ ——
#     官方那个会把目录下所有 .template 都渲染进 conf.d/，两套会同时生效。
COPY nginx.conf.template /etc/nginx/tpl/http.conf.template
COPY nginx.https.conf.template /etc/nginx/tpl/https.conf.template
COPY 31-nginx-conf.sh /docker-entrypoint.d/31-nginx-conf.sh
COPY 30-runtime-config.sh /docker-entrypoint.d/30-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/31-nginx-conf.sh /docker-entrypoint.d/30-runtime-config.sh

# 静态资源
COPY --from=build /app/dist /usr/share/nginx/html

# 许可与版权声明（MIT 要求分发时附带版权与许可声明）
COPY LICENSE /usr/share/licenses/erp/LICENSE

# ★ runtime-config 模板 —— ★ 必须显式拷贝
#   构建产物里不会带 .template 文件（Vite 只会原样拷贝 public/ 里非模板资源），
#   而 30-runtime-config.sh 需要它来生成 runtime-config.js。
COPY --from=build /app/public/runtime-config.js.template /usr/share/nginx/html/runtime-config.js.template

EXPOSE 80
# ★ 443 只在 HTTPS 模式（deploy/docker-compose.https.yml）下才有意义
EXPOSE 443
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=12 \
  CMD wget -qO- http://127.0.0.1/nginx-health || exit 1
