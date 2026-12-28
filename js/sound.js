'use strict';
/* Klänge werden live mit der Web Audio API erzeugt – keine Audiodateien. */

const Sound = (() => {
  let ctx = null;
  let enabled = true;

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noise(duration, freq, q, gain, type) {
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
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
  }

  function tone(freq, start, dur, gain, type) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const t = a.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const sounds = {
    card: () => noise(0.09, 2400, 0.8, 0.35, 'highpass'),
    chips: () => { noise(0.05, 5200, 4, 0.5); setTimeout(() => noise(0.05, 4600, 4, 0.4), 45); setTimeout(() => noise(0.05, 5600, 4, 0.3), 95); },
    check: () => { noise(0.06, 180, 1.5, 0.9, 'lowpass'); setTimeout(() => noise(0.06, 180, 1.5, 0.7, 'lowpass'), 110); },
    fold: () => noise(0.18, 1200, 0.6, 0.25, 'lowpass'),
    turn: () => { tone(660, 0, 0.18, 0.12); tone(990, 0.12, 0.25, 0.1); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.1, 'triangle')); }
  };

  return {
    play(name) { if (enabled && sounds[name]) { try { sounds[name](); } catch (e) { /* kein Audio verfügbar */ } } },
    setEnabled(v) { enabled = v; }
  };
})();
