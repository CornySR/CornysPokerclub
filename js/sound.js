'use strict';
/* Klänge werden live mit der Web Audio API erzeugt – keine Audiodateien. */

const Sound = (() => {
  let ctx = null;
  let master = null;
  let enabled = true;
  let volume = 0.8;

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noise(duration, freq, q, gain, type, delay) {
    const a = ac(); if (!a) return;
    const len = Math.floor(a.sampleRate * duration);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = a.createGain();
    g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(a.currentTime + (delay || 0));
  }

  function tone(freq, start, dur, gain, type, slideTo) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type || 'sine';
    const t = a.currentTime + start;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const sounds = {
    card: () => noise(0.09, 2400, 0.8, 0.35, 'highpass'),
    chips: () => { noise(0.05, 5200, 4, 0.5); noise(0.05, 4600, 4, 0.4, null, 0.045); noise(0.05, 5600, 4, 0.3, null, 0.095); },
    check: () => { noise(0.06, 180, 1.5, 0.9, 'lowpass'); noise(0.06, 180, 1.5, 0.7, 'lowpass', 0.11); },
    fold: () => noise(0.18, 1200, 0.6, 0.25, 'lowpass'),
    turn: () => { tone(660, 0, 0.18, 0.12); tone(990, 0.12, 0.25, 0.1); },
    remind: () => { tone(880, 0, 0.14, 0.14, 'triangle'); tone(880, 0.2, 0.14, 0.14, 'triangle'); tone(1175, 0.4, 0.3, 0.12, 'triangle'); },
    allin: () => {
      tone(140, 0, 0.5, 0.16, 'sawtooth', 70);
      [392, 523, 659].forEach((f, i) => tone(f, 0.05 + i * 0.08, 0.35, 0.08, 'square'));
      for (let k = 0; k < 6; k++) noise(0.05, 4800 + k * 150, 4, 0.45, null, 0.12 + k * 0.05);
    },
    level: () => { tone(523, 0, 0.16, 0.1, 'triangle'); tone(784, 0.14, 0.3, 0.1, 'triangle'); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.1, 'triangle')); },
    lose: () => { tone(392, 0, 0.22, 0.08, 'triangle'); tone(330, 0.18, 0.22, 0.08, 'triangle'); tone(262, 0.36, 0.4, 0.08, 'triangle'); }
  };

  return {
    play(name) { if (enabled && volume > 0 && sounds[name]) { try { sounds[name](); } catch (e) { /* kein Audio verfügbar */ } } },
    setEnabled(v) { enabled = v; },
    setVolume(v) {
      volume = Math.max(0, Math.min(1, v));
      if (master) master.gain.value = volume;
    }
  };
})();
