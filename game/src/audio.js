// audio.js — WebAudio engine hum, ring chime, warning, landing thud. Starts on first input.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;

  function ensureContext() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      engineOsc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch (err) {
      return false;
    }
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (!ensureContext()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { ensureContext(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEngine(throttle, speedKt, active) {
      if (!ctx || !engineOsc) return;
      engineOsc.frequency.value = 55 + throttle * 85 + speedKt * 0.12;
      engineGain.gain.value = active ? 0.028 + throttle * 0.03 : 0;
    },
    ringChime() { tone(880, 0.28, 'sine', 0.16); tone(1318, 0.4, 'sine', 0.1); },
    thermalRise() { tone(520, 0.5, 'sine', 0.07, 780); },
    warning() { tone(220, 0.16, 'square', 0.08); },
    landingThud() { tone(72, 0.35, 'sine', 0.3, 40); },
    crash() { tone(140, 0.7, 'sawtooth', 0.22, 36); },
    buyClick() { tone(660, 0.12, 'triangle', 0.12); },
  };
}
