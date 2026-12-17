const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const HOST = "127.0.0.1";
const PORT = 8765;
app.setName("SISTA Press");
const hasSingleInstanceLock = app.requestSingleInstanceLock();
let backend = null;
let backendLog = null;
let mainWindow = null;

function ensureUserFiles() {
  const userDir = app.getPath("userData");
  const dataDir = path.join(userDir, "data");
  const envFile = path.join(userDir, ".env");
  const logsDir = path.join(userDir, "logs");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });

  // Reuse the user's existing local Groq configuration when available.
  const previousEnv = path.join(app.getPath("home"), "SISTA-Press", ".env");
  if (!fs.existsSync(envFile) && fs.existsSync(previousEnv)) {
    fs.copyFileSync(previousEnv, envFile, fs.constants.COPYFILE_EXCL);
  }
  if (!fs.existsSync(envFile)) {
    const template = path.join(process.resourcesPath, "config", ".env.example");
    const contents = fs.existsSync(template)
      ? fs.readFileSync(template, "utf8")
      : "GROQ_API_KEY=\nGROQ_TRANSCRIPTION_MODEL=whisper-large-v3-turbo\nGROQ_ANALYSIS_MODEL=openai/gpt-oss-20b\n";
    fs.writeFileSync(envFile, contents, { mode: 0o600, flag: "wx" });
  }
  try { fs.chmodSync(envFile, 0o600); } catch (_) {}
  return { userDir, dataDir, envFile, logsDir };
}

function startBackend(paths) {
  const executable = path.join(process.resourcesPath, "backend", "sista-backend", "sista-backend");
  if (!fs.existsSync(executable)) throw new Error("O componente local do servidor não foi encontrado no aplicativo.");
  const frontendDir = path.join(process.resourcesPath, "frontend");
  const logPath = path.join(paths.logsDir, "backend.log");
  backendLog = fs.openSync(logPath, "a");
  backend = spawn(executable, [], {
    env: {
      ...process.env,
      SISTA_DATA_DIR: paths.dataDir,
      SISTA_ENV_FILE: paths.envFile,
      SISTA_FRONTEND_DIST: frontendDir,
      DATABASE_URL: "sqlite:///" + path.join(paths.dataDir, "sista_press.db"),
      PYTHONUNBUFFERED: "1",
      PATH: ["/opt/homebrew/bin", "/usr/local/bin", process.env.PATH || ""].join(path.delimiter)
    },
    stdio: ["ignore", backendLog, backendLog]
  });
  backend.on("error", (error) => dialog.showErrorBox("Não foi possível iniciar o SISTA Press", error.message));
  backend.on("exit", (code) => {
    if (code !== null && code !== 0 && !app.isQuitting) {
      dialog.showErrorBox("Servidor local encerrado", "O servidor do SISTA Press foi encerrado (código " + code + "). Consulte " + logPath + ".");
    }
  });
}

function checkHealth() {
  return new Promise((resolve) => {
    const request = http.get("http://" + HOST + ":" + PORT + "/api/health", (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => {
        try {
          const health = JSON.parse(body);
          resolve(response.statusCode === 200 && health.status === "ok" && health.app === "SISTA Press");
        } catch (_) {
          resolve(false);
        }
      });
    });
    request.setTimeout(900, () => { request.destroy(); resolve(false); });
    request.on("error", () => resolve(false));
  });
}

async function waitForBackend() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await checkHealth()) return;
    if (backend && backend.exitCode !== null) throw new Error("O servidor local encerrou antes de ficar pronto. Consulte os registros do aplicativo.");
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error("O servidor local demorou demais para iniciar. Consulte os registros do aplicativo.");
}

async function createWindow() {
  const paths = ensureUserFiles();
  if (!(await checkHealth())) startBackend(paths);
  try {
    await waitForBackend();
  } catch (error) {
    dialog.showErrorBox("SISTA Press", error.message);
    app.quit();
    return;
  }
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1024, minHeight: 680,
    title: "SISTA Press", backgroundColor: "#101820",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  await mainWindow.loadURL("http://" + HOST + ":" + PORT + "/");
  mainWindow.on("closed", () => { mainWindow = null; });
}

function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "SISTA Press", submenu: [
      { label: "Abrir arquivo de configuração da Groq", click: () => shell.openPath(path.join(app.getPath("userData"), ".env")) },
      { label: "Abrir pasta de dados", click: () => shell.openPath(path.join(app.getPath("userData"), "data")) },
      { type: "separator" }, { role: "quit", label: "Sair do SISTA Press" }
    ]},
    { label: "Editar", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "Janela", submenu: [{ role: "minimize" }, { role: "close" }] }
  ]));
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) { app.quit(); return; }
  installMenu();
  await createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });
});
app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});
app.on("before-quit", () => {
  app.isQuitting = true;
  if (backend && !backend.killed) backend.kill("SIGTERM");
  if (backendLog !== null) { try { fs.closeSync(backendLog); } catch (_) {} backendLog = null; }
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
