// ============ 音频层（v14.73a）============
// 零素材依赖：全部音效由 WebAudio 振荡器合成，不引入外部文件/CDN。
// 无头模拟（comp-sim）没有 AudioContext，所有调用静默 no-op，不进判定层。
const AudioKit = (() => {
  const KEY = 'ccc:audio:muted';
  let ctx = null, master = null, muted = false;
  const last = Object.create(null);
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function ensure() {
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    const c = ensure();
    if (!c || muted) return;
    if (c.state === 'suspended') c.resume();
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain == null ? 0.5 : gain), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function throttled(name, ms) {
    const now = Date.now();
    if (now - (last[name] || 0) < ms) return true;
    last[name] = now;
    return false;
  }

  function play(name) {
    if (muted) return;
    switch (name) {
      case 'click': if (!throttled('click', 60)) tone(660, 0.045, 'square', 0.18); break;
      case 'buy': if (!throttled('buy', 260)) { tone(520, 0.09, 'triangle', 0.4); tone(780, 0.11, 'triangle', 0.32, null, 0.07); } break;
      case 'kill': if (!throttled('kill', 90)) tone(190, 0.07, 'sawtooth', 0.16, 90); break;
      case 'tower': if (!throttled('tower', 500)) { tone(120, 0.32, 'sine', 0.55, 48); tone(72, 0.42, 'triangle', 0.35, 34, 0.04); } break;
      case 'boss': if (!throttled('boss', 1500)) tone(58, 0.7, 'sine', 0.5, 40); break;
      case 'win': if (!throttled('win', 1200)) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.4, null, i * 0.11)); break;
      case 'lose': if (!throttled('lose', 1200)) [330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sine', 0.4, null, i * 0.14)); break;
      default: break;
    }
  }

  function paint() {
    if (typeof document === 'undefined') return;
    const b = document.getElementById && document.getElementById('audio-btn');
    if (!b) return;
    b.textContent = muted ? '🔇' : '🔊';
    if (b.setAttribute) b.setAttribute('aria-pressed', muted ? 'true' : 'false');
    b.title = (muted ? '取消静音' : '静音') + ' (M)';
  }

  function toggle() {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
    paint();
    if (!muted) { unlock(); play('click'); }
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function attach() {
    paint();
    if (typeof document === 'undefined') return;
    const b = document.getElementById && document.getElementById('audio-btn');
    if (b) b.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') toggle(); });
  }

  attach();
  return { play, toggle, unlock, isMuted: () => muted };
})();
