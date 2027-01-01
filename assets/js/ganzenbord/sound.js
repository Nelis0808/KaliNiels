// Kleine zelfgemaakte geluidjes (WebAudio, geen bestanden). Standaard uit.
let ctx = null;
let on = false;
export const setSound = (v) => { on = v; };

function tone(freq, to, dur, type = 'square', vol = 0.08, delay = 0) {
  if (!on) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch { /* geen audio */ }
}

let noise = null;
/** Eén tik van een houten dobbelsteen: een korte ruisstoot door een filter plus een doffe klop. */
function clack(vol = 0.2, delay = 0) {
  if (!on) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (!noise) {
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.006));
    }
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 1600;
    filter.Q.value = 1.4;
    gain.gain.value = vol * 3;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(ctx.currentTime + delay);
    tone(190 + Math.random() * 40, 90, 0.05, 'sine', vol * 0.6, delay);
  } catch { /* geen audio */ }
}

/** Rammelen in de hand, daarna tikken op de momenten dat de steen de grond raakt. */
function dice(duration = 1500) {
  [0, 0.05, 0.11].forEach((t) => clack(0.07, t));
  [[0.28, 0.3], [0.58, 0.2], [0.7, 0.1], [0.82, 0.13], [0.88, 0.06], [0.92, 0.07]].forEach(([at, vol]) => clack(vol, (duration / 1000) * at));
}

export const sfx = {
  gak: () => { tone(520, 330, 0.16, 'sawtooth'); tone(470, 300, 0.18, 'sawtooth', 0.07, 0.17); },
  step: () => tone(300, 180, 0.07, 'triangle'),
  dice,
  clack,
  boom: () => tone(150, 30, 0.6, 'sawtooth', 0.25),
  boing: () => tone(180, 700, 0.35, 'sine', 0.15),
  slide: () => tone(800, 150, 0.6, 'sine', 0.1),
  splash: () => tone(600, 60, 0.35, 'triangle', 0.18),
  cheer: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.1, i * 0.12)),
};
