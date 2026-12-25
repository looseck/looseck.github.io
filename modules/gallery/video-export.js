/* ==========================================================================
   Gallery · MP4 video export helpers
   --------------------------------------------------------------------------
   Frame-exact H.264 MP4 encoding in the browser:
   - Renderer draws every frame at a fixed 30fps timeline
   - WebCodecs VideoEncoder produces AVCC H.264 chunks
   - mp4-muxer (vendored, MIT) wraps them into a Fast Start MP4 that Xiaomi
     HyperOS / Android gallery apps accept as a local video wallpaper
   ========================================================================== */

export const VIDEO_FPS = 30;
export const VIDEO_TARGET_SECONDS = 4;

const AVC_CANDIDATES = [
  { codec: 'avc1.420033', maxFS: 36864 }, // Baseline 5.1
  { codec: 'avc1.4D4033', maxFS: 36864 }, // Main 5.1
  { codec: 'avc1.640033', maxFS: 36864 }, // High 5.1
  { codec: 'avc1.420032', maxFS: 22080 }, // Baseline 5.0
  { codec: 'avc1.4D4032', maxFS: 22080 }, // Main 5.0
  { codec: 'avc1.640032', maxFS: 22080 }, // High 5.0
  { codec: 'avc1.42002A', maxFS: 8704 },  // Baseline 4.2
  { codec: 'avc1.4D402A', maxFS: 8704 },  // Main 4.2
  { codec: 'avc1.64002A', maxFS: 8704 },  // High 4.2
  { codec: 'avc1.420028', maxFS: 8192 },  // Baseline 4.0
  { codec: 'avc1.4D4028', maxFS: 8192 },  // Main 4.0
  { codec: 'avc1.640028', maxFS: 8192 }   // High 4.0
];

const supportCache = new Map();

function macroblocks(width, height) {
  return Math.ceil(width / 16) * Math.ceil(height / 16);
}

export function suggestedVideoBitrate(width, height, fps = VIDEO_FPS) {
  const raw = width * height * fps * 0.075;
  return Math.round(Math.max(2_200_000, Math.min(14_000_000, raw)));
}

function baseConfig(width, height, fps) {
  return {
    width,
    height,
    bitrate: suggestedVideoBitrate(width, height, fps),
    framerate: fps,
    avc: { format: 'avc' }
  };
}

async function probeAvcConfigs(width, height, fps = VIDEO_FPS) {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return [];
  if (typeof window !== 'undefined' && window.isSecureContext === false) return [];
  const key = `${width}x${height}@${fps}`;
  if (supportCache.has(key)) return supportCache.get(key);

  const task = (async () => {
    const minFS = macroblocks(width, height);
    const supported = [];
    const seen = new Set();
    const base = baseConfig(width, height, fps);
    for (const hw of ['prefer-hardware', 'no-preference']) {
      for (const candidate of AVC_CANDIDATES) {
        if (candidate.maxFS < minFS) continue;
        const config = { ...base, codec: candidate.codec, hardwareAcceleration: hw };
        const sig = `${config.codec}|${hw}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        try {
          const result = await VideoEncoder.isConfigSupported(config);
          if (!result?.supported) continue;
          supported.push({
            ...config,
            ...(result.config || {}),
            avc: { format: 'avc' }
          });
          if (supported.length >= 3) return supported;
        } catch (error) {
          // Some browsers throw on unknown codec strings or profiles; try the next one.
        }
      }
    }
    return supported;
  })().catch(() => []);

  supportCache.set(key, task);
  return task;
}

export async function findAvcConfig({ width, height, fps = VIDEO_FPS }) {
  const configs = await probeAvcConfigs(width, height, fps);
  return configs[0] || null;
}

export async function isVideoExportSupported({ width, height, fps = VIDEO_FPS }) {
  return Boolean(await findAvcConfig({ width, height, fps }));
}

function unsupportedError() {
  const error = new Error('VIDEO_UNSUPPORTED');
  error.name = 'VIDEO_UNSUPPORTED';
  return error;
}

export async function createMp4Encoder({ width, height, fps = VIDEO_FPS, signal }) {
  const configs = await probeAvcConfigs(width, height, fps);
  if (!configs.length) throw unsupportedError();
  const { Muxer, ArrayBufferTarget } = await import('../../vendor/mp4-muxer.mjs');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: fps },
    fastStart: 'in-memory'
  });

  let encoder = null;
  let encoderError = null;
  let configured = false;
  let lastError = null;
  const onEncoderError = (error) => { encoderError = error; };

  for (const config of configs) {
    const candidate = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
        } catch (error) {
          encoderError = error;
        }
      },
      error: onEncoderError
    });
    try {
      candidate.configure(config);
      encoder = candidate;
      configured = true;
      break;
    } catch (error) {
      lastError = error;
      try { candidate.close(); } catch (closeError) { /* ignore */ }
    }
  }
  if (!configured || !encoder) throw lastError || unsupportedError();

  const frameDuration = Math.round(1_000_000 / fps);
  let closed = false;

  const checkAborted = () => {
    if (signal?.aborted) {
      const error = new Error('EXPORT_ABORTED');
      error.name = 'AbortError';
      throw error;
    }
    if (encoderError) throw encoderError;
  };

  return {
    async addFrame(canvas, frameIndex, keyFrame = false) {
      checkAborted();
      const timestamp = Math.round(frameIndex * 1_000_000 / fps);
      const frame = new VideoFrame(canvas, { timestamp, duration: frameDuration });
      try {
        encoder.encode(frame, { keyFrame });
      } finally {
        frame.close();
      }
      // Bound the encoder queue so a phone never buffers 120 full-res frames.
      while (encoder.encodeQueueSize > 6) {
        checkAborted();
        await new Promise((resolve) => setTimeout(resolve, 6));
      }
      checkAborted();
    },
    async finish() {
      checkAborted();
      await encoder.flush();
      checkAborted();
      closed = true;
      encoder.close();
      muxer.finalize();
      return new Blob([target.buffer], { type: 'video/mp4' });
    },
    close() {
      if (closed) return;
      closed = true;
      try {
        if (encoder && encoder.state !== 'closed') encoder.close();
      } catch (error) { /* ignore */ }
    }
  };
}
