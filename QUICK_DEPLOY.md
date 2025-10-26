# 快速部署指南

## 🚀 三种部署方式

### 方式一：一键脚本部署（推荐新手）

```bash
# 1. 上传代码到服务器
scp -r ./videodownloader root@your-server-ip:/root/

# 2. SSH 登录服务器
ssh root@your-server-ip

# 3. 运行部署脚本
cd /root/videodownloader
chmod +x deploy.sh
sudo bash deploy.sh
```

**优点**: 全自动，无需手动配置
**适用**: Ubuntu/Debian 服务器

---

### 方式二：Docker 部署（推荐生产环境）

```bash
# 1. 安装 Docker 和 Docker Compose
curl -fsSL https://get.docker.com | sh
sudo apt install docker-compose -y

# 2. 上传代码到服务器
git clone https://github.com/your-repo/videodownloader.git
cd videodownloader

# 3. 配置环境变量
cp server/.env.example server/.env
nano server/.env  # 修改 JWT_SECRET

# 4. 构建并启动
docker-compose up -d --build

# 5. 查看日志
docker-compose logs -f
```

**优点**: 环境隔离，易于扩展
**适用**: 任何支持 Docker 的系统

---

### 方式三：手动部署（自定义配置）

详见 [DEPLOYMENT.md](./DEPLOYMENT.md) 完整文档。

---

## 📋 部署前检查清单

- [ ] 服务器配置: 2核4GB+ 内存
- [ ] 操作系统: Ubuntu 20.04+ / Debian 11+
- [ ] 域名已解析到服务器 IP
- [ ] 防火墙开放 80, 443, 22 端口
- [ ] 准备邮箱用于申请 SSL 证书

---

## ⚙️ 必要配置

### 1. 修改 JWT 密钥

```bash
# 生成随机密钥
openssl rand -base64 48

# 修改 server/.env
nano server/.env
# JWT_SECRET=生成的密钥
```

### 2. 修改前端 API 地址

```bash
# client/.env.production
REACT_APP_API_URL=/api
```

### 3. 配置 CORS

```bash
# server/.env
ALLOWED_ORIGINS=https://yoursite.com,https://www.yoursite.com
```

---

## 🔍 部署后验证

### 检查服务状态

```bash
# PM2 方式
pm2 status
pm2 logs

# Docker 方式
docker-compose ps
docker-compose logs backend
```

### 测试接口

```bash
# 健康检查
curl http://localhost:5000/api/health

# 前端访问
curl http://localhost
```

### 测试 HTTPS

```bash
# 访问你的域名
curl https://yoursite.com
```

---

## 🛠️ 常用命令

### PM2 部署

```bash
# 重启服务
pm2 restart all

# 查看日志
pm2 logs

# 停止服务
pm2 stop all

# 查看资源占用
pm2 monit
```

### Docker 部署

```bash
# 启动
docker-compose up -d

# 停止
docker-compose down

# 重启
docker-compose restart

# 查看日志
docker-compose logs -f backend

# 进入容器
docker-compose exec backend sh
```

### Nginx

```bash
# 测试配置
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx

# 查看访问日志
tail -f /var/log/nginx/videodownloader-access.log

# 查看错误日志
tail -f /var/log/nginx/videodownloader-error.log
```

---

## 🔐 安全建议

1. **修改默认密钥**
   ```bash
   # 修改 server/.env 中的 JWT_SECRET
   ```

2. **启用防火墙**
   ```bash
   sudo ufw enable
   sudo ufw allow ssh
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   ```

3. **定期更新**
   ```bash
   # 系统更新
   sudo apt update && sudo apt upgrade -y

   # yt-dlp 更新
   sudo pip3 install -U yt-dlp

   # Node.js 依赖更新
   cd /var/www/videodownloader/server
   npm update
   ```

4. **配置自动备份**
   ```bash
   # 已在 deploy.sh 中自动配置
   # 手动备份
   /root/backup-videodownloader.sh
   ```

---

## 🐛 故障排查

### 无法访问网站

```bash
# 检查 Nginx 状态
sudo systemctl status nginx

# 检查端口占用
netstat -tuln | grep 80
netstat -tuln | grep 443

# 检查防火墙
sudo ufw status
```

### 后端 API 无响应

```bash
# PM2 方式
pm2 status
pm2 logs
pm2 restart all

# Docker 方式
docker-compose logs backend
docker-compose restart backend
```

### yt-dlp 下载失败

```bash
# 更新 yt-dlp
sudo pip3 install -U yt-dlp

# 检查磁盘空间
df -h

# 手动测试下载
yt-dlp -F "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
```

### SSL 证书问题

```bash
# 续期证书
sudo certbot renew

# 强制续期
sudo certbot renew --force-renewal

# 查看证书状态
sudo certbot certificates
```

---

## 📊 性能优化

### 1. 启用 Nginx 缓存

```nginx
# /etc/nginx/nginx.conf
proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=my_cache:10m inactive=60m;
```

### 2. PM2 集群模式

```javascript
// ecosystem.config.js
instances: 'max',  // 使用所有 CPU 核心
exec_mode: 'cluster'
```

### 3. 增加系统资源限制

```bash
# /etc/security/limits.conf
* soft nofile 65536
* hard nofile 65536
```

---

## 📈 监控与日志

### 日志位置

- PM2 日志: `/var/log/pm2/`
- Nginx 访问日志: `/var/log/nginx/videodownloader-access.log`
- Nginx 错误日志: `/var/log/nginx/videodownloader-error.log`

### 实时监控

```bash
# PM2 监控
pm2 monit

# 系统资源
htop

# 磁盘监控
watch -n 1 df -h
```

---

## 🆘 获取帮助

遇到问题？查看完整文档: [DEPLOYMENT.md](./DEPLOYMENT.md)

或提交 Issue: https://github.com/your-repo/issues

---

**部署愉快！** 🎉
