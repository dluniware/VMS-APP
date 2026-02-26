// core/camera/CameraManager.js
const CameraSession = require('./CamaraSession');

class CameraManager {
  constructor(router, broadcast) {
    this.router = router;
    this.broadcast = broadcast;
    this.sessions = new Map();
  }

  /* ------------------------------------------------
   * CREATE SESSION IF NOT EXISTS
   * ------------------------------------------------ */
  createIfNotExists(cameraId, rtspUrl) {
    if (!this.sessions.has(cameraId)) {
      console.log(`[camera] creating new session for ${cameraId}`);

      const session = new CameraSession({
        camera: {
          id: cameraId,
          rtspUrl
        },
        router: this.router
      });
      session.onOffline = (cameraId) => {      
        this.broadcast({
          type: 'cameraOffline',
          cameraId
        });
      };

      this.sessions.set(cameraId, session);
    }

    return this.sessions.get(cameraId);
  }

  isStarted(cameraId) {
    return this.sessions.get(cameraId)?.isStarted() || false;
  }

  getProducer(cameraId) {
    return this.sessions.get(cameraId)?.producer || null;
  }

  async startCamera(cameraId, rtspUrl) {
    const session = this.createIfNotExists(cameraId, rtspUrl);

    if (session.isStarted()) {
      console.log(`[camera] ${cameraId} already started`);
      return;
    }

    await session.start();
  }

    /* ------------------------------------------------
   * STOP ONE CAMERA
   * ------------------------------------------------ */
    async stopCamera(cameraId) {
      const session = this.sessions.get(cameraId);
  
      if (!session) return;
  
      if (!session.isStarted()) {
        console.log(`[camera] ${cameraId} already stopped`);
        return;
      }
  
      await session.stop();
      console.log(`[camera] ${cameraId} stopped`);
    }

      /* ------------------------------------------------
   * STOP ALL CAMERAS (IMPORTANT)
   * ------------------------------------------------ */
  async stopAll() {
    console.log('[camera] stopping all cameras...');

    for (const [cameraId, session] of this.sessions) {
      if (session.isStarted()) {
        await session.stop();
        console.log(`[camera] stopped ${cameraId}`);
      }
    }

    console.log('[camera] all cameras stopped');
  }

    /* ------------------------------------------------
   * OPTIONAL: REMOVE SESSION COMPLETELY
   * ------------------------------------------------ */
    async removeCamera(cameraId) {
      const session = this.sessions.get(cameraId);
  
      if (!session) return;
  
      await session.stop();
      this.sessions.delete(cameraId);
  
      console.log(`[camera] session removed ${cameraId}`);
    }
}

module.exports = CameraManager;
