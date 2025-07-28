const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const iconv = require('iconv-lite');
const auth = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

// 获取真实可写目录
const BASE_DIR = path.dirname(process.execPath); // exe 所在目录
let DOWNLOAD_DIR = path.join(BASE_DIR, 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

let downloadProgress = {};

// 认证中间件
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: '需要登录' });
  }

  try {
    const user = auth.verifyToken(token);
    req.user = user;
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Token无效' });
  }
}

// 管理员权限中间件
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}

function getAvailableFilename(dir, base, ext) {
  let filename = base + ext;
  let counter = 1;
  while (fs.existsSync(path.join(dir, filename))) {
    filename = `${base}(${counter})${ext}`;
    counter++;
  }
  return filename;
}

function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*]/g, '_');
}

// ==================== 认证相关API ====================

// 用户注册
app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body;
  
  if (!username || !email || !password) {
    return res.status(400).json({ error: '请填写完整信息' });
  }
  
  try {
    const user = auth.registerUser(username, email, password);
    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 用户登录
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: '请填写用户名和密码' });
  }
  
  try {
    const result = auth.loginUser(username, password);
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

// 获取当前用户信息
app.get('/api/auth/profile', authenticateToken, (req, res) => {
  try {
    const user = auth.getUserById(req.user.userId);
    res.json({ success: true, user });
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

// 获取用户下载历史
app.get('/api/auth/downloads', authenticateToken, (req, res) => {
  try {
    const downloads = auth.getUserDownloads(req.user.userId);
    res.json({ success: true, downloads });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 管理员：获取所有下载记录
app.get('/api/admin/downloads', authenticateToken, requireAdmin, (req, res) => {
  try {
    const downloads = auth.getAllDownloads();
    res.json({ success: true, downloads });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== 原有API（需要认证） ====================

app.post('/api/download', async (req, res) => {
  const { url, format_id } = req.body;
  if (!url) return res.status(400).json({ error: 'No URL provided' });

  // 获取用户信息（可能为空，表示游客）
  let user = null;
  const authHeader = req.headers['authorization'];
  if (authHeader) {
    const token = authHeader.split(' ')[1];
    if (token) {
      try {
        user = auth.verifyToken(token);
      } catch (error) {
        // Token无效，当作游客处理
        user = null;
      }
    }
  }

  const { format } = req.body;

  // 验证format对象
  if (!format) {
    return res.status(400).json({ error: '格式信息缺失' });
  }

  // 检查格式权限
  const hasPermission = auth.checkFormatPermission(user, format);
  
  if (!hasPermission) {
    if (!user) {
      console.log('403: 游客无权下载高分辨率');
      return res.status(403).json({ error: '请成为注册用户，游客只能下载小于720p的视频' });
    } else if (user.role === 'user') {
      console.log('403: 普通用户无权下载超清');
      return res.status(403).json({ error: '仅VIP可下载超清分辨率' });
    } else {
      console.log('403: 其它无权限');
      return res.status(403).json({ error: '无权限下载该分辨率视频' });
    }
  }

  // 如果是注册用户，检查下载权限
  if (user) {
    try {
      const permission = auth.checkDownloadPermission(user.userId);
      if (!permission.allowed) {
        console.log('403: 用户下载次数超限或其它原因:', permission.reason);
        return res.status(403).json({ error: permission.reason });
      }
    } catch (error) {
      console.log('500: 权限检查失败', error);
      return res.status(500).json({ error: '权限检查失败' });
    }
  }

  const id = Date.now().toString();
  downloadProgress[id] = { percent: 0, status: 'downloading' };

  const ytDlpPath = path.join(__dirname, 'yt-dlp.exe');

  // 新增：支持自定义下载路径
  let outDir = DOWNLOAD_DIR;
  if (req.body.download_path && typeof req.body.download_path === 'string') {
    let absPath = req.body.download_path;
    if (!path.isAbsolute(absPath)) {
      absPath = path.resolve(absPath);
    }
    if (fs.existsSync(absPath) && fs.statSync(absPath).isDirectory()) {
      outDir = absPath;
    } else {
      fs.mkdirSync(absPath, { recursive: true });
      outDir = absPath;
    }
  }

  // 先用yt-dlp --get-filename获取原始文件名
  let getNameCmd = `"${ytDlpPath}" --get-filename -o "%(title)s.%(ext)s" ${format_id ? `-f "${format_id}"` : ''} "${url}"`;
  exec(getNameCmd, { encoding: 'buffer' }, (err, stdout, stderr) => {
    // Windows下yt-dlp输出一般是GBK编码
    let rawName = iconv.decode(stdout, 'gbk').split('\n')[0].trim();
    if (!rawName) rawName = Date.now() + '.mp4';
    rawName = sanitizeFilename(rawName);
    const base = path.parse(rawName).name;
    const ext = path.parse(rawName).ext || '.mp4';
    const finalName = getAvailableFilename(outDir, base, ext);
    const outPath = path.join(outDir, finalName);

    // 下载命令
    let cmd = `"${ytDlpPath}" -o "${outPath}" "${url}"`;
    if (format_id) {
      cmd = `"${ytDlpPath}" -f "${format_id}" -o "${outPath}" --newline "${url}"`;
    }

    const child = exec(cmd, { encoding: 'utf8' }, (err, stdout, stderr) => {
      if (err) {
        downloadProgress[id].status = 'error';
        downloadProgress[id].error = stderr || err.message;
      }
    });

    child.stdout.on('data', (data) => {
      const match = data.toString().match(/\[download\]\s+(\d+\.\d+)%/);
      if (match) {
        downloadProgress[id].percent = parseFloat(match[1]);
      }
    });

    child.on('close', (code) => {
      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
        downloadProgress[id].status = 'done';
        downloadProgress[id].file = finalName;
        // 如果是注册用户，记录下载历史并更新用户下载次数
        if (user) {
          try {
            auth.recordDownload(user.userId, finalName, url, format, outPath);
            auth.updateUserDownloadCount(user.userId);
          } catch (error) {
            console.error('记录下载历史失败:', error);
          }
        }
      } else {
        downloadProgress[id].status = 'error';
        downloadProgress[id].file = null;
        if (!downloadProgress[id].error) {
          downloadProgress[id].error = '未生成文件，可能该分辨率/音频流不可用。';
        }
      }
      setTimeout(() => { delete downloadProgress[id]; }, 10000);
    });

    child.on('error', () => {
      downloadProgress[id].status = 'error';
    });

    res.json({ message: 'Download started', id });
  });
});

// 允许游客访问的视频格式解析接口
app.post('/api/formats', (req, res) => {
  const { url } = req.body;
  console.log('1. 收到请求');
  if (!url) {
    console.log('2. 没有url');
    return res.status(400).json({ error: 'No URL provided' });
  }

  console.log('3. url:', url);
  const ytDlpPath = path.join(__dirname, 'yt-dlp.exe');
  if (!fs.existsSync(ytDlpPath)) {
    console.log('4. yt-dlp.exe不存在');
    return res.status(500).json({ error: 'yt-dlp.exe文件不存在' });
  }

  const cmd = `"${ytDlpPath}" -j "${url}"`;
  console.log('5. 执行命令:', cmd);

  exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
    console.log('6. yt-dlp命令执行完毕');
    if (err) {
      console.log('7. yt-dlp执行错误');
      console.error('err:', err);
      console.error('stderr:', stderr);
      console.error('stdout:', stdout);
      return res.status(500).json({ error: stderr || err.message || 'Failed to fetch formats' });
    }

    if (!stdout || stdout.trim() === '') {
      console.log('8. 没有输出');
      return res.status(500).json({ error: 'yt-dlp没有输出任何内容' });
    }

    try {
      console.log('9. 尝试解析JSON');
      const info = JSON.parse(stdout);
      console.log('10. 解析成功');
      if (!info.formats || !Array.isArray(info.formats)) {
        console.log('11. formats字段异常');
        return res.status(500).json({ error: '视频信息格式错误' });
      }
      const formats = info.formats.map(f => ({
        format_id: f.format_id,
        ext: f.ext,
        resolution: f.resolution || `${f.width || ''}x${f.height || ''}`,
        format_note: f.format_note,
        filesize: f.filesize,
        tbr: f.tbr,
        vcodec: f.vcodec,
        acodec: f.acodec,
        url: f.url,
      }));
      console.log('12. 即将返回响应');
      res.json({ title: info.title, formats });
    } catch (e) {
      console.log('13. JSON解析失败');
      res.status(500).json({ error: 'Failed to parse video info: ' + e.message });
    }
  });
});

app.get('/api/files', authenticateToken, (req, res) => {
  const files = fs.readdirSync(DOWNLOAD_DIR);
  res.json(files);
});

app.get('/api/download/:filename', authenticateToken, (req, res) => {
  const file = path.join(DOWNLOAD_DIR, req.params.filename);
  if (fs.existsSync(file)) {
    res.download(file);
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

app.get('/api/progress/:id', (req, res) => {
  const id = req.params.id;
  res.json(downloadProgress[id] || { percent: 0, status: 'unknown', error: null });
});

// 获取下载路径
app.get('/api/download-path', authenticateToken, (req, res) => {
  res.json({ path: DOWNLOAD_DIR });
});

// 修改下载路径
app.post('/api/change-download-path', authenticateToken, (req, res) => {
  const { path: newPath } = req.body;
  if (!newPath) {
    return res.status(400).json({ error: '路径不能为空' });
  }
  
  try {
    const absolutePath = path.resolve(newPath);
    if (!fs.existsSync(absolutePath)) {
      fs.mkdirSync(absolutePath, { recursive: true });
    }
    DOWNLOAD_DIR = absolutePath;
    res.json({ success: true, path: DOWNLOAD_DIR });
  } catch (error) {
    res.status(500).json({ error: '设置路径失败' });
  }
});

// 打开文件夹
app.get('/api/open-folder/:filename', authenticateToken, (req, res) => {
  const filename = req.params.filename;
  let filePath = null;
  if (req.user) {
    const downloads = auth.getUserDownloads(req.user.userId);
    // 找到所有同名记录，取最新的
    const candidates = downloads.filter(d => d.filename === filename);
    let record = null;
    if (candidates.length > 0) {
      // 按 downloadedAt 或 id 降序，取最新
      record = candidates.sort((a, b) => new Date(b.downloadedAt) - new Date(a.downloadedAt))[0];
    }
    console.log('open-folder 查找历史:', { filename, record });
    if (record && record.path) {
      filePath = record.path;
    }
  }
  if (!filePath) {
    filePath = path.join(DOWNLOAD_DIR, filename);
    console.log('open-folder 兜底路径:', filePath);
  }
  if (fs.existsSync(filePath)) {
    const folderPath = path.dirname(filePath);
    console.log('open-folder 打开文件夹:', folderPath);
    exec(`explorer \"${folderPath}\"`);
    res.json({ success: true });
  } else {
    console.log('open-folder 文件不存在:', filePath);
    res.status(404).json({ error: '文件不存在' });
  }
});

// 打开文件
app.get('/api/open-file/:filename', authenticateToken, (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(DOWNLOAD_DIR, filename);
  
  if (fs.existsSync(filePath)) {
    exec(`start "" "${filePath}"`);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: '文件不存在' });
  }
});

// 浏览目录
app.get('/api/browse-directories', (req, res) => {
  try {
    const drives = [];
    // 获取所有可用驱动器，返回 C:\ 这种格式
    for (let i = 65; i <= 90; i++) { // A-Z
      const drive = String.fromCharCode(i) + ':\\';
      if (fs.existsSync(drive)) {
        drives.push(drive);
      }
    }
    res.json({ drives });
  } catch (error) {
    res.status(500).json({ error: '获取驱动器列表失败' });
  }
});

// 获取目录内容
app.get('/api/directory-content', (req, res) => {
  const { path: dirPath } = req.query;
  if (!dirPath) {
    return res.status(400).json({ error: '路径不能为空' });
  }

  try {
    if (!fs.existsSync(dirPath)) {
      return res.status(404).json({ error: '目录不存在' });
    }

    const items = fs.readdirSync(dirPath, { withFileTypes: true });
    const directories = [];
    for (const item of items) {
      if (item.isDirectory()) {
        try {
          fs.accessSync(path.join(dirPath, item.name), fs.constants.R_OK);
          directories.push({
            name: item.name,
            path: path.join(dirPath, item.name)
          });
        } catch (e) {
          // 没有权限则跳过
        }
      }
    }

    res.json({ directories });
  } catch (error) {
    res.status(500).json({ error: '获取目录内容失败' });
  }
});

const PORT = 5000;

// 添加错误处理
process.on('uncaughtException', (err) => {
  console.error('未捕获异常:', err);
});
process.on('unhandledRejection', (reason, p) => {
  console.error('未处理的Promise拒绝:', reason);
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
}).on('error', (error) => {
  console.error('Server startup error:', error);
});
