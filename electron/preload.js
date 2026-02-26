const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  /** Call with a callback(status) where status is "started" | "stopping" */
  onServerStatus: (callback) => {
    ipcRenderer.on("server-started", () => callback("started"));
    ipcRenderer.on("server-stopping", () => callback("stopping"));
  },
  startStream: (rtsp) => {
    const ws = new WebSocket("ws://localhost:8000");
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "start", rtsp }));
    };
    return ws;
  }
});
