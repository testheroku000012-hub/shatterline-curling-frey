// Synthesised rink sounds: stone clack, fracture snap, sweep hiss,
// heal chime, crowd swell and score chime. No assets, no network.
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

function tone(freq, seconds, gain, type, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

function noise(seconds, gain, filterFreq, swell = false) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const shape = swell
      ? Math.sin(Math.PI * i / data.length)
      : 1 - i / data.length;
    data[i] = (Math.random() * 2 - 1) * shape;
  }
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
  select() { tone(660, 0.07, 0.05, "triangle"); },
  clack(strength) { tone(190 + strength * 0.4, 0.09, 0.12, "triangle"); noise(0.06, 0.08, 2400); },
  fracture() { noise(0.4, 0.22, 3400); tone(92, 0.35, 0.14, "sawtooth"); noise(0.7, 0.05, 900, true); },
  sweepTick() { noise(0.12, 0.035, 1500); },
  heal() { tone(880, 0.16, 0.06, "sine"); tone(1318, 0.22, 0.045, "sine", 0.08); },
  cheer() { noise(1.4, 0.10, 1100, true); noise(1.1, 0.06, 1900, true); },
  score() { tone(523, 0.22, 0.1); tone(784, 0.3, 0.1, "sine", 0.14); },
  crackRide() { noise(0.25, 0.09, 2600); },
};
