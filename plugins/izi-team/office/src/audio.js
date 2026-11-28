// audio.js — âm thanh tổng hợp bằng WebAudio (không có file âm thanh). Mặc định tắt; nhớ lựa chọn trong localStorage.
(function (G) {
  let ctx = null, on = false;
  try { on = localStorage.getItem('izi-office-sound') === '1'; } catch (e) {}
  function ac() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function tone(freq, dur, type, vol, slide) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol) {
    const a = ac(); if (!a) return;
    const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 2500; g.gain.value = vol || 0.03;
    s.buffer = b; s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }
  const SFX = {
    key: () => noise(0.025, 0.012 + Math.random() * 0.01),
    tach: () => { tone(1400, 0.06, 'square', 0.04, 600); noise(0.04, 0.03); },
    ting: () => { tone(1320, 0.35, 'sine', 0.06); setTimeout(() => tone(1760, 0.4, 'sine', 0.05), 90); },
    alarm: () => { for (let i = 0; i < 3; i++) setTimeout(() => tone(660, 0.18, 'triangle', 0.05, 440), i * 260); },
  };
  G.Audio = {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('izi-office-sound', on ? '1' : '0'); } catch (e) {} if (on) { ac(); SFX.ting(); } return on; },
    play(name) { if (on && SFX[name]) try { SFX[name](); } catch (e) {} },
  };
})(typeof window !== 'undefined' ? (window.IZI = window.IZI || {}) : (globalThis.IZI = globalThis.IZI || {}));
