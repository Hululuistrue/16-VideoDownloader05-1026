#!/bin/bash

###############################################################################
# 视频下载器 - 一键部署脚本 (Ubuntu/Debian)
# 用法: sudo bash deploy.sh
###############################################################################

set -e

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}================================${NC}"
echo -e "${GREEN}视频下载器 - 自动部署脚本${NC}"
echo -e "${GREEN}================================${NC}"

# 检查是否为 root 用户
if [ "$EUID" -ne 0 ]; then
  echo -e "${RED}错误: 请使用 sudo 运行此脚本${NC}"
  exit 1
fi

# 配置变量
INSTALL_DIR="/var/www/videodownloader"
DOMAIN=""
EMAIL=""

# 读取用户输入
read -p "请输入您的域名 (例如: example.com): " DOMAIN
read -p "请输入您的邮箱 (用于 SSL 证书): " EMAIL

if [ -z "$DOMAIN" ] || [ -z "$EMAIL" ]; then
  echo -e "${RED}错误: 域名和邮箱不能为空${NC}"
  exit 1
fi

echo -e "${YELLOW}开始部署到域名: $DOMAIN${NC}"

# 1. 更新系统
echo -e "${GREEN}[1/10] 更新系统...${NC}"
apt update && apt upgrade -y

# 2. 安装 Node.js
echo -e "${GREEN}[2/10] 安装 Node.js 18...${NC}"
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
    apt install -y nodejs
fi
node --version
npm --version

# 3. 安装 PM2
echo -e "${GREEN}[3/10] 安装 PM2...${NC}"
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2
fi

# 4. 安装 Nginx
echo -e "${GREEN}[4/10] 安装 Nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    apt install -y nginx
fi

# 5. 安装 Python3 和 ffmpeg
echo -e "${GREEN}[5/10] 安装 Python3 和 ffmpeg...${NC}"
apt install -y python3 python3-pip ffmpeg

# 6. 安装 yt-dlp
echo -e "${GREEN}[6/10] 安装 yt-dlp...${NC}"
pip3 install -U yt-dlp

# 7. 创建项目目录
echo -e "${GREEN}[7/10] 创建项目目录...${NC}"
mkdir -p $INSTALL_DIR
mkdir -p $INSTALL_DIR/downloads
mkdir -p /var/log/pm2

# 8. 复制代码 (假设当前目录就是项目目录)
echo -e "${GREEN}[8/10] 复制代码到生产目录...${NC}"
CURRENT_DIR=$(pwd)
rsync -av --exclude 'node_modules' --exclude 'build' --exclude '.git' \
  $CURRENT_DIR/ $INSTALL_DIR/

# 9. 安装依赖
echo -e "${GREEN}[9/10] 安装项目依赖...${NC}"

# 后端依赖
cd $INSTALL_DIR/server
npm install --production

# 创建 .env 文件
if [ ! -f .env ]; then
  JWT_SECRET=$(openssl rand -base64 48)
  cat > .env << EOF
NODE_ENV=production
PORT=5000
JWT_SECRET=$JWT_SECRET
DOWNLOAD_DIR=$INSTALL_DIR/downloads
ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
LOG_LEVEL=info
EOF
  echo -e "${YELLOW}已创建 .env 文件，请检查配置${NC}"
fi

# 前端构建
cd $INSTALL_DIR/client
npm install

# 修改前端 API 地址
cat > .env.production << EOF
REACT_APP_API_URL=/api
EOF

npm run build

# 10. 配置 PM2
echo -e "${GREEN}[10/10] 配置 PM2...${NC}"
cd $INSTALL_DIR/server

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

pm2 start ecosystem.config.js
pm2 save

# 设置 PM2 开机自启
pm2 startup systemd -u root --hp /root
systemctl enable pm2-root

# 11. 配置 Nginx
echo -e "${GREEN}配置 Nginx...${NC}"

cat > /etc/nginx/sites-available/videodownloader << EOF
upstream api_backend {
    server 127.0.0.1:5000;
    keepalive 64;
}

server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;

    root $INSTALL_DIR/client/build;
    index index.html;

    # 前端路由
    location / {
        try_files \$uri \$uri/ /index.html;
        add_header Cache-Control "public, max-age=3600";
    }

    # 后端 API
    location /api/ {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;

        proxy_connect_timeout 600s;
        proxy_send_timeout 600s;
        proxy_read_timeout 600s;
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

    client_max_body_size 10M;

    access_log /var/log/nginx/videodownloader-access.log;
    error_log /var/log/nginx/videodownloader-error.log;
}
EOF

# 启用站点
ln -sf /etc/nginx/sites-available/videodownloader /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# 测试 Nginx 配置
nginx -t

# 重启 Nginx
systemctl restart nginx

# 12. 配置 SSL
echo -e "${GREEN}配置 SSL 证书 (Let's Encrypt)...${NC}"
apt install -y certbot python3-certbot-nginx

certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos --email $EMAIL --redirect

# 13. 配置防火墙
echo -e "${GREEN}配置防火墙...${NC}"
ufw --force enable
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp

# 14. 创建备份脚本
echo -e "${GREEN}创建备份脚本...${NC}"
cat > /root/backup-videodownloader.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/backup/videodownloader"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

tar -czf $BACKUP_DIR/data_$DATE.tar.gz \
  /var/www/videodownloader/server/users.json \
  /var/www/videodownloader/server/downloads.json \
  /var/www/videodownloader/server/guest-downloads.json

find $BACKUP_DIR -type f -mtime +30 -delete
EOF

chmod +x /root/backup-videodownloader.sh

# 添加定时任务
(crontab -l 2>/dev/null; echo "0 2 * * * /root/backup-videodownloader.sh") | crontab -

# 完成
echo -e "${GREEN}================================${NC}"
echo -e "${GREEN}部署完成！${NC}"
echo -e "${GREEN}================================${NC}"
echo ""
echo -e "${YELLOW}访问地址:${NC} https://$DOMAIN"
echo ""
echo -e "${YELLOW}常用命令:${NC}"
echo "  查看后端日志: pm2 logs"
echo "  重启后端: pm2 restart all"
echo "  查看状态: pm2 status"
echo "  查看 Nginx 日志: tail -f /var/log/nginx/videodownloader-access.log"
echo ""
echo -e "${YELLOW}注意事项:${NC}"
echo "  1. 请确保 DNS 已正确解析到此服务器"
echo "  2. 首次访问可能需要等待几分钟 SSL 证书生效"
echo "  3. 后端环境变量配置文件: $INSTALL_DIR/server/.env"
echo "  4. 定期备份数据文件 (自动备份已配置)"
echo ""
echo -e "${GREEN}祝您使用愉快！${NC}"
