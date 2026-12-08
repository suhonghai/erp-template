# 部署指南 —— 裸机 Docker Compose

> 目标：在一台干净的 Linux 服务器上，把 ERP 跑起来，并且有 HTTPS。

---

## 零、前置

| 项 | 要求 |
|---|---|
| 服务器 | 2 核 4G 起（生产建议 4 核 8G）；**必须是 Linux** |
| 域名 | 已解析到服务器公网 IP |
| 端口 | **开放 80 / 443**；★ **不要**暴露 5432 / 6379 |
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

## 四、构建镜像

```bash
cd backend && ./mvnw -q -DskipTests package
cd ../frontend && pnpm install && pnpm build
```

> 想推到自己的 registry 再部署的话，把镜像 buildx 推上去，
> 然后改 `.env` 里的 `ERP_SERVER_IMAGE` / `ERP_WEB_IMAGE`。

---

## 五、HTTPS

★ **本模板的 HTTPS 由「宿主机 Nginx」终止**，容器内的 nginx 只管反代和静态资源。
两条路线别搞混：

| | 路线 A（推荐） | 路线 B |
|---|---|---|
| 谁终止 TLS | **宿主机 Nginx** | 容器内 nginx（web 服务） |
| 怎么配 | `bash scripts/server-init.sh` 一条命令 | 手改 `deploy/nginx.conf.template` + 在 compose 里挂证书目录 |
| 证书从哪读 | 宿主机 `/etc/nginx/ssl/` 或 `deploy/certbot/conf/` | 需要改 compose 的 volumes 挂载 |
| 适合 | 生产（一条命令，证书自动续期） | 纯 docker、不想装宿主 nginx |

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

### 路线 B：容器内 nginx 直接做 TLS

如果你不想在宿主机装 nginx，可以让 **web 容器**自己监听 443：

```bash
# 1) 先起服务（此时还没证书，走 HTTP）
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d

# 2) 申请证书（certbot 容器，webroot 模式）
docker compose -f deploy/certbot/docker-compose.certbot.yml run --rm certbot \
  certonly --webroot --webroot-path /var/www/certbot \
  -d 你的域名 -d www.你的域名 \
  --email 你的邮箱 --agree-tos --no-eff-email
```

证书落在 `deploy/certbot/conf/live/你的域名/`。

★ **必须让 web 容器能看到证书目录**，否则 nginx 会因为找不到证书直接起不来。
在 `deploy/docker-compose.release.yml` 的 `web` 服务里加：

```yaml
    volumes:
      - ./certbot/conf:/etc/letsencrypt:ro
      - ./certbot/webroot:/var/www/certbot:ro
```

然后在 `deploy/nginx.conf.template` 里**追加**一个 443 的 server 块（**不要删掉原来的 80**）：

```nginx
server {
    listen 443 ssl;
    server_name _;

    ssl_certificate     /etc/letsencrypt/live/你的域名/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/你的域名/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass ${ERP_API_UPSTREAM};
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

★ **80 端口必须保留 ACME 校验路径**，否则续期会失败：

```nginx
location /.well-known/acme-challenge/ {
    root /var/www/certbot;
    default_type "text/plain";
}
```

改完重建 web 容器：

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d --force-recreate web
```

### 两条路线的共同点：ACME 校验必须走 80

certbot 用 **webroot 模式**做 HTTP-01 验证 —— 它往 webroot 目录写一个 token 文件，
然后让 Let's Encrypt 去 `http://你的域名/.well-known/acme-challenge/<token>` 取。
所以：

- nginx 必须有一个 `location /.well-known/acme-challenge/` **从 webroot 目录直接给文件**
  （不能反代给后端，后端不认识这个路径）
- 这个 location 要在 80 端口上，**且不能被 301 跳转到 HTTPS 劫走**
  （nginx 的 location 按最长前缀匹配，`/.well-known/acme-challenge/` 比 `/` 更具体，会优先命中 ✓）
- certbot 容器和 nginx 必须看到**同一个 webroot 目录**
  —— compose 里 certbot 挂 `./certbot/webroot:/var/www/certbot`，nginx 侧要挂同一个宿主目录

### 自动续期

```bash
crontab -e
# 每天 3 点和 15 点检查一次（certbot 只在到期前 30 天内才真续）
0 3,15 * * * /path/to/my-erp/deploy/certbot/renew.sh >> /path/to/my-erp/deploy/certbot/renew.log 2>&1
```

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
curl -fsS http://127.0.0.1:8080/actuator/health

# HTTPS 入口
curl -fsS https://你的域名/actuator/health

# 登录
curl -sS -X POST https://你的域名/api/v1/auth/local/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"你的管理员密码"}'
```

返回 `{"code":0,...}` 就成了。浏览器打开域名，用管理员账号登录 → 看到欢迎页。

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
