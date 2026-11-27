// audio.js — procedural WebAudio synth: engine hum that follows the throttle,
// wind rush that follows speed, a chime when a ring is threaded and a soft
// thud on touchdown. No audio files, no network.
let ctx = null;
let engineOsc = null, engineGain = null, windSrc = null, windGain = null, windFilter = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = new AudioCtx();
  // Engine: two detuned saws through a low-pass, gain follows throttle.
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 62;
  const engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'sawtooth'; engineOsc2.frequency.value = 93;
  const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 320;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter);
  engineFilter.connect(engineGain); engineGain.connect(ctx.destination);
  engineOsc.start(); engineOsc2.start();
  // Wind: looped noise buffer through a band-pass, gain follows speed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  windSrc = ctx.createBufferSource(); windSrc.buffer = buffer; windSrc.loop = true;
  windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
  windSrc.start();
  return ctx;
}

export function startAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

export function updateAudio(throttle, speed) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineGain.gain.setTargetAtTime(0.03 + throttle * 0.09, t, 0.1);
  engineOsc.frequency.setTargetAtTime(55 + throttle * 55, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.12, speed * 0.0011), t, 0.15);
  windFilter.frequency.setTargetAtTime(400 + speed * 6, t, 0.15);
}

export function playChime() {
  const c = ensureContext(); if (!c || muted) return;
  const notes = [880, 1174.7, 1568];
  notes.forEach((freq, i) => {
    const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, c.currentTime + i * 0.09);
    gain.gain.linearRampToValueAtTime(0.16, c.currentTime + i * 0.09 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.09 + 0.7);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(c.currentTime + i * 0.09); osc.stop(c.currentTime + i * 0.09 + 0.8);
  });
}

export function playThud() {
  const c = ensureContext(); if (!c || muted) return;
  const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = 70;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.25, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.4);
  osc.connect(gain); gain.connect(c.destination);
  osc.start(); osc.stop(c.currentTime + 0.45);
}

export function toggleMute() {
  muted = !muted;
  if (ctx) { engineGain.gain.value = 0; windGain.gain.value = 0; }
  return muted;
}
