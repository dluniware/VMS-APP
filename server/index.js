// const express = require("express");
// const WebSocket = require("ws");
// const mediasoup = require("./mediasoup");
// const { startCamera, stopRTSP } = require("./ffmpeg");

// const app = express();
// const server = app.listen(8000, () =>
//   console.log("🚀 Server listening on 8000")
// );

// const wss = new WebSocket.Server({ server });

// let router;

// (async () => {
//   await mediasoup.init();
//   router = mediasoup.getRouter();
//   console.log("✅ Mediasoup router ready");
// })();

// wss.on("connection", (ws) => {
//   console.log("[WS] Client connected");

//   let producer;
//   let transport;

//   ws.on("message", async (msg) => {
//     const data = JSON.parse(msg.toString());
//     console.log("[WS] message:", data);
//     console.log("SERVER received:", data.type);

//     /* ---------------- RTP CAPS ---------------- */
//     if (data.type === "getRtpCapabilities") {
//       ws.send(JSON.stringify({
//         type: "rtpCapabilities",
//         data: router.rtpCapabilities
//       }));
//       return;
//     }

//     /* ---------------- START RTSP ---------------- */
//     if (data.type === "start") {
//       console.log("▶️ Starting RTSP:", data.rtsp);

//       // 1️⃣ Plain transport for FFmpeg
//       const plainTransport = await mediasoup.createPlainTransport();
//       console.log("🔥 PlainTransport tuple:", plainTransport.tuple);

//       // 2️⃣ Start FFmpeg → RTP
//       const rtpPort = plainTransport.tuple.localPort;
//         // const rtcpPort = plainTransport.rtcpTuple.localPort;
//       startCamera(data.rtsp, rtpPort, rtpPort);

//       // 3️⃣ Produce RTP into mediasoup
//       producer = await plainTransport.produce({
//         kind: "video",
//         rtpParameters: {
//           codecs: [
//             {
//               mimeType: "video/H264",
//               clockRate: 90000,
//               payloadType: 96,              // ✅ REQUIRED for PlainTransport
//               parameters: {
//                 "packetization-mode": 1,
//                 "profile-level-id": "42e01f"
//               }
//             }
//           ],
//           encodings: [
//             {
//               ssrc: 11111111               // ✅ REQUIRED
//             }
//           ]
//         }
//       });
      
//       setInterval(async () => {
//         const stats = await producer.getStats();
//         console.log("Producer stats:", stats);
//       }, 2000);

//       console.log("✅ RTSP producer created");
//       return;
//     }

//     /* ---------------- WEBRTC TRANSPORT ---------------- */
//     if (data.type === "createTransport") {
//         try {
//             transport = await mediasoup.createWebRtcTransport({
//                 // 🔥 CRITICAL: Specify listen IPs to get valid ICE candidates
//                 listenIps: [
//                   { ip: '127.0.0.1', announcedIp: null }, // For localhost
//                   // Add your actual server IP if not localhost
//                   // { ip: '192.168.x.x', announcedIp: null }
//                 ]
//               });
//             console.log("✅ WebRTC transport created:", transport.id);
//             console.log(`[SERVER] ICE candidates:`, transport.iceCandidates);
//                 // Verify ICE candidates have valid IPs
//             transport.iceCandidates.forEach((candidate, index) => {
//                 if (candidate.ip === '0.0.0.0') {
//                 console.warn(`[SERVER] ⚠️ ICE candidate ${index} has invalid IP (0.0.0.0)`);
//                 }
//             });
//             ws.send(JSON.stringify({
//               type: "transportCreated",
//               params: {
//                 id: transport.id,
//                 iceParameters: transport.iceParameters,
//                 iceCandidates: transport.iceCandidates,
//                 dtlsParameters: transport.dtlsParameters
//               }
//             }));
//           } catch (err) {
//             console.error("❌ Error creating transport:", err);
//             ws.send(JSON.stringify({
//               type: "transportError",
//               error: err.message
//             }));
//           }
//       return;
//     }

//  // In your server.ts, update the connectTransport handler:

//  if (data.type === "createTransport") {
//     try {
//       transport = await mediasoup.createWebRtcTransport();
//       console.log("✅ WebRTC transport created:", transport.id);
      
//       // Log ICE candidates that are sent initially
//       console.log(`[SERVER] Initial ICE candidates count: ${transport.iceCandidates.length}`);
//       transport.iceCandidates.forEach((candidate, index) => {
//         console.log(`[SERVER] Initial ICE candidate ${index}:`, {
//           foundation: candidate.foundation,
//           priority: candidate.priority,
//           ip: candidate.ip,
//           port: candidate.port,
//           type: candidate.type,
//           protocol: candidate.protocol
//         });
//       });
      
//       // Set up event listeners
//       let connectionConfirmed = false;
      
//       transport.on("connectionstatechange", (state) => {
//         console.log(`[SERVER] 🔥 Transport connection state changed: ${state}`);
        
//         if (state === "connected" && !connectionConfirmed) {
//           connectionConfirmed = true;
//           console.log("[SERVER] ✅ Transport actually connected!");
//           ws.send(JSON.stringify({
//             type: "transportConnected"
//           }));
//         } else if (state === "failed") {
//           console.error("[SERVER] ❌ Transport connection failed");
//           ws.send(JSON.stringify({
//             type: "transportError",
//             error: "Connection failed"
//           }));
//         }
//       });
      
//       transport.on("iceconnectionstatechange", (state) => {
//         console.log(`[SERVER] 🔥 ICE connection state changed: ${state}`);
//       });
      
//       // 🔥 CRITICAL: Listen for ICE candidates from server
//       transport.on("icecandidate", (event) => {
//         if (event.candidate) {
//           console.log("🔥 [SERVER] Additional ICE candidate generated:", event.candidate);
//           ws.send(JSON.stringify({
//             type: "iceCandidate",
//             candidate: event.candidate,
//             transportId: transport.id
//           }));
//         } else {
//           console.log("✅ [SERVER] ICE candidate gathering complete");
//         }
//       });
      
//       ws.send(JSON.stringify({
//         type: "transportCreated",
//         params: {
//           id: transport.id,
//           iceParameters: transport.iceParameters,
//           iceCandidates: transport.iceCandidates,
//           dtlsParameters: transport.dtlsParameters
//         }
//       }));
      
//       console.log("[SERVER] ✅ transportCreated message sent to client");
//     } catch (err) {
//       console.error("❌ Error creating transport:", err);
//       ws.send(JSON.stringify({
//         type: "transportError",
//         error: err.message
//       }));
//     }
//     return;
//   }
  
//   if (data.type === "connectTransport") {
//     if (!transport) {
//       console.error("❌ No transport created yet");
//       ws.send(JSON.stringify({
//         type: "transportError",
//         error: "Transport not created"
//       }));
//       return;
//     }
  
//     try {
//       console.log("🔗 [SERVER] Connecting transport with DTLS parameters...");
//       await transport.connect({ dtlsParameters: data.dtlsParameters });
//       console.log("✅ [SERVER] Transport connect() called");
      
//       // 🔥 FALLBACK: Check connection state after delay
//       setTimeout(async () => {
//         try {
//           const stats = await transport.getStats();
//           const transportStats = stats.find(s => s.type === 'webrtc-transport');
          
//           if (transportStats) {
//             console.log("[SERVER] Transport stats:", {
//               dtlsState: transportStats.dtlsState,
//               iceState: transportStats.iceState,
//               iceSelectedTuple: transportStats.iceSelectedTuple
//             });
            
//             // If DTLS is connected but we haven't sent confirmation, send it
//             if (transportStats.dtlsState === 'connected') {
//               console.log("[SERVER] ✅ Transport connected (verified via stats)");
//               ws.send(JSON.stringify({
//                 type: "transportConnected"
//               }));
//             }
//           }
//         } catch (err) {
//           console.error("[SERVER] Could not get transport stats:", err);
//         }
//       }, 2000);
      
//     } catch (err) {
//       console.error("❌ [SERVER] Error connecting transport:", err);
//       ws.send(JSON.stringify({
//         type: "transportError",
//         error: err.message
//       }));
//     }
//     return;
//   }
//   if (data.type === "iceCandidate") {
//     console.log("🔗 [SERVER] Received ICE candidate from client");
    
//     if (!transport) {
//       console.error("❌ No transport created yet");
//       return;
//     }
  
//     try {
//       // Add the ICE candidate to the transport
//       await transport.addIceCandidate(data.candidate);
//       console.log("✅ [SERVER] ICE candidate added to transport");
//     } catch (err) {
//       console.error("❌ [SERVER] Error adding ICE candidate:", err);
//     }
//     return;
//   }

//     /* ---------------- CONSUME ---------------- */
//     if (data.type === "consume") {
//         if (!transport) {
//             console.error("❌ No transport created");
//             ws.send(JSON.stringify({
//               type: "error",
//               message: "Transport not created"
//             }));
//             return;
//           }
    
//           if (!producer) {
//             console.error("❌ No producer created (RTSP not started)");
//             ws.send(JSON.stringify({
//               type: "error",
//               message: "RTSP stream not started. Call 'start' first."
//             }));
//             return;
//           }
    
//           try {
//             const consumer = await transport.consume({
//               producerId: producer.id,
//               rtpCapabilities: data.rtpCapabilities,
//               paused: false  // 🔥 Changed to false - start unpaused
//             });
            
//             // Request keyframe to ensure video starts immediately
//             await consumer.resume();
//             await consumer.requestKeyFrame();
            
//             console.log("✅ Consumer created:", consumer.id);
//             ws.send(JSON.stringify({
//               type: "consumerCreated",
//               params: {
//                 id: consumer.id,
//                 producerId: producer.id,
//                 kind: consumer.kind,
//                 rtpParameters: consumer.rtpParameters
//               }
//             }));
//           } catch (err) {
//             console.error("❌ Error creating consumer:", err);
//             ws.send(JSON.stringify({
//               type: "error",
//               message: "Failed to create consumer: " + err.message
//             }));
//           }
//       return;
//     }
//     // Handle requestKeyFrame if client sends it
//     if (data.type === "requestKeyFrame") {
//         // This would require storing the consumer reference
//         // For now, the server requests keyframe when creating consumer
//         console.log("Keyframe requested for consumer:", data.consumerId);
//     }
//   });

//   ws.on("close", () => {
//     console.log("[WS] Client disconnected");
//     stopRTSP();
//     // Clean up transport and producer
//     if (transport) {
//       transport.close();
//     }
//     if (producer) {
//       producer.close();
//     }
//   });
// });

// module.exports.shutdown = () => {
//   stopRTSP();
//   server.close();
// };

// const WebSocket = require('ws');
// const mediasoup = require('mediasoup');
// const CameraManager = require('./core/camera/CamaraManager');
// const websocketHandler = require('./signaling/websocket');

// (async () => {
//   // 1️⃣ Worker
//   const worker = await mediasoup.createWorker();
//   console.log('[mediasoup] Worker created');

//   // 2️⃣ Router (H264 ONLY)
//   const router = await worker.createRouter({
//     mediaCodecs: [
//       {
//         kind: 'video',
//         mimeType: 'video/H264',
//         clockRate: 90000,
//         parameters: {
//           'packetization-mode': 1,
//           'profile-level-id': '42e01f',
//           'level-asymmetry-allowed': 1
//         }
//       }
//     ]
//   });

//   console.log('[mediasoup] Router created');

//   // 3️⃣ Camera manager (creates producer)
//   const cameraManager = new CameraManager(router);

//   // 🔥 START CAMERAS IMMEDIATELY
//   await cameraManager.startCamera('mockcam-1');
//   console.log('[camera] all cameras started');

//   // 4️⃣ WebSocket server
//   const wss = new WebSocket.Server({ port: 8000 });

//   wss.on('connection', ws => {
//     console.log('[ws] client connected');
//     websocketHandler(ws, cameraManager, router);
//   });

//   console.log('VMS Core running on ws://localhost:8000');
// })();



const WebSocket = require('ws');
const CameraManager = require('./core/camera/CamaraManager');
const websocketHandler = require('./signaling/websocket');
const {
  init,
  getRouter,
  closeWorker
} = require('./mediasoup');

/* -----------------------------
 *  GLOBAL ERROR HANDLING (no auto-restart; process exits after logging)
 * ----------------------------- */
process.on('uncaughtException', (err) => {
  console.error('[server] uncaughtException:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[server] unhandledRejection:', reason);
  process.exit(1);
});
process.on("SIGTERM", async () => {
  const timeout = setTimeout(() => {
    console.error("Force exiting after shutdown timeout");
    process.exit(1);
  }, 5000);

  await shutdown();
  clearTimeout(timeout);
  process.exit(0);
});

let wss = null;
let cameraManager = null;   // ✅ GLOBAL
let started = false;
const clients = new Set();
function broadcast(data) {
  const message = JSON.stringify(data);

  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
}
async function start() {
  if (started) return;
  try {
    console.log("=== SERVER ENTRY STARTED ===");
console.log("Server cwd:", process.cwd());
console.log("Server __dirname:", __dirname);
console.log("Node version:", process.version);
    await init();

    const router = getRouter();
    cameraManager = new CameraManager(router, broadcast);

    wss = new WebSocket.Server({ port: 8000 });

    wss.on('error', (err) => {
      console.error('[server] WebSocket server error:', err);
    });

    wss.on('connection', ws => {
      clients.add(ws);

      ws.on('close', () => {
        clients.delete(ws);
      });
      websocketHandler(ws, cameraManager, router);
    });
    started = true;
    console.log('VMS Core running on ws://localhost:8000');
    if (process.send) {
      process.send({ type: "SERVER_READY" });
    }
  } catch (err) {
    console.error('[server] startup failed:', err);
    started = false;
    throw err;
  }
}

async function shutdown() {
  console.log('[server] Shutdown started...');

  try {
    // 🔥 Stop cameras FIRST
    if (cameraManager) {
      await cameraManager.stopAll();
      console.log('[server] Cameras stopped');
      cameraManager = null;
    }

    // 🔥 Close WebSocket server
    if (wss) {
      await new Promise(resolve => wss.close(resolve));
      wss = null;
      console.log('[server] WebSocket server closed');
    }

    // 🔥 Close mediasoup worker
    await closeWorker();
    console.log('[server] Mediasoup worker closed');

  } catch (err) {
    console.error('[server] shutdown error:', err);
  }

  console.log('[server] Shutdown complete');
}


module.exports = { start, shutdown };

// When run directly (e.g. npm run server), start the server
if (require.main === module) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

