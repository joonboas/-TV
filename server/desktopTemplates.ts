import type { DesktopPackageConfig, DesktopTemplateFile } from '../src/types';

export const DEFAULT_DESKTOP_CONFIG: DesktopPackageConfig = {
  appName: '云视聚合',
  productSlug: 'GlobalTV-Live',
  appId: 'com.globaltv.aggregator',
  version: '1.0.0',
  publisher: 'GlobalTV Open Desktop',
  target: 'both',
  minimizeToTray: true,
  autoLaunch: false,
  hardwareAcceleration: true,
  startMaximized: false,
  defaultPort: 18930,
};

function sanitizeConfig(raw?: Partial<DesktopPackageConfig>): DesktopPackageConfig {
  const appName = (raw?.appName || DEFAULT_DESKTOP_CONFIG.appName).trim().slice(0, 48) || '云视聚合';
  const productSlug =
    (raw?.productSlug || DEFAULT_DESKTOP_CONFIG.productSlug)
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .slice(0, 48) || 'GlobalTV-Live';
  const appId =
    (raw?.appId || DEFAULT_DESKTOP_CONFIG.appId)
      .replace(/[^a-zA-Z0-9.-]/g, '')
      .slice(0, 64) || 'com.globaltv.aggregator';
  const version =
    /^\d+\.\d+\.\d+/.test(raw?.version || '') ? String(raw?.version).trim() : '1.0.0';
  const publisher =
    (raw?.publisher || DEFAULT_DESKTOP_CONFIG.publisher).trim().slice(0, 64) || 'GlobalTV';
  const target: DesktopPackageConfig['target'] =
    raw?.target === 'nsis' || raw?.target === 'portable' || raw?.target === 'both'
      ? raw.target
      : 'both';
  const defaultPort =
    typeof raw?.defaultPort === 'number' && raw.defaultPort >= 1024 && raw.defaultPort <= 65535
      ? Math.round(raw.defaultPort)
      : 18930;

  return {
    appName,
    productSlug,
    appId,
    version,
    publisher,
    target,
    minimizeToTray: Boolean(raw?.minimizeToTray ?? DEFAULT_DESKTOP_CONFIG.minimizeToTray),
    autoLaunch: Boolean(raw?.autoLaunch ?? DEFAULT_DESKTOP_CONFIG.autoLaunch),
    hardwareAcceleration: Boolean(
      raw?.hardwareAcceleration ?? DEFAULT_DESKTOP_CONFIG.hardwareAcceleration
    ),
    startMaximized: Boolean(raw?.startMaximized ?? DEFAULT_DESKTOP_CONFIG.startMaximized),
    defaultPort,
  };
}

export function generateDesktopTemplateFiles(
  partialConfig?: Partial<DesktopPackageConfig>
): DesktopTemplateFile[] {
  const cfg = sanitizeConfig(partialConfig);
  const winTargets =
    cfg.target === 'both'
      ? `    - target: nsis\n      arch:\n        - x64\n    - target: portable\n      arch:\n        - x64`
      : `    - target: ${cfg.target}\n      arch:\n        - x64`;

  const mainCjs = `const { app, BrowserWindow, Menu, Tray, nativeImage, shell } = require('electron');
const path = require('node:path');
const { startLocalServer } = require('./desktop-server.cjs');

const APP_TITLE = ${JSON.stringify(cfg.appName)};
const DEFAULT_PORT = ${cfg.defaultPort};
const MINIMIZE_TO_TRAY = ${cfg.minimizeToTray};
const START_MAXIMIZED = ${cfg.startMaximized};
const AUTO_LAUNCH = ${cfg.autoLaunch};
const HARDWARE_ACCEL = ${cfg.hardwareAcceleration};

if (!HARDWARE_ACCEL) {
  app.disableHardwareAcceleration();
}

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
        {
          label: '重新加载页面',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.reload(),
        },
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
        {
          label: '访问 iptv-org 开源项目',
          click: () => shell.openExternal('https://github.com/iptv-org/iptv'),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  if (!MINIMIZE_TO_TRAY) return;
  const iconDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH6gwCAQAAABp0RVh0U29mdHdhcmUAQ2xvdWRUVgAAAABJRU5ErkJggg==';
  const icon = nativeImage.createFromDataURL(iconDataUrl);
  tray = new Tray(icon);
  tray.setToolTip(APP_TITLE);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '显示主窗口',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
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
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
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
    if (/^https?:\\/\\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => {
    if (START_MAXIMIZED) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (MINIMIZE_TO_TRAY && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  await mainWindow.loadURL(serverHandle.url);
}

app.whenReady().then(async () => {
  if (AUTO_LAUNCH && process.platform === 'win32') {
    app.setLoginItemSettings({ openAtLogin: true });
  }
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
  if (process.platform !== 'darwin' && (!MINIMIZE_TO_TRAY || isQuitting)) {
    app.quit();
  }
});
`;

  const preloadCjs = `const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktopEnv', {
  isDesktop: true,
  platform: process.platform,
  appVersion: ${JSON.stringify(cfg.version)},
  appName: ${JSON.stringify(cfg.appName)},
});
`;

  const desktopServerCjs = `const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dns = require('node:dns/promises');
const net = require('node:net');

const BUILTIN_SOURCES = [
  { id: 'iptv-cn', name: '中国大陆频道', url: 'https://iptv-org.github.io/iptv/countries/cn.m3u', regionLabel: '中国大陆', countryCode: 'CN', categoryHint: '综合', description: '来源：iptv-org 中国大陆公开直播信号', enabled: true },
  { id: 'iptv-hk', name: '中国香港频道', url: 'https://iptv-org.github.io/iptv/countries/hk.m3u', regionLabel: '中国香港', countryCode: 'HK', categoryHint: '综合', description: '来源：iptv-org 中国香港公开直播信号', enabled: true },
  { id: 'iptv-tw', name: '中国台湾频道', url: 'https://iptv-org.github.io/iptv/countries/tw.m3u', regionLabel: '中国台湾', countryCode: 'TW', categoryHint: '综合', description: '来源：iptv-org 中国台湾公开直播信号', enabled: true },
  { id: 'iptv-jp', name: '日本精选频道', url: 'https://iptv-org.github.io/iptv/countries/jp.m3u', regionLabel: '日本', countryCode: 'JP', categoryHint: '综合', description: '来源：iptv-org 日本公开电视台直播源', enabled: true },
  { id: 'iptv-sg', name: '新加坡频道', url: 'https://iptv-org.github.io/iptv/countries/sg.m3u', regionLabel: '新加坡', countryCode: 'SG', categoryHint: '综合', description: '来源：iptv-org 新加坡公开电视台直播源', enabled: true },
  { id: 'iptv-cat-news', name: '全球新闻专题', url: 'https://iptv-org.github.io/iptv/categories/news.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '新闻', description: '来源：iptv-org 全球新闻资讯类直播源集合', enabled: true },
  { id: 'iptv-us', name: '美国公开频道', url: 'https://iptv-org.github.io/iptv/countries/us.m3u', regionLabel: '美国', countryCode: 'US', categoryHint: '综合', description: '来源：iptv-org 美国公开电视台直播源', enabled: false },
  { id: 'iptv-gb', name: '英国公开频道', url: 'https://iptv-org.github.io/iptv/countries/gb.m3u', regionLabel: '英国', countryCode: 'GB', categoryHint: '综合', description: '来源：iptv-org 英国公开电视台直播源', enabled: false },
  { id: 'iptv-kr', name: '韩国精选频道', url: 'https://iptv-org.github.io/iptv/countries/kr.m3u', regionLabel: '韩国', countryCode: 'KR', categoryHint: '综合', description: '来源：iptv-org 韩国公开电视台直播源', enabled: false },
  { id: 'iptv-cat-sports', name: '全球体育专题', url: 'https://iptv-org.github.io/iptv/categories/sports.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '体育', description: '来源：iptv-org 全球体育赛事频道集合', enabled: false },
  { id: 'iptv-cat-movies', name: '全球影视专题', url: 'https://iptv-org.github.io/iptv/categories/movies.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '电影', description: '来源：iptv-org 全球公开影视剧频道集合', enabled: false },
  { id: 'iptv-cat-music', name: '全球音乐专题', url: 'https://iptv-org.github.io/iptv/categories/music.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '音乐', description: '来源：iptv-org 全球公开音乐频道集合', enabled: false },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

async function assertPublicUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('仅支持 HTTP/HTTPS 协议');
  if (u.username || u.password) throw new Error('不支持含认证信息的地址');
  const host = u.hostname.toLowerCase().replace(/^\\[|\\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('不允许访问内网地址');
  if (net.isIP(host) === 4 && isBlockedIpv4(host)) throw new Error('不允许访问私网地址');
  if (net.isIP(host) === 6 && (host === '::1' || host === '::' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80'))) {
    throw new Error('不允许访问私网地址');
  }
  if (net.isIP(host) === 0) {
    const records = await dns.lookup(host, { all: true });
    for (const r of records) {
      if (r.family === 4 && isBlockedIpv4(r.address)) throw new Error('目标域名解析至内网地址，已拦截');
      if (r.family === 6 && (r.address === '::1' || r.address.startsWith('fc') || r.address.startsWith('fd') || r.address.startsWith('fe80'))) {
        throw new Error('目标域名解析至内网地址，已拦截');
      }
    }
  }
  return u;
}

async function safeFetch(rawUrl, options = {}) {
  let current = rawUrl;
  for (let i = 0; i <= 3; i += 1) {
    const valid = await assertPublicUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
    try {
      const res = await fetch(valid.toString(), {
        method: options.method || 'GET',
        headers: { 'User-Agent': 'GlobalTV-Desktop/1.0', ...(options.headers || {}) },
        redirect: 'manual',
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        res.body?.cancel().catch(() => {});
        current = new URL(res.headers.get('location'), valid).toString();
        continue;
      }
      return { res, finalUrl: valid.toString() };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('重定向次数过多');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) {
        req.destroy();
        reject(new Error('请求体过大'));
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('JSON 格式错误'));
      }
    });
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function parseM3u(text, source) {
  const lines = text.replace(/^\\uFEFF/, '').split(/\\r?\\n/);
  const seen = new Set();
  const out = [];
  let ext = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) { ext = line; continue; }
    if (line.startsWith('#')) continue;
    if (!/^https?:\\/\\//i.test(line) || seen.has(line)) { ext = ''; continue; }
    seen.add(line);
    const comma = ext.lastIndexOf(',');
    const name = (comma >= 0 ? ext.slice(comma + 1).trim() : '') || '未命名频道';
    const groupMatch = /group-title="([^"]*)"/i.exec(ext);
    const logoMatch = /tvg-logo="([^"]*)"/i.exec(ext);
    const group = (groupMatch && groupMatch[1]) || source.categoryHint || '综合';
    out.push({
      id: crypto.createHash('sha1').update(line).digest('hex').slice(0, 14),
      name,
      url: line,
      logo: logoMatch && /^https?:\\/\\//i.test(logoMatch[1]) ? logoMatch[1] : undefined,
      group,
      category: source.categoryHint || '综合',
      countryCode: source.countryCode || 'GLOBAL',
      countryLabel: source.regionLabel || '全球',
      resolution: /4k|2160p|uhd/i.test(name) ? '4K' : /1080/i.test(name) ? '1080P' : /720|hd/i.test(name) ? '720P' : '未知',
      protocol: line.toLowerCase().includes('.m3u8') ? 'HLS' : 'HTTP',
      sourceId: source.id,
      sourceName: source.name,
      status: 'unknown',
    });
    ext = '';
    if (out.length >= 600) break;
  }
  return out;
}

function startLocalServer({ distDir, preferredPort }) {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (reqUrl.pathname === '/api/sources' && req.method === 'GET') {
        return sendJson(res, 200, { sources: BUILTIN_SOURCES });
      }
      if (reqUrl.pathname === '/api/fetch-playlist' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const source = {
          id: String(body.sourceId || 'custom'),
          name: String(body.sourceName || '自定义源'),
          url: String(body.url || ''),
          countryCode: String(body.countryCode || 'GLOBAL'),
          regionLabel: String(body.regionLabel || '全球'),
          categoryHint: String(body.categoryHint || '综合'),
        };
        const { res: upstream } = await safeFetch(source.url, { timeoutMs: 18000 });
        if (!upstream.ok) return sendJson(res, 502, { error: '源站返回 HTTP ' + upstream.status });
        const text = await upstream.text();
        const channels = parseM3u(text, source);
        return sendJson(res, 200, { channels, count: channels.length, fetchedAt: new Date().toISOString() });
      }
      if (reqUrl.pathname === '/api/probe' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const urls = Array.isArray(body.urls) ? body.urls.slice(0, 20) : [];
        const results = await Promise.all(urls.map(async (url) => {
          const started = Date.now();
          try {
            const { res: r } = await safeFetch(url, { method: 'GET', headers: { Range: 'bytes=0-1024' }, timeoutMs: 5500 });
            r.body?.cancel().catch(() => {});
            const latencyMs = Date.now() - started;
            if (r.ok || r.status === 206) {
              return { url, status: latencyMs > 2200 ? 'slow' : 'online', latencyMs, httpStatus: r.status };
            }
            return { url, status: 'offline', latencyMs, httpStatus: r.status, errorMessage: 'HTTP ' + r.status };
          } catch (err) {
            return { url, status: 'offline', latencyMs: Date.now() - started, errorMessage: err.message || '连接超时' };
          }
        }));
        return sendJson(res, 200, { results });
      }
      if (reqUrl.pathname === '/api/proxy' && req.method === 'GET') {
        const target = reqUrl.searchParams.get('url') || '';
        const { res: upstream, finalUrl } = await safeFetch(target, { timeoutMs: 12000 });
        const ct = (upstream.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('mpegurl') || finalUrl.toLowerCase().includes('.m3u8')) {
          const text = await upstream.text();
          const rewritten = text.split(/\\r?\\n/).map((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              return '/api/proxy?url=' + encodeURIComponent(abs);
            } catch {
              return line;
            }
          }).join('\\n');
          res.writeHead(upstream.status, { 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8' });
          return res.end(rewritten);
        }
        res.writeHead(upstream.status, { 'Content-Type': ct || 'application/octet-stream' });
        const buf = Buffer.from(await upstream.arrayBuffer());
        return res.end(buf);
      }
      if (reqUrl.pathname === '/api/desktop-status') {
        return sendJson(res, 200, {
          platform: process.platform,
          nodeVersion: process.version,
          distReady: fs.existsSync(path.join(distDir, 'index.html')),
          canBuildWindowsExeLocally: process.platform === 'win32',
          electronDirExists: true,
          recommendedBuildMethod: '已在桌面客户端中运行',
        });
      }

      const relPath = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\\/+/, '');
      const resolved = path.resolve(distDir, relPath);
      const safeTarget = resolved.startsWith(path.resolve(distDir) + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? resolved
        : path.join(distDir, 'index.html');
      const ext = path.extname(safeTarget).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(safeTarget).pipe(res);
    } catch (err) {
      sendJson(res, 500, { error: err && err.message ? err.message : '内部错误' });
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', () => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        resolve({ url: 'http://127.0.0.1:' + addr.port, close: () => new Promise((r) => server.close(r)) });
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ url: 'http://127.0.0.1:' + addr.port, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

module.exports = { startLocalServer };
`;

  const electronBuilderYml = `appId: ${cfg.appId}
productName: ${cfg.appName}
copyright: Copyright © 2026 ${cfg.publisher}
directories:
  output: release
files:
  - dist/**/*
  - electron/**/*
  - package.json
win:
  target:
${winTargets}
  artifactName: "${cfg.productSlug}-\${version}-\${arch}.\${ext}"
nsis:
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  shortcutName: ${cfg.appName}
  language: "2052"
portable:
  artifactName: "${cfg.productSlug}-${cfg.version}-Portable.exe"
`;

  const electronPkgJson = `{
  "name": "${cfg.productSlug.toLowerCase()}",
  "version": "${cfg.version}",
  "description": "${cfg.appName} — 全球电视直播源自动采集与播放桌面客户端",
  "author": "${cfg.publisher}",
  "main": "electron/main.cjs",
  "scripts": {
    "start": "electron .",
    "dist:win": "electron-builder --win --x64"
  },
  "devDependencies": {
    "electron": "^35.0.0",
    "electron-builder": "^26.0.0"
  }
}
`;

  const buildBat = `@echo off
chcp 65001 >nul
title ${cfg.appName} - Windows .exe 一键打包工具
echo ===================================================
echo   正在准备打包 ${cfg.appName} (v${cfg.version}) 为 Windows .exe
echo ===================================================

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 20 LTS 或更高版本：https://nodejs.org
  pause
  exit /b 1
)

echo [1/3] 正在安装 Electron 与 electron-builder 依赖...
call npm install
if %errorlevel% neq 0 (
  echo [错误] 依赖安装失败，请检查网络连接或配置 npm 镜像。
  pause
  exit /b 1
)

echo [2/3] 正在检查前端静态构建产物 dist...
if not exist "dist\\index.html" (
  echo [提示] 未发现 dist 目录，正在尝试执行 npm run build...
  call npm run build
)

echo [3/3] 正在生成 Windows 可执行文件 (.exe)...
call npm run dist:win
if %errorlevel% neq 0 (
  echo [错误] 打包失败，请查看上方日志信息。
  pause
  exit /b 1
)

echo ===================================================
echo   打包完成！生成的 .exe 文件位于 release 目录中。
echo ===================================================
explorer release
pause
`;

  const buildSh = `#!/usr/bin/env bash
set -euo pipefail

echo "正在准备打包 ${cfg.appName} (v${cfg.version}) 为 Windows .exe..."
echo "提示：在 Linux/macOS 上交叉打包 Windows NSIS 安装包通常需要安装 Wine 或使用 GitHub Actions。"

npm install
if [ ! -f "dist/index.html" ] && grep -q '"build"' package.json; then
  npm run build
fi
npx electron-builder --win --x64
echo "打包完成！输出文件位于 release/ 目录。"
`;

  const githubWorkflow = `name: Build Windows EXE

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - name: 检出仓库代码
        uses: actions/checkout@v4

      - name: 安装 Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: 安装 Electron 打包依赖
        run: npm install

      - name: 编译生成 Windows .exe
        run: npm run dist:win

      - name: 上传 .exe 安装包产物
        uses: actions/upload-artifact@v4
        with:
          name: ${cfg.productSlug}-Windows-EXE
          path: release/*.exe
          retention-days: 30
`;

  const readmeMd = `# ${cfg.appName}（Windows .exe 桌面端打包说明）

本压缩包已包含完整的 Electron 桌面端壳程序、内置本地直播源抓取/代理服务（零外部依赖）、以及已构建的前端界面 \`dist/\`。

## 方式一：在 Windows 电脑本地一键打包（推荐）

1. 确保电脑已安装 **Node.js 20 LTS 或更高版本**（https://nodejs.org）。
2. 将本压缩包解压到不含特殊符号的目录（如 \`D:\\${cfg.productSlug}\`）。
3. 双击运行 \`scripts\\build-exe.bat\`。
4. 等待自动安装依赖与打包完成后，会自动打开 \`release\\\` 文件夹，内含：
${cfg.target === 'both' ? `   - 安装版：\`${cfg.productSlug}-${cfg.version}-x64.exe\`\n   - 免安装便携版：\`${cfg.productSlug}-${cfg.version}-Portable.exe\`` : cfg.target === 'nsis' ? `   - 安装版：\`${cfg.productSlug}-${cfg.version}-x64.exe\`` : `   - 免安装便携版：\`${cfg.productSlug}-${cfg.version}-Portable.exe\``}

## 方式二：使用 GitHub Actions 云端自动构建 .exe

1. 将解压后的目录推送到你的 GitHub 仓库。
2. 打开仓库的 **Actions** 页面，选择 **Build Windows EXE** 工作流并点击 **Run workflow**。
3. 构建完成后（约 2–4 分钟），在 **Artifacts** 区域即可直接下载编译好的 Windows \`.exe\` 文件。

## 网络提示

- 若 \`npm install\` 下载 Electron 较慢，可先在终端设置镜像：
  \`\`\`bat
  set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
  set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
  \`\`\`
- 直播源来自全球公开开源维护项目 \`iptv-org\`，部分海外频道可能需要良好的国际网络连通性。
`;

  return [
    {
      path: 'electron/main.cjs',
      language: 'javascript',
      description: 'Electron 主进程：中文菜单、托盘管理与本地服务启动',
      content: mainCjs,
    },
    {
      path: 'electron/preload.cjs',
      language: 'javascript',
      description: '安全预加载脚本（开启 contextIsolation 隔离）',
      content: preloadCjs,
    },
    {
      path: 'electron/desktop-server.cjs',
      language: 'javascript',
      description: '内置本地抓取、测速、CORS 代理与静态页面服务',
      content: desktopServerCjs,
    },
    {
      path: 'electron-builder.yml',
      language: 'yaml',
      description: 'Windows NSIS 安装包与便携版 .exe 构建配置',
      content: electronBuilderYml,
    },
    {
      path: 'package.json',
      language: 'json',
      description: '桌面端打包工程依赖与启动脚本配置',
      content: electronPkgJson,
    },
    {
      path: 'scripts/build-exe.bat',
      language: 'batch',
      description: 'Windows 本地双击一键编译 .exe 脚本',
      content: buildBat,
    },
    {
      path: 'scripts/build-exe.sh',
      language: 'shell',
      description: 'macOS / Linux 交叉打包脚本',
      content: buildSh,
    },
    {
      path: '.github/workflows/build-win-exe.yml',
      language: 'yaml',
      description: 'GitHub Actions 云端自动生成 Windows .exe 工作流',
      content: githubWorkflow,
    },
    {
      path: 'README-打包说明.md',
      language: 'markdown',
      description: '简体中文完整打包步骤与镜像加速说明',
      content: readmeMd,
    },
  ];
}
