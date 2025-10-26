FROM node:18-alpine

LABEL maintainer="your-email@example.com"
LABEL description="视频下载器后端服务"

# 安装系统依赖
RUN apk add --no-cache \
    python3 \
    py3-pip \
    ffmpeg \
    wget

# 安装 yt-dlp
RUN pip3 install --no-cache-dir yt-dlp

# 创建应用目录
WORKDIR /app

# 复制 package 文件
COPY package*.json ./

# 安装生产依赖
RUN npm ci --only=production

# 复制源码
COPY . .

# 创建必要的目录
RUN mkdir -p /app/data /app/downloads

# 设置权限
RUN chown -R node:node /app

# 切换到非 root 用户
USER node

# 暴露端口
EXPOSE 5000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost:5000/api/health || exit 1

# 启动命令
CMD ["node", "index.js"]
