// =================================================================
// VUURWERKGELUID, ter plekke berekend met WebAudio (geen bestanden).
// Zoals siervuurwerk op enige afstand: een doffe mortierplof, een
// ronde "boemf" die openbloeit, onregelmatig geknetter en echo's.
// Staat standaard uit; de knop in de groet zet het aan.
// =================================================================

let audio = null;
let dry = null;
let wet = null;
let bank = null;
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

// Ruis die steeds doffer wordt, zoals een knal die door de lucht rolt
function burstSound() {
  let a = 0;
  let b = 0;
  let brown = 0;
  let phase = 0;
  return render(2.4, (t, rate) => {
    const white = Math.random() * 2 - 1;
    const k = 1 - Math.exp((-2 * Math.PI * (160 + 1500 * Math.exp(-t * 11))) / rate);
    a += k * (white - a);
    b += k * (a - b);
    brown = (brown + 0.02 * white) / 1.02;
    phase += (2 * Math.PI * (42 + 48 * Math.exp(-t * 7))) / rate;
    const body = b * Math.exp(-t * 4.5) * 3;
    const sub = Math.sin(phase) * Math.exp(-t * 4) * 0.8;
    const tail = brown * Math.exp(-t * 1.7) * 2.4;
    return (body + sub + tail) * Math.min(1, t / 0.008); // afgeronde aanzet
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

function setup() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  audio = new Ctx();
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 8;
  limiter.connect(audio.destination);
  dry = audio.createGain();
  dry.connect(limiter);
  wet = audio.createConvolver();
  wet.buffer = outdoors();
  const reverbLevel = audio.createGain();
  reverbLevel.gain.value = 0.6;
  wet.connect(reverbLevel).connect(limiter);
  let smooth = 0;
  bank = {
    bursts: [burstSound(), burstSound(), burstSound()],
    crackles: [crackle(), crackle(), crackle()],
    mortar: mortar(),
    air: render(1.2, () => (smooth += 0.5 * (Math.random() * 2 - 1 - smooth))),
  };
  return true;
}

export function toggleSound() {
  if (!audio && !setup()) return false;
  soundOn = !soundOn;
  if (soundOn) audio.resume();
  return soundOn;
}

// Speelt een buffer; pan -1 (links) .. 1 (rechts)
function play(buffer, { volume = 1, rate = 1, delay = 0, pan = 0, filter, reverb = true, offset = 0, duration } = {}) {
  const t = audio.currentTime + delay;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = audio.createGain();
  gain.gain.value = volume;
  let node = source;
  if (filter) {
    const f = audio.createBiquadFilter();
    f.type = filter[0];
    f.frequency.setValueAtTime(filter[1], t);
    if (filter[2]) f.frequency.exponentialRampToValueAtTime(filter[2], t + (duration || buffer.duration));
    f.Q.value = filter[3] || 0.8;
    node = node.connect(f);
  }
  node = node.connect(gain);
  if (audio.createStereoPanner) {
    const panner = audio.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node = node.connect(panner);
  }
  node.connect(dry);
  if (reverb) node.connect(wet);
  source.start(t, offset, duration);
}

const any = (list) => list[Math.floor(Math.random() * list.length)];

export function boom(pan = 0, power = 0.6) {
  if (!soundOn) return;
  // Verder weg = later, zachter en doffer
  const distance = Math.random();
  const delay = 0.05 + distance * 0.25;
  const level = power * (1 - distance * 0.4);
  play(any(bank.bursts), { volume: level * 0.6, rate: rnd(0.85, 1.2), delay, pan, filter: ['lowpass', 3000 - distance * 1800] });
  play(any(bank.crackles), { volume: level * 0.42, rate: rnd(0.85, 1.15), delay: delay + rnd(0.18, 0.4), pan: pan + rnd(-0.2, 0.2), filter: ['lowpass', 7500 - distance * 3500] });
  // echo tegen huizen aan de andere kant
  play(any(bank.bursts), { volume: level * 0.13, rate: 0.8, delay: delay + rnd(0.35, 0.6), pan: -pan, filter: ['lowpass', 500] });
}

export function whistle(pan = 0) {
  if (!soundOn) return;
  play(bank.mortar, { volume: 0.34, rate: rnd(0.85, 1.15), pan });
  play(bank.air, { volume: 0.055, delay: 0.08, pan, filter: ['bandpass', 800, 2300, 7], duration: 0.9 });
}

export function hiss() {
  if (!soundOn) return;
  play(bank.air, { volume: rnd(0.04, 0.12), offset: rnd(0, 1), duration: rnd(0.03, 0.09), filter: ['highpass', 4200], reverb: false });
}
