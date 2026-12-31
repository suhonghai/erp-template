# 部署指南 —— 裸机 Docker Compose

> 目标：在一台干净的 Linux 服务器上，把 ERP 跑起来，并且有 HTTPS。

---

## 零、前置

| 项 | 要求 |
|---|---|
| 服务器 | 2 核 4G 起（生产建议 4 核 8G）；**必须是 Linux** |
| 域名 | 已解析到服务器公网 IP |
| 端口 | **开放 80 / 443**；★ **不要**暴露 5432 / 6379；后端 8090 **默认只绑 127.0.0.1**（不对外） |
| 系统 | Debian / Ubuntu / CentOS 均可 |

---

## 一、初始化服务器

### 一条命令（推荐）

```bash
sudo bash scripts/server-init.sh --domain 你的域名 --email 你的邮箱 --ssl letsencrypt --web-port 8092
```

装 Docker、装宿主 Nginx、配防火墙、申请证书、配自动续期 —— 全做完。
不确定它要干什么就先加 `--dry-run`（只打印将要执行的命令，不真执行）。

### 手动来

```bash
# 安装 Docker Engine + Compose Plugin（Debian/Ubuntu）
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker

# 放行 80/443
ufw allow 80/tcp && ufw allow 443/tcp   # 或用云厂商安全组

# Docker 开机自启
systemctl enable docker
```

验证：

```bash
docker version && docker compose version
```

★ 走手动路线的话，第五节的 HTTPS 也要自己配（宿主机 nginx 那一套）。

---

## 二、拿代码

```bash
git clone <repo> my-erp && cd my-erp
```

---

## 三、配置

```bash
cp deploy/.env.release.example deploy/.env
```

**必改这几项**（其余先不管）：

| 变量 | 改成 |
|---|---|
| `ERP_PUBLIC_BASE_URL` | `https://你的域名`（不带尾部斜杠） |
| `POSTGRES_PASSWORD` | 一个强密码 |
| `ERP_BOOTSTRAP_ADMIN_PASSWORD` | 一个强密码（首次登录后立即再改一次） |
| `SESSION_COOKIE_SECURE` | `true`（配了 HTTPS 才改） |

★ **存储**：
- 单机小规模 → 保持 `ERP_STORAGE_PROVIDER=local`（数据存在容器卷里，够用）
- 要上对象存储 → 改 `s3` 并填 `ERP_STORAGE_S3_*`

★ **附件目录权限**：本地存储挂的是命名卷 `erp_storage`，路径固定
`/var/lib/erp/storage`，容器以非 root 用户 `app` 运行。
镜像里已经把这个目录 `chown app:app`，**新卷会自动继承属主**。
如果是旧卷（或手工 `docker volume create` 建的卷）导致上传报
`AccessDeniedException`，执行一次：

```bash
docker exec -u root deploy-server-1 chown -R app:app /var/lib/erp/storage
```

校验配置（**有占位值会直接拒绝**）：

```bash
sh deploy/validate-release-config.sh deploy/.env
```

---

## 四、镜像（预构建推送，服务器只拉取）

推荐在**构建机 / CI**上构建并推送镜像，服务器只负责 `pull` 与启动：

```bash
# 构建机：先 docker login ghcr.io，再构建并推送（默认推 ghcr.io/suhonghai/erp-server / erp-web）
bash scripts/build-push-images.sh --push --version v0.1.0
```

然后在服务器的 `deploy/.env` 里填同样的仓库与 tag：

```bash
ERP_SERVER_IMAGE=ghcr.io/suhonghai/erp-server
ERP_WEB_IMAGE=ghcr.io/suhonghai/erp-web
ERP_VERSION=v0.1.0
```

服务器执行 `bash scripts/deploy.sh --env deploy/.env` 时默认就是**拉取预构建镜像**（`docker compose pull`）并启动，不再在服务器上编译、也不下载 Maven/npm 依赖。

- 推 `v*` tag 时，GitHub Actions（`.github/workflows/docker-images.yml`）会自动构建并推送这两个镜像到 GHCR；
  推送前会先跑质量门禁（复用 `quality-gate.yml`，`needs: gate`），**门禁没过不会发镜像**。
  首次推送后需在 GitHub 仓库 → Packages 把两个镜像的可见性设为 Public（或服务器先 `docker login ghcr.io`）。
- 两个 Dockerfile 已配好国内构建源：后端走 `.mvn/settings.xml`（阿里云 Maven 镜像），
  前端走 `.npmrc` + corepack（npmmirror）。
- 特殊情况：不想推仓库时，在服务器执行 `bash scripts/deploy.sh --build` 本机从源码构建；
  完全离线时用 `bash scripts/deploy.sh --skip-build` 直接使用本机已有镜像。

---

## 五、HTTPS

★ 容器内的 nginx 只管反代和静态资源；**TLS 一律在它上游终止** —— 三条路线别搞混：

| | 路线 A（推荐） | 路线 B | 路线 C |
|---|---|---|---|
| 谁终止 TLS | **宿主机 Nginx** | 容器内 nginx（web 服务） | **外部边缘 nginx**（已在跑，管域名 / 证书） |
| 怎么配 | `bash scripts/server-init.sh` 一条命令 | 手改 `deploy/nginx.conf.template` + 在 compose 里挂证书目录 | 边缘 nginx 加一个 vhost + **手写全转发头**（见下） |
| 证书从哪读 | 宿主机 `/etc/nginx/ssl/` 或 `deploy/certbot/conf/` | 需要改 compose 的 volumes 挂载 | **边缘 nginx 自己管**，ERP 完全不碰证书 |
| 适合 | 生产（一条命令，证书自动续期） | 纯 docker、不想装宿主 nginx | 公司 / 云上已有统一边缘入口，ERP 只挂一个 vhost |

### 路线 A：一条命令（推荐）

```bash
sudo bash scripts/server-init.sh \
  --domain 你的域名 \
  --email 你的邮箱 \
  --ssl letsencrypt \
  --web-port 8092
```

这个脚本会做完：装 Docker → 装宿主 Nginx → 生成反代配置 → 申请证书 →
配防火墙 → 配开机自启 → 配证书自动续期 crontab。

★ **`--web-port` 必须跟宿主 nginx 让开**：宿主 nginx 要占 80/443，
web 容器只能监听别的端口（8092 是惯例）。这个值要跟 `deploy/.env` 里的
`WEB_PORT` **保持一致**，脚本会检查并拦下冲突。

拿到配置但不想现在装（比如 nginx 要部署在别的地方）：

```bash
bash scripts/server-init.sh --print-nginx-conf --domain 你的域名 --email 你的邮箱 --web-port 8092
# → 直接把宿主机 nginx 配置打到 stdout，可以先 nginx -t 验证
```

### 路线 B：容器内 nginx 直接做 TLS（纯 docker）

不想在宿主机装 nginx，就让 **web 容器**自己监听 443。
仓库里已经准备好了 override 文件，**不用手改 compose、也不用手改 nginx 模板**。

**① 在 `deploy/.env` 里加三个变量**

```bash
ERP_SSL_DOMAIN=你的域名
ERP_SSL_SERVER_NAME=你的域名     # 没有域名就按 IP 访问，填 _
WEB_HTTPS_PORT=443               # 宿主 443 被占用时可改成 8443
```

**② 起服务**（此刻还没有证书，web 会自动用 HTTP）

```bash
docker compose --env-file deploy/.env \
  -f deploy/docker-compose.release.yml \
  -f deploy/docker-compose.https.yml up -d
```

**③ 申请证书**（certbot 容器，webroot 模式）

```bash
docker compose -f deploy/certbot/docker-compose.certbot.yml run --rm certbot \
  certonly --webroot --webroot-path /var/www/certbot \
  -d 你的域名 -d www.你的域名 \
  --email 你的邮箱 --agree-tos --no-eff-email
```

证书落在 `deploy/certbot/conf/live/你的域名/`。

**④ 重建 web 容器**（这次它会发现证书，启用 443）

```bash
docker compose --env-file deploy/.env \
  -f deploy/docker-compose.release.yml \
  -f deploy/docker-compose.https.yml up -d --force-recreate web
```

★ **web 容器是怎么知道有没有证书的**：`frontend/31-nginx-conf.sh` 在启动时检查
证书文件在不在 —— **在就渲染含 443 的模板，不在就渲染纯 HTTP 的模板**。
所以第 ② 步没证书也能正常起，不会因为「找不到证书」而启动失败。

★ **443 之后 80 端口还在**（只服务 ACME 校验 + 301 跳 HTTPS）——
这是 certbot 续期需要的，别把 80 关了。

### 路线 C：复用已有的外部边缘 nginx

公司 / 云上已经有了一个跑着别的站点的**边缘 nginx**（它本身是容器，可能在另一台机器、
另一个 docker 网络里），域名和证书都由它管 —— 这时 ERP 不该再抢宿主 80/443，
而是**在它后面挂一个 vhost**。

**形态**：

```
浏览器 ──https──▶ 外部边缘 nginx（TLS 在它那里终止：域名 / 证书 / 80→443 跳转）
                     │ http
                     ▼
                   ERP web 容器 nginx（静态资源 + 反代 /api，容器内监听 80）
                     │ http（容器网络内 http://server:8090）
                     ▼
                   ERP server 容器 :8090
```

★ 这条链路有**两跳反代**（边缘 → ERP 容器 nginx → ERP 后端），
  转发头的语义就取决于**每一跳都不能乱改**。

#### 硬要求：边缘 nginx 反代到 ERP 时必须自己写全转发头

⚠️ **不能沿用 ERP 容器 nginx 的默认值** —— 它默认自己就是最外层的边缘；
前面多一层反代时，它拿到的 `$remote_addr` 是**边缘 nginx**，不是真实客户端。
所以**边缘必须把链完整传下来**。

边缘 nginx 的 `location` 片段（照抄，别改语义）：

```nginx
location / {
    proxy_pass http://<ERP web 容器名>:80;   # 见下一节「网络可达」

    # ★ 必须覆盖：不能放任客户端自带这几个头
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-Host  $host;
    proxy_set_header X-Forwarded-Port  $server_port;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Real-IP         $remote_addr;

    # ★ 必须追加：保留链上已有的跳，不能压平
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;

    # ★ 清掉 RFC 7239 的 Forwarded（空串 = 不发给上游）
    proxy_set_header Forwarded         "";
}
```

**为什么这么写**：

| 头 | 语义 | 配错的后果 |
|---|---|---|
| `X-Forwarded-For` | **追加**（`$proxy_add_x_forwarded_for`） | 后端配的是 `server.forward-headers-strategy: native`，Tomcat 的 `RemoteIpValve` 从 XFF 链**从右往左**剥掉受信地址，取**最右的非受信地址**当客户端 IP。覆盖（`$remote_addr`）会把链压成「反代自己的 IP」→ Tomcat 找不到非受信地址 → 回落到 TCP 对端 → **全员同一个 IP** → 全员撞登录限流（10/分）和 IP 限 30 |
| `X-Forwarded-Host` | **覆盖**（`$host`） | Tomcat 用它改写 serverName；客户端自带的值会被写进绝对 URL（密码重置链接 / OAuth2 `redirect_uri`） |
| `X-Forwarded-Port` | **覆盖**（`$server_port`） | Tomcat 用它改写 serverPort。不覆盖就会把边缘的 443 写成 ERP 容器内的 80 → 绝对 URL 的端口错 |
| `X-Forwarded-Proto` | **覆盖**（`$scheme`） | Tomcat 改写 `request.isSecure()`；proto 变 http → `SESSION` / `XSRF-TOKEN` cookie 不带 `Secure` → 登录 200 但立刻被踢回登录页 |
| `X-Real-IP` | **覆盖**（`$remote_addr`） | `ClientIpResolver` 在 XFF 链不可用时的兜底来源；放任客户端自带 = 直接伪造 IP 绕过限流 / IP 审计 |
| `Forwarded` | **清空**（`""`） | `ClientIpResolver` **优先读** RFC 7239 的 `Forwarded`；不清就等于在覆盖之外又留了一条伪造通道 |

★ 反过来也成立：**追加** XFF 时，客户端自己伪造的最左值会被 Tomcat 自动忽略
  （它只取最右的非受信地址）—— 这正是**必须追加**而不是覆盖的另一个理由。

★ 注意两跳的分工：ERP 容器 nginx 会把 `X-Forwarded-Proto` / `X-Forwarded-Port`
  **透传**给后端（它用 `$http_x_forwarded_*` 取值，取不到才回落到容器内的 http / 80），
  但它把 `X-Real-IP` 重写成**它的直接对端**（= 边缘 nginx 的 IP）。
  所以**真实客户端 IP 最终是靠 XFF 链传到后端的** —— 这也是 XFF 必须追加、
  边缘必须写对的原因。

#### 网络可达：ERP 容器要能被边缘 nginx 解析到

**① 同一张 docker 网络（推荐，容器间走内网）**

边缘 nginx 所在的 compose：

```yaml
networks:
  edge_net:
    external: true
    name: <边缘网络名>

services:
  edge-nginx:
    networks: [edge_net]
```

ERP 这边用 override 挂上去：

```yaml
# deploy/docker-compose.edge.yml（自己新建这个文件）
services:
  web:
    networks:
      - default
      - edge_net

networks:
  edge_net:
    external: true
    name: <边缘网络名>
```

```bash
docker compose --env-file deploy/.env \
  -f deploy/docker-compose.release.yml \
  -f deploy/docker-compose.edge.yml up -d
```

挂上之后边缘 nginx 直接用**服务名**找 ERP：

```nginx
proxy_pass http://web:80;   # compose 服务名 web = ERP 的 web 容器
```

**② 宿主可达地址（边缘在别的机器 / 别的宿主机）**

边缘 nginx 反代到宿主上 **ERP web 容器发布出来的那个端口**：

```nginx
proxy_pass http://<宿主可达地址>:<WEB_PORT>;
```

⚠️ 同宿部署时 `<宿主可达地址>` 填 `host.docker.internal`
  （Linux 上要给容器加 `--add-host=host.docker.internal:host-gateway`）
  或宿主内网 IP；跨机部署还要在宿主防火墙上对边缘 IP 放行该端口。
⚠️ 后端 8090 仍然只绑 127.0.0.1，**不要**改成 `0.0.0.0`（见 `deploy/docker-compose.release.yml` 的注释）。

#### 端口占用提醒

- 边缘 nginx 已经占了宿主的 **80 / 443** → ERP 这边**不能**再叠加
  `deploy/docker-compose.https.yml`（它默认把宿主 443 映射给 web 容器：
  `${WEB_HTTPS_PORT:-443}:443`）。
  要么就走本节的路线 C（TLS 全在边缘，ERP 不碰证书），
  要么把 `WEB_HTTPS_PORT` 改成别的空闲端口。
- 同理，基础编排里 `WEB_PORT` 默认 **80**；边缘占了宿主 80 时，
  把 `deploy/.env` 里的 `WEB_PORT` 改成别的空闲端口（如 8092），
  否则 ERP web 容器会因端口被占起不来。
- 路线 C 下**不需要** `docker-compose.https.yml`，
  也**不需要** certbot 容器和续期 crontab —— 证书是边缘的事。

#### 受信代理网段

后端只采信**受信代理**转发的头（`erp.ratelimit.trusted-proxies`，
生产用 `ERP_RATELIMIT_TRUSTED_PROXIES` 配；默认值含 `127.0.0.1`、`::1`、
`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`）。

- 走**① 同一张 docker 网络** → docker 私有网段默认就在受信范围内，不用额外配。
- 走**② 宿主可达地址** → 边缘 nginx 的出口 IP 可能不在默认网段里，
  要把它填进 `ERP_RATELIMIT_TRUSTED_PROXIES`；
  不填的话所有人的请求都会被算成同一个 IP（全员撞登录限流）。

#### 部署后自查

```bash
# ① 客户端 IP 有没有被正确识别
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml exec -T postgres \
  psql -U erp -d erp \
  -c "select client_ip, count(*) from audit_log group by 1 order by 2 desc limit 5;"

# ② proto 有没有被改对（cookie 必须带 Secure）
curl -sSI https://你的域名/api/v1/auth/me | grep -i set-cookie
```

★ `client_ip` 里出现**伪造的公网 IP**（比如攻击者自己填的 `1.2.3.4`）
  就说明**转发头没配对** —— 先查边缘 nginx 的 `proxy_set_header`
  有没有按上表覆盖 / 追加写对。
  正常情况下这里应该是**真实客户端 IP**：既不是边缘 nginx 的 IP，
  也不是 `127.0.0.1` / 容器 IP。
★ ② 里 `Set-Cookie` 没有 `Secure` → `X-Forwarded-Proto` 没传对（后端以为自己在 http）。

### 三条路线的差别在哪

| | 路线 A | 路线 B | 路线 C |
|---|---|---|---|
| compose 文件 | 基础编排 | 基础编排 **+ `docker-compose.https.yml`** | 基础编排（**不加** https override） |
| TLS 终止于 | 宿主机 nginx | web 容器内的 nginx | **外部边缘 nginx** |
| 证书挂载位置 | 宿主机 `/etc/nginx/ssl/` 或 `deploy/certbot/conf/` | 容器内 `/etc/letsencrypt/`（override 文件已配好） | 不需要（ERP 不碰证书） |
| 宿主 443 | 宿主机 nginx 占 | web 容器占（`WEB_HTTPS_PORT` 控制） | **边缘 nginx 占**（ERP 不能再占） |
| 要装宿主 nginx | 要 | 不要 | 不要（边缘在别处） |
| 适合 | 生产（一条命令） | 纯 docker 环境 | 已有统一边缘入口，ERP 只挂一个 vhost |

### 路线 A / B 的共同点：ACME 校验必须走 80

certbot 用 **webroot 模式**做 HTTP-01 验证 —— 它往 webroot 目录写一个 token 文件，
然后让 Let's Encrypt 去 `http://你的域名/.well-known/acme-challenge/<token>` 取。
所以：

- nginx 必须有一个 `location /.well-known/acme-challenge/` **从 webroot 目录直接给文件**
  （不能反代给后端，后端不认识这个路径）
- 这个 location 要在 80 端口上，**且不能被 301 跳转到 HTTPS 劫走**
  （nginx 的 location 按最长前缀匹配，`/.well-known/acme-challenge/` 比 `/` 更具体，会优先命中 ✓）
- certbot 容器和 nginx 必须看到**同一个 webroot 目录**
  —— compose 里 certbot 挂 `./certbot/webroot:/var/www/certbot`，nginx 侧要挂同一个宿主目录

★ **路线 C 不适用本节**：证书由边缘 nginx 自行签发 / 续期，ERP 这边没有 certbot 容器，
  也没有 `deploy/certbot/webroot` 这套 webroot 目录 —— 那台边缘 nginx 自己怎么签怎么续。

### 自动续期

```bash
crontab -e
# 每天 3 点和 15 点检查一次（certbot 只在到期前 30 天内才真续）
0 3,15 * * * /path/to/my-erp/deploy/certbot/renew.sh >> /path/to/my-erp/deploy/certbot/renew.log 2>&1
```

★ 路线 C 不需要本节 —— 证书的续期是**边缘 nginx** 那边的 crontab / 定时任务的事。

---

## 六、启动与验证

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml ps
```

四个服务都该是 `healthy`：

```
postgres   healthy
redis      healthy
server     healthy
web        healthy
```

**验证**：

```bash
# 后端健康
curl -fsS http://127.0.0.1:8090/actuator/health

# HTTPS 入口
curl -fsS https://你的域名/actuator/health

# 验证码端点（生产默认开启图形验证码，登录接口必须同时提交 captchaId + captcha）
curl -fsS https://你的域名/api/v1/auth/captcha
```

接口通了之后，浏览器打开域名，用管理员账号 + 图形验证码登录 → 看到欢迎页。

> ★ 登录接口 `POST /api/v1/auth/local/login` 在生产（`ERP_AUTH_CAPTCHA_ENABLED=true`）下
> 必须带 `captchaId` + `captcha`（先调 `GET /api/v1/auth/captcha` 拿图识别），不能像本地那样
> 只传账号密码 —— 裸 POST 会返回 400。所以 `scripts/deploy.sh` 第 6 步的冒烟验收在开启验证码时
> 只校验 `/actuator/health` 与 `/api/v1/auth/captcha`，登录后的页面/权限请按上面用浏览器手动验收。

也可以一条命令全流程（自检 → 校验 → 自动备份 → 拉取预构建镜像 → 启动 → 健康 → 冒烟）：

```bash
bash scripts/deploy.sh --env deploy/.env
```

---

## 七、日常运维

```bash
# 状态 / 日志
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml ps
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml logs -f server

# 重启某个服务
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml restart server

# 改配置后重建
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d --force-recreate server
```

### 备份

```bash
# 数据库
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml exec -T postgres \
  pg_dump -U erp erp | gzip > backup-$(date +%F).sql.gz

# 建议加到 crontab，每天一次
0 2 * * * cd /path/to/my-erp && docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml exec -T postgres pg_dump -U erp erp | gzip > /var/backups/erp-$(date +\%F).sql.gz
```

---

## 八、常见问题

| 现象 | 原因与处理 |
|---|---|
| 容器一直 `starting` | 看日志：`docker compose logs server`。多半是数据库连不上或迁移失败 |
| 启动报「still uses placeholder」 | `.env` 里有没改的 `replace-me`，按提示改 |
| 登录后立刻掉线 | `SESSION_COOKIE_SECURE` 与实际协议不匹配 —— HTTP 环境设 `false`，HTTPS 设 `true` |
| 证书申请失败 | 80 端口不通，或 DNS 没生效；先确认 `curl http://你的域名` 能通 |
| 502 | 后端没起来或 `/api` 反代地址错 —— 检查 `ERP_API_UPSTREAM` |
| 磁盘满 | `docker system df` 看占用；`docker system prune -a` 清理 |
| 内存不足 | 后端堆默认太大 —— 加 `-XX:MaxRAMPercentage=75` 或加 swap |

---

## 九、K8s 部署（可选）

`deploy/k8s/` 是 Kustomize 布局（base + overlays）：

```bash
kubectl apply -k deploy/k8s/overlays/with-infra
```

★ 裸机 Compose 已够用，K8s 只在多节点或需要自动扩缩容时才考虑。
