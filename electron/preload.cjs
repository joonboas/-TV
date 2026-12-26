const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktopEnv', {
  isDesktop: true,
  platform: process.platform,
  appVersion: '1.0.0',
  appName: '云视聚合',
});
