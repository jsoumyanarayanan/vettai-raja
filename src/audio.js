// All sound is synthesised with WebAudio: no asset files to load.
let ctx = null, master, sfxBus, musicBus, noiseBuf;
let engine = null, rain = null, drumTimer = null, intensity = 0;
export let muted = false;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.35; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startDrums();
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.8; }

function noise(dur, filterType, freq, q = 1, gain = 0.5, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(sfxBus); src.start(t); src.stop(t + dur + 0.05);
  return f;
}
function tone(freq, dur, type = 'sine', gain = 0.3, when = 0, slideTo) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  dart() { noise(0.18, 'bandpass', 1800, 2, 0.6); tone(900, 0.08, 'square', 0.05); },
  hit() { tone(220, 0.12, 'triangle', 0.3); noise(0.1, 'lowpass', 600, 1, 0.3); },
  miss() { noise(0.25, 'highpass', 3000, 1, 0.15); },
  reload() { tone(500, 0.05, 'square', 0.08); tone(700, 0.05, 'square', 0.08, 0.12); },
  horn() { tone(392, 0.35, 'sawtooth', 0.12); tone(466, 0.35, 'sawtooth', 0.1); },
  // Comic voice blips for speech bubbles (pitch 1 = adult, lower = Kumar).
  voice(pitch = 1, n = 5) { for (let i = 0; i < n; i++) tone(180 * pitch * (0.85 + Math.random() * 0.35), 0.06, 'square', 0.035, i * 0.075); },
  whoosh() { tone(420, 0.12, 'sawtooth', 0.03); tone(260, 0.14, 'sawtooth', 0.025, 0.06); },
  ping() { tone(1320, 0.12, 'sine', 0.2); tone(1760, 0.18, 'sine', 0.15, 0.1); },
  bell() { [1, 2.76, 5.4].forEach((m, i) => tone(520 * m, 1.6 - i * 0.4, 'sine', 0.12 / (i + 1))); },
  scream() { tone(900 + Math.random() * 300, 0.5, 'sawtooth', 0.05, 0, 1400); },
  crash() { noise(0.5, 'lowpass', 400, 1, 0.9); noise(0.3, 'highpass', 2500, 1, 0.3, 0.05); },
  drone() { tone(180, 0.6, 'sawtooth', 0.05, 0, 260); noise(0.6, 'bandpass', 1200, 4, 0.08); },
  success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, i * 0.12)); },
  fail() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, i * 0.18)); },
  news() { [784, 988, 1175, 988, 1568].forEach((f, i) => tone(f, 0.16, 'square', 0.07, i * 0.11)); },
  roar(dist = 0) {
    if (!ctx) return;
    const v = Math.max(0.05, 1 - dist / 260);
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(140, t + 0.3); o.frequency.exponentialRampToValueAtTime(55, t + 1.4);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7 * v, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(f).connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.6);
    noise(1.3, 'bandpass', 380, 3, 0.5 * v);
  },
  growl(dist = 0) { const v = Math.max(0.03, 1 - dist / 120); noise(0.7, 'lowpass', 180, 8, 0.6 * v); tone(60, 0.7, 'sawtooth', 0.08 * v, 0, 45); },
};

// Continuous engine hum for the vehicle the player drives.
export function setEngine(on, rpm = 0, kind = 'auto') {
  if (!ctx) return;
  if (on && !engine) {
    const o = ctx.createOscillator(); o.type = kind === 'bike' ? 'square' : 'sawtooth';
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = ctx.createGain(); g.gain.value = 0.06;
    o.connect(f).connect(g).connect(sfxBus); o.start();
    engine = { o, g, base: { auto: 38, bike: 55, jeep: 32, bus: 26, car: 40 }[kind] || 40 };
  }
  if (!on && engine) { engine.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); engine.o.stop(ctx.currentTime + 0.3); engine = null; return; }
  if (engine) engine.o.frequency.setTargetAtTime(engine.base + rpm * 70, ctx.currentTime, 0.08);
}

export function setRain(level) {
  if (!ctx) return;
  if (!rain) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(master); src.start(); rain = g;
  }
  rain.gain.setTargetAtTime(level * 0.25, ctx.currentTime, 0.5);
}

// Chase music: a thavil-style drum loop whose density follows intensity 0..1.
export function setIntensity(v) { intensity = v; }
function startDrums() {
  let step = 0;
  const kick = (w) => { tone(110, 0.18, 'sine', 0.5, w, 45); };
  const slap = (w) => { noise(0.08, 'bandpass', 2200, 3, 0.25, w); };
  const tick = (w) => { noise(0.03, 'highpass', 6000, 1, 0.08, w); };
  drumTimer = setInterval(() => {
    if (!ctx || muted || intensity < 0.05) { step++; return; }
    const s = step % 16;
    const out = sfxBus; sfxBus = musicBus;
    if (s % 8 === 0 || (intensity > 0.6 && s % 8 === 3)) kick(0);
    if (s % 8 === 4 || (intensity > 0.4 && s === 14)) slap(0);
    if (intensity > 0.3 && s % 2 === 1) tick(0);
    if (intensity > 0.75 && s % 4 === 2) tone([196, 233, 262, 294][(step >> 4) % 4], 0.12, 'square', 0.05);
    sfxBus = out; step++;
  }, 125);
}

export function suspendAudio() { ctx?.suspend(); }
export function resumeAudio() { ctx?.resume(); }
