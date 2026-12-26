const { app, BrowserWindow, Menu, Tray, nativeImage, shell } = require('electron');
const path = require('node:path');
const { startLocalServer } = require('./desktop-server.cjs');

const APP_TITLE = '云视聚合';
const DEFAULT_PORT = 18930;

let mainWindow = null;
let tray = null;
let serverHandle = null;
let isQuitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createChineseMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '重新加载页面', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.reload() },
        { type: 'separator' },
        {
          label: '退出程序',
          accelerator: 'Alt+F4',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '切换全屏', accelerator: 'F11', role: 'togglefullscreen' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '开发者工具', accelerator: 'F12', role: 'toggleDevTools' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '访问 iptv-org 开源项目', click: () => shell.openExternal('https://github.com/iptv-org/iptv') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  const iconDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwCAQAAABp0RVh0U29mdHdhcmUAQ2xvdWRUVgAAAABJRU5ErkJggg==';
  tray = new Tray(nativeImage.createFromDataURL(iconDataUrl));
  tray.setToolTip(APP_TITLE);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示主窗口', click: () => mainWindow && (mainWindow.show(), mainWindow.focus()) },
      { type: 'separator' },
      {
        label: '完全退出',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('double-click', () => mainWindow && (mainWindow.show(), mainWindow.focus()));
}

async function createMainWindow() {
  const distDir = path.join(__dirname, '..', 'dist');
  serverHandle = await startLocalServer({ distDir, preferredPort: DEFAULT_PORT });

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    title: APP_TITLE,
    backgroundColor: '#0B111A',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  await mainWindow.loadURL(serverHandle.url);
}

app.whenReady().then(async () => {
  createChineseMenu();
  createTray();
  await createMainWindow();
});

app.on('before-quit', async () => {
  isQuitting = true;
  if (serverHandle && typeof serverHandle.close === 'function') {
    await serverHandle.close();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
