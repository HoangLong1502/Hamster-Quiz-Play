let context: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let muted = false;
let volume = 0.75;
let lastAudible = 0.75;

const VOLUME_KEY = 'quizplay-volume';

export function loadMute() {
  if (typeof window === 'undefined') return false;
  const stored = localStorage.getItem(VOLUME_KEY);
  const parsed = stored == null ? Number.NaN : Number(stored);
  if (Number.isFinite(parsed)) volume = clamp(parsed, 0, 1);
  else if (localStorage.getItem('quizplay-muted') === '1') volume = 0;
  if (volume > 0) lastAudible = volume;
  muted = volume === 0;
  return muted;
}

export function isMuted() {
  return muted;
}

export function getVolume() {
  return volume;
}

export function setVolume(value: number) {
  volume = clamp(value, 0, 1);
  if (volume > 0) lastAudible = volume;
  muted = volume === 0;
  persist();
  applyGain();
}

export function setMuted(value: boolean) {
  if (value) {
    if (volume > 0) lastAudible = volume;
    volume = 0;
  } else if (volume === 0) {
    volume = lastAudible || 0.75;
  }
  muted = volume === 0;
  persist();
  applyGain();
}

function persist() {
  localStorage.setItem(VOLUME_KEY, String(volume));
  localStorage.setItem('quizplay-muted', muted ? '1' : '0');
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function applyGain() {
  if (!master || !context) return;
  const now = context.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(muted ? 0 : volume, now, 0.03);
}

function audio() {
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(context.destination);
    musicBus = context.createGain();
    musicBus.gain.value = 1;
    musicBus.connect(master);
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

function tone(freq: number, duration: number, type: OscillatorType, gainValue: number, delay = 0) {
  if (muted) return;
  const current = audio();
  const oscillator = current.createOscillator();
  const gain = current.createGain();
  oscillator.type = type;
  oscillator.frequency.value = freq;
  oscillator.connect(gain);
  gain.connect(master!);
  const start = current.currentTime + delay;
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export function playCorrect() {
  tone(523, 0.12, 'triangle', 0.08);
  tone(784, 0.18, 'triangle', 0.08, 0.09);
}

export function playWrong() {
  tone(164, 0.22, 'sawtooth', 0.035);
}

export function playWhack() {
  tone(210, 0.06, 'square', 0.07);
  tone(90, 0.1, 'triangle', 0.08, 0.03);
}

export function playDouble() {
  [523, 659, 784, 1046].forEach((freq, index) => tone(freq, 0.18, 'square', 0.045, index * 0.07));
}

export function playTick() {
  tone(880, 0.05, 'square', 0.03);
}

export function playStart() {
  tone(440, 0.1, 'triangle', 0.06);
  tone(660, 0.18, 'triangle', 0.06, 0.1);
}

// Original goofy parade loop: kazoo, oom-pah, and a sad-trombone stumble.
// Eighth notes, 32 steps. 0 is a rest.
const MELODY = [
  76, 0, 79, 76, 84, 0, 79, 76,
  77, 0, 81, 77, 82, 0, 77, 70,
  76, 79, 83, 86, 85, 0, 83, 79,
  72, 0, 67, 65, 0, 0, 0, 0,
];
const STEP = 60 / 126 / 2;
let musicTimer: number | null = null;
let nextNote = 0;
let stepIndex = 0;
let musicOn = false;
let noise: AudioBuffer | null = null;

function midi(note: number) {
  return 440 * 2 ** ((note - 69) / 12);
}

function kazoo(freq: number, when: number, duration: number, level: number) {
  if (!context || !musicBus) return;
  for (const detune of [-24, 18]) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, when);
    osc.detune.setValueAtTime(detune, when);
    osc.connect(gain);
    gain.connect(musicBus);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }
}

function bass(freq: number, when: number, duration: number) {
  if (!context || !musicBus) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  osc.connect(gain);
  gain.connect(musicBus);
  gain.gain.setValueAtTime(0.16, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.start(when);
  osc.stop(when + duration + 0.02);
}

function snare(when: number) {
  if (!context || !musicBus) return;
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 0.1, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = 1400;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(musicBus);
  gain.gain.setValueAtTime(0.12, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
  source.start(when);
  source.stop(when + 0.1);
}

function slide(from: number, to: number, when: number) {
  if (!context || !musicBus) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(from, when);
  osc.frequency.exponentialRampToValueAtTime(to, when + STEP * 3.5);
  osc.connect(gain);
  gain.connect(musicBus);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.07, when + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + STEP * 3.6);
  osc.start(when);
  osc.stop(when + STEP * 3.8);
}

function scheduleStep(index: number, when: number) {
  if (index % 8 === 0) bass(midi(index % 16 === 0 ? 36 : 43), when, STEP * 1.6);
  if (index % 8 === 4) {
    bass(midi(43), when, STEP * 0.7);
    snare(when);
  }
  if (index === 14) kazoo(midi(88), when, 0.14, 0.05);
  if (index === 28) {
    slide(midi(74), midi(49), when);
    return;
  }
  if (index > 28) return;
  const note = MELODY[index];
  if (!note) return;
  kazoo(midi(note), when, STEP * 0.85, 0.035);
}

function pumpMusic() {
  if (!musicOn || !context) return;
  if (nextNote < context.currentTime) nextNote = context.currentTime + 0.05;
  const horizon = context.currentTime + 0.28;
  while (nextNote < horizon) {
    scheduleStep(stepIndex, nextNote);
    stepIndex = (stepIndex + 1) % MELODY.length;
    nextNote += STEP;
  }
  musicTimer = window.setTimeout(pumpMusic, 60);
}

export function startMusic() {
  const current = audio();
  if (musicOn) {
    if (current.state === 'suspended') void current.resume();
    return;
  }
  musicOn = true;
  nextNote = current.currentTime + 0.06;
  stepIndex = 0;
  pumpMusic();
}

export function stopMusic() {
  musicOn = false;
  if (musicTimer != null) window.clearTimeout(musicTimer);
  musicTimer = null;
}
