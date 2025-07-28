const { app, BrowserWindow } = require('electron');
const { spawn } = require('child_process');
const path = require('path');

let backendProcess = null;

function getUnpackedPath(...segments) {
  let base = app.getAppPath();
  // 强制替换 app 或 app.asar 为 app.asar.unpacked
  base = base.replace(/(app|app\.asar)$/, 'app.asar.unpacked');
  return path.join(base, ...segments);
}

function createWindow () {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: { nodeIntegration: false }
  });
  win.loadFile(path.join(app.getAppPath(), 'client', 'build', 'index.html'));
  win.on('closed', () => {
    if (backendProcess) backendProcess.kill();
  });
}

app.whenReady().then(() => {
  const backendPath = getUnpackedPath('server', 'videodl-server.exe');
  console.log('启动后端路径:', backendPath);
  backendProcess = spawn(backendPath, [], { stdio: 'inherit', detached: true });
  backendProcess.on('error', (err) => {
    console.error('后端启动失败:', err);
  });
  createWindow();
});

app.on('window-all-closed', () => {
  if (backendProcess) backendProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});
