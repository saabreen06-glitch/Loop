import type { AmbientSoundId } from '../types/audio';

/**
 * Procedural Web Audio engine for Loop's midnight-blue ambient soundscapes:
 * - Rain (window droplets + warm distant bed + mist drizzle)
 * - Storm (heavy downpour + distant rolling thunder)
 * - Ocean (layered shoreline wave swells)
 * - Fireplace (warm hearth + crackling embers + wood pops)
 * - Vinyl (quiet analog warmth + delicate record crackles)
 * - Wind (sweeping stereo rooftop breeze)
 *
 * 100% locally synthesized — zero downloads, zero storage, works offline.
 */

export const AMBIENT_SOUNDS: Array<{
  id: AmbientSoundId;
  label: string;
  description: string;
}> = [
  { id: 'rain', label: 'Rain', description: 'Soft raindrops on glass with warm outdoor depth' },
  { id: 'storm', label: 'Storm', description: 'Midnight downpour with distant rolling thunder' },
  { id: 'ocean', label: 'Ocean', description: 'Slow rolling shoreline waves and soft foam' },
  { id: 'fireplace', label: 'Fireplace', description: 'Cozy hearth warmth with crackling embers' },
  { id: 'vinyl', label: 'Vinyl', description: 'Quiet turntable room tone and dusty crackles' },
  { id: 'wind', label: 'Wind', description: 'Gentle night breeze sweeping through trees' },
];

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 8): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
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
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
      b6 = white * 0.115926;

      // Cross-fade edges softly for click-free looping
      const fadeLen = Math.floor(sampleRate * 0.25);
      let env = 1;
      if (i < fadeLen) env = i / fadeLen;
      else if (i > frameCount - fadeLen) env = (frameCount - i) / fadeLen;

      data[i] = pink * env;
    }
  }

  return buffer;
}

function createBrownNoiseBuffer(ctx: AudioContext, durationSec = 8): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lastOut = 0;

    for (let i = 0; i < frameCount; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.024 * white) / 1.024;
      const brown = lastOut * 2.9;

      const fadeLen = Math.floor(sampleRate * 0.25);
      let env = 1;
      if (i < fadeLen) env = i / fadeLen;
      else if (i > frameCount - fadeLen) env = (frameCount - i) / fadeLen;

      data[i] = Math.max(-1, Math.min(1, brown * env));
    }
  }

  return buffer;
}

function createShortBurstBuffer(ctx: AudioContext, durationSec = 0.09): AudioBuffer {
  const length = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    // Crisp attack, smooth exponential tail
    const env = Math.pow(1 - t, 2.8) * Math.min(1, i / 18);
    data[i] = (Math.random() * 2 - 1) * env;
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
      smooth = smooth * 0.42 + raw * 0.58;
      channelData[i] = smooth;
    }
  }

  return impulse;
}

interface ActiveSession {
  sound: AmbientSoundId;
  masterGain: GainNode;
  stopNodes: Array<{ stop: () => void; disconnect: () => void }>;
  allNodes: AudioNode[];
  timers: number[];
}

export class AmbienceEngine {
  private ctx: AudioContext | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private burstBuffer: AudioBuffer | null = null;
  private session: ActiveSession | null = null;
  private targetVolume = 0.35;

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

  private ensureBuffers(ctx: AudioContext) {
    if (!this.pinkBuffer) this.pinkBuffer = createPinkNoiseBuffer(ctx, 4);
    if (!this.brownBuffer) this.brownBuffer = createBrownNoiseBuffer(ctx, 4);
    if (!this.burstBuffer) this.burstBuffer = createShortBurstBuffer(ctx, 0.085);
  }

  private makePan(ctx: AudioContext, value: number): AudioNode | null {
    if (typeof ctx.createStereoPanner !== 'function') return null;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, value));
    return pan;
  }

  private spawnDroplet(
    ctx: AudioContext,
    dest: AudioNode,
    minFreq: number,
    maxFreq: number,
    gainLevel: number,
    durationSec: number,
    qValue = 3.2
  ) {
    if (!this.burstBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.burstBuffer;
    src.playbackRate.value = 0.65 + Math.random() * 0.9;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = minFreq + Math.random() * (maxFreq - minFreq);
    bp.Q.value = qValue + Math.random() * 2.2;

    const g = ctx.createGain();
    const now = ctx.currentTime;
    const peak = gainLevel * (0.45 + Math.random() * 0.75);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const pan = this.makePan(ctx, Math.random() * 1.8 - 0.9);
    src.connect(bp);
    bp.connect(g);
    if (pan) {
      g.connect(pan);
      pan.connect(dest);
    } else {
      g.connect(dest);
    }

    src.start(now);
    src.stop(now + durationSec + 0.02);
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
        pan?.disconnect();
      } catch {
        // Ignore teardown
      }
    };
  }

  private spawnThunderRumble(ctx: AudioContext, dest: AudioNode) {
    if (!this.brownBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.brownBuffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 95 + Math.random() * 55;
    lp.Q.value = 1.2;

    const g = ctx.createGain();
    const now = ctx.currentTime;
    const peak = 0.55 + Math.random() * 0.4;
    const swell = 1.1 + Math.random() * 0.9;
    const roll = 3.2 + Math.random() * 2.4;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + swell);
    // Subtle secondary distant echo rumble
    g.gain.exponentialRampToValueAtTime(peak * 0.48, now + swell + 0.9);
    g.gain.exponentialRampToValueAtTime(peak * 0.7, now + swell + 1.45);
    g.gain.exponentialRampToValueAtTime(0.0001, now + swell + roll);

    const pan = this.makePan(ctx, Math.random() * 1.2 - 0.6);
    src.connect(lp);
    lp.connect(g);
    if (pan) {
      g.connect(pan);
      pan.connect(dest);
    } else {
      g.connect(dest);
    }

    src.start(now, Math.random() * 2.5);
    src.stop(now + swell + roll + 0.2);
    src.onended = () => {
      try {
        src.disconnect();
        lp.disconnect();
        g.disconnect();
        pan?.disconnect();
      } catch {
        // Ignore teardown
      }
    };
  }

  async start(volume: number, sound: AmbientSoundId = 'rain') {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (typeof window !== 'undefined') {
      // Prevent Android WebView's internal audio focus handshake for Web Audio from pausing Loop's own song
      (window as unknown as { __loopAmbienceGraceUntil?: number }).__loopAmbienceGraceUntil =
        Date.now() + 2600;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    // If same sound is already running, smoothly adjust volume
    if (this.session && this.session.sound === sound) {
      this.session.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.targetVolume * 0.95),
        ctx.currentTime,
        0.1
      );
      return;
    }

    // Crossfade cleanly when switching sounds
    if (this.session) {
      this.stop();
    }

    this.ensureBuffers(ctx);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, this.targetVolume * 0.95),
      ctx.currentTime + 0.55
    );
    masterGain.connect(ctx.destination);

    const stopNodes: Array<{ stop: () => void; disconnect: () => void }> = [];
    const allNodes: AudioNode[] = [masterGain];
    const timers: number[] = [];

    const addLoopSource = (buffer: AudioBuffer, offset = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start(ctx.currentTime, offset);
      stopNodes.push(src);
      allNodes.push(src);
      return src;
    };

    const addLfo = (freq: number, depth: number, param: AudioParam) => {
      const osc = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      lfoGain.gain.value = depth;
      osc.connect(lfoGain);
      lfoGain.connect(param);
      osc.start();
      stopNodes.push(osc);
      allNodes.push(osc, lfoGain);
    };

    if (sound === 'rain' || sound === 'storm') {
      const isStorm = sound === 'storm';

      // Layer 1: Warm outdoor distant rainfall body (brown noise so zero TV-static hiss)
      const bed = addLoopSource(this.brownBuffer!, 0.3);
      const bedHp = ctx.createBiquadFilter();
      bedHp.type = 'highpass';
      bedHp.frequency.value = 110;
      const bedLp = ctx.createBiquadFilter();
      bedLp.type = 'lowpass';
      bedLp.frequency.value = isStorm ? 1280 : 980;
      const bedGain = ctx.createGain();
      bedGain.gain.value = isStorm ? 0.52 : 0.38;
      addLfo(isStorm ? 0.17 : 0.11, isStorm ? 0.12 : 0.08, bedGain.gain);
      bed.connect(bedHp);
      bedHp.connect(bedLp);
      bedLp.connect(bedGain);
      bedGain.connect(masterGain);
      allNodes.push(bedHp, bedLp, bedGain);

      // Layer 2: Soft fine rain drizzle mist texture
      const mist = addLoopSource(this.pinkBuffer!, 2.1);
      const mistBp = ctx.createBiquadFilter();
      mistBp.type = 'bandpass';
      mistBp.frequency.value = isStorm ? 2600 : 2150;
      mistBp.Q.value = 0.55;
      const mistGain = ctx.createGain();
      mistGain.gain.value = isStorm ? 0.34 : 0.22;
      addLfo(0.19, 0.07, mistGain.gain);
      mist.connect(mistBp);
      mistBp.connect(mistGain);
      mistGain.connect(masterGain);
      allNodes.push(mistBp, mistGain);

      // Layer 3: Organic stereo raindrops on glass & leaves (this makes it sound like REAL rain!)
      const dropInterval = isStorm ? 36 : 62;
      const dropTimer = window.setInterval(() => {
        if (!this.ctx || this.session?.sound !== sound) return;
        const burst = isStorm ? (Math.random() < 0.65 ? 2 : 1) : Math.random() < 0.3 ? 2 : 1;
        for (let i = 0; i < burst; i += 1) {
          if (Math.random() < 0.35) {
            // Soft hollow window-pane / roof drop
            this.spawnDroplet(
              this.ctx,
              masterGain,
              420,
              1050,
              isStorm ? 0.22 : 0.16,
              0.048,
              2.6
            );
          } else {
            // Delicate crisp raindrop patter
            this.spawnDroplet(
              this.ctx,
              masterGain,
              1350,
              4300,
              isStorm ? 0.16 : 0.12,
              0.032,
              3.4
            );
          }
        }
      }, dropInterval);
      timers.push(dropTimer);

      // Layer 4 (Storm only): Occasional distant rolling thunder swells
      if (isStorm) {
        let thunderTimeout = 0;
        const scheduleThunder = (initialDelayMs?: number) => {
          const wait = initialDelayMs ?? 9000 + Math.random() * 11000;
          thunderTimeout = window.setTimeout(() => {
            if (!this.ctx || this.session?.sound !== 'storm') return;
            this.spawnThunderRumble(this.ctx, masterGain);
            scheduleThunder();
          }, wait);
          timers.push(thunderTimeout);
        };
        scheduleThunder(2600);
      }
    } else if (sound === 'ocean') {
      // Deep warm surf bed with overlapping wave cycles
      const surf = addLoopSource(this.brownBuffer!, 1.2);
      const surfLp = ctx.createBiquadFilter();
      surfLp.type = 'lowpass';
      surfLp.frequency.value = 520;
      surfLp.Q.value = 0.7;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.56;
      addLfo(0.095, 360, surfLp.frequency);
      addLfo(0.095, 0.28, surfGain.gain);
      addLfo(0.145, 0.12, surfGain.gain);
      surf.connect(surfLp);
      surfLp.connect(surfGain);
      surfGain.connect(masterGain);
      allNodes.push(surfLp, surfGain);

      // Soft cresting shoreline foam wash
      const foam = addLoopSource(this.pinkBuffer!, 1.6);
      const foamBp = ctx.createBiquadFilter();
      foamBp.type = 'bandpass';
      foamBp.frequency.value = 1150;
      foamBp.Q.value = 0.55;
      const foamGain = ctx.createGain();
      foamGain.gain.value = 0.16;
      addLfo(0.095, 0.13, foamGain.gain);
      foam.connect(foamBp);
      foamBp.connect(foamGain);
      foamGain.connect(masterGain);
      allNodes.push(foamBp, foamGain);
    } else if (sound === 'fireplace') {
      // Warm cozy hearth low rumble
      const hearth = addLoopSource(this.brownBuffer!, 0.7);
      const hearthLp = ctx.createBiquadFilter();
      hearthLp.type = 'lowpass';
      hearthLp.frequency.value = 215;
      const hearthGain = ctx.createGain();
      hearthGain.gain.value = 0.62;
      addLfo(0.28, 0.12, hearthGain.gain);
      hearth.connect(hearthLp);
      hearthLp.connect(hearthGain);
      hearthGain.connect(masterGain);
      allNodes.push(hearthLp, hearthGain);

      // Subtle rising draft air
      const draft = addLoopSource(this.pinkBuffer!, 1.4);
      const draftBp = ctx.createBiquadFilter();
      draftBp.type = 'bandpass';
      draftBp.frequency.value = 680;
      draftBp.Q.value = 1.1;
      const draftGain = ctx.createGain();
      draftGain.gain.value = 0.08;
      draft.connect(draftBp);
      draftBp.connect(draftGain);
      draftGain.connect(masterGain);
      allNodes.push(draftBp, draftGain);

      // Authentic ember crackles & occasional woody pops
      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || this.session?.sound !== 'fireplace') return;
        const r = Math.random();
        if (r < 0.68) {
          this.spawnDroplet(this.ctx, masterGain, 1900, 5200, 0.18, 0.014, 1.8);
        }
        if (r < 0.18) {
          // Deeper woody ember pop
          this.spawnDroplet(this.ctx, masterGain, 340, 740, 0.28, 0.036, 3.0);
        }
      }, 95);
      timers.push(crackleTimer);
    } else if (sound === 'vinyl') {
      // Soft turntable warmth
      const room = addLoopSource(this.pinkBuffer!, 1.5);
      const roomBp = ctx.createBiquadFilter();
      roomBp.type = 'bandpass';
      roomBp.frequency.value = 780;
      roomBp.Q.value = 0.65;
      const roomGain = ctx.createGain();
      roomGain.gain.value = 0.12;
      room.connect(roomBp);
      roomBp.connect(roomGain);
      roomGain.connect(masterGain);
      allNodes.push(roomBp, roomGain);

      // Gentle nostalgic record dust ticks & micro-crackles
      const dustTimer = window.setInterval(() => {
        if (!this.ctx || this.session?.sound !== 'vinyl') return;
        const r = Math.random();
        if (r < 0.45) {
          this.spawnDroplet(this.ctx, masterGain, 2100, 5800, 0.09, 0.009, 1.5);
        } else if (r < 0.56) {
          this.spawnDroplet(this.ctx, masterGain, 900, 2600, 0.14, 0.013, 2.2);
        }
      }, 115);
      timers.push(dustTimer);
    } else if (sound === 'wind') {
      // Two detuned stereo sweeping bandpass gusts for soothing rooftop/tree breeze
      const gustL = addLoopSource(this.pinkBuffer!, 0.4);
      const bpL = ctx.createBiquadFilter();
      bpL.type = 'bandpass';
      bpL.frequency.value = 390;
      bpL.Q.value = 3.1;
      const gainL = ctx.createGain();
      gainL.gain.value = 0.34;
      addLfo(0.08, 175, bpL.frequency);
      addLfo(0.11, 0.16, gainL.gain);
      const panL = this.makePan(ctx, -0.45);
      gustL.connect(bpL);
      bpL.connect(gainL);
      if (panL) {
        gainL.connect(panL);
        panL.connect(masterGain);
        allNodes.push(panL);
      } else {
        gainL.connect(masterGain);
      }
      allNodes.push(bpL, gainL);

      const gustR = addLoopSource(this.brownBuffer!, 1.8);
      const bpR = ctx.createBiquadFilter();
      bpR.type = 'bandpass';
      bpR.frequency.value = 680;
      bpR.Q.value = 2.6;
      const gainR = ctx.createGain();
      gainR.gain.value = 0.24;
      addLfo(0.065, 250, bpR.frequency);
      addLfo(0.09, 0.12, gainR.gain);
      const panR = this.makePan(ctx, 0.45);
      gustR.connect(bpR);
      bpR.connect(gainR);
      if (panR) {
        gainR.connect(panR);
        panR.connect(masterGain);
        allNodes.push(panR);
      } else {
        gainR.connect(masterGain);
      }
      allNodes.push(bpR, gainR);
    }

    this.session = { sound, masterGain, stopNodes, allNodes, timers };
  }

  setVolume(volume: number) {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.session) return;
    this.session.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, this.targetVolume * 0.95),
      this.ctx.currentTime,
      0.08
    );
  }

  stop() {
    const active = this.session;
    if (!active) return;
    this.session = null;

    for (const timer of active.timers) {
      window.clearInterval(timer);
      window.clearTimeout(timer);
    }

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    try {
      active.masterGain.gain.cancelScheduledValues(now);
      active.masterGain.gain.setValueAtTime(Math.max(0.0001, active.masterGain.gain.value), now);
      active.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    } catch {
      // Ignore fade errors
    }

    window.setTimeout(() => {
      for (const node of active.stopNodes) {
        try {
          node.stop();
        } catch {
          // Already stopped
        }
      }
      for (const node of active.allNodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    }, 380);
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.pinkBuffer = null;
      this.brownBuffer = null;
      this.burstBuffer = null;
    }
  }
}

// Keep backward-compatible alias
export { AmbienceEngine as RainEngine };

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
