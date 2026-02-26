const mediasoup = require("mediasoup");
const path = require("path");

let worker;
let router;

/* -----------------------------
 *  INIT MEDIASOUP (ONCE)
 * ----------------------------- */
async function init() {
  let workerBin;
  // const isPackaged =
  // process.resourcesPath &&
  // process.resourcesPath.includes(".app");
  const isPackaged = process.mainModule?.filename.includes("app.asar");


  if (isPackaged) {
    // new for mac
    const basePath = path.join(process.resourcesPath, "app.asar.unpacked");

    // workerBin = path.join(
    //   process.resourcesPath,
    //   "app.asar.unpacked",
    //   "node_modules",
    //   "mediasoup",
    //   "worker",
    //   "out",
    //   "Release",
    //   "mediasoup-worker"
    // );
    // new for window
    if (process.platform === "win32") {
      workerBin = path.join(
        basePath,
        "node_modules",
        "mediasoup",
        "worker",
        "out",
        "Release",
        "mediasoup-worker.exe"
      );
    } else if (process.platform === "darwin") {
      workerBin = path.join(
        basePath,
        "node_modules",
        "mediasoup",
        "worker",
        "out",
        "Release",
        "mediasoup-worker"
      );
    }
  }
  worker = await mediasoup.createWorker(
    workerBin ? { workerBin } : {}
  );


  worker.on("died", () => {
    console.error("❌ mediasoup worker died — exiting process");
    process.exit(1);  // 🔥 Let supervisor restart
  });

  router = await worker.createRouter({
    mediaCodecs: [
      {
        kind: "video",
        mimeType: "video/H264",
        clockRate: 90000,
        preferredPayloadType: 96,   // ✅ ADD THIS
        parameters: {
          "packetization-mode": 1,
          "profile-level-id": "42e01f",
          'level-asymmetry-allowed': 1
        }
      }
    ]
  });
  

  console.log("✅ Mediasoup router created");
}

/* -----------------------------
 *  GET ROUTER
 * ----------------------------- */
function getRouter() {
  if (!router) {
    throw new Error("Router not initialized. Call init() first.");
  }
  return router;
}

/* -----------------------------
 *  CLOSE (for app shutdown)
 * ----------------------------- */
async function closeWorker() {
  if (worker) {
    worker.close();
    worker = null;
    router = null;
    console.log("✅ Mediasoup worker closed");
  }
}

/* -----------------------------
 *  WEBRTC TRANSPORT (Browser)
 * ----------------------------- */
async function createWebRtcTransport() {
  if (!router) throw new Error("Router not initialized");

  return router.createWebRtcTransport({
    listenIps: [{ ip: "0.0.0.0", announcedIp: null }],
    enableUdp: true,
    enableTcp: true,
    preferUdp: true
  });
}

/* -----------------------------
 *  PLAIN TRANSPORT (FFmpeg)
 * ----------------------------- */
async function createPlainTransport() {
  if (!router) throw new Error("Router not initialized");

  return router.createPlainTransport({
    listenIp: "127.0.0.1",
    rtcpMux: false,
    comedia: true
  });
}

module.exports = {
  init,
  getRouter,
  createWebRtcTransport,
  createPlainTransport,
  closeWorker
};
