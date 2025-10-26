# 视频下载器 - 生产环境部署指南

## 目录
1. [部署架构](#部署架构)
2. [前置准备](#前置准备)
3. [部署方案](#部署方案)
4. [环境配置](#环境配置)
5. [安全加固](#安全加固)
6. [监控与维护](#监控与维护)

---

## 部署架构

### 当前架构
- **前端**: React + TypeScript (CRA)
- **后端**: Node.js + Express
- **依赖**: yt-dlp, ffmpeg
- **数据**: JSON 文件存储 (users.json, downloads.json)

### 推荐部署架构

```
┌─────────────┐
│   Cloudflare │  (CDN + DDoS 防护)
└──────┬──────┘
       │
┌──────▼──────┐
│   Nginx      │  (反向代理 + HTTPS)
└──────┬──────┘
       │
   ┌───┴────┐
   │        │
┌──▼──┐  ┌─▼───┐
│React│  │Node │  (前端静态文件 + 后端API)
└─────┘  └──┬──┘
            │
     ┌──────┴──────┐
     │ yt-dlp      │
     │ ffmpeg      │
     │ JSON Files  │
     └─────────────┘
```

---

## 前置准备

### 1. 服务器要求
- **操作系统**: Ubuntu 20.04+ / CentOS 8+ / Debian 11+
- **CPU**: 2核心以上
- **内存**: 4GB 以上 (推荐 8GB)
- **硬盘**: 50GB 以上 SSD
- **带宽**: 10Mbps+ (视频下载需要)

### 2. 域名与 SSL
- 注册域名 (例如: yoursite.com)
- 配置 DNS 解析到服务器 IP
- 申请 SSL 证书 (推荐使用 Let's Encrypt)

### 3. 必需软件
```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装 Node.js (v18+)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 PM2 (进程管理)
sudo npm install -g pm2

# 安装 Nginx
sudo apt install -y nginx

# 安装 Python3 (yt-dlp 依赖)
sudo apt install -y python3 python3-pip

# 安装 ffmpeg
sudo apt install -y ffmpeg

# 安装 yt-dlp
sudo pip3 install yt-dlp
```

---

## 部署方案

### 方案一：VPS 单机部署 (推荐小型项目)

#### 步骤 1: 上传代码
```bash
# 在服务器上创建项目目录
sudo mkdir -p /var/www/videodownloader
sudo chown -R $USER:$USER /var/www/videodownloader
cd /var/www/videodownloader

# 使用 Git 克隆代码
git clone https://github.com/your-repo/videodownloader.git .

# 或者使用 SCP 上传
# scp -r ./videodownloader root@your-server-ip:/var/www/
```

#### 步骤 2: 安装依赖
```bash
# 后端依赖
cd /var/www/videodownloader/server
npm install --production

# 前端依赖并构建
cd /var/www/videodownloader/client
npm install
npm run build
```

#### 步骤 3: 配置环境变量
```bash
# 创建后端环境变量文件
cd /var/www/videodownloader/server
cat > .env << 'EOF'
NODE_ENV=production
PORT=5000
JWT_SECRET=your-super-secret-key-change-this-in-production
DOWNLOAD_DIR=/var/www/videodownloader/downloads
ALLOWED_ORIGINS=https://yoursite.com
EOF

# 创建下载目录
mkdir -p /var/www/videodownloader/downloads
chmod 755 /var/www/videodownloader/downloads
```

#### 步骤 4: 修改后端代码支持环境变量

创建 `server/.env` 支持:
```javascript
// server/index.js 顶部添加
require('dotenv').config();

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// CORS 配置修改为
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true
}));
```

#### 步骤 5: 使用 PM2 启动后端
```bash
cd /var/www/videodownloader/server

# 创建 PM2 配置文件
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'videodownloader-api',
    script: './index.js',
    instances: 2,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    error_file: '/var/log/pm2/videodownloader-error.log',
    out_file: '/var/log/pm2/videodownloader-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    max_memory_restart: '1G',
    autorestart: true,
    watch: false
  }]
};
EOF

# 启动应用
pm2 start ecosystem.config.js

# 设置开机自启
pm2 startup
pm2 save
```

#### 步骤 6: 配置 Nginx
```bash
sudo nano /etc/nginx/sites-available/videodownloader

# 粘贴以下配置
```

```nginx
# /etc/nginx/sites-available/videodownloader

# 后端 API
upstream api_backend {
    server 127.0.0.1:5000;
    keepalive 64;
}

server {
    listen 80;
    server_name yoursite.com www.yoursite.com;

    # 重定向到 HTTPS (稍后配置 SSL 后启用)
    # return 301 https://$server_name$request_uri;

    # 前端静态文件
    root /var/www/videodownloader/client/build;
    index index.html;

    # 前端路由
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "public, max-age=3600";
    }

    # 后端 API 代理
    location /api/ {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # 超时设置 (下载视频可能需要较长时间)
        proxy_connect_timeout 600s;
        proxy_send_timeout 600s;
        proxy_read_timeout 600s;
        send_timeout 600s;
    }

    # 下载进度查询接口
    location /api/progress/ {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # 安全头部
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # 日志
    access_log /var/log/nginx/videodownloader-access.log;
    error_log /var/log/nginx/videodownloader-error.log;

    # 限制请求体大小 (防止滥用)
    client_max_body_size 10M;
}
```

```bash
# 启用站点
sudo ln -s /etc/nginx/sites-available/videodownloader /etc/nginx/sites-enabled/

# 测试配置
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx
```

#### 步骤 7: 配置 SSL (Let's Encrypt)
```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 申请证书
sudo certbot --nginx -d yoursite.com -d www.yoursite.com

# 自动续期
sudo certbot renew --dry-run
```

#### 步骤 8: 修改前端 API 地址
```bash
# 修改前端 API 基础 URL
cd /var/www/videodownloader/client/src

# 创建环境变量文件
cat > .env.production << 'EOF'
REACT_APP_API_URL=https://yoursite.com/api
EOF

# 重新构建前端
npm run build
```

或者直接修改代码中的 API 地址为相对路径 `/api`。

---

### 方案二：Docker 容器化部署 (推荐生产环境)

#### 1. 创建 Dockerfile

**后端 Dockerfile**:
```dockerfile
# server/Dockerfile
FROM node:18-alpine

# 安装系统依赖
RUN apk add --no-cache \
    python3 \
    py3-pip \
    ffmpeg

# 安装 yt-dlp
RUN pip3 install yt-dlp

WORKDIR /app

# 复制依赖文件
COPY package*.json ./
RUN npm install --production

# 复制源码
COPY . .

# 创建数据目录
RUN mkdir -p /app/data /app/downloads

EXPOSE 5000

CMD ["node", "index.js"]
```

**前端 Dockerfile**:
```dockerfile
# client/Dockerfile
FROM node:18-alpine as build

WORKDIR /app
COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# Nginx 服务
FROM nginx:alpine
COPY --from=build /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

#### 2. 创建 docker-compose.yml
```yaml
version: '3.8'

services:
  frontend:
    build:
      context: ./client
      dockerfile: Dockerfile
    ports:
      - "80:80"
    depends_on:
      - backend
    restart: unless-stopped

  backend:
    build:
      context: ./server
      dockerfile: Dockerfile
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
      - PORT=5000
      - JWT_SECRET=${JWT_SECRET}
    volumes:
      - ./server/data:/app/data
      - ./downloads:/app/downloads
    restart: unless-stopped

volumes:
  downloads:
```

#### 3. 部署
```bash
# 创建 .env 文件
cat > .env << 'EOF'
JWT_SECRET=your-super-secret-key-change-this
EOF

# 构建并启动
docker-compose up -d --build

# 查看日志
docker-compose logs -f

# 停止
docker-compose down
```

---

## 环境配置

### 后端环境变量 (.env)
```bash
# 运行环境
NODE_ENV=production

# 服务端口
PORT=5000

# JWT 密钥 (必须修改!)
JWT_SECRET=your-super-secret-key-at-least-32-characters-long

# 下载目录
DOWNLOAD_DIR=/var/www/videodownloader/downloads

# 允许的来源 (CORS)
ALLOWED_ORIGINS=https://yoursite.com,https://www.yoursite.com

# 数据库 (如果迁移到数据库)
# DATABASE_URL=postgresql://user:password@localhost:5432/videodownloader

# Redis (如果使用缓存)
# REDIS_URL=redis://localhost:6379
```

### 前端环境变量 (.env.production)
```bash
# API 基础 URL
REACT_APP_API_URL=/api

# 网站标题
REACT_APP_SITE_NAME=视频下载器
```

---

## 安全加固

### 1. 修改 JWT Secret
```bash
# 生成强密码
openssl rand -base64 48
# 将结果写入 .env 的 JWT_SECRET
```

### 2. 限制文件上传和请求
```javascript
// server/index.js
const rateLimit = require('express-rate-limit');

// 安装: npm install express-rate-limit

// API 限流
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 100, // 最多100个请求
  message: '请求过于频繁，请稍后再试'
});

app.use('/api/', apiLimiter);

// 下载限流
const downloadLimiter = rateLimit({
  windowMs: 60 * 1000, // 1分钟
  max: 5, // 最多5次下载
  message: '下载请求过于频繁'
});

app.use('/api/download', downloadLimiter);
app.use('/api/download-merged', downloadLimiter);
```

### 3. 防火墙配置
```bash
# UFW 防火墙
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### 4. 定期更新依赖
```bash
# 检查过期依赖
npm outdated

# 更新依赖
npm update

# 审计安全漏洞
npm audit
npm audit fix
```

### 5. 数据备份
```bash
# 备份脚本
cat > /root/backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/backup/videodownloader"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# 备份数据文件
tar -czf $BACKUP_DIR/data_$DATE.tar.gz \
  /var/www/videodownloader/server/users.json \
  /var/www/videodownloader/server/downloads.json \
  /var/www/videodownloader/server/guest-downloads.json

# 删除30天前的备份
find $BACKUP_DIR -type f -mtime +30 -delete
EOF

chmod +x /root/backup.sh

# 添加定时任务 (每天凌晨2点备份)
(crontab -l 2>/dev/null; echo "0 2 * * * /root/backup.sh") | crontab -
```

---

## 监控与维护

### 1. PM2 监控
```bash
# 查看状态
pm2 status

# 查看日志
pm2 logs

# 重启应用
pm2 restart all

# 监控面板
pm2 monit
```

### 2. Nginx 日志分析
```bash
# 实时查看访问日志
tail -f /var/log/nginx/videodownloader-access.log

# 错误日志
tail -f /var/log/nginx/videodownloader-error.log

# 统计访问量
cat /var/log/nginx/videodownloader-access.log | wc -l
```

### 3. 系统资源监控
```bash
# 安装 htop
sudo apt install htop

# 实时监控
htop

# 磁盘使用
df -h

# 内存使用
free -h
```

### 4. 自动化监控 (可选)
- 使用 Prometheus + Grafana
- 使用 Uptime Robot 监控服务可用性
- 配置邮件/短信告警

---

## 性能优化建议

### 1. 启用 Gzip 压缩 (Nginx)
```nginx
gzip on;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/plain text/css text/xml text/javascript application/json application/javascript application/xml+rss;
```

### 2. CDN 加速
- 使用 Cloudflare 免费 CDN
- 或使用阿里云/腾讯云 CDN

### 3. 数据库迁移 (扩展性)
将 JSON 文件迁移到 PostgreSQL 或 MongoDB:
```bash
# 安装 PostgreSQL
sudo apt install postgresql postgresql-contrib

# 创建数据库
sudo -u postgres createdb videodownloader
```

### 4. Redis 缓存 (可选)
```bash
# 安装 Redis
sudo apt install redis-server

# 启动 Redis
sudo systemctl start redis
sudo systemctl enable redis
```

---

## 故障排查

### 常见问题

1. **无法连接到后端 API**
   - 检查防火墙: `sudo ufw status`
   - 检查 PM2 状态: `pm2 status`
   - 检查端口占用: `netstat -tuln | grep 5000`

2. **yt-dlp 下载失败**
   - 更新 yt-dlp: `sudo pip3 install -U yt-dlp`
   - 检查磁盘空间: `df -h`

3. **内存不足**
   - 增加 swap 空间
   - 限制 PM2 实例数量

4. **SSL 证书问题**
   - 续期证书: `sudo certbot renew`
   - 测试配置: `sudo nginx -t`

---

## 成本估算

### 最小配置 (适合测试/小流量)
- **VPS**: Vultr/DigitalOcean - $5/月 (1核2GB)
- **域名**: Namecheap - $10/年
- **SSL**: Let's Encrypt - 免费
- **总计**: ~$70/年

### 推荐配置 (适合生产环境)
- **VPS**: $20/月 (2核4GB)
- **域名**: $10/年
- **CDN**: Cloudflare Pro - $20/月 (可选)
- **备份**: $5/月
- **总计**: ~$300-540/年

---

## 下一步优化

1. ✅ 迁移到 PostgreSQL 数据库
2. ✅ 添加 Redis 缓存层
3. ✅ 实现文件存储到对象存储 (S3/OSS)
4. ✅ 添加用户头像上传功能
5. ✅ 集成支付系统 (会员订阅)
6. ✅ 多语言支持 (i18n)
7. ✅ 移动端适配 (PWA)

---

## 支持与联系

如有问题，请联系:
- Email: support@yoursite.com
- GitHub Issues: https://github.com/your-repo/issues

---

**最后更新**: 2025-10-02
