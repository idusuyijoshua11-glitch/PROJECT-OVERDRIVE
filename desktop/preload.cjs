
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("overdriveDesktop", {
  isDesktop: true,
  platform: process.platform,
  electronVersion: process.versions.electron
});
