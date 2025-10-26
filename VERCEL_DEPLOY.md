# Vercel + 低成本后端部署方案

## 🎯 架构概览

```
用户请求
    ↓
Cloudflare DNS
    ↓
Vercel (前端) ──API请求──→ 后端 (低成本方案)
    ↓                          ↓
 静态页面                  yt-dlp + ffmpeg
```

---

## 💰 成本对比

| 方案 | 前端成本 | 后端成本 | 总计/月 | 适用场景 |
|------|---------|---------|--------|---------|
| **推荐方案** | Vercel 免费 | Railway $5 | **$5** | 小型项目 |
| 经济方案 | Vercel 免费 | Oracle Cloud 免费 | **$0** | 测试/个人 |
| 标准方案 | Vercel 免费 | Render $7 | **$7** | 中型项目 |
| 专业方案 | Vercel $20 | VPS $10-20 | **$30-40** | 商业项目 |

---

## 🚀 方案一：Vercel + Railway（推荐）

### 特点
- ✅ 前端：Vercel 免费托管，CDN 加速
- ✅ 后端：Railway $5/月（500小时运行时间）
- ✅ 自动 HTTPS
- ✅ 易于部署和维护

### 步骤 1: 部署前端到 Vercel

#### 1.1 准备代码
```bash
cd client

# 创建 vercel.json
cat > vercel.json << 'EOF'
{
  "version": 2,
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/static-build",
      "config": {
        "distDir": "build"
      }
    }
  ],
  "routes": [
    {
      "src": "/static/(.*)",
      "headers": {
        "cache-control": "public, max-age=31536000, immutable"
      },
      "dest": "/static/$1"
    },
    {
      "src": "/(.*)",
      "dest": "/index.html"
    }
  ],
  "env": {
    "REACT_APP_API_URL": "@api_url"
  }
}
EOF
```

#### 1.2 修改 package.json
```json
{
  "scripts": {
    "build": "react-scripts build",
    "vercel-build": "react-scripts build"
  }
}
```

#### 1.3 部署到 Vercel
```bash
# 安装 Vercel CLI
npm i -g vercel

# 登录
vercel login

# 部署
cd client
vercel

# 设置环境变量
vercel env add REACT_APP_API_URL
# 输入: https://your-backend.railway.app/api

# 生产部署
vercel --prod
```

**或通过 Web 界面部署**:
1. 访问 https://vercel.com
2. 导入 GitHub 仓库
3. 设置根目录为 `client`
4. 添加环境变量 `REACT_APP_API_URL`
5. 点击 Deploy

### 步骤 2: 部署后端到 Railway

#### 2.1 准备后端代码

创建 `server/railway.json`:
```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "startCommand": "node index.js",
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 10
  }
}
```

创建 `server/nixpacks.toml`:
```toml
[phases.setup]
nixPkgs = ["nodejs-18_x", "python3", "python3Packages.pip", "ffmpeg"]

[phases.install]
cmds = [
  "pip install yt-dlp",
  "npm ci --production"
]

[start]
cmd = "node index.js"
```

#### 2.2 修改后端支持环境变量
```bash
# server/.env.example 已创建
# 确保 index.js 使用环境变量
```

#### 2.3 部署到 Railway
```bash
# 安装 Railway CLI
npm i -g @railway/cli

# 登录
railway login

# 初始化项目
cd server
railway init

# 链接项目
railway link

# 设置环境变量
railway variables set JWT_SECRET=$(openssl rand -base64 48)
railway variables set NODE_ENV=production
railway variables set ALLOWED_ORIGINS=https://your-frontend.vercel.app

# 部署
railway up
```

**或通过 Web 界面**:
1. 访问 https://railway.app
2. New Project → Deploy from GitHub repo
3. 选择 `server` 目录
4. 添加环境变量
5. Deploy

---

## 🆓 方案二：Vercel + Oracle Cloud（免费）

### 特点
- ✅ 完全免费
- ✅ Oracle Cloud 永久免费套餐（4核24GB ARM）
- ⚠️ 需要信用卡验证
- ⚠️ 配置稍复杂

### Oracle Cloud 免费资源
- 2个 VM（4核 24GB 总计）
- 200GB 块存储
- 10TB 出站流量/月

### 步骤 1: 前端部署到 Vercel
（同方案一）

### 步骤 2: 后端部署到 Oracle Cloud

#### 2.1 创建 Oracle Cloud 账号
1. 访问 https://www.oracle.com/cloud/free/
2. 注册账号（需要信用卡验证，但不会扣费）

#### 2.2 创建 VM 实例
```bash
# 选择以下配置
- Shape: VM.Standard.A1.Flex
- CPU: 4核
- RAM: 24GB
- OS: Ubuntu 22.04
- 网络: 允许 HTTP(80) 和 HTTPS(443)
```

#### 2.3 部署后端
```bash
# SSH 登录
ssh ubuntu@<instance-ip>

# 使用部署脚本
cd /root
git clone https://github.com/your-repo/videodownloader.git
cd videodownloader
chmod +x deploy.sh
sudo bash deploy.sh
```

---

## 🎨 方案三：Vercel + Render（简单）

### 特点
- ✅ Render 免费套餐（512MB RAM，自动休眠）
- ✅ 或付费 $7/月（持续运行）
- ✅ 配置最简单
- ⚠️ 免费套餐冷启动较慢

### 部署到 Render

#### 创建 `server/render.yaml`
```yaml
services:
  - type: web
    name: videodownloader-api
    env: node
    region: oregon
    plan: free  # 或 starter ($7/月)
    buildCommand: npm install
    startCommand: node index.js
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 5000
      - key: JWT_SECRET
        generateValue: true
      - key: ALLOWED_ORIGINS
        value: https://your-frontend.vercel.app
    healthCheckPath: /api/health
```

#### 在 Render 上部署
1. 访问 https://render.com
2. New → Web Service
3. 连接 GitHub 仓库
4. 选择 `server` 目录
5. 部署

---

## 🌐 Cloudflare 配置

### 1. 添加域名到 Cloudflare

```bash
1. 登录 Cloudflare Dashboard
2. 添加站点（Add Site）
3. 输入你的域名
4. 选择免费计划
5. 更新域名的 Nameservers 到 Cloudflare 提供的 NS
```

### 2. DNS 配置

| 类型 | 名称 | 内容 | 代理状态 |
|------|------|------|---------|
| CNAME | @ | cname.vercel-dns.com | ✅ 已代理 |
| CNAME | www | cname.vercel-dns.com | ✅ 已代理 |
| CNAME | api | your-backend.railway.app | ✅ 已代理 |

### 3. SSL/TLS 设置
```
SSL/TLS → 概述 → 加密模式: 完全（严格）
```

### 4. 页面规则（可选）
```
URL: api.yourdomain.com/*
设置:
  - 缓存级别: 绕过
  - 始终使用 HTTPS: 开启
```

### 5. 速度优化
```
速度 → 优化
  - Auto Minify: ✅ JavaScript, CSS, HTML
  - Brotli: ✅ 启用
  - HTTP/2: ✅ 启用
  - 0-RTT: ✅ 启用
```

---

## 🔧 环境变量配置

### Vercel 环境变量
```bash
# Production
REACT_APP_API_URL=https://api.yourdomain.com

# 或直接使用后端地址
REACT_APP_API_URL=https://your-backend.railway.app/api
```

### Railway/Render 环境变量
```bash
NODE_ENV=production
PORT=5000
JWT_SECRET=<随机生成的密钥>
DOWNLOAD_DIR=/tmp/downloads
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

---

## 📝 完整部署步骤

### 1. 准备工作
```bash
# 克隆代码
git clone https://github.com/your-repo/videodownloader.git
cd videodownloader

# 安装依赖
cd client && npm install
cd ../server && npm install
```

### 2. 修改代码

#### 修改前端 API 地址
```bash
# client/src/components/DownloadSection.tsx
# 将所有 http://localhost:5000 替换为环境变量

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

// 使用
fetch(`${API_URL}/api/formats`, ...)
```

#### 或使用相对路径（推荐）
```javascript
// 如果前后端同域，直接使用
fetch('/api/formats', ...)  // 自动代理到后端
```

### 3. 推送到 GitHub
```bash
git add .
git commit -m "准备部署到 Vercel + Railway"
git push origin main
```

### 4. 部署前端（Vercel）
```bash
# CLI 方式
cd client
vercel --prod

# 或通过 vercel.com Web 界面导入
```

### 5. 部署后端（Railway）
```bash
# CLI 方式
cd server
railway up

# 或通过 railway.app Web 界面导入
```

### 6. 配置 Cloudflare
- 添加域名
- 配置 DNS（CNAME 指向 Vercel 和 Railway）
- 启用 SSL

### 7. 更新环境变量
```bash
# Vercel
vercel env add REACT_APP_API_URL
# 输入: https://api.yourdomain.com

# Railway
railway variables set ALLOWED_ORIGINS=https://yourdomain.com
```

### 8. 测试
```bash
# 访问你的域名
https://yourdomain.com

# 测试 API
curl https://api.yourdomain.com/api/health
```

---

## 💡 成本优化建议

### 1. Railway 省钱技巧
```bash
# 使用睡眠模式（不活跃时自动休眠）
railway settings set auto-sleep true

# 设置最小实例数为 0
railway settings set min-instances 0
```

### 2. 选择合适的地区
- Railway: 选择 US West (Oregon) - 成本较低
- Vercel: 自动选择最近的边缘节点

### 3. 流量优化
- 启用 Cloudflare CDN
- 压缩视频文件
- 限制单个文件大小

### 4. 免费额度利用
- Vercel: 100GB 带宽/月（免费）
- Railway: $5 credit/月（新用户前3个月）
- Cloudflare: 无限请求（免费）

---

## 📊 性能监控

### Vercel Analytics
```bash
# 安装
npm install @vercel/analytics

# 在 client/src/index.tsx 添加
import { Analytics } from '@vercel/analytics/react';

<Analytics />
```

### Railway Metrics
- Dashboard 自动显示 CPU、内存、网络使用情况

### Cloudflare Analytics
- 免费提供访问统计、威胁分析

---

## 🐛 常见问题

### Q: Vercel 构建失败
```bash
# 检查 package.json 的 build 脚本
# 确保有 vercel-build 或 build 脚本

# 设置 Node 版本
# vercel.json 添加:
{
  "build": {
    "env": {
      "NODE_VERSION": "18"
    }
  }
}
```

### Q: Railway 部署失败
```bash
# 检查 Procfile 或 railway.json
# 确保启动命令正确

# 查看日志
railway logs
```

### Q: CORS 错误
```bash
# 确保后端 ALLOWED_ORIGINS 包含前端域名
# server/.env
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

### Q: API 请求超时
```bash
# Railway 免费套餐有请求时长限制
# 考虑升级到付费套餐或优化请求

# Vercel Serverless 函数有 10 秒限制
# 长时间任务需要异步处理
```

---

## 🎯 最终推荐

### 个人/测试项目
- **前端**: Vercel（免费）
- **后端**: Oracle Cloud（免费）
- **DNS**: Cloudflare（免费）
- **总成本**: $0/月

### 小型商业项目
- **前端**: Vercel（免费）
- **后端**: Railway ($5/月)
- **DNS**: Cloudflare（免费）
- **总成本**: $5/月

### 中大型项目
- **前端**: Vercel Pro ($20/月)
- **后端**: VPS ($10-20/月)
- **DNS**: Cloudflare Pro ($20/月)
- **总成本**: $50-60/月

---

## 📚 参考资源

- [Vercel 文档](https://vercel.com/docs)
- [Railway 文档](https://docs.railway.app)
- [Cloudflare 文档](https://developers.cloudflare.com)
- [Oracle Cloud 免费套餐](https://www.oracle.com/cloud/free/)

---

**部署愉快！** 🚀
