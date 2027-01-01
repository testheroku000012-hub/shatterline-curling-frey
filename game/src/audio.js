// Synthesised rink sounds: stone clack, fracture snap, sweep hiss, chime.
let context = null;
let muted = false;

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureContext() {
  if (!context) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (Factory) context = new Factory();
  }
  if (context && context.state === "suspended") context.resume();
  return context;
}

function tone(freq, seconds, gain, type) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

function noise(seconds, gain, filterFreq) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}

export const sounds = {
  release() { noise(0.35, 0.05, 700); },
  clack(strength) { tone(190 + strength * 0.4, 0.09, 0.12, "triangle"); noise(0.06, 0.08, 2400); },
  fracture() { noise(0.4, 0.22, 3400); tone(92, 0.35, 0.14, "sawtooth"); },
  sweepTick() { noise(0.12, 0.035, 1500); },
  score() { tone(523, 0.22, 0.1); setTimeout(() => tone(784, 0.3, 0.1), 140); },
  crackRide() { noise(0.25, 0.09, 2600); },
};
