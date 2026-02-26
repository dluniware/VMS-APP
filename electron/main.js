const { app, BrowserWindow, Tray, Menu} = require("electron");
const path = require("path");
const { fork } = require("child_process");


// if (process.platform === "win32") {
//   app.setAppUserModelId("com.unicapture.desktop");
// }

let win;
let tray;
let isQuitting = false;

/* ----------------------------------
 * SINGLE INSTANCE LOCK
 * ---------------------------------- */

let backendProcess = null;


let crashTimestamps = [];
const BASE_DELAY = 2000;
let restartDelay = BASE_DELAY;
let stableTimer = null;
let restartTimeout = null;
const MAX_CRASHES_PER_WINDOW = 5;
const CRASH_WINDOW_MS = 60000;
const MAX_DELAY = 60000;
const STABLE_UPTIME_MS = 120000;
function configureSystem() {
  if (process.platform === "win32") {
    app.setAppUserModelId("com.unicapture.desktop");
  }

  app.setLoginItemSettings({
    openAtLogin: true,
    openAsHidden: true
  });
}
function startBackend() {
  console.log("=== BACKEND BOOT ===");
console.log("process.execPath:", process.execPath);
console.log("isPackaged:", app.isPackaged);
console.log("resourcesPath:", process.resourcesPath);
console.log("cwd:", process.cwd());
  if (backendProcess) return;

  console.log("🚀 Starting backend process...");

  const serverPath = app.isPackaged
  ? path.join(process.resourcesPath, "app.asar", "server", "index.js")
  : path.resolve(__dirname, "../server/index.js");

  backendProcess = fork(serverPath, [], {
    cwd: app.isPackaged
    ? process.resourcesPath
    : path.join(__dirname, ".."),
    stdio: "inherit"
  });

  backendProcess.on("spawn", () => {
    console.log("✅ Backend started");
    // Clear any pending restart timeout
    if (restartTimeout) {
      clearTimeout(restartTimeout);
      restartTimeout = null;
    }

    // If backend survives STABLE_UPTIME_MS → reset crash history
    stableTimer = setTimeout(() => {
      console.log("🟢 Backend stable. Resetting crash counter.");
      crashTimestamps = [];
      restartDelay = BASE_DELAY;
    }, STABLE_UPTIME_MS);
  });

  backendProcess.on("exit", (code) => {
    backendProcess = null;
    if (stableTimer) {
      clearTimeout(stableTimer);
      stableTimer = null;
    }

    if (isQuitting) return;

    const now = Date.now();
    crashTimestamps.push(now);

    // Remove crashes outside time window
    crashTimestamps = crashTimestamps.filter(
      ts => now - ts < CRASH_WINDOW_MS
    );

    if (crashTimestamps.length >= MAX_CRASHES_PER_WINDOW) {
      console.error("🚨 Too many crashes in short time. Circuit breaker activated.");
      app.quit();
      return;
    }

    console.error(`❌ Backend exited (code ${code})`);

    console.log(`🔁 Restarting in ${restartDelay / 1000}s...`);

    restartTimeout = setTimeout(startBackend, restartDelay);

    // Exponential backoff
    restartDelay = Math.min(restartDelay * 2, MAX_DELAY);
  });

  backendProcess.on("message", (msg) => {
    if (msg?.type === "SERVER_READY") {
      console.log(" Backend ready signal received");
      if (win && !win.isDestroyed()) {
        win.webContents.send("server-started");
      }
    }
  });

  backendProcess.on("error", (err) => {
    console.error("❌ Failed to start backend:", err);
  });
}

/* ----------------------------------
 * CREATE WINDOW
 * ---------------------------------- */

function createWindow() {
  win = new BrowserWindow({
    width: 400,
    height: 400,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true
    }
  });

  win.loadFile("renderer/index.html");
  win.webContents.openDevTools({ mode: "detach" });
  win.once("ready-to-show", () => {
    win.show();
  });

  /* -----------------------------
   * MINIMIZE → TRAY
   * ----------------------------- */
  win.on("minimize", (event) => {
    event.preventDefault();
    win.hide();
  });

  /* -----------------------------
   * CLOSE → TRAY (not quit)
   * ----------------------------- */
  win.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });
}

/* ----------------------------------
 * TRAY SETUP
 * ---------------------------------- */

function createTray() {
  try {
    tray = new Tray(path.join(__dirname, "icon.png")); // Add your icon
  } catch (error) {
    console.error("Tray failed:", err);
  }

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open",
      click: () => {
        showAndFocusWindow();
      }
    },
    {
      label: "Quit",
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setToolTip("VMS Desktop");
  tray.setContextMenu(contextMenu);

  tray.on("click", () => {
    showAndFocusWindow();
  });
}

/* ----------------------------------
 * SHOW + FOCUS LOGIC
 * ---------------------------------- */

function showAndFocusWindow() {
  if (!win) return;

  if (!win.isVisible()) {
    win.show();
  }

  if (win.isMinimized()) {
    win.restore();
  }

  win.focus();
}
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  // Another instance already running → quit this one
  app.quit();
} else {

  app.on("second-instance", () => {
    showAndFocusWindow();
  });

  app.whenReady().then(async () => {
    configureSystem();
    startBackend();
    createWindow();
    createTray();
  });
}

/* ----------------------------------
 * GRACEFUL SHUTDOWN
 * ---------------------------------- */

app.on("before-quit", async (event) => {
  if (isQuitting) return;

  event.preventDefault();
  isQuitting = true;

  console.log("🛑 Graceful shutdown started...");
  // ✅ CLEAR TIMERS HERE
  if (restartTimeout) {
    clearTimeout(restartTimeout);
    restartTimeout = null;
  }
  if (stableTimer) {
    clearTimeout(stableTimer);
    stableTimer = null;
  }
  if (win && !win.isDestroyed()) {
    win.webContents.send("server-stopping");
  }

  if (backendProcess && !backendProcess.killed) {

    backendProcess.once("exit", () => {
      console.log("✅ Backend exited cleanly");
      app.exit(0);
    });
  
    if (process.platform === "win32") {
      backendProcess.kill();
    } else {
      backendProcess.kill("SIGTERM");
    }
  
    setTimeout(() => {
      console.log("⚠️ Force exiting...");
      app.exit(0);
    }, 5000);
  }
});

/* ----------------------------------
 * MACOS BEHAVIOR
 * ---------------------------------- */

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
