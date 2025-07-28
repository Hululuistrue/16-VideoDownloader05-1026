const fs = require('fs');
const path = require('path');

// 1. 读取 downloads.json
const downloadsFile = path.join(__dirname, 'downloads.json');
const downloadsData = JSON.parse(fs.readFileSync(downloadsFile, 'utf8'));

// 2. 默认下载目录（请根据你的实际情况修改）
const BASE_DIR = path.dirname(process.execPath); // exe 所在目录
const DOWNLOAD_DIR = path.join(BASE_DIR, 'downloads');

// 3. 补全 path 字段
let changed = false;
downloadsData.downloads.forEach(record => {
  if (!record.path) {
    record.path = path.join(DOWNLOAD_DIR, record.filename);
    changed = true;
  }
});

// 4. 保存回文件
if (changed) {
  fs.writeFileSync(downloadsFile, JSON.stringify(downloadsData, null, 2), 'utf8');
  console.log('已为所有旧记录补全 path 字段！');
} else {
  console.log('所有记录都已有 path 字段，无需补全。');
}
