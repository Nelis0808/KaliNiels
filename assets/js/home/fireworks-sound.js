// =================================================================
// VUURWERKGELUID met WebAudio.
// Vlucht en knal komen uit één opname (assets/audio/fireworks): tot
// de klap is het de fluitende pijl, daarna de explosie met nagalm.
// Aansteker en lont (alleen bij zelf aansteken) worden berekend.
// Staat standaard uit; de knop bij de lont en in de groet zet het aan.
// =================================================================

const RECORDING = new URL('../../audio/fireworks/single-firework.mp3', import.meta.url);

let audio = null;
let master = null;
let bank = null;
let shot = null;    // { flight, blast } uit de opname
let burning = null; // de lopende aansteker/lont
export let soundOn = false;

const rnd = (min, max) => min + Math.random() * (max - min);

// Vult een buffer met fn(tijd) -> monstersterkte
function render(seconds, fn) {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = fn(i / rate, rate);
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
  for (let i = 0; i < data.length; i += 1) data[i] *= 0.9 / (peak || 1);
  return buffer;
}

// Naadloze lus: het begin vloeit over in wat na het einde komt
function loop(seconds, fn) {
  const fade = 0.25;
  const source = render(seconds + fade, fn);
  const rate = audio.sampleRate;
  const length = Math.floor(seconds * rate);
  const buffer = audio.createBuffer(1, length, rate);
  const from = source.getChannelData(0);
  const to = buffer.getChannelData(0);
  const cross = Math.floor(fade * rate);
  for (let i = 0; i < length; i += 1) {
    const k = i < cross ? i / cross : 1;
    to[i] = k < 1 ? from[i] * Math.sqrt(k) + from[length + i] * Math.sqrt(1 - k) : from[i];
  }
  return buffer;
}

// Gasvlam: zacht, warm geruis met een heel lichte flakkering
function flameSound() {
  let a = 0;
  let b = 0;
  let air = 0;
  let flutter = 0;
  return loop(4, (t, rate) => {
    const white = Math.random() * 2 - 1;
    a += (1 - Math.exp((-2 * Math.PI * 650) / rate)) * (white - a);
    b += (1 - Math.exp((-2 * Math.PI * 650) / rate)) * (a - b);
    air += 0.45 * (white - air);
    flutter += (1 - Math.exp((-2 * Math.PI * 7) / rate)) * (Math.random() * 2 - 1 - flutter);
    return (b * 2.4 + (white - air) * 0.11) * (1 + flutter * 2.5);
  });
}

// Lont: fijn sissen met veel kleine, ronde tikjes (geen harde stoten)
function fuseSound() {
  let low = 0;
  let slow = 0;
  let grain = 0;
  return loop(3, () => {
    const white = Math.random() * 2 - 1;
    low += 0.55 * (white - low);
    slow += 0.2 * (low - slow);
    if (Math.random() < 0.0009) grain = rnd(0.3, 1);
    grain *= 0.994;
    return (low - slow) * (0.35 + grain);
  });
}

// Vuursteentje van de aansteker ("tsjk") en de vlam die aanslaat ("woef")
function strikeSound() {
  let low = 0;
  let soft = 0;
  return render(0.7, (t) => {
    const white = Math.random() * 2 - 1;
    low += 0.35 * (white - low);
    soft += 0.05 * (white - soft);
    const wheel = t < 0.07 ? (white - low) * Math.sin((Math.PI * t) / 0.07) * (Math.sin(t * 1500) > 0 ? 1 : 0.35) : 0;
    const catching = t > 0.08 ? soft * 3 * Math.min(1, (t - 0.08) / 0.07) * Math.exp(-(t - 0.08) * 7) : 0;
    return wheel * 0.8 + catching;
  });
}

// Geknetter: korte droge plofjes, in onregelmatige groepjes
function crackle() {
  const rate = audio.sampleRate;
  const pops = new Float32Array(Math.ceil(2.4 * rate));
  for (let group = 0; group < 90; group += 1) {
    const at = 0.02 + Math.random() ** 1.4 * 1.9;
    const loud = rnd(0.15, 1) ** 1.6 * (1 - at / 2.3);
    for (let n = Math.floor(rnd(1, 6)); n > 0; n -= 1) {
      const start = Math.floor((at + rnd(0, 0.045)) * rate);
      const length = Math.floor(rnd(0.0015, 0.007) * rate);
      const tone = rnd(0.2, 0.75); // elk plofje klinkt net anders
      let low = 0;
      let slower = 0;
      for (let i = 0; i < length && start + i < pops.length; i += 1) {
        low += tone * (Math.random() * 2 - 1 - low);
        slower += 0.12 * (low - slower);
        pops[start + i] += (low - slower) * loud * Math.exp((-4.5 * i) / length);
      }
    }
  }
  return render(2.4, (t) => pops[Math.floor(t * rate)] || 0);
}

// Mortier: de doffe "thoemp" waarmee de pijl vertrekt
function mortar() {
  let low = 0;
  let phase = 0;
  return render(0.5, (t, rate) => {
    low += 0.06 * (Math.random() * 2 - 1 - low);
    phase += (2 * Math.PI * (55 + 90 * Math.exp(-t * 25))) / rate;
    return (Math.sin(phase) * Math.exp(-t * 14) + low * Math.exp(-t * 18) * 1.6) * Math.min(1, t / 0.004);
  });
}

// Galm zoals buiten: uitstervende ruis met een paar late echo's
function outdoors() {
  let low = 0;
  return render(2.8, (t) => {
    low += 0.18 * (Math.random() * 2 - 1 - low);
    const echo = [0.31, 0.57, 0.94].some((e) => t > e && t < e + 0.02) ? 2.5 : 1;
    return low * Math.exp(-t * 2.1) * echo;
  });
}

// Kopie van een stuk van de opname, met korte in- en uitloop
function slice(buffer, from, to, fadeIn, fadeOut) {
  const rate = buffer.sampleRate;
  const data = buffer.getChannelData(0).slice(Math.floor(from * rate), Math.floor(to * rate));
  const inN = Math.floor(fadeIn * rate);
  const outN = Math.floor(fadeOut * rate);
  for (let i = 0; i < inN; i += 1) data[i] *= i / inN;
  for (let i = 0; i < outN; i += 1) data[data.length - 1 - i] *= i / outN;
  const out = audio.createBuffer(1, data.length, rate);
  out.getChannelData(0).set(data);
  return out;
}

async function loadRecording() {
  try {
    const response = await fetch(RECORDING);
    if (!response.ok) throw new Error(response.status);
    const buffer = await audio.decodeAudioData(await response.arrayBuffer());
    // De klap zoeken: daar gaat de vlucht over in de explosie
    const bang = buffer.getChannelData(0).findIndex((v) => Math.abs(v) > 0.45) / buffer.sampleRate;
    if (bang <= 0) throw new Error('geen knal gevonden');
    shot = {
      flight: slice(buffer, 0, bang - 0.01, 0.06, 0.06),
      blast: slice(buffer, bang - 0.012, buffer.duration, 0.008, 0.3),
    };
  } catch (error) {
    console.warn('Vuurwerkgeluid niet geladen', error);
  }
}

function setup() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  audio = new Ctx();
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 8;
  limiter.connect(audio.destination);
  master = audio.createGain();
  master.connect(limiter);
  bank = { flame: flameSound(), fuse: fuseSound(), strike: strikeSound() };
  loadRecording();
  return true;
}

export function toggleSound() {
  if (!audio && !setup()) return false;
  soundOn = !soundOn;
  master.gain.setTargetAtTime(soundOn ? 1 : 0, audio.currentTime, 0.02);
  if (soundOn) audio.resume();
  else stopBurn();
  return soundOn;
}

function panned(node, pan) {
  if (!audio.createStereoPanner) return node;
  const panner = audio.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  return node.connect(panner);
}

// Speelt een buffer; pan -1 (links) .. 1 (rechts). Geeft de bron terug
function play(buffer, { volume = 1, rate = 1, pan = 0, lowpass } = {}) {
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = audio.createGain();
  gain.gain.value = volume;
  let node = source;
  if (lowpass) {
    const f = audio.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    node = node.connect(f);
  }
  panned(node.connect(gain), pan).connect(master);
  source.start();
  return { source, gain };
}

// Aansteker aan en lont in brand: één vloeiend geluid tot stopBurn()
export function startBurn(pan = 0, seconds = 6) {
  stopBurn();
  if (!soundOn) return;
  const t = audio.currentTime;
  play(bank.strike, { volume: 0.4, pan });
  const out = audio.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.setTargetAtTime(1, t + 0.1, 0.18);
  panned(out, pan).connect(master);
  const sources = [[bank.flame, 0.22], [bank.fuse, 0.11]].map(([buffer, volume]) => {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(out);
    source.start(t);
    source.stop(t + seconds * 3); // vangnet als het beeld stilstaat
    return source;
  });
  burning = { out, sources };
}

// Dooft rustig uit, zodat de vlucht er vloeiend overheen begint
export function stopBurn() {
  if (!burning) return;
  const t = audio.currentTime;
  burning.out.gain.cancelScheduledValues(t);
  burning.out.gain.setTargetAtTime(0.0001, t + 0.15, 0.2);
  burning.sources.forEach((source) => source.stop(t + 1.3));
  burning = null;
}

// De vlucht. Geeft een functie terug die hem stopt op het moment van de knal
export function whistle(pan = 0, duration = 0.9) {
  if (!soundOn || !shot) return () => {};
  // iets sneller of trager, zodat de fluittoon de hele vlucht duurt
  const rate = Math.max(0.9, Math.min(1.2, shot.flight.duration / duration));
  const { source, gain } = play(shot.flight, { volume: 1.8, rate, pan });
  return () => {
    const t = audio.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.015);
    source.stop(t + 0.1);
  };
}

export function boom(pan = 0, power = 0.6) {
  if (!soundOn || !shot) return;
  // Verder weg = zachter en doffer, maar altijd gelijk met het beeld
  const distance = Math.random();
  play(shot.blast, { volume: power * (1 - distance * 0.3), rate: rnd(0.92, 1.1), pan, lowpass: 12000 - distance * 7000 });
}
