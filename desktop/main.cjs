

const { app, BrowserWindow } = require("electron");
const path = require("path");

app.setAppUserModelId("com.overdrive.game");

process.env.OVERDRIVE_DEV = app.isPackaged ? "0" : "1";

const lan = require(
  path.join(__dirname, "../src/lan-multiplayer/server.cjs")
);

let mainWindow;
let shuttingDown = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 650,
    backgroundColor: "#08090d",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  if (app.isPackaged) {
    mainWindow.loadFile(
      path.join(__dirname, "../dist/index.html")
    );
  } else {
    mainWindow.loadURL("http://127.0.0.1:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const socket of lan.wss.clients) {
    socket.close(1001, "Game shutting down");
  }

  lan.server.close();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});