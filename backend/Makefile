# ★ ERP 模板 —— 开发命令入口
#
# ★★ 目录约定（★ 与上游 skillhub 项目不同，改之前先看清楚）★★
#
#     backend/            后端多模块 Maven 工程（本文件所在目录）
#     frontend/           前端 Vue3 工程，在  ../frontend
#     deploy/             Docker Compose / Nginx / 部署脚本，在  ../deploy
#     scripts/            质量门禁与运维脚本，在  ../scripts
#
# ★ 上游遗留的 server/ web/ cli/ scanner/ 目录在本项目**已不存在**，
#   依赖它们的目标（build-cli、publish-cli、test-e2e-*、generate-api、
#   staging-*、parallel-*、docs-*）已一并删除 —— 留着只会让 make 报错。
#
#   前端的 package.json 里实际存在的 script 只有：
#     dev / build / build:zip / preview / test / test:watch /
#     test:coverage / typecheck / print-info / clear / update / module:update / push

ROOT_DIR := ..
FRONTEND_DIR := $(ROOT_DIR)/frontend
DEPLOY_DIR := $(ROOT_DIR)/deploy
SCRIPTS_DIR := $(ROOT_DIR)/scripts

DEV_DIR := .dev
DEV_SERVER_PID := $(DEV_DIR)/server.pid
DEV_WEB_PID := $(DEV_DIR)/web.pid
DEV_SERVER_LOG := $(DEV_DIR)/server.log
DEV_WEB_LOG := $(DEV_DIR)/web.log
DEV_WEB_URL := http://localhost:3000
DEV_API_URL := http://localhost:8080
DEV_COMPOSE_PROJECT_NAME ?= erp
DEV_COMPOSE := docker compose -p $(DEV_COMPOSE_PROJECT_NAME) -f $(DEPLOY_DIR)/docker-compose.dev.yml
BACKEND_TEST_JAVA_OPTIONS ?= -XX:+EnableDynamicAgentLoading

.PHONY: help build build-backend build-backend-app build-frontend check clean \
        contract-check coverage db-reset deploy-check dev dev-all dev-all-down \
        dev-down dev-logs dev-server dev-server-restart dev-status dev-web \
        pr quality-gate quality-gate-fast test test-backend test-backend-app \
        test-frontend typecheck-web verify web-deps web-install web-install-ci

help: ## 显示帮助
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-18s\033[0m %s\n", $$1, $$2}'

# ---------------------------------------------------------------- 后端

build-backend: ## 构建后端（全部模块）
	./mvnw clean package -DskipTests

build-backend-app: ## 构建 erp-app 及其依赖模块
	./mvnw -pl erp-app -am clean package -DskipTests

test-backend: ## 运行后端单元测试
	JDK_JAVA_OPTIONS="$(BACKEND_TEST_JAVA_OPTIONS)" ./mvnw test

test-backend-app: ## 运行 erp-app 及其依赖模块测试
	JDK_JAVA_OPTIONS="$(BACKEND_TEST_JAVA_OPTIONS)" ./mvnw -pl erp-app -am test

clean-backend: ## 清理后端构建产物
	./mvnw clean

# ---------------------------------------------------------------- 前端

web-install: ## 安装前端依赖
	cd $(FRONTEND_DIR) && pnpm install

web-install-ci: ## 以 CI 方式安装前端依赖（frozen lockfile）
	cd $(FRONTEND_DIR) && CI=true pnpm install --frozen-lockfile

web-deps: ## 确保前端依赖可用（优先复用现有 node_modules）
	@if [ ! -d $(FRONTEND_DIR)/node_modules ]; then \
		echo "Installing frontend dependencies (node_modules missing)..."; \
		$(MAKE) web-install-ci; \
	elif [ ! -f $(FRONTEND_DIR)/node_modules/.modules.yaml ]; then \
		echo "Installing frontend dependencies (.modules.yaml missing)..."; \
		$(MAKE) web-install-ci; \
	elif [ $(FRONTEND_DIR)/pnpm-lock.yaml -nt $(FRONTEND_DIR)/node_modules/.modules.yaml ]; then \
		echo "Installing frontend dependencies (lockfile changed)..."; \
		$(MAKE) web-install-ci; \
	else \
		echo "Using existing frontend dependencies."; \
	fi

build-frontend: web-deps ## 构建前端
	cd $(FRONTEND_DIR) && pnpm run build

test-frontend: web-deps ## 运行前端单元测试
	cd $(FRONTEND_DIR) && pnpm run test

typecheck-web: ## 前端类型检查（vue-tsc）
	cd $(FRONTEND_DIR) && pnpm run typecheck

# ---------------------------------------------------------------- 组合

build: build-backend build-frontend ## 完整构建前后端

test: test-backend test-frontend ## 运行前后端完整单元测试

check: build test ## 执行前后端完整构建和完整单元测试

clean: clean-backend ## 清理构建产物
	rm -rf $(DEV_DIR)

# ---------------------------------------------------------------- 质量门禁
# ★ 详细说明见 docs/quality-gate.md

quality-gate: ## 跑完整质量门禁（后端测试 + 契约 + 覆盖率 + 前端测试 + 类型检查）
	bash $(SCRIPTS_DIR)/quality-gate.sh

quality-gate-fast: ## 跑快速质量门禁（跳过覆盖率）
	bash $(SCRIPTS_DIR)/quality-gate.sh --fast

contract-check: ## 校验接口契约与后端代码是否一致
	bash $(SCRIPTS_DIR)/contract-check.sh

coverage: ## 生成后端覆盖率报告
	bash $(SCRIPTS_DIR)/coverage.sh

verify: ## 编译 / 测试 / 迁移 / 关键表 / 接口冒烟 / 前端构建 自检
	bash $(SCRIPTS_DIR)/verify.sh

deploy-check: ## 校验部署配置（不真正部署）
	bash $(SCRIPTS_DIR)/deploy.sh --check

# ---------------------------------------------------------------- 本地开发

dev: ## 启动本地依赖服务（postgres / redis / minio）
	$(DEV_COMPOSE) up -d --wait postgres redis minio
	@echo "Services ready."
	@echo "Start backend with: make dev-server"
	@echo "Start frontend with: make dev-web"

dev-server: ## 启动后端开发服务器（前台）
	./scripts/run-dev-app.sh

dev-server-restart: ## 后台重启后端开发服务器
	@mkdir -p $(DEV_DIR)
	@bash scripts/dev-process.sh stop --pid-file $(DEV_SERVER_PID) || true
	@bash scripts/dev-process.sh start --pid-file $(DEV_SERVER_PID) --log-file $(DEV_SERVER_LOG) --cwd . -- ./scripts/run-dev-app.sh >/dev/null
	@echo "Waiting for backend on $(DEV_API_URL) ..."
	@for i in $$(seq 1 30); do \
		if curl -sf $(DEV_API_URL)/actuator/health >/dev/null; then \
			echo "Backend ready."; exit 0; \
		fi; \
		sleep 2; \
	done; \
	echo "Backend failed to become ready. Check $(DEV_SERVER_LOG)"; exit 1

dev-web: ## 启动前端开发服务器
	cd $(FRONTEND_DIR) && pnpm run dev

dev-down: ## 停止本地依赖服务
	$(DEV_COMPOSE) down --remove-orphans

dev-all-down: ## 停止本地开发环境（依赖 + 后端 + 前端）
	@bash scripts/dev-process.sh stop --pid-file $(DEV_SERVER_PID) || true
	@bash scripts/dev-process.sh stop --pid-file $(DEV_WEB_PID) || true
	@$(MAKE) dev-down

dev-status: ## 查看本地开发服务状态
	@echo "=== Dependency Services ==="
	@$(DEV_COMPOSE) ps
	@echo ""
	@echo "=== Backend ==="
	@if bash scripts/dev-process.sh status --pid-file $(DEV_SERVER_PID) >/dev/null 2>&1; then \
		echo "  Running (PID $$(cat $(DEV_SERVER_PID)))"; \
	else \
		echo "  Not running"; \
	fi
	@echo "=== Frontend ==="
	@if bash scripts/dev-process.sh status --pid-file $(DEV_WEB_PID) >/dev/null 2>&1; then \
		echo "  Running (PID $$(cat $(DEV_WEB_PID)))"; \
	else \
		echo "  Not running"; \
	fi

dev-logs: ## 实时查看开发服务日志（SERVICE=backend|frontend，默认 backend）
	@SERVICE=$${SERVICE:-backend}; \
	if [ "$$SERVICE" = "backend" ]; then \
		tail -f $(DEV_SERVER_LOG); \
	elif [ "$$SERVICE" = "frontend" ]; then \
		tail -f $(DEV_WEB_LOG); \
	else \
		echo "Unknown service: $$SERVICE. Use SERVICE=backend or SERVICE=frontend"; \
		exit 1; \
	fi

db-reset: ## 重置本地数据库（清空数据卷后重新起 postgres）
	$(DEV_COMPOSE) down -v --remove-orphans
	$(DEV_COMPOSE) up -d --wait postgres
	@echo "数据库已重置。★ 迁移由应用启动时自动执行（Flyway），"
	@echo "  跑 'make verify' 可以校验迁移与关键表是否就绪。"

# ---------------------------------------------------------------- GitHub

pr: ## 推送当前分支并创建 Pull Request（需要 gh CLI，仅限交互式终端）
	@if ! command -v gh >/dev/null 2>&1; then \
		echo "Error: gh CLI not found. Install from https://cli.github.com/"; \
		exit 1; \
	fi
	@if ! gh auth status >/dev/null 2>&1; then \
		echo "Error: gh CLI not authenticated. Run: gh auth login"; \
		exit 1; \
	fi
	@BRANCH=$$(git rev-parse --abbrev-ref HEAD); \
	if [ "$$BRANCH" = "main" ] || [ "$$BRANCH" = "master" ]; then \
		echo "Error: Cannot create PR from main/master branch."; \
		exit 1; \
	fi
	@if ! git diff --quiet || ! git diff --cached --quiet; then \
		echo "You have uncommitted changes:"; \
		git status --short; \
		echo ""; \
		printf "Commit all changes before creating PR? [y/N] "; \
		read -r answer; \
		if [ "$$answer" = "y" ] || [ "$$answer" = "Y" ]; then \
			git add -A; \
			git commit -m "chore: pre-PR commit"; \
		else \
			echo "Aborted. Commit or stash your changes first."; \
			exit 1; \
		fi; \
	fi
	@BRANCH=$$(git rev-parse --abbrev-ref HEAD); \
	echo "Pushing branch $$BRANCH to origin..."; \
	git push -u origin "$$BRANCH"
	@echo "Creating pull request..."
	@if gh pr view >/dev/null 2>&1; then \
		echo "A pull request already exists for this branch:"; \
		gh pr view --json url -q '.url'; \
		exit 0; \
	fi
	@gh pr create --fill --web || gh pr create --fill
