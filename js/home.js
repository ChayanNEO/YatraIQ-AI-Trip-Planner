/* =========================================================
   YatraIQ — Home page: hero quick search, feature cards, deals
   ========================================================= */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = window.Engine;

  // ---------- scenic backgrounds ----------
  $$('[data-scene]:not([data-slides])').forEach((el) => {
    const shade = el.classList.contains('deal') ? 'linear-gradient(180deg, rgba(18,16,12,.15), rgba(18,16,12,.62))' : 'linear-gradient(180deg, rgba(18,16,12,0) 35%, rgba(18,16,12,.6))';
    const ph = window.PHOTOS && PHOTOS[el.dataset.photo];
    el.style.background = `${shade}, ${ph ? `url('${ph.src}') center/cover, ` : ''}${Scene.url(el.dataset.scene, el.dataset.scene + 'home')} center/cover`;
    if (ph) el.title = `Photo: ${ph.subject} by ${ph.author} (${ph.license}, Wikimedia Commons)`;
  });

  // ---------- feature banners: a slideshow of destination photos (crossfade, auto-advance) ----------
  $$('.feature[data-slides]').forEach((el, n) => {
    const slides = el.dataset.slides.split(',').map((k) => ({ k, ph: window.PHOTOS && PHOTOS[k] })).filter((x) => x.ph);
    if (slides.length < 2) return;
    const names = window.DATA ? Object.fromEntries(DATA.DESTINATIONS.map((d) => [d.id, d.name])) : {};
    el.classList.add('slideshow');
    const wrap = document.createElement('div'); wrap.className = 'fs-slides'; wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = slides.map((s, i) => `<div class="fs-slide${i === 0 ? ' on' : ''}" data-bg="${s.ph.src}"${i === 0 ? ` style="background-image:url('${s.ph.src}')"` : ''}></div>`).join('') + '<div class="fs-shade"></div>';
    const cap = document.createElement('span'); cap.className = 'fs-cap';
    const dots = document.createElement('div'); dots.className = 'fs-dots';
    dots.innerHTML = slides.map((_, i) => `<button type="button" aria-label="Photo ${i + 1}" class="${i === 0 ? 'on' : ''}"></button>`).join('');
    el.prepend(wrap); el.append(cap, dots);
    const els = [...wrap.querySelectorAll('.fs-slide')], dotEls = [...dots.children];
    let cur = 0, timer = null;
    const label = (i) => `📍 ${names[slides[i].k] || slides[i].ph.subject}`;
    const credit = (i) => { const p = slides[i].ph; el.title = `Photo: ${p.subject} by ${p.author} (${p.license}, Wikimedia Commons)`; cap.textContent = label(i); };
    const show = (i) => {
      const next = els[i]; if (!next.style.backgroundImage) next.style.backgroundImage = `url('${next.dataset.bg}')`;
      els[cur].classList.remove('on'); dotEls[cur].classList.remove('on');
      cur = i; next.classList.add('on'); dotEls[cur].classList.add('on'); credit(cur);
      const after = els[(cur + 1) % els.length]; if (!after.style.backgroundImage) after.style.backgroundImage = `url('${after.dataset.bg}')`; // preload the next one
    };
    const play = () => { stop(); timer = setInterval(() => show((cur + 1) % els.length), 4500 + n * 700); };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    dots.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); e.stopPropagation(); show(dotEls.indexOf(b)); if (!reduced) play(); });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    credit(0);
    if (reduced) return; // still image only; the dots let people browse manually
    el.addEventListener('mouseenter', stop); el.addEventListener('mouseleave', play);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
    play();
  });

  // ---------- photo credits (required by the CC licences) ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('#photoCredits').addEventListener('click', (e) => {
    e.preventDefault();
    const names = Object.fromEntries(window.DATA.DESTINATIONS.map((d) => [d.id, d.name]));
    Modal.open(`<h3>📷 Photo credits</h3><p class="sub">Destination photos come from Wikimedia Commons and are used under their free licences. Thank you to the photographers!</p><p class="sub">🎬 Footer background video: a 25-second loop cut from <i>india_video.mp4</i> (Andharban Forest, Western Ghats). The original video credits <b>4K Films By Adnan</b>.</p>
      <div class="credits">${Object.entries(window.PHOTOS || {}).map(([id, p]) => `<div class="credit"><img src="${p.src}" alt="" loading="lazy" /><div><b>${esc(names[id] || id)}</b>: ${esc(p.subject)}<small>by ${esc(p.author)} · ${p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)} · <a href="${esc(p.page)}" target="_blank" rel="noopener">source</a></small></div></div>`).join('')}</div>`, { wide: true });
  });

  // ---------- full-size footer ----------
  $$('[data-jump="quick"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); const pl = $('#planner'); if (pl) pl.scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#toInput').focus({ preventScroll: true }), 700);
  }));
  $$('.footer [data-dest]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const d = E.findDest(a.dataset.dest); if (!d) return;
    $('#toInput').value = d.name;
    $('#planner').scrollIntoView({ behavior: 'smooth' });
    FX.toast(`${d.name} selected. Set your dates and budget!`, d.emoji);
  }));
  $$('.footer [data-state-name]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const i = window.Bharat ? Bharat.states.indexOf(a.dataset.stateName) : -1;
    if (i >= 0 && window.BharatUI) BharatUI.openState(i); else $('#bharat').scrollIntoView({ behavior: 'smooth' });
  }));
  $('#footEmergency').addEventListener('click', (e) => {
    e.preventDefault();
    Modal.open(`<h3>🚨 Emergency numbers (India)</h3><p class="sub">Free to call from any phone, anywhere in India. Save them before you travel.</p>
      <div class="emg-grid">${window.DATA.EMERGENCY.map(([ic, name, no]) => `<a class="emg" href="tel:${no}"><span>${ic}</span><div><b>${no}</b><small>${name}</small></div></a>`).join('')}</div>`);
  });
  $('#themeLink').addEventListener('click', (e) => { e.preventDefault(); $('#themeBtn').click(); });

  // ---------- footer background video (loads only when the footer is near, pauses when off-screen) ----------
  const fv = $('#footVideo');
  if (fv && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let loaded = false, inView = false;
    const tryPlay = () => { if (inView && document.visibilityState === 'visible') fv.play().catch(() => {}); };
    new IntersectionObserver(([en]) => {
      inView = en.isIntersecting;
      if (inView) {
        if (!loaded) { fv.querySelectorAll('source').forEach((s) => { s.src = s.dataset.src; }); fv.load(); loaded = true; }
        tryPlay();
      } else if (loaded) fv.pause();
    }, { rootMargin: '300px 0px' }).observe($('#footer'));
    document.addEventListener('visibilitychange', tryPlay); // browsers pause muted video in hidden tabs; resume on return
    fv.addEventListener('ended', () => { fv.currentTime = 0; tryPlay(); }); // recorded WebM has no fixed duration: restart manually
  }

  // ---------- feature cards ----------
  $('#featHills').addEventListener('click', () => { const f = $('#exploreFilters button[data-v="mountains"]'); if (f) f.click(); });

  // ---------- deals ----------
  $$('#dealChips button').forEach((btn) => btn.addEventListener('click', () => {
    $$('#dealChips button').forEach((x) => x.classList.toggle('on', x === btn));
    const v = btn.dataset.v;
    $$('#dealGrid .deal').forEach((c) => { c.hidden = v !== 'all' && !c.dataset.cat.split(' ').includes(v); });
  }));
  $$('.deal-code').forEach((btn) => btn.addEventListener('click', async () => {
    const code = btn.dataset.code;
    try { await navigator.clipboard.writeText(code); } catch (e) { /* clipboard may be blocked; the toast still shows the code */ }
    FX.toast(`Code ${code} copied. Use it at checkout.`, '🎟️');
  }));
})();
