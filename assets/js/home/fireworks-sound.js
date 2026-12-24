// Vuurwerkgeluid, ter plekke gemaakt met WebAudio (geen bestanden).
// Staat standaard uit; de knop in de groet zet het aan.

let audio = null;
let noise = null;
export let soundOn = false;

export function toggleSound() {
  soundOn = !soundOn;
  if (soundOn && !audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return (soundOn = false);
    audio = new Ctx();
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  if (soundOn) audio.resume();
  return soundOn;
}

function burst(type, frequency, volume, duration, delay = 0) {
  if (!soundOn || !audio) return;
  const t = audio.currentTime + delay;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(t, Math.random() * 0.5, duration);
}

export function boom() {
  burst('lowpass', 420, 0.5, 0.9);
  for (let i = 0; i < 14; i += 1) burst('highpass', 2500, 0.07, 0.04, 0.15 + Math.random() * 0.8); // geknetter
}

export const hiss = () => burst('highpass', 5200, 0.05, 0.09);
export const whistle = () => burst('bandpass', 1800, 0.12, 0.6);
