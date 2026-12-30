const MUTE_STORAGE_KEY = 'from_gege_sound_muted';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let mutedState = readInitialMuted();
const muteListeners = new Set<(muted: boolean) => void>();

function readInitialMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isSoundMuted(): boolean {
  return mutedState;
}

export function setSoundMuted(next: boolean): void {
  mutedState = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }
  muteListeners.forEach((cb) => cb(next));
}

export function subscribeSoundMute(cb: (muted: boolean) => void): () => void {
  muteListeners.add(cb);
  return () => {
    muteListeners.delete(cb);
  };
}

function getContext(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  options: {
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    gainPeak: number;
    delay?: number;
    duration: number;
  }
) {
  const now = ctx.currentTime + (options.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(options.freqStart, now);
  if (options.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, options.freqEnd),
      now + options.duration
    );
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(options.gainPeak, now + Math.min(0.02, options.duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + options.duration + 0.02);
}

/** Soft tactile paper tap for cards, buttons, and toggles */
export function playTapSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: 'triangle',
      freqStart: 520,
      freqEnd: 290,
      gainPeak: 0.045,
      duration: 0.055,
    });
  } catch {
    // ignore audio errors
  }
}

/** Gentle water droplet plop for aquarium clicks & feeding */
export function playWaterDropSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: 'sine',
      freqStart: 420,
      freqEnd: 880,
      gainPeak: 0.055,
      duration: 0.11,
    });
  } catch {
    // ignore
  }
}

/** Playful tiny bubbles popping in aquarium */
export function playBubbleSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const pitches = [460, 620, 790, 960];
    pitches.forEach((p, idx) => {
      playTone(ctx, {
        type: 'sine',
        freqStart: p,
        freqEnd: p * 1.45,
        gainPeak: 0.032,
        delay: idx * 0.055,
        duration: 0.085,
      });
    });
  } catch {
    // ignore
  }
}

/** Warm 2-note chime when unlocking passcode */
export function playSuccessChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: 'triangle',
      freqStart: 523.25, // C5
      gainPeak: 0.055,
      delay: 0,
      duration: 0.24,
    });
    playTone(ctx, {
      type: 'sine',
      freqStart: 783.99, // G5
      gainPeak: 0.055,
      delay: 0.09,
      duration: 0.34,
    });
  } catch {
    // ignore
  }
}

/** Soft low muted thud on wrong passcode */
export function playErrorThud(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: 'triangle',
      freqStart: 195,
      freqEnd: 120,
      gainPeak: 0.06,
      delay: 0,
      duration: 0.14,
    });
    playTone(ctx, {
      type: 'triangle',
      freqStart: 160,
      freqEnd: 105,
      gainPeak: 0.05,
      delay: 0.1,
      duration: 0.16,
    });
  } catch {
    // ignore
  }
}

/** Delicate ascending botanical harp sequence when bouquet blooms */
export function playBloomSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    // Warm Fmaj9 arpeggio
    const notes = [349.23, 440, 523.25, 659.25, 783.99, 880];
    notes.forEach((freq, idx) => {
      playTone(ctx, {
        type: idx % 2 === 0 ? 'sine' : 'triangle',
        freqStart: freq,
        gainPeak: 0.036,
        delay: idx * 0.11,
        duration: 0.55,
      });
    });
  } catch {
    // ignore
  }
}

/** Crisp paper-rustle + chime when opening the wax-sealed envelope */
export function playEnvelopeSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.18);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.26);

    playTone(ctx, {
      type: 'sine',
      freqStart: 587.33, // D5
      gainPeak: 0.045,
      delay: 0.1,
      duration: 0.28,
    });
    playTone(ctx, {
      type: 'sine',
      freqStart: 880, // A5
      gainPeak: 0.045,
      delay: 0.18,
      duration: 0.36,
    });
  } catch {
    // ignore
  }
}

/** Retro photobooth camera shutter double-click */
export function playShutterSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const click = (offset: number, centerFreq: number) => {
      const now = ctx.currentTime + offset;
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(centerFreq, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.055);
    };

    click(0, 1800);
    click(0.06, 2600);
  } catch {
    // ignore
  }
}

/** Warm celebratory chord when final letter is submitted */
export function playCelebrateChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const notes = [392.0, 493.88, 587.33, 739.99, 783.99];
    notes.forEach((freq, idx) => {
      playTone(ctx, {
        type: 'sine',
        freqStart: freq,
        gainPeak: 0.045,
        delay: idx * 0.08,
        duration: 0.6,
      });
    });
  } catch {
    // ignore
  }
}

/** Crisp combat hit / skill impact sound */
export function playHitSound(heavy = false): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: heavy ? 'sawtooth' : 'triangle',
      freqStart: heavy ? 280 : 420,
      freqEnd: heavy ? 85 : 140,
      gainPeak: heavy ? 0.055 : 0.038,
      duration: heavy ? 0.14 : 0.08,
    });
  } catch {
    // ignore
  }
}

/** Soft whisk / mixer tick for baking steps */
export function playWhiskTickSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    playTone(ctx, {
      type: 'sine',
      freqStart: 640 + Math.random() * 140,
      freqEnd: 460,
      gainPeak: 0.025,
      duration: 0.045,
    });
  } catch {
    // ignore
  }
}

/** Crisp arcade power-up / level up chime */
export function playLevelUpSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone(ctx, {
        type: 'triangle',
        freqStart: freq,
        gainPeak: 0.04,
        delay: idx * 0.065,
        duration: 0.2,
      });
    });
  } catch {
    // ignore
  }
}

/** Claw machine mechanical grab blip */
export function playClawGrabSound(caught: boolean): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    if (caught) {
      playTone(ctx, {
        type: 'triangle',
        freqStart: 440,
        freqEnd: 660,
        gainPeak: 0.048,
        duration: 0.16,
      });
    } else {
      playTone(ctx, {
        type: 'sine',
        freqStart: 310,
        freqEnd: 210,
        gainPeak: 0.038,
        duration: 0.14,
      });
    }
  } catch {
    // ignore
  }
}

/** Heroic arcade victory / cake done fanfare */
export function playVictoryFanfare(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone(ctx, {
        type: 'triangle',
        freqStart: freq,
        gainPeak: 0.045,
        delay: idx * 0.095,
        duration: idx === notes.length - 1 ? 0.55 : 0.22,
      });
    });
  } catch {
    // ignore
  }
}
