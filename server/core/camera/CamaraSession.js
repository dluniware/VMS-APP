// core/camera/CameraSession.js
const { spawn } = require('child_process');
let ffmpegPath = require('ffmpeg-static');

// Fix for packaged Electron (if needed)
if (ffmpegPath.includes('app.asar')) {
  ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
}

class CameraSession {
  constructor({ camera, router }) {
    this.camera = camera;
    this.router = router;

    this.producer = null;
    this.plainTransport = null;
    this.ffmpeg = null;

    this.started = false;
    this.offline = false;

    this.restartHistory = [];
    this.maxRestartsPerMinute = 3;

    this.restartTimer = null;
  }

  // ------------------------------------------------
  // STATUS
  // ------------------------------------------------
  isStarted() {
    return this.started && this.producer !== null;
  }

  // ------------------------------------------------
  // START
  // ------------------------------------------------
  async start() {
    if (this.isStarted()) {
      console.log(`[CameraSession] ${this.camera.id} already started`);
      return;
    }

    if (!this.camera.rtspUrl) {
      throw new Error(`[CameraSession] Missing RTSP URL`);
    }

    this.offline = false;

    this.plainTransport = await this.router.createPlainTransport({
      listenIp: '127.0.0.1',
      rtcpMux: true,
      comedia: true
    });

    console.log(
      `[mediasoup] PlainTransport listening on ${this.plainTransport.tuple.localPort}`
    );

    const SSRC = 11111111;
    const PAYLOAD_TYPE = 96;

    this.started = true;

    this.startFfmpeg(
      this.plainTransport.tuple.localPort,
      SSRC,
      PAYLOAD_TYPE
    );

    this.producer = await this.plainTransport.produce({
      kind: 'video',
      rtpParameters: {
        codecs: [{
          mimeType: 'video/H264',
          payloadType: PAYLOAD_TYPE,
          clockRate: 90000,
          parameters: {
            'packetization-mode': 1,
            'profile-level-id': '42e01f'
          }
        }],
        encodings: [{ ssrc: SSRC }]
      }
    });

    console.log(`[mediasoup] Producer created for ${this.camera.id}`);
  }

  // ------------------------------------------------
  // FFMPEG START
  // ------------------------------------------------
  startFfmpeg(port, ssrc, payloadType, useTranscode = false) {

    // Prevent multiple instances
    this.safeKill();

    const args = [
      '-rtsp_transport', 'tcp',
      '-stimeout', '5000000', // 5 sec timeout
      '-analyzeduration', '5000000',
      '-probesize', '5000000',
      '-i', this.camera.rtspUrl,
      '-an'
    ];

    if (useTranscode) {
      args.push(
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-profile:v', 'baseline',
        '-level', '3.1',
        '-pix_fmt', 'yuv420p',
        '-g', '30',
        '-keyint_min', '30',
        '-sc_threshold', '0',
        '-x264opts', 'repeat-headers=1'
      );
    } else {
      args.push('-c:v', 'copy');
    }

    args.push(
      '-f', 'rtp',
      '-payload_type', String(payloadType),
      '-ssrc', String(ssrc),
      `rtp://127.0.0.1:${port}`
    );

    console.log(`🚀 Starting FFmpeg for ${this.camera.id}`);

    this.ffmpeg = spawn(ffmpegPath, args, {
      windowsHide: true
    });

    // -------- STDERR (single listener only) --------
    this.ffmpeg.stderr.on('data', (data) => {
      const log = data.toString();

      if (
        log.includes('error') ||
        log.includes('Connection refused') ||
        log.includes('401 Unauthorized') ||
        log.includes('timed out')
      ) {
        console.error(`[FFmpeg:${this.camera.id}]`, log);
      }
    });

    // -------- EXIT HANDLER --------
    this.ffmpeg.on('exit', () => {
      this.ffmpeg = null;

      if (!this.started) return;

      console.error(`❌ FFmpeg exited for ${this.camera.id}`);

      if (!useTranscode) {
        console.log('⚠️ Copy failed → switching to transcode');
        this.scheduleRestart(port, ssrc, payloadType, true);
        return;
      }

      this.handleRestartLimit(port, ssrc, payloadType);
    });
  }

  // ------------------------------------------------
  // RESTART CONTROL
  // ------------------------------------------------
  scheduleRestart(port, ssrc, payloadType, useTranscode = false) {
    clearTimeout(this.restartTimer);

    this.restartTimer = setTimeout(() => {
      this.startFfmpeg(port, ssrc, payloadType, useTranscode);
    }, 3000);
  }

  handleRestartLimit(port, ssrc, payloadType) {
    const now = Date.now();

    this.restartHistory = this.restartHistory.filter(
      t => now - t < 60000
    );

    this.restartHistory.push(now);

    if (this.restartHistory.length > this.maxRestartsPerMinute) {
      console.error(`🚨 Camera ${this.camera.id} marked OFFLINE`);
      this.offline = true;
      this.started = false;

      if (this.onOffline) {
        this.onOffline(this.camera.id);
      }

      return;
    }

    console.log(`🔁 Restarting FFmpeg for ${this.camera.id}`);
    this.scheduleRestart(port, ssrc, payloadType);
  }

  // ------------------------------------------------
  // SAFE KILL (no zombie process)
  // ------------------------------------------------
  safeKill() {
    if (!this.ffmpeg) return;

    try {
      this.ffmpeg.kill('SIGINT');

      setTimeout(() => {
        if (this.ffmpeg && !this.ffmpeg.killed) {
          console.warn(`⚠️ Force killing FFmpeg`);
          this.ffmpeg.kill('SIGKILL');
        }
      }, 3000);

    } catch (err) {
      console.error('FFmpeg kill error:', err);
    }

    this.ffmpeg = null;
  }

  // ------------------------------------------------
  // STOP
  // ------------------------------------------------
  async stop() {
    console.log(`[camera] stopping ${this.camera.id}`);

    this.started = false;
    this.offline = false;

    clearTimeout(this.restartTimer);

    this.safeKill();

    if (this.producer) {
      await this.producer.close();
      this.producer = null;
    }

    if (this.plainTransport) {
      await this.plainTransport.close();
      this.plainTransport = null;
    }
  }
}

module.exports = CameraSession;
