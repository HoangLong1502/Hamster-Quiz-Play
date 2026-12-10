let context: AudioContext | null = null;
let muted = false;

export function loadMute() {
  if (typeof window === 'undefined') return false;
  muted = localStorage.getItem('quizplay-muted') === '1';
  return muted;
}

export function isMuted() {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem('quizplay-muted', value ? '1' : '0');
}

function audio() {
  if (!context) context = new AudioContext();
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
  gain.connect(current.destination);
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
