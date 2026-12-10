/* =========================================================
   YatraIQ — Visual effects
   ========================================================= */
window.FX = (function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- rising sky lanterns (hero) ----------
  function lanterns(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let W, H, items = [], stars = [];
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.offsetWidth; H = canvas.offsetHeight;
      canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.floor(W / 9) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.2, t: Math.random() * 6 }));
    };
    const make = (initial) => ({
      x: Math.random() * W, y: initial ? Math.random() * H : H + 40,
      s: 8 + Math.random() * 16, v: 0.25 + Math.random() * 0.6, sway: Math.random() * 6, f: Math.random() * 10,
      hue: [38, 32, 44, 26][Math.floor(Math.random() * 4)],
    });
    resize();
    items = Array.from({ length: Math.min(34, Math.floor(W / 40)) }, () => make(true));
    window.addEventListener('resize', resize);
    let visible = true;
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
    const light = () => document.documentElement.dataset.theme === 'light';
    (function loop(t) {
      requestAnimationFrame(loop);
      if (!visible) return;
      ctx.clearRect(0, 0, W, H);
      if (!light()) stars.forEach((s) => { ctx.globalAlpha = 0.35 + Math.sin(t / 900 + s.t) * 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); });
      ctx.globalAlpha = 1;
      items.forEach((l, i) => {
        if (!reduce) { l.y -= l.v; l.x += Math.sin(t / 1400 + l.sway) * 0.25; }
        if (l.y < -50) items[i] = make(false);
        const flick = 0.75 + Math.sin(t / 120 + l.f) * 0.12 + Math.random() * 0.08;
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.s * 3);
        g.addColorStop(0, `hsla(${l.hue},100%,65%,${0.45 * flick})`); g.addColorStop(1, 'hsla(30,100%,50%,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y, l.s * 3, 0, 7); ctx.fill();
        // lantern body (trapezoid)
        const w = l.s, h = l.s * 1.3;
        const body = ctx.createLinearGradient(l.x, l.y - h / 2, l.x, l.y + h / 2);
        body.addColorStop(0, `hsla(${l.hue},100%,${light() ? 55 : 70}%,${flick})`); body.addColorStop(1, `hsla(${l.hue + 10},100%,45%,${flick})`);
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(l.x - w * 0.5, l.y - h / 2); ctx.lineTo(l.x + w * 0.5, l.y - h / 2);
        ctx.lineTo(l.x + w * 0.35, l.y + h / 2); ctx.lineTo(l.x - w * 0.35, l.y + h / 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(255,240,200,${flick})`; ctx.fillRect(l.x - w * 0.15, l.y + h / 2 - 2, w * 0.3, 3);
      });
    })(0);
  }

  // ---------- cursor glow ----------
  function cursorGlow(el) {
    if (!el || reduce) return;
    let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; });
    (function loop() { cx += (x - cx) * 0.12; cy += (y - cy) * 0.12; el.style.left = cx + 'px'; el.style.top = cy + 'px'; requestAnimationFrame(loop); })();
  }

  // ---------- reveal on scroll ----------
  let revealObs;
  function reveal(root = document) {
    if (!revealObs) revealObs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); revealObs.unobserve(e.target); } }), { threshold: 0.12 });
    root.querySelectorAll('.reveal:not(.in)').forEach((el) => revealObs.observe(el));
  }

  // ---------- number counters ----------
  function countUp(el, to, dur = 1600, prefix = '', suffix = '') {
    const start = performance.now(), from = 0;
    const fmt = (n) => prefix + Math.round(n).toLocaleString('en-IN') + suffix;
    (function step(now) {
      const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }
  function counters() {
    const obs = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; countUp(el, +el.dataset.count, 1800, '', el.dataset.suffix || ''); obs.unobserve(el);
    }));
    document.querySelectorAll('[data-count]').forEach((el) => obs.observe(el));
  }

  // ---------- 3D tilt ----------
  function tilt(el, max = 10) {
    if (reduce || matchMedia('(hover: none)').matches) return;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(900px) rotateY(${(px - 0.5) * max * 2}deg) rotateX(${(0.5 - py) * max * 2}deg) translateY(-6px)`;
      el.style.setProperty('--mx', px * 100 + '%'); el.style.setProperty('--my', py * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }

  // ---------- magnetic buttons ----------
  function magnetic(el) {
    if (reduce || matchMedia('(hover: none)').matches) return;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
    });
    el.addEventListener('pointerleave', () => (el.style.transform = ''));
  }

  // ---------- ripple on all .btn ----------
  function ripples() {
    document.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.btn, .chips button, .seg button, .tab');
      if (!b) return;
      const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
      const sp = document.createElement('span');
      sp.className = 'ripple'; sp.style.width = sp.style.height = s + 'px';
      sp.style.left = e.clientX - r.left - s / 2 + 'px'; sp.style.top = e.clientY - r.top - s / 2 + 'px';
      if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
      b.style.overflow = 'hidden';
      b.appendChild(sp); setTimeout(() => sp.remove(), 650);
    });
  }

  // ---------- multilingual greeting ----------
  function greetings(el) {
    const words = ['Namaste', 'नमस्ते', 'নমস্কার', 'வணக்கம்', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', 'ನಮಸ್ಕಾರ', 'કેમ છો', 'നമസ്കാരം', 'Julley', 'నమస్కారం', 'Khublei'];
    let i = 0;
    setInterval(() => {
      el.classList.add('out');
      setTimeout(() => { i = (i + 1) % words.length; el.textContent = words[i]; el.classList.remove('out'); }, 350);
    }, 2200);
  }

  // ---------- confetti (tricolour + gold) ----------
  function confetti(n = 180) {
    if (reduce) return;
    const c = document.getElementById('confetti'), ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#e8954f', '#fbf6ee', '#5f8a5c', '#c0683a', '#d9a066', '#6e8b6b'];
    const ps = Array.from({ length: n }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight / 2,
      vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 18 - 6, s: 5 + Math.random() * 7,
      r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[Math.floor(Math.random() * colors.length)], life: 0,
    }));
    let frame = 0;
    (function loop() {
      ctx.clearRect(0, 0, c.width, c.height);
      ps.forEach((p) => { p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
      if (++frame < 220) requestAnimationFrame(loop); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }

  // ---------- toast ----------
  function toast(msg, icon = '✨', ms = 2800) {
    const t = document.createElement('div');
    t.className = 'toast'; t.innerHTML = `<span>${icon}</span><span></span>`; t.lastChild.textContent = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  }

  // ---------- pseudo QR (deterministic, demo only) ----------
  function drawQR(canvas, text, size = 220) {
    const N = 29, ctx = canvas.getContext('2d');
    canvas.width = canvas.height = size;
    const cell = size / (N + 2);
    const r = window.Engine.rngFrom(text);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#111';
    const finder = (fx, fy) => {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        const on = x === 0 || y === 0 || x === 6 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4);
        if (on) ctx.fillRect((fx + x + 1) * cell, (fy + y + 1) * cell, cell + 0.5, cell + 0.5);
      }
    };
    const inFinder = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && r() > 0.52) ctx.fillRect((x + 1) * cell, (y + 1) * cell, cell + 0.5, cell + 0.5);
    finder(0, 0); finder(N - 7, 0); finder(0, N - 7);
    // centre logo
    ctx.fillStyle = '#fff'; ctx.fillRect(size / 2 - cell * 3, size / 2 - cell * 3, cell * 6, cell * 6);
    ctx.font = `${cell * 4.5}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🧭', size / 2, size / 2 + cell * 0.3);
  }

  function navScroll(nav) {
    const on = () => nav.classList.toggle('scrolled', scrollY > 30);
    addEventListener('scroll', on, { passive: true }); on();
  }

  return { lanterns, cursorGlow, reveal, countUp, counters, tilt, magnetic, ripples, greetings, confetti, toast, drawQR, navScroll, reduce };
})();
