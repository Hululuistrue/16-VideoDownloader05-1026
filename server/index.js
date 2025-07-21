const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

let downloadProgress = {};

app.post('/api/download', (req, res) => {
  const { url, format_id } = req.body;
  if (!url) return res.status(400).json({ error: 'No URL provided' });

  const id = Date.now().toString();
  downloadProgress[id] = { percent: 0, status: 'downloading' };

  // 关键：format_id 可能是 "视频id+音频id"
  let cmd = `yt-dlp -o "${DOWNLOAD_DIR}/%(title)s.%(ext)s" "${url}"`;
  if (format_id) {
    cmd = `yt-dlp -f "${format_id}" -o "${DOWNLOAD_DIR}/%(title)s.%(ext)s" --newline "${url}"`;
  }

  const child = exec(cmd, (err, stdout, stderr) => {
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
    // 检查下载目录下最新文件
    const files = fs.readdirSync(DOWNLOAD_DIR)
      .map(f => ({ name: f, time: fs.statSync(path.join(DOWNLOAD_DIR, f)).mtime.getTime() }))
      .sort((a, b) => b.time - a.time);
    const latestFile = files.length > 0 ? files[0].name : null;

    if (latestFile && fs.statSync(path.join(DOWNLOAD_DIR, latestFile)).size > 0) {
      downloadProgress[id].status = 'done';
      downloadProgress[id].file = latestFile;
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

app.post('/api/formats', (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'No URL provided' });

  const cmd = `yt-dlp -j "${url}"`;
  exec(cmd, (err, stdout, stderr) => {
    if (err) {
      return res.status(500).json({ error: stderr || 'Failed to fetch formats' });
    }
    try {
      const info = JSON.parse(stdout);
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
      res.json({ title: info.title, formats });
    } catch (e) {
      res.status(500).json({ error: 'Failed to parse video info' });
    }
  });
});

app.get('/api/files', (req, res) => {
  const files = fs.readdirSync(DOWNLOAD_DIR);
  res.json(files);
});

app.get('/api/download/:filename', (req, res) => {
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

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
