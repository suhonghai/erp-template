# ---- Build Stage ----
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Cache dependencies
COPY pom.xml .
COPY erp-domain/pom.xml erp-domain/
COPY erp-auth/pom.xml erp-auth/
COPY erp-search/pom.xml erp-search/
COPY erp-infra/pom.xml erp-infra/
COPY erp-storage/pom.xml erp-storage/
COPY erp-notification/pom.xml erp-notification/
COPY erp-app/pom.xml erp-app/
COPY mvnw .
COPY .mvn .mvn
# ★ 用仓库自带的 .mvn/settings.xml（阿里云 Maven 镜像）加速国内构建
RUN ./mvnw -s .mvn/settings.xml dependency:go-offline -B

COPY . .
RUN ./mvnw -s .mvn/settings.xml package -DskipTests -B

# ---- Runtime Stage ----
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app

COPY --from=build /app/erp-app/target/*.jar app.jar

# 许可与版权声明（Apache-2.0 要求分发时附带 LICENSE 与 NOTICE）
COPY LICENSE NOTICE /usr/share/licenses/erp/

# Create the attachment storage directory and hand it to the runtime user.
#
# ★ 路径必须和 docker-compose 里的 STORAGE_BASE_PATH 一致（/var/lib/erp/storage）。
#   命名卷第一次创建时，Docker 会复制镜像里这个目录的**属主和权限**，
#   所以这里 chown 成 app 之后，挂载上来的卷才是可写的。
RUN mkdir -p /var/lib/erp/storage && \
    chown -R app:app /app /var/lib/erp/storage

USER app

EXPOSE 8090
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=12 \
  CMD wget -qO- http://localhost:8090/actuator/health || exit 1

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
