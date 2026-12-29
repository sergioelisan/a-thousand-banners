// Aplicativo desktop: janela, saves em disco e a conexão TCP do multiplayer.

const { app, BrowserWindow, ipcMain, net: http, protocol, shell } = require("electron");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const fs = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const zlib = require("node:zlib");
const { pathToFileURL } = require("node:url");

// O jogo se chamava Rise of Empires, e as opções dos jogadores estão na pasta com esse nome.
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", path.join(app.getPath("appData"), "Rise of Empires"));

const DIST = path.join(__dirname, "../dist");
const SCREENSHOT = process.env.ROE_SCREENSHOT;
const saveDir = process.platform === "linux"
  ? path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share"), "rise-of-empires/saves")
  : path.join(app.getPath("userData"), "saves");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// --- Saves ---

/** `null` se o arquivo não existe. */
async function readIfAny(file) {
  try {
    return await fs.readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
/** Grava ao lado e renomeia, para uma queda no meio não estragar o save anterior. */
async function replaceFile(target, content) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(`${target}.tmp`, content);
  await fs.rename(`${target}.tmp`, target);
}

function savePath(name) {
  if (name !== "campaign") throw new Error("save desconhecido");
  return path.join(saveDir, `${name}.ron`);
}
ipcMain.handle("save:read", async (_event, name) => (await readIfAny(savePath(name)))?.toString("utf8") ?? null);
ipcMain.handle("save:write", (_event, name, text) => replaceFile(savePath(name), text));

// A biblioteca: em `library/`, cada partida tem o jogo (`.ron.gz`) e a ficha que a lista mostra (`.json`).
// O save único das versões até dez/2026 (`LEGACY_SAVE` em saves.ts) entra nela sem sair do lugar.

const libraryDir = path.join(saveDir, "library");
const LEGACY = "quicksave";
const WORLD = ".ron.gz";

function libraryPath(id, extension) {
  if (!/^[a-z0-9-]{1,64}$/.test(id)) throw new Error("save desconhecido");
  return path.join(libraryDir, id + extension);
}
const worldPath = (id) => (id === LEGACY ? path.join(saveDir, `${LEGACY}.ron`) : libraryPath(id, WORLD));

ipcMain.handle("library:list", async () => {
  const files = await fs.readdir(libraryDir).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const ids = files.filter((file) => file.endsWith(WORLD)).map((file) => file.slice(0, -WORLD.length));
  const entries = await Promise.all([LEGACY, ...ids].map(async (id) => {
    const stats = await fs.stat(worldPath(id)).catch(() => null);
    if (!stats) return null;
    let info = null;
    try {
      info = JSON.parse(await fs.readFile(libraryPath(id, ".json"), "utf8"));
    } catch {
      // Sem ficha, ou com ela estragada: o jogo a refaz a partir da própria partida.
    }
    return { id, info, changed: Math.round(stats.mtimeMs) };
  }));
  return entries.filter(Boolean);
});
ipcMain.handle("library:read", async (_event, id) => {
  const content = await readIfAny(worldPath(id));
  if (!content) return null;
  return (id === LEGACY ? content : await promisify(zlib.gunzip)(content)).toString("utf8");
});
ipcMain.handle("library:write", async (_event, info, text) => {
  if (text !== null) {
    if (info.id === LEGACY) throw new Error("o save antigo não se regrava");
    await replaceFile(worldPath(info.id), await promisify(zlib.gzip)(text));
  }
  await replaceFile(libraryPath(info.id, ".json"), JSON.stringify(info));
});
ipcMain.handle("library:remove", async (_event, id) => {
  await fs.rm(worldPath(id), { force: true });
  await fs.rm(libraryPath(id, ".json"), { force: true });
});

// --- Multiplayer: uma mensagem por linha ---

let server = null;
let socket = null;

function closeNet() {
  server?.close();
  socket?.destroy();
  server = socket = null;
}

function parseAddress(address) {
  const at = address.lastIndexOf(":");
  const port = Number(address.slice(at + 1));
  if (at < 1 || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("endereço inválido; use IP:porta");
  }
  return { host: address.slice(0, at), port };
}

function attach(peer, sender) {
  socket = peer;
  const emit = (event) => {
    if (socket === peer && !sender.isDestroyed()) sender.send("net:event", event);
  };
  let pending = "";
  peer.setNoDelay(true);
  peer.setEncoding("utf8");
  peer.on("data", (chunk) => {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop();
    for (const line of lines) if (line.trim()) emit({ type: "line", line });
  });
  const end = (reason) => {
    emit({ type: "closed", reason });
    if (socket === peer) closeNet();
  };
  peer.on("error", (error) => end(error.message));
  peer.on("close", () => end("o oponente saiu"));
  emit({ type: "connected" });
}

ipcMain.handle("net:host", async (event, address) => {
  closeNet();
  const target = parseAddress(address);
  const listener = (server = net.createServer((peer) => {
    if (socket) return peer.destroy();
    listener.close();
    attach(peer, event.sender);
  }));
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(target, resolve);
  });
  event.sender.send("net:event", { type: "listening", address });
});
ipcMain.handle("net:connect", async (event, address) => {
  closeNet();
  const peer = (socket = net.connect({ ...parseAddress(address), timeout: 8000 }));
  await new Promise((resolve, reject) => {
    peer.once("connect", resolve);
    peer.once("error", reject);
    peer.once("timeout", () => peer.destroy(new Error("tempo esgotado")));
  });
  peer.setTimeout(0);
  if (socket === peer) attach(peer, event.sender);
});
ipcMain.on("net:send", (_event, lines) => {
  if (lines.length) socket?.write(lines.map((line) => `${line}\n`).join(""));
});
ipcMain.on("net:close", closeNet);
ipcMain.on("quit", () => app.quit());

// --- Janela ---

/** Guarda se o jogo foi fechado em tela cheia, para abrir do mesmo jeito. */
const windowFile = path.join(app.getPath("userData"), "window.json");
function wasFullscreen() {
  try {
    return JSON.parse(readFileSync(windowFile, "utf8")).fullscreen === true;
  } catch {
    return false; // Primeira vez, ou arquivo estragado.
  }
}

function bindFullscreen(window) {
  const tell = () => window.webContents.send("fullscreen:change", window.isFullScreen());
  window.on("enter-full-screen", tell);
  window.on("leave-full-screen", tell);
  ipcMain.on("fullscreen:ask", tell);
  ipcMain.on("fullscreen:set", (_event, on) => window.setFullScreen(on));
  window.on("close", () => {
    if (SCREENSHOT) return;
    try {
      mkdirSync(path.dirname(windowFile), { recursive: true });
      writeFileSync(windowFile, JSON.stringify({ fullscreen: window.isFullScreen() }));
    } catch (error) {
      console.warn("tela cheia não guardada", error);
    }
  });
}

async function capture(window) {
  // Tempo para os primeiros ticks e quadros.
  await new Promise((resolve) => setTimeout(resolve, 3000));
  await fs.writeFile(SCREENSHOT, (await window.webContents.capturePage()).toPNG());
  app.quit();
}

app.whenReady().then(async () => {
  protocol.handle("app", (request) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)));
    if (!file.startsWith(DIST + path.sep)) return new Response(null, { status: 403 });
    return http.fetch(pathToFileURL(file).href);
  });
  const window = new BrowserWindow({
    width: 1280,
    height: 720,
    title: "A Thousand Banners",
    icon: path.join(__dirname, "icon.png"),
    useContentSize: true,
    // `false` por extenso desligaria o botão verde do macOS.
    ...(!SCREENSHOT && wasFullscreen() ? { fullscreen: true } : {}),
    autoHideMenuBar: true,
    // Escura como a primeira cartela da abertura, para não piscar outra cor antes dela.
    backgroundColor: "#111111",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      // Minimizar não pode parar a partida do oponente.
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  if (app.isPackaged) window.removeMenu();
  bindFullscreen(window);
  // Os links dos créditos abrem no navegador do sistema, nunca numa janela do jogo.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.on("closed", closeNet);
  await window.loadURL(process.env.ROE_DEV_URL ?? "app://game/index.html");
  if (SCREENSHOT) await capture(window);
});
app.on("window-all-closed", () => app.quit());
