/* WebAudio synth for the print shop: no audio files, everything generated. */

const MUTE_KEY = 'overprint:muted';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export const isMuted = (): boolean => muted;

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    // storage may be unavailable inside the post frame
  }
  if (m) void ctx?.suspend();
  else unlockAudio();
}

/** Call from a user gesture before any sound plays. */
export function unlockAudio(): void {
  if (muted) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const len = Math.floor(ctx.sampleRate * 0.4);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

const ready = (): AudioContext | null => (muted || !ctx || ctx.state !== 'running' ? null : ctx);

function env(c: AudioContext, peak: number, attack: number, decay: number, at: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(c.destination);
  return g;
}

/** The press coming down: a woody thunk plus a soft paper slap. */
export function thunk(step = 0): void {
  const c = ready();
  if (!c || !noise) return;
  const t = c.currentTime + 0.005;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(150 + step * 6, t);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.14);
  o.connect(env(c, 0.55, 0.004, 0.18, t));
  o.start(t);
  o.stop(t + 0.25);
  const src = c.createBufferSource();
  src.buffer = noise;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900 + Math.random() * 300;
  bp.Q.value = 0.8;
  src.connect(bp).connect(env(c, 0.22, 0.002, 0.07, t));
  src.start(t);
  src.stop(t + 0.12);
}

/** A sheet sliding in. */
export function swish(): void {
  const c = ready();
  if (!c || !noise) return;
  const t = c.currentTime + 0.005;
  const src = c.createBufferSource();
  src.buffer = noise;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1800, t);
  hp.frequency.exponentialRampToValueAtTime(5000, t + 0.25);
  src.connect(hp).connect(env(c, 0.09, 0.08, 0.2, t));
  src.start(t);
  src.stop(t + 0.35);
}

export function tick(up = true): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(up ? 620 : 900, t);
  o.frequency.exponentialRampToValueAtTime(up ? 880 : 480, t + 0.05);
  o.connect(env(c, 0.08, 0.003, 0.06, t));
  o.start(t);
  o.stop(t + 0.09);
}

export function nope(): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const o = c.createOscillator();
  o.type = 'square';
  o.frequency.setValueAtTime(180, t);
  o.frequency.setValueAtTime(140, t + 0.08);
  o.connect(env(c, 0.06, 0.004, 0.16, t));
  o.start(t);
  o.stop(t + 0.22);
}

const CHORD = [523.25, 659.25, 783.99, 1046.5];

export function fanfare(): void {
  const c = ready();
  if (!c) return;
  CHORD.forEach((f, i) => {
    const t = c.currentTime + 0.02 + i * 0.09;
    for (const [m, g, d] of [
      [1, 0.16, 1.3],
      [2, 0.05, 0.7],
    ] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * m;
      o.connect(env(c, g, 0.01, d, t));
      o.start(t);
      o.stop(t + d + 0.05);
    }
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (!muted) void ctx.resume();
  });
}
