const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');

const JWT_SECRET = 'your-secret-key-change-in-production';
const USERS_FILE = path.join(__dirname, 'users.json');
const DOWNLOADS_FILE = path.join(__dirname, 'downloads.json');
const GUEST_DOWNLOADS_FILE = path.join(__dirname, 'guest-downloads.json');

// 初始化数据文件
function initDataFiles() {
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify({
      users: [],
      nextId: 1
    }));
  }

  if (!fs.existsSync(DOWNLOADS_FILE)) {
    fs.writeFileSync(DOWNLOADS_FILE, JSON.stringify({
      downloads: []
    }));
  }

  if (!fs.existsSync(GUEST_DOWNLOADS_FILE)) {
    fs.writeFileSync(GUEST_DOWNLOADS_FILE, JSON.stringify({
      downloads: []
    }));
  }
}

// 读取用户数据
function readUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return { users: [], nextId: 1 };
  }
}

// 保存用户数据
function saveUsers(data) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

// 读取下载记录
function readDownloads() {
  try {
    const data = fs.readFileSync(DOWNLOADS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return { downloads: [] };
  }
}

// 保存下载记录
function saveDownloads(data) {
  fs.writeFileSync(DOWNLOADS_FILE, JSON.stringify(data, null, 2));
}

// 读取游客下载记录
function readGuestDownloads() {
  try {
    const data = fs.readFileSync(GUEST_DOWNLOADS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return { downloads: [] };
  }
}

// 保存游客下载记录
function saveGuestDownloads(data) {
  fs.writeFileSync(GUEST_DOWNLOADS_FILE, JSON.stringify(data, null, 2));
}

// 检查游客下载权限（基于IP地址）
function checkGuestDownloadPermission(ipAddress) {
  const guestDownloads = readGuestDownloads();
  const today = new Date().toDateString();

  // 清理过期的游客下载记录（超过1天）
  guestDownloads.downloads = guestDownloads.downloads.filter(d => {
    const downloadDate = new Date(d.downloadedAt).toDateString();
    return downloadDate === today;
  });
  saveGuestDownloads(guestDownloads);

  // 统计今天这个IP的下载次数
  const todayDownloads = guestDownloads.downloads.filter(d => {
    const downloadDate = new Date(d.downloadedAt).toDateString();
    return d.ipAddress === ipAddress && downloadDate === today;
  });

  if (todayDownloads.length >= 3) {
    return { allowed: false, reason: '游客每日最多下载3次，请注册账号获取更多下载次数' };
  }

  return { allowed: true, reason: '允许下载' };
}

// 记录游客下载
function recordGuestDownload(ipAddress, filename, url) {
  const guestDownloads = readGuestDownloads();
  const downloadRecord = {
    id: Date.now(),
    ipAddress,
    filename,
    url,
    downloadedAt: new Date().toISOString()
  };
  guestDownloads.downloads.push(downloadRecord);
  saveGuestDownloads(guestDownloads);
  return downloadRecord;
}

// 用户注册
function registerUser(username, email, password) {
  const data = readUsers();
  
  // 检查用户名是否已存在
  if (data.users.find(user => user.username === username)) {
    throw new Error('用户名已存在');
  }
  
  // 检查邮箱是否已存在
  if (data.users.find(user => user.email === email)) {
    throw new Error('邮箱已被注册');
  }
  
  // 加密密码
  const hashedPassword = bcrypt.hashSync(password, 10);
  
  // 创建新用户
  const newUser = {
    id: data.nextId++,
    username,
    email,
    password: hashedPassword,
    role: 'user', // user, vip, admin
    createdAt: new Date().toISOString(),
    downloadCount: 0,
    maxDownloads: 10 // 普通用户每日限制
  };
  
  data.users.push(newUser);
  saveUsers(data);
  
  // 返回用户信息（不包含密码）
  const { password: _, ...userInfo } = newUser;
  return userInfo;
}

// 用户登录
function loginUser(username, password) {
  const data = readUsers();
  const user = data.users.find(u => u.username === username || u.email === username);
  
  if (!user) {
    throw new Error('用户不存在');
  }
  
  if (!bcrypt.compareSync(password, user.password)) {
    throw new Error('密码错误');
  }
  
  // 生成 JWT token
  const token = jwt.sign(
    { 
      userId: user.id, 
      username: user.username, 
      role: user.role 
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  // 返回用户信息和token
  const { password: _, ...userInfo } = user;
  return { user: userInfo, token };
}

// 验证 JWT token
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    throw new Error('Token无效');
  }
}

// 获取用户信息
function getUserById(userId) {
  const data = readUsers();
  const user = data.users.find(u => u.id === userId);
  if (!user) {
    throw new Error('用户不存在');
  }
  const { password: _, ...userInfo } = user;
  return userInfo;
}

// 更新用户下载次数
function updateUserDownloadCount(userId) {
  const data = readUsers();
  const userIndex = data.users.findIndex(u => u.id === userId);
  
  if (userIndex === -1) {
    throw new Error('用户不存在');
  }
  
  data.users[userIndex].downloadCount++;
  saveUsers(data);
  
  return data.users[userIndex];
}

// 检查用户下载权限
function checkDownloadPermission(userId) {
  const user = getUserById(userId);
  
  if (user.role === 'admin' || user.role === 'vip') {
    return { allowed: true, reason: 'VIP用户无限制' };
  }
  
  if (user.downloadCount >= user.maxDownloads) {
    return { allowed: false, reason: '已达到每日下载限制' };
  }
  
  return { allowed: true, reason: '允许下载' };
}

// 记录下载历史
function recordDownload(userId, filename, url, format, path) {
  const downloads = readDownloads();
  const downloadRecord = {
    id: Date.now(),
    userId,
    filename,
    url,
    format,
    path, // 新增字段，记录真实保存路径
    downloadedAt: new Date().toISOString()
  };
  downloads.downloads.push(downloadRecord);
  saveDownloads(downloads);
  return downloadRecord;
}

// 获取用户下载历史
function getUserDownloads(userId) {
  const downloads = readDownloads();
  return downloads.downloads.filter(d => d.userId === userId);
}

// 获取所有下载记录（管理员功能）
function getAllDownloads() {
  const downloads = readDownloads();
  return downloads.downloads;
}

function parseRes(res) {
  if (!res) return 0;
  
  // 处理 1920x1080 格式
  const dimensionMatch = res.match(/(\d+)x(\d+)/);
  if (dimensionMatch) {
    const height = parseInt(dimensionMatch[2]);
    return height; // 返回高度作为分辨率
  }
  
  if (res.includes('4320') || res.toLowerCase().includes('8k')) return 4320;
  if (res.includes('2160') || res.toLowerCase().includes('4k')) return 2160;
  if (res.includes('1440') || res.toLowerCase().includes('2k')) return 1440;
  const match = res.match(/(\d{3,4})p/);
  return match ? parseInt(match[1]) : 0;
}

function checkFormatPermission(user, format) {
  // 添加格式验证
  if (!format) {
    console.error('checkFormatPermission: format is undefined');
    return false;
  }

  const res = parseRes(format.resolution || format.format_note || '');
  console.log('checkFormatPermission 调试:', {
    user: user,
    formatResolution: format.resolution,
    formatNote: format.format_note,
    parsedRes: res
  });

  if (!user) {
    console.log('游客权限检查: res =', res, ', 允许:', res <= 480);
    return res <= 480; // 游客（MVP要求）
  }
  if (user.role === 'user') {
    console.log('普通用户权限检查: res =', res, ', 允许:', res <= 1080);
    return res <= 1080;
  }
  if (user.role === 'vip' || user.role === 'admin') {
    console.log('VIP/管理员权限检查: 允许所有');
    return true;
  }
  console.log('未知用户类型，拒绝');
  return false;
}

// 初始化数据文件
initDataFiles();

module.exports = {
  registerUser,
  loginUser,
  verifyToken,
  getUserById,
  updateUserDownloadCount,
  checkDownloadPermission,
  recordDownload,
  getUserDownloads,
  getAllDownloads,
  checkFormatPermission,
  checkGuestDownloadPermission,
  recordGuestDownload
}; 