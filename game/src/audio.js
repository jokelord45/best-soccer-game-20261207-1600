// Tiny WebAudio synth: whistle, kicks, post ping and a crowd swell. No audio files.
"use strict";
const Sound = {
  ctx: null, muted: false,
  ensure() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },
  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  },
  noise(dur, gain, freq) {
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 900;
    const g = this.ctx.createGain(); g.gain.value = gain || 0.12;
    src.connect(f).connect(g).connect(this.ctx.destination); src.start();
  },
  kick(power) { this.tone(120, 0.12, "sine", 0.10 + power * 0.10, 45); this.noise(0.05, 0.05, 500); },
  whistle(times) { for (let i = 0; i < (times || 1); i++) setTimeout(() => this.tone(2350, 0.28, "square", 0.035), i * 340); },
  post() { this.tone(1560, 0.5, "triangle", 0.10, 1180); },
  cheer() { this.noise(1.6, 0.22, 1100); this.noise(1.1, 0.14, 1700); },
  tackle() { this.noise(0.09, 0.10, 300); },
};
