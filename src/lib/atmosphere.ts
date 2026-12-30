/**
 * Procedural Web Audio engine for Loop's optional midnight-blue atmosphere:
 * - Soft ambient rain sound (zero network requests, zero audio files needed)
 * - Dreamy room convolution reverb impulse response generator
 */

function createRainNoiseBuffer(ctx: AudioContext, durationSec = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = sampleRate * durationSec;
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    // Paul Kellet's refined pink noise filter for warm, soothing rainfall
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < frameCount; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;

      // Cross-fade edges gently so the 4s rain loop has zero click
      const fadeLen = Math.floor(sampleRate * 0.12);
      let env = 1;
      if (i < fadeLen) env = i / fadeLen;
      else if (i > frameCount - fadeLen) env = (frameCount - i) / fadeLen;

      data[i] = pink * env;
    }
  }

  return buffer;
}

export function createRoomReverbImpulse(
  ctx: AudioContext,
  durationSec = 2.6,
  decay = 2.8
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const raw = (Math.random() * 2 - 1) * env;
      // Gentle damping so the reverb sounds warm & plush instead of metallic
      smooth = smooth * 0.42 + raw * 0.58;
      channelData[i] = smooth;
    }
  }

  return impulse;
}

export class RainEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private running = false;
  private targetVolume = 0.28;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  async start(volume: number) {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    if (this.running && this.gain) {
      this.gain.gain.setTargetAtTime(this.targetVolume * 0.9, ctx.currentTime, 0.12);
      return;
    }

    if (!this.buffer) {
      this.buffer = createRainNoiseBuffer(ctx, 4.5);
    }

    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true;

    // Gentle window-glass bandpass shaping so rain feels soft and distant
    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 180;

    const lowPass = ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 2400;

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'lowshelf';
    shelf.frequency.value = 340;
    shelf.gain.value = 3.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, this.targetVolume * 0.9),
      ctx.currentTime + 0.65
    );

    source.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(shelf);
    shelf.connect(gain);
    gain.connect(ctx.destination);

    source.start();
    this.source = source;
    this.gain = gain;
    this.running = true;
  }

  setVolume(volume: number) {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.gain || !this.running) return;
    this.gain.gain.setTargetAtTime(
      Math.max(0.0001, this.targetVolume * 0.9),
      this.ctx.currentTime,
      0.08
    );
  }

  stop() {
    if (!this.running) return;
    const ctx = this.ctx;
    const source = this.source;
    const gain = this.gain;

    this.source = null;
    this.gain = null;
    this.running = false;

    if (ctx && gain && source) {
      const now = ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        window.setTimeout(() => {
          try {
            source.stop();
            source.disconnect();
            gain.disconnect();
          } catch {
            // Already stopped
          }
        }, 420);
      } catch {
        // Ignore teardown issues
      }
    }
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.buffer = null;
    }
  }
}

/**
 * Resizes an uploaded image into a compact square-ish JPEG Blob suitable for IndexedDB storage
 * and Android/desktop lock-screen Media Session artwork.
 */
export async function compressCoverImage(file: File, maxSize = 640): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = Math.min(maxSize, Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not process image.'));
          return;
        }

        // Center-crop cleanly to square for the spinning vinyl disc
        const srcMin = Math.min(img.width, img.height);
        const sx = (img.width - srcMin) / 2;
        const sy = (img.height - srcMin) / 2;
        ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) resolve(blob);
            else reject(new Error('Failed to export cover image.'));
          },
          'image/jpeg',
          0.86
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file.'));
    };
    img.src = objectUrl;
  });
}
