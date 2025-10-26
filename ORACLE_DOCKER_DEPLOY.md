# Oracle Cloud + Docker Compose 部署指南

## 前置准备

- ✅ Oracle Cloud Ubuntu 实例
- ✅ 可通过 SSH 登录
- ✅ Public IP 地址

## 第一步：配置 Oracle Cloud 防火墙

### 1.1 在 Oracle Cloud Console 开放端口

1. 登录 Oracle Cloud Console
2. 进入：**计算 → 实例 → 点击您的实例**
3. 点击：**虚拟云网络名称**
4. 点击：**安全列表 → Default Security List**
5. 点击：**添加入站规则**

添加以下规则：

| 源 CIDR | IP 协议 | 目标端口 | 说明 |
|---------|---------|---------|------|
| 0.0.0.0/0 | TCP | 80 | HTTP |
| 0.0.0.0/0 | TCP | 443 | HTTPS |
| 0.0.0.0/0 | TCP | 3000 | 前端（开发） |
| 0.0.0.0/0 | TCP | 5000 | 后端 API |

### 1.2 配置 Ubuntu 防火墙

```bash
# SSH 登录到服务器
ssh ubuntu@<YOUR_PUBLIC_IP>

# 配置 iptables（Oracle Cloud Ubuntu 默认使用 iptables）
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3000 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 5000 -j ACCEPT

# 保存规则
sudo netfilter-persistent save
```

## 第二步：安装 Docker 和 Docker Compose

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装 Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 将当前用户添加到 docker 组（避免每次使用 sudo）
sudo usermod -aG docker $USER

# 安装 Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# 验证安装
docker --version
docker-compose --version

# ⚠️ 重要：重新登录以使 docker 组权限生效
exit
# 再次 SSH 登录
ssh ubuntu@<YOUR_PUBLIC_IP>
```

## 第三步：上传项目代码

### 方法 1：使用 Git（推荐）

```bash
# 安装 git
sudo apt install git -y

# 克隆项目（替换为您的仓库地址）
cd ~
git clone <YOUR_REPO_URL> videodownloader
cd videodownloader
```

### 方法 2：使用 SCP 上传

在**本地电脑**执行：

```bash
# 打包项目（排除 node_modules）
cd C:\Personals\06-git\05-practice\16-videodownloader05
tar --exclude='node_modules' --exclude='.git' -czf videodownloader.tar.gz .

# 上传到服务器
scp videodownloader.tar.gz ubuntu@<YOUR_PUBLIC_IP>:~/

# SSH 登录到服务器解压
ssh ubuntu@<YOUR_PUBLIC_IP>
mkdir -p ~/videodownloader
tar -xzf videodownloader.tar.gz -C ~/videodownloader
cd ~/videodownloader
```

## 第四步：配置环境变量

```bash
# 创建后端环境变量文件
cd ~/videodownloader/server
cat > .env << 'EOF'
PORT=5000
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
NODE_ENV=production
DOWNLOAD_DIR=./downloads
EOF

# 修改 JWT_SECRET（生成随机密钥）
sed -i "s/your-super-secret-jwt-key-change-this-in-production/$(openssl rand -base64 32)/" .env
```

## 第五步：准备 Docker 配置

### 5.1 检查现有的 docker-compose.yml

```bash
cd ~/videodownloader
cat docker-compose.yml
```

### 5.2 修改配置（如果需要）

编辑 `docker-compose.yml`，确保端口配置正确：

```yaml
version: '3.8'

services:
  backend:
    build: ./server
    ports:
      - "5000:5000"
    volumes:
      - ./server/downloads:/app/downloads
      - ./server/users.json:/app/users.json
      - ./server/downloads.json:/app/downloads.json
    environment:
      - NODE_ENV=production
    restart: unless-stopped

  frontend:
    build: ./client
    ports:
      - "3000:80"
    depends_on:
      - backend
    restart: unless-stopped
```

## 第六步：构建和启动服务

```bash
cd ~/videodownloader

# 构建 Docker 镜像（首次需要几分钟）
docker-compose build

# 启动服务
docker-compose up -d

# 查看运行状态
docker-compose ps

# 查看日志
docker-compose logs -f
```

## 第七步：验证部署

```bash
# 检查服务状态
docker-compose ps

# 测试后端 API
curl http://localhost:5000/api/health

# 测试前端
curl http://localhost:3000
```

### 浏览器访问

- **前端**：http://YOUR_PUBLIC_IP:3000
- **后端 API**：http://YOUR_PUBLIC_IP:5000

## 第八步：配置 Nginx 反向代理（可选，推荐）

如果想使用 80 端口访问，不显示端口号：

```bash
# 安装 Nginx
sudo apt install nginx -y

# 创建 Nginx 配置
sudo nano /etc/nginx/sites-available/videodownloader
```

粘贴以下配置：

```nginx
server {
    listen 80;
    server_name YOUR_PUBLIC_IP;  # 或您的域名

    # 前端
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # 后端 API
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;

        # 增加超时时间（用于大文件下载）
        proxy_connect_timeout 600;
        proxy_send_timeout 600;
        proxy_read_timeout 600;
    }
}
```

```bash
# 启用配置
sudo ln -s /etc/nginx/sites-available/videodownloader /etc/nginx/sites-enabled/

# 删除默认配置
sudo rm /etc/nginx/sites-enabled/default

# 测试配置
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx
```

现在可以直接访问：http://YOUR_PUBLIC_IP

## 常用管理命令

```bash
# 查看运行状态
docker-compose ps

# 查看日志
docker-compose logs -f
docker-compose logs backend  # 只看后端日志
docker-compose logs frontend # 只看前端日志

# 重启服务
docker-compose restart

# 停止服务
docker-compose stop

# 停止并删除容器
docker-compose down

# 更新代码后重新部署
git pull  # 如果使用 Git
docker-compose down
docker-compose build
docker-compose up -d

# 清理旧镜像（释放空间）
docker system prune -a
```

## 故障排查

### 问题 1：无法访问服务

```bash
# 检查容器是否运行
docker-compose ps

# 检查端口是否监听
sudo netstat -tlnp | grep -E '3000|5000'

# 检查防火墙
sudo iptables -L -n | grep -E '3000|5000'

# 检查日志
docker-compose logs
```

### 问题 2：内存不足

```bash
# 查看内存使用
free -h
docker stats

# 如果内存不足，可以添加 swap
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 问题 3：yt-dlp 下载失败

```bash
# 进入后端容器
docker-compose exec backend sh

# 手动测试 yt-dlp
yt-dlp --version
yt-dlp -F "https://www.youtube.com/watch?v=test"

# 更新 yt-dlp
pip install -U yt-dlp

# 退出容器
exit
```

## 安全建议

1. **修改默认密码**：首次登录后立即修改管理员密码
2. **限制 IP 访问**：在 Oracle Cloud 安全列表中限制特定 IP
3. **启用 HTTPS**：使用 Let's Encrypt 免费证书
4. **定期更新**：`docker-compose pull && docker-compose up -d`
5. **备份数据**：定期备份 `users.json` 和 `downloads.json`

```bash
# 自动备份脚本
cat > ~/backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR=~/backups
mkdir -p $BACKUP_DIR
DATE=$(date +%Y%m%d_%H%M%S)
tar -czf $BACKUP_DIR/videodownloader_$DATE.tar.gz \
  ~/videodownloader/server/users.json \
  ~/videodownloader/server/downloads.json \
  ~/videodownloader/server/downloads
# 保留最近7天的备份
find $BACKUP_DIR -name "videodownloader_*.tar.gz" -mtime +7 -delete
EOF

chmod +x ~/backup.sh

# 添加到 crontab（每天凌晨3点备份）
(crontab -l 2>/dev/null; echo "0 3 * * * ~/backup.sh") | crontab -
```

## 配置 HTTPS（可选）

```bash
# 安装 Certbot
sudo apt install certbot python3-certbot-nginx -y

# 获取证书（需要域名）
sudo certbot --nginx -d your-domain.com

# 自动续期
sudo certbot renew --dry-run
```

## 完成！

您的视频下载器现在应该已经在 Oracle Cloud 上运行了！

访问地址：
- **有 Nginx**：http://YOUR_PUBLIC_IP
- **无 Nginx**：http://YOUR_PUBLIC_IP:3000

---

## 快速命令参考

```bash
# 一键启动
cd ~/videodownloader && docker-compose up -d

# 一键停止
cd ~/videodownloader && docker-compose down

# 查看状态
cd ~/videodownloader && docker-compose ps

# 查看日志
cd ~/videodownloader && docker-compose logs -f

# 重启服务
cd ~/videodownloader && docker-compose restart

# 更新部署
cd ~/videodownloader && git pull && docker-compose down && docker-compose build && docker-compose up -d
```
