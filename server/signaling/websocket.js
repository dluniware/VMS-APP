// signaling/websocket.js
module.exports = (ws, cameraManager, router) => {
  let transport = null;
  let consumer = null;
  let transportConnected = false;

  ws.on('message', async msg => {
    let data;
    try {
      data = JSON.parse(msg);
    } catch {
      return;
    }

    try {
      switch (data.type) {

        /* ---------------- START CAMERA ---------------- */
        case 'start': {
          const { cameraId, rtsp } = data;
        
          if (!cameraId || !rtsp) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'cameraId and rtsp are required'
            }));
            return;
          }
        
          console.log('[ws] start requested:', cameraId);
        
          await cameraManager.startCamera(cameraId, rtsp);
        
          ws.send(JSON.stringify({
            type: 'started',
            cameraId
          }));
        
          break;
        }        

        /* ---------------- RTP CAPS ---------------- */
        case 'getRtpCapabilities': {
          ws.send(JSON.stringify({
            type: 'rtpCapabilities',
            data: router.rtpCapabilities
          }));
          break;
        }

        /* ---------------- CREATE TRANSPORT ---------------- */
        case 'createTransport': {
          if (transport) {
            await transport.close();
            transport = null;
          }

          transport = await router.createWebRtcTransport({
            listenIps: [
              { ip: '127.0.0.1', announcedIp: null }
              // { ip: '192.168.1.xxx', announcedIp: null } // LAN access
            ],
            enableUdp: true,
            enableTcp: true,
            preferUdp: true
          });

          transportConnected = false;

          /* 🔍 DEBUG VISIBILITY */
          transport.on('connectionstatechange', state => {
            console.log('[mediasoup] transport state:', state);
          });

          transport.on('dtlsstatechange', state => {
            console.log('[mediasoup] dtls state:', state);
          });

          ws.send(JSON.stringify({
            type: 'transportCreated',
            params: {
              id: transport.id,
              iceParameters: transport.iceParameters,
              iceCandidates: transport.iceCandidates,
              dtlsParameters: transport.dtlsParameters
            }
          }));
          break;
        }

        /* ---------------- CONNECT TRANSPORT ---------------- */
        case 'connectTransport': {
          if (!transport) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Transport not created'
            }));
            return;
          }

          await transport.connect({ dtlsParameters: data.dtlsParameters });
          transportConnected = true;

          console.log('[ws] transport DTLS connected');

          ws.send(JSON.stringify({ type: 'transportConnected' }));
          break;
        }

        /* ---------------- CONSUME ---------------- */
        case 'consume': {
          if (!transport) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Transport not created'
            }));
            return;
          }
        
          const producer = cameraManager.getProducer(data.cameraId);
          if (!producer) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Producer not ready'
            }));
            return;
          }
        
          if (!router.canConsume({
            producerId: producer.id,
            rtpCapabilities: data.rtpCapabilities
          })) {
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Cannot consume producer'
            }));
            return;
          }
        
          if (consumer) {
            await consumer.close();
            consumer = null;
          }
        
          consumer = await transport.consume({
            producerId: producer.id,
            rtpCapabilities: data.rtpCapabilities,
            paused: false
          });
        
          await consumer.resume();
          await consumer.requestKeyFrame();
        
          consumer.on('producerclose', () => {
            consumer.close();
            consumer = null;
        
            ws.send(JSON.stringify({
              type: 'producerClosed'
            }));
          });
        
          ws.send(JSON.stringify({
            type: 'consumerCreated',
            params: {
              id: consumer.id,
              producerId: producer.id,
              kind: consumer.kind,
              rtpParameters: consumer.rtpParameters
            }
          }));
        
          console.log('[ws] consumer created');
          break;
        }
        
      }
    } catch (err) {
      console.error('[ws] signaling error:', err);
      ws.send(JSON.stringify({
        type: 'error',
        message: err.message || 'Internal server error'
      }));
    }
  });

  /* ---------------- CLEANUP ---------------- */
  ws.on('close', async () => {
    console.log('[ws] client disconnected');

    if (consumer) {
      await consumer.close();
      consumer = null;
    }

    if (transport) {
      await transport.close();
      transport = null;
    }
  });
};
