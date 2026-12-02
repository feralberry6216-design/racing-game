// Synthesized WebAudio: no audio files. The engine note follows speed, a
// filtered noise loop hisses while drifting, and short blips mark the
// countdown, laps and the finish. Everything is lazy — the context is only
// created after a user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLength = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1800;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(noiseFilter).connect(skidGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function blip(freq, seconds, type = 'sine', volume = 0.16, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain) engineGain.gain.value = 0;
      if (muted && skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    update(speedRatio, drifting, racing) {
      if (!ctx) return;
      const target = muted || !racing ? 0 : 0.028 + speedRatio * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(
        62 + speedRatio * 210, ctx.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(
        muted || !drifting ? 0 : 0.07, ctx.currentTime, 0.05);
    },
    countdownBeep(final) {
      blip(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.10);
    },
    lapChime() {
      blip(660, 0.14, 'sine', 0.14);
      blip(990, 0.22, 'sine', 0.14, 0.12);
    },
    bump() { blip(90, 0.12, 'triangle', 0.20); },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.34, 'triangle', 0.16, i * 0.14));
    },
  };
}
