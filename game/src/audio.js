// Tiny WebAudio synth for Harbor Cup: no audio files, everything is generated.
// The context is created lazily on the first user gesture so browsers stay happy.
let ctx = null;
let master = null;
export let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  kick(power = 0.5) { tone(120 + power * 60, 0.12, 'sine', 0.35, 45); noiseBurst(0.05, 0.12, 900); },
  pass() { tone(180, 0.09, 'sine', 0.22, 70); },
  tackle() { noiseBurst(0.14, 0.3, 500); tone(90, 0.14, 'triangle', 0.25, 50); },
  bounce() { tone(240, 0.07, 'sine', 0.15, 120); },
  post() { tone(880, 0.35, 'triangle', 0.2, 840); tone(1320, 0.25, 'sine', 0.1, 1280); },
  save() { noiseBurst(0.18, 0.35, 700); tone(160, 0.16, 'sine', 0.25, 80); },
  whistle(long = false) {
    const n = long ? 3 : 1;
    for (let i = 0; i < n; i++) tone(2350, long ? 0.32 : 0.18, 'square', 0.07, 2280, i * 0.36);
  },
  goal() {
    noiseBurst(1.4, 0.5, 1200);
    noiseBurst(1.1, 0.35, 700, 0.08);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, null, i * 0.11));
  },
  concede() {
    noiseBurst(0.8, 0.3, 600);
    [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.18, null, i * 0.14));
  },
  ui() { tone(660, 0.08, 'triangle', 0.15); },
};
