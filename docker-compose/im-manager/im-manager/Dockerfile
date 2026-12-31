# 网络问题无法下载可在 .env 中将 JAVA_BASE_IMAGE 改为阿里云镜像：
# registry.cn-hangzhou.aliyuncs.com/bladex-repo/alpine-java:openjdk17_cn_slim
ARG JAVA_BASE_IMAGE=eclipse-temurin:17-jre-alpine
FROM ${JAVA_BASE_IMAGE}

LABEL maintainer="lex-team"
LABEL service="im-manager"

RUN if command -v apk >/dev/null 2>&1; then apk add --no-cache ffmpeg; \
    else apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*; fi

ENV TZ=Asia/Shanghai
RUN if [ -f "/usr/share/zoneinfo/$TZ" ]; then ln -snf "/usr/share/zoneinfo/$TZ" /etc/localtime && echo "$TZ" > /etc/timezone; fi

RUN mkdir -p /app/im-manager
WORKDIR /app/im-manager

ENV JAVA_OPTS="-Xms512m -Xmx1024m -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
  --add-opens java.base/java.lang=ALL-UNNAMED \
  --add-opens java.base/java.lang.invoke=ALL-UNNAMED \
  --add-opens java.base/java.lang.reflect=ALL-UNNAMED \
  --add-opens java.base/java.util=ALL-UNNAMED \
  --add-opens java.base/java.util.concurrent=ALL-UNNAMED \
  --add-opens java.base/java.io=ALL-UNNAMED \
  --add-opens java.base/java.net=ALL-UNNAMED \
  --add-opens java.base/java.math=ALL-UNNAMED \
  --add-opens java.base/java.text=ALL-UNNAMED \
  --add-opens java.management/sun.management=ALL-UNNAMED"

EXPOSE 6012

ENTRYPOINT ["sh", "-c", "if [ -f /data/im-manager.jar.sha256 ]; then (cd /data && sha256sum -c im-manager.jar.sha256) || { echo 'ERROR: /data/im-manager.jar checksum verification failed!' >&2; exit 1; }; fi; exec java $JAVA_OPTS -Djava.security.egd=file:/dev/./urandom -jar /data/im-manager.jar \"$@\"", "--"]
