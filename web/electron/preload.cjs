const { contextBridge, ipcRenderer } = require("electron");

let listener = null;
ipcRenderer.on("net:event", (_event, message) => listener?.(message));

let onFullscreen = null;
ipcRenderer.on("fullscreen:change", (_event, on) => onFullscreen?.(on));

contextBridge.exposeInMainWorld("roeDesktop", {
  env: Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith("ROE_"))),
  readSave: (name) => ipcRenderer.invoke("save:read", name),
  writeSave: (name, text) => ipcRenderer.invoke("save:write", name, text),
  listLibrary: () => ipcRenderer.invoke("library:list"),
  readLibrary: (id) => ipcRenderer.invoke("library:read", id),
  writeLibrary: (info, text) => ipcRenderer.invoke("library:write", info, text),
  removeLibrary: (id) => ipcRenderer.invoke("library:remove", id),
  netHost: (address) => ipcRenderer.invoke("net:host", address),
  netConnect: (address) => ipcRenderer.invoke("net:connect", address),
  netSend: (lines) => ipcRenderer.send("net:send", lines),
  netClose: () => ipcRenderer.send("net:close"),
  onNet: (callback) => (listener = callback),
  quit: () => ipcRenderer.send("quit"),
  setFullscreen: (on) => ipcRenderer.send("fullscreen:set", on),
  onFullscreen: (callback) => {
    onFullscreen = callback;
    ipcRenderer.send("fullscreen:ask");
  },
});
