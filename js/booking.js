/* =========================================================
   YatraIQ — Booking flows (DEMO: no real payments)
   Transport (train / bus / flight / ship) & hotel bookings,
   seat maps, UPI payment simulation, e-tickets with QR.
   ========================================================= */
window.Modal = (function () {
  const ov = () => document.getElementById('modal');
  function open(html, opts = {}) {
    const m = ov();
    if (Modal.onClose) { const f = Modal.onClose; Modal.onClose = null; f(); } // let the previous view clean up
    m.querySelector('.modal').className = 'modal' + (opts.wide ? ' wide' : '') + (opts.cls ? ' ' + opts.cls : '');
    document.getElementById('modalBody').innerHTML = html;
    m.hidden = false; document.body.classList.add('lock');
    m.querySelector('.modal').scrollTop = 0;
    return document.getElementById('modalBody');
  }
  function close() { ov().hidden = true; document.body.classList.remove('lock'); if (Modal.onClose) { const f = Modal.onClose; Modal.onClose = null; f(); } }
  document.addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ov().hidden) close(); });
  return { open, close, onClose: null };
})();

window.Booking = (function () {
  const E = window.Engine;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MODE_ICON = { train: '🚆', bus: '🚌', flight: '✈️', ship: '🚢', local: '🚕', hotel: '🏨' };
  const MODE_GRAD = { train: 'linear-gradient(120deg,#c8703f,#8f4a2a)', bus: 'linear-gradient(120deg,#7d9a76,#55704f)', flight: 'linear-gradient(120deg,#6f8a8c,#4c6264)', ship: 'linear-gradient(120deg,#5f7f8a,#3f5a63)', local: 'linear-gradient(120deg,#b9894a,#86602f)', hotel: 'linear-gradient(120deg,#a8635a,#74403a)' };
  const COUPONS = { BHARAT10: { pct: 10, max: 500, label: '10% off (max ₹500)' }, STUDENT: { flat: 150, label: '₹150 student discount' }, PEHLIYATRA: { flat: 100, label: '₹100 off on first trip' } };

  // ---------- storage ----------
  const KEY = 'sn_bookings';
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const saveAll = (a) => { localStorage.setItem(KEY, JSON.stringify(a)); document.dispatchEvent(new CustomEvent('bookings:changed')); };
  function cancel(id) { const a = all(); const b = a.find((x) => x.id === id); if (b) { b.status = 'CANCELLED'; saveAll(a); } }
  const genPNR = (mode) => (mode === 'flight' ? '' : mode === 'hotel' ? 'SNH' : '') + Array.from({ length: mode === 'train' ? 10 : 6 }, () => (mode === 'train' ? '0123456789' : 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')[Math.floor(Math.random() * (mode === 'train' ? 10 : 32))]).join('');

  // ---------- seat maps ----------
  function seatMap(mode, cls, seed, need) {
    const r = E.rngFrom(seed);
    const taken = () => r() < 0.42;
    if (mode === 'train') {
      const coach = { SL: 'S4', '3A': 'B2', '2A': 'A1' }[cls] || 'S4';
      const berths = cls === '2A' ? ['LB', 'UB', 'LB', 'UB', 'SL', 'SU'] : ['LB', 'MB', 'UB', 'LB', 'MB', 'UB', 'SL', 'SU'];
      const per = berths.length, bays = cls === '2A' ? 8 : 9;
      let html = `<div class="coach-label"><span>Coach ${coach} · ${cls === '2A' ? 'AC 2-Tier' : cls === '3A' ? 'AC 3-Tier' : 'Sleeper'}</span><span>← Engine</span></div><div class="coach">`;
      for (let b = 0; b < bays; b++) {
        html += '<div class="coach-row">';
        berths.forEach((bt, i) => {
          const no = b * per + i + 1, tk = taken();
          if (i === per - 2) html += '<div class="coach-gap"></div>';
          html += `<button type="button" class="seat ${tk ? 'taken' : ''}" data-seat="${coach}/${no}/${bt}" ${tk ? 'disabled' : ''}>${no}<small>${bt}</small></button>`;
        });
        html += '</div>';
      }
      return html + '</div>';
    }
    if (mode === 'bus') {
      const sleeper = cls === 'AS';
      let html = `<div class="coach-label"><span>${sleeper ? 'Sleeper berths (Lower L / Upper U)' : 'Seater 2+2'}</span><span>🛞 Driver</span></div><div class="coach">`;
      const rows = sleeper ? 6 : 10, cols = sleeper ? ['L', 'U', null, 'L', 'U'] : ['A', 'B', null, 'C', 'D'];
      for (let row = 1; row <= rows; row++) {
        html += '<div class="coach-row">';
        cols.forEach((c, ci) => {
          if (!c) { html += '<div class="coach-gap"></div>'; return; }
          const id = sleeper ? `${c}${(row - 1) * 2 + (ci > 2 ? 2 : 1)}` : `${row}${c}`;
          const tk = taken(), ladies = !tk && r() < 0.08;
          html += `<button type="button" class="seat ${tk ? 'taken' : ''} ${ladies ? 'ladies' : ''}" data-seat="${id}" ${tk ? 'disabled' : ''} title="${ladies ? 'Reserved for ladies' : ''}">${id}</button>`;
        });
        html += '</div>';
      }
      return html + '</div>';
    }
    if (mode === 'flight') {
      let html = `<div class="coach-label"><span>✈️ Economy cabin · Window A/F · Aisle C/D</span><span>Front ↑</span></div><div class="coach">`;
      for (let row = 1; row <= 18; row++) {
        html += '<div class="coach-row">';
        ['A', 'B', 'C', null, 'D', 'E', 'F'].forEach((c) => {
          if (!c) { html += `<div class="coach-gap" style="text-align:center;font-size:.7rem;opacity:.5">${row}</div>`; return; }
          const tk = taken();
          html += `<button type="button" class="seat ${tk ? 'taken' : ''}" data-seat="${row}${c}" ${tk ? 'disabled' : ''}>${row}${c}</button>`;
        });
        html += '</div>';
      }
      return html + '</div>';
    }
    return '';
  }

  // Seat numbers for a large group, filled coach by coach / row by row
  function groupSeats(mode, cls, n) {
    if (mode === 'train') {
      const pre = { SL: 'S', '3A': 'B', '2A': 'A' }[cls] || 'S', per = cls === '2A' ? 48 : 72;
      const berths = cls === '2A' ? ['LB', 'UB', 'LB', 'UB', 'SL', 'SU'] : ['LB', 'MB', 'UB', 'LB', 'MB', 'UB', 'SL', 'SU'];
      return Array.from({ length: n }, (_, i) => { const no = (i % per) + 1; return `${pre}${Math.floor(i / per) + 1}-${no}-${berths[(no - 1) % berths.length]}`; });
    }
    if (mode === 'bus') return Array.from({ length: n }, (_, i) => `Bus ${Math.floor(i / 40) + 1}-${(i % 40) + 1}`);
    const L = ['A', 'B', 'C', 'D', 'E', 'F'];
    return Array.from({ length: n }, (_, i) => `${Math.floor(i / 6) + 1}${L[i % 6]}`);
  }

  // ---------- shared pieces ----------
  const stepsBar = (labels, i) => `<div class="steps-bar">${labels.map((l, k) => `<div class="${k <= i ? 'on' : ''}">${l}</div>`).join('')}</div>`;
  function bill(base, pax, coupon) {
    const fee = Math.round(Math.max(20, base * 0.012) / 5) * 5;
    let disc = 0;
    const cp = COUPONS[coupon];
    if (cp) disc = cp.pct ? Math.min(cp.max, Math.round((base * cp.pct) / 100)) : cp.flat;
    disc = Math.min(disc, base);
    return { base, fee, disc, total: base + fee - disc };
  }
  function billHTML(b, label) {
    return `<div class="bill"><div><span>${label}</span><b>${E.inr(b.base)}</b></div><div><span>Convenience fee</span><span>${E.inr(b.fee)}</span></div>${b.disc ? `<div class="disc"><span>Coupon discount</span><span>−${E.inr(b.disc)}</span></div>` : ''}<div class="tot"><span>Total payable</span><span>${E.inr(b.total)}</span></div></div>`;
  }
  function paymentHTML(state, b, label) {
    return `
      <div class="pay-methods">
        <button type="button" class="pay-m ${state.method === 'upi' ? 'on' : ''}" data-pm="upi"><span>📱</span>UPI ID</button>
        <button type="button" class="pay-m ${state.method === 'qr' ? 'on' : ''}" data-pm="qr"><span>🔳</span>Scan QR</button>
        <button type="button" class="pay-m ${state.method === 'nb' ? 'on' : ''}" data-pm="nb"><span>🏦</span>Net banking</button>
      </div>
      <div id="pmBody">${pmBody(state)}</div>
      <div class="coupon"><input id="couponIn" placeholder="Coupon code (try BHARAT10)" value="${esc(state.coupon)}" /><button type="button" class="btn btn-ghost btn-sm" id="applyCoupon">Apply</button></div>
      <div id="billBox">${billHTML(b, label)}</div>
      <div class="demo-note">🧪 Demo checkout — no money is charged and no real payment details are collected. Tickets generated here are not valid for travel.</div>`;
  }
  function pmBody(state) {
    if (state.method === 'upi') return `<div class="field"><label>UPI ID</label><input id="upiIn" placeholder="yourname@upi" value="${esc(state.upi)}" /></div><div class="upi-apps">${['@okaxis', '@ybl', '@paytm', '@okhdfcbank'].map((s) => `<button type="button" data-upi="${s}">${s}</button>`).join('')}</div>`;
    if (state.method === 'qr') return `<div class="qr-pay"><canvas id="payQR"></canvas><small class="muted">Scan with any UPI app (demo) — then press Pay</small></div>`;
    return `<div class="field"><label>Choose your bank</label><select id="bankSel">${['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank', 'Bank of Baroda', 'Axis Bank', 'Canara Bank', 'Kotak Mahindra Bank'].map((x) => `<option>${x}</option>`).join('')}</select></div>`;
  }
  function wirePayment(root, state, getBill, label) {
    const refresh = () => { root.querySelector('#billBox').innerHTML = billHTML(getBill(), label); root.querySelector('#payAmt').textContent = E.inr(getBill().total); };
    root.querySelectorAll('[data-pm]').forEach((b) => b.addEventListener('click', () => {
      state.method = b.dataset.pm;
      root.querySelectorAll('[data-pm]').forEach((x) => x.classList.toggle('on', x === b));
      root.querySelector('#pmBody').innerHTML = pmBody(state); wirePM();
    }));
    const wirePM = () => {
      const up = root.querySelector('#upiIn');
      if (up) up.addEventListener('input', () => (state.upi = up.value.trim()));
      root.querySelectorAll('[data-upi]').forEach((b) => b.addEventListener('click', () => { const base = (up.value.split('@')[0] || 'musafir'); up.value = base + b.dataset.upi; state.upi = up.value; }));
      const qr = root.querySelector('#payQR'); if (qr) FX.drawQR(qr, 'upi://pay?pa=safarnama@demo&am=' + getBill().total, 180);
    };
    wirePM();
    root.querySelector('#applyCoupon').addEventListener('click', () => {
      const code = root.querySelector('#couponIn').value.trim().toUpperCase();
      if (COUPONS[code]) { state.coupon = code; FX.toast(`Coupon applied: ${COUPONS[code].label}`, '🎉'); } else { state.coupon = ''; FX.toast('Invalid coupon. Try BHARAT10 or STUDENT', '😕'); }
      refresh();
    });
  }
  function validatePayment(root, state) {
    if (state.method === 'upi' && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(state.upi)) { const i = root.querySelector('#upiIn'); i.classList.add('err'); setTimeout(() => i.classList.remove('err'), 500); FX.toast('Enter a valid UPI ID like name@okaxis', '⚠️'); return false; }
    return true;
  }
  function processing(body, msg) {
    body.innerHTML = `<div class="processing"><div class="spinner"></div><h3>${msg}</h3><p class="muted">Securing your booking… please don’t refresh</p></div>`;
    return new Promise((res) => setTimeout(res, 2200));
  }

  // ---------- ticket rendering ----------
  function ticketHTML(b) {
    const rows = (b.pax || []).map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.age)} / ${esc(p.gender)}</td><td>${esc(p.seat || '—')}</td><td>${b.status === 'CANCELLED' ? 'CAN' : 'CNF'}</td></tr>`).join('');
    return `
      <div class="ticket">
        <div class="ticket-head" style="background:${MODE_GRAD[b.mode] || MODE_GRAD.train}">
          <div><b>${MODE_ICON[b.mode] || '🎟️'} ${esc(b.title)}</b><small>${esc(b.sub)}</small></div>
          <div style="text-align:right"><small>${b.kind === 'hotel' ? 'Booking ID' : b.mode === 'flight' ? 'PNR' : 'PNR No.'}</small><b>${esc(b.pnr)}</b></div>
        </div>
        <div class="ticket-body">
          <div class="t-info">${b.info.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
          <div class="ticket-qr"><canvas data-qr="${esc(b.pnr)}"></canvas><small>Demo QR</small></div>
        </div>
        <div class="ticket-cut"></div>
        <div class="ticket-pax"><table><tr><th>#</th><th>${b.kind === 'hotel' ? 'Guest' : 'Passenger'}</th><th>Age / G</th><th>${b.kind === 'hotel' ? 'Room' : 'Seat'}</th><th>Status</th></tr>${rows}</table>
        <p style="margin-top:10px;display:flex;justify-content:space-between"><span class="muted">Amount paid (demo)</span><b>${E.inr(b.amount)}</b></p></div>
      </div>`;
  }
  function paintQRs(root) { root.querySelectorAll('canvas[data-qr]').forEach((c) => FX.drawQR(c, c.dataset.qr, 240)); }
  function printTicket(b) {
    const pa = document.getElementById('printArea');
    pa.innerHTML = `<h1><img src="assets/logo-mark.png" style="height:34px;vertical-align:middle"> YatraIQ e-${b.kind === 'hotel' ? 'Voucher' : 'Ticket'} (Demo)</h1>${ticketHTML(b)}<p style="font-size:11px;margin-top:10px">This is a demo document generated by YatraIQ and is not valid for travel.</p>`;
    paintQRs(pa);
    setTimeout(() => window.print(), 150);
  }
  function showTicket(b) {
    const body = Modal.open(`<h3>${b.kind === 'hotel' ? '🏨 Hotel voucher' : '🎟️ e-Ticket'}</h3><p class="sub">${b.status === 'CANCELLED' ? '❌ This booking was cancelled' : '✅ Confirmed'}</p>${ticketHTML(b)}<div class="modal-foot"><span></span><button class="btn btn-primary" id="tkPrint">📄 Download</button></div>`);
    paintQRs(body);
    body.querySelector('#tkPrint').addEventListener('click', () => printTicket(b));
  }
  function success(body, b) {
    body.innerHTML = `<div class="success-head"><div class="tick">✓</div><h3 style="padding:0">Booking confirmed! 🎉</h3><p class="muted">Happy journey, ${esc((b.pax[0] && b.pax[0].name.split(' ')[0]) || 'musafir')}! Your ${b.kind === 'hotel' ? 'voucher' : 'e-ticket'} is saved in My Trips.</p></div>${ticketHTML(b)}<div class="modal-foot"><button class="btn btn-ghost" data-close>Close</button><button class="btn btn-primary" id="tkPrint">📄 Download ${b.kind === 'hotel' ? 'voucher' : 'ticket'}</button></div>`;
    paintQRs(body);
    body.querySelector('#tkPrint').addEventListener('click', () => printTicket(b));
    FX.confetti();
  }

  // ---------- transport booking ----------
  function bookTransport(plan, legKey, opt, ci) {
    const cls = opt.classes ? opt.classes[ci] : { code: 'L', name: 'Local', fare: opt.fare };
    const inp = plan.input;
    const nPax = inp.adults + inp.kids;
    const date = new Date(plan.input.start + 'T00:00:00');
    if (legKey === 'ret') date.setDate(date.getDate() + inp.days - 1);
    else if (opt.dayOffset > 0) date.setDate(date.getDate() - opt.dayOffset);
    const dateStr = date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    // Big groups: when the group is larger than the free seats on one coach/cabin map,
    // skip manual picking and allot seats together across coaches at confirmation.
    const mapSeed = opt.id + opt.number + plan.input.start + legKey;
    const mapHTML = ['train', 'bus', 'flight'].includes(opt.mode) ? seatMap(opt.mode, cls.code, mapSeed, nPax) : '';
    const freeSeats = (mapHTML.match(/class="seat /g) || []).length - (mapHTML.match(/class="seat taken/g) || []).length;
    const groupAllot = !!mapHTML && nPax > freeSeats;
    const hasSeats = !!mapHTML && !groupAllot;
    const labels = hasSeats ? ['Travellers', 'Seats', 'Payment', 'Done'] : ['Travellers', 'Payment', 'Done'];
    const prev = JSON.parse(localStorage.getItem('sn_lastpax') || '{}');
    const state = {
      step: 0, method: 'upi', upi: '', coupon: '', phone: prev.phone || '', email: prev.email || '', seats: [],
      pax: Array.from({ length: nPax }, (_, i) => ({ name: (prev.pax && prev.pax[i] && prev.pax[i].name) || '', age: i < inp.adults ? ((prev.pax && prev.pax[i] && prev.pax[i].age) || '') : 8, gender: (prev.pax && prev.pax[i] && prev.pax[i].gender) || 'M', kid: i >= inp.adults })),
    };
    const fareFor = () => state.pax.reduce((t, p) => t + (p.kid ? Math.round(cls.fare * (opt.mode === 'flight' ? 0.9 : 0.5)) : cls.fare), 0);
    const getBill = () => bill(fareFor(), nPax, state.coupon);
    const head = `<h3>${MODE_ICON[opt.mode]} ${esc(opt.name)} ${opt.number ? `<small class="muted">#${esc(opt.number)}</small>` : ''}</h3><p class="sub">${esc(opt.fromLbl || '')} → ${esc(opt.toLbl || '')} · ${dateStr} · ${esc(cls.name)}</p>`;
    let body;

    const render = () => {
      const stepName = labels[state.step];
      if (stepName === 'Travellers') {
        body = Modal.open(`${head}${stepsBar(labels, state.step)}
          ${state.pax.map((p, i) => `<div class="pax-row">
            <div class="field"><label>${p.kid ? '🧒 Child' : '🧑 Adult'} ${i + 1} — full name (as on ID)</label><input data-i="${i}" data-k="name" value="${esc(p.name)}" placeholder="e.g. Ananya Sharma" /></div>
            <div class="field"><label>Age</label><input type="number" min="1" max="120" data-i="${i}" data-k="age" value="${esc(p.age)}" /></div>
            <div class="field"><label>Gender</label><select data-i="${i}" data-k="gender">${['M', 'F', 'O'].map((g) => `<option ${p.gender === g ? 'selected' : ''} value="${g}">${{ M: 'Male', F: 'Female', O: 'Other' }[g]}</option>`).join('')}</select></div>
          </div>`).join('')}
          <div class="form-grid">
            <div class="field"><label>📱 Mobile (+91)</label><input type="tel" id="phoneIn" maxlength="10" placeholder="10-digit mobile" value="${esc(state.phone)}" /></div>
            <div class="field"><label>✉️ Email (optional)</label><input type="email" id="emailIn" placeholder="for e-ticket" value="${esc(state.email)}" /></div>
          </div>
          ${groupAllot ? `<p class="demo-note">👥 Group booking for ${nPax} travellers: seats will be allotted together across coaches when the booking is confirmed.</p>` : ''}
          <div class="modal-foot"><div class="fare-sum">Fare for ${nPax} traveller${nPax > 1 ? 's' : ''}<b>${E.inr(fareFor())}</b></div><button class="btn btn-primary" id="next">Continue →</button></div>`, { wide: true });
        body.querySelectorAll('[data-i]').forEach((el) => el.addEventListener('input', () => (state.pax[+el.dataset.i][el.dataset.k] = el.value)));
        body.querySelector('#phoneIn').addEventListener('input', (e) => (state.phone = e.target.value.replace(/\D/g, '')));
        body.querySelector('#emailIn').addEventListener('input', (e) => (state.email = e.target.value.trim()));
        body.querySelector('#next').addEventListener('click', () => {
          let ok = true;
          body.querySelectorAll('[data-k="name"]').forEach((el) => { if (el.value.trim().length < 2) { el.classList.add('err'); ok = false; } else el.classList.remove('err'); });
          body.querySelectorAll('[data-k="age"]').forEach((el) => { const a = +el.value; if (!(a >= 1 && a <= 120)) { el.classList.add('err'); ok = false; } else el.classList.remove('err'); });
          const ph = body.querySelector('#phoneIn');
          if (!/^[6-9]\d{9}$/.test(state.phone)) { ph.classList.add('err'); ok = false; FX.toast('Enter a valid 10-digit Indian mobile number', '📱'); } else ph.classList.remove('err');
          if (!ok) return;
          localStorage.setItem('sn_lastpax', JSON.stringify({ phone: state.phone, email: state.email, pax: state.pax.map((p) => ({ name: p.name, age: p.age, gender: p.gender })) }));
          state.step++; render();
        });
      } else if (stepName === 'Seats') {
        body = Modal.open(`${head}${stepsBar(labels, state.step)}
          <div class="seat-legend"><span><i style="background:var(--card-solid);border:1.5px solid var(--border)"></i>Available</span><span><i style="background:var(--grad-teal)"></i>Selected</span><span><i style="background:repeating-linear-gradient(45deg,var(--border) 0 3px,transparent 3px 6px)"></i>Booked</span>${opt.mode === 'bus' ? '<span><i style="border:1.5px solid var(--pink)"></i>Ladies</span>' : ''}</div>
          <p style="margin-bottom:10px">Select <b>${nPax}</b> seat${nPax > 1 ? 's' : ''} · <span id="seatSel" class="muted">${state.seats.join(', ') || 'none selected'}</span> <button type="button" class="btn btn-ghost btn-sm" id="autoSeat" style="margin-left:8px">✨ Auto-pick best</button></p>
          ${mapHTML}
          <div class="modal-foot"><button class="btn btn-ghost" id="back">← Back</button><button class="btn btn-primary" id="next">Continue to payment →</button></div>`, { wide: true });
        const upd = () => { body.querySelectorAll('.seat').forEach((s) => s.classList.toggle('on', state.seats.includes(s.dataset.seat))); body.querySelector('#seatSel').textContent = state.seats.map((s) => s.replace(/\//g, '-')).join(', ') || 'none selected'; };
        body.querySelectorAll('.seat:not(.taken)').forEach((s) => s.addEventListener('click', () => {
          const id = s.dataset.seat;
          if (state.seats.includes(id)) state.seats = state.seats.filter((x) => x !== id);
          else { if (state.seats.length >= nPax) state.seats.shift(); state.seats.push(id); }
          upd();
        }));
        body.querySelector('#autoSeat').addEventListener('click', () => {
          const free = [...body.querySelectorAll('.seat:not(.taken)')].map((s) => s.dataset.seat);
          // prefer lower berths / window seats, grouped together
          const pref = free.filter((s) => /LB|SL|A$|F$|^L/.test(s));
          state.seats = (pref.length >= nPax ? pref : free).slice(0, nPax); upd(); FX.toast('Picked seats together for your group', '💺');
        });
        upd();
        body.querySelector('#back').addEventListener('click', () => { state.step--; render(); });
        body.querySelector('#next').addEventListener('click', () => { if (state.seats.length !== nPax) { FX.toast(`Please select ${nPax} seat${nPax > 1 ? 's' : ''}`, '💺'); return; } state.step++; render(); });
      } else if (stepName === 'Payment') {
        body = Modal.open(`${head}${stepsBar(labels, state.step)}${paymentHTML(state, getBill(), `${cls.name} × ${nPax}`)}
          <div class="modal-foot"><button class="btn btn-ghost" id="back">← Back</button><button class="btn btn-primary shine" id="pay">🔒 Pay <span id="payAmt">${E.inr(getBill().total)}</span></button></div>`, { wide: true });
        wirePayment(body, state, getBill, `${cls.name} × ${nPax}`);
        body.querySelector('#back').addEventListener('click', () => { state.step--; render(); });
        body.querySelector('#pay').addEventListener('click', async () => {
          if (!validatePayment(body, state)) return;
          const amt = getBill().total;
          await processing(body, `Processing ${E.inr(amt)} via ${state.method === 'upi' ? 'UPI' : state.method === 'qr' ? 'UPI QR' : 'Net banking'}…`);
          const seatsAuto = groupAllot ? groupSeats(opt.mode, cls.code, nPax) : !hasSeats ? state.pax.map((_, i) => (opt.mode === 'ship' ? `BK-${20 + i}` : `—`)) : state.seats.map((s) => s.replace(/\//g, '-'));
          const b = {
            id: 'B' + Date.now().toString(36), pnr: genPNR(opt.mode), kind: 'transport', mode: opt.mode, status: 'CONFIRMED', createdAt: Date.now(),
            title: `${opt.name}${opt.number ? ' · ' + opt.number : ''}`, sub: `${opt.fromLbl} → ${opt.toLbl}`, date: date.toISOString().slice(0, 10), amount: amt, planId: plan.id,
            info: [['Date', dateStr], ['Departs', opt.dep], ['Arrives', `${opt.arr}${opt.dayOffset ? ` (+${opt.dayOffset})` : ''}`], ['Class', cls.name], ['Duration', E.durStr(opt.hrs)], ['Contact', '+91 ' + state.phone.replace(/(\d{5})(\d{5})/, '$1 $2')]],
            pax: state.pax.map((p, i) => ({ name: p.name.trim(), age: p.age, gender: p.gender, seat: seatsAuto[i] })),
          };
          const a = all(); a.unshift(b); saveAll(a);
          state.step++; success(body, b);
        });
      }
    };
    render();
  }

  // ---------- hotel booking ----------
  function bookHotel(plan, h) {
    const inp = plan.input;
    const checkIn = new Date(inp.start + 'T00:00:00'), checkOut = new Date(checkIn); checkOut.setDate(checkIn.getDate() + plan.nights);
    const f = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const types = h.tier === 0 ? [['Mixed dorm bed', 1], ['Female-only dorm bed', 1.1], ['Private room', 2.4]] : [['Standard room', 1], ['Deluxe room', 1.25], ['Family suite', 1.6]];
    const labels = ['Guest & Room', 'Payment', 'Done'];
    const prev = JSON.parse(localStorage.getItem('sn_lastpax') || '{}');
    const state = { step: 0, type: 0, units: plan.rooms, name: (prev.pax && prev.pax[0] && prev.pax[0].name) || '', phone: prev.phone || '', req: '', method: 'upi', upi: '', coupon: '' };
    const base = () => Math.round(h.price * types[state.type][1]) * state.units * plan.nights;
    const getBill = () => bill(base(), 1, state.coupon);
    const head = `<h3>${h.emoji} ${esc(h.name)}</h3><p class="sub">${esc(plan.dest.name)} · ${f(checkIn)} → ${f(checkOut)} · ${plan.nights} night${plan.nights > 1 ? 's' : ''} · ⭐ ${h.rating}</p>`;
    let body;
    const render = () => {
      if (state.step === 0) {
        body = Modal.open(`${head}${stepsBar(labels, 0)}
          <div class="field"><label>Room type</label><div class="classes">${types.map(([n, m], i) => `<button type="button" class="cls ${state.type === i ? 'on' : ''}" data-t="${i}"><span>${n}</span><b>${E.inr(Math.round(h.price * m))}</b><small class="muted">per ${h.tier === 0 && i < 2 ? 'bed' : 'room'} / night</small></button>`).join('')}</div></div>
          <div class="form-grid" style="margin-top:14px">
            <div class="field"><label>${h.tier === 0 && state.type < 2 ? 'Beds' : 'Rooms'}</label><div class="stepper" id="unitStep"><button type="button" data-d="-1">−</button><output>${state.units}</output><button type="button" data-d="1">+</button></div></div>
            <div class="field"><label>Guests</label><input value="${inp.adults} adult${inp.adults > 1 ? 's' : ''}${inp.kids ? `, ${inp.kids} kid${inp.kids > 1 ? 's' : ''}` : ''}" disabled /></div>
            <div class="field"><label>Primary guest name</label><input id="gName" value="${esc(state.name)}" placeholder="As on govt. ID" /></div>
            <div class="field"><label>📱 Mobile (+91)</label><input id="gPhone" type="tel" maxlength="10" value="${esc(state.phone)}" placeholder="10-digit mobile" /></div>
            <div class="field full"><label>Special request (optional)</label><input id="gReq" value="${esc(state.req)}" placeholder="Early check-in, ground floor, veg meals…" /></div>
          </div>
          <p class="perk" style="margin-top:10px">✓ ${esc(h.perk)} · ✓ Govt. ID required at check-in</p>
          <div class="modal-foot"><div class="fare-sum">${plan.nights} night${plan.nights > 1 ? 's' : ''} total<b id="hTot">${E.inr(base())}</b></div><button class="btn btn-primary" id="next">Continue →</button></div>`, { wide: true });
        const refresh = () => { body.querySelector('#hTot').textContent = E.inr(base()); body.querySelector('#unitStep output').textContent = state.units; };
        body.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { state.type = +b.dataset.t; body.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); refresh(); }));
        body.querySelectorAll('#unitStep button').forEach((b) => b.addEventListener('click', () => { state.units = Math.max(1, state.units + +b.dataset.d); refresh(); }));
        body.querySelector('#gName').addEventListener('input', (e) => (state.name = e.target.value));
        body.querySelector('#gPhone').addEventListener('input', (e) => (state.phone = e.target.value.replace(/\D/g, '')));
        body.querySelector('#gReq').addEventListener('input', (e) => (state.req = e.target.value));
        body.querySelector('#next').addEventListener('click', () => {
          let ok = true;
          const n = body.querySelector('#gName'), p = body.querySelector('#gPhone');
          if (state.name.trim().length < 2) { n.classList.add('err'); ok = false; } else n.classList.remove('err');
          if (!/^[6-9]\d{9}$/.test(state.phone)) { p.classList.add('err'); ok = false; FX.toast('Enter a valid 10-digit Indian mobile number', '📱'); } else p.classList.remove('err');
          if (ok) { state.step = 1; render(); }
        });
      } else if (state.step === 1) {
        body = Modal.open(`${head}${stepsBar(labels, 1)}${paymentHTML(state, getBill(), `${types[state.type][0]} × ${state.units} × ${plan.nights}N`)}
          <div class="modal-foot"><button class="btn btn-ghost" id="back">← Back</button><button class="btn btn-primary shine" id="pay">🔒 Pay <span id="payAmt">${E.inr(getBill().total)}</span></button></div>`, { wide: true });
        wirePayment(body, state, getBill, `${types[state.type][0]} × ${state.units} × ${plan.nights}N`);
        body.querySelector('#back').addEventListener('click', () => { state.step = 0; render(); });
        body.querySelector('#pay').addEventListener('click', async () => {
          if (!validatePayment(body, state)) return;
          const amt = getBill().total;
          await processing(body, `Reserving your ${types[state.type][0].toLowerCase()}…`);
          const roomNo = () => (h.tier === 0 && state.type < 2 ? `Dorm ${Math.ceil(Math.random() * 4)} · Bed ${Math.ceil(Math.random() * 8)}` : `Room ${100 * Math.ceil(Math.random() * 3) + Math.ceil(Math.random() * 20)}`);
          const b = {
            id: 'B' + Date.now().toString(36), pnr: genPNR('hotel'), kind: 'hotel', mode: 'hotel', status: 'CONFIRMED', createdAt: Date.now(),
            title: h.name, sub: `${plan.dest.name}, ${plan.dest.state}`, date: inp.start, amount: amt, planId: plan.id,
            info: [['Check-in', f(checkIn) + ' · 12 PM'], ['Check-out', f(checkOut) + ' · 11 AM'], ['Room type', types[state.type][0]], ['Units', String(state.units)], ['Nights', String(plan.nights)], ['Contact', '+91 ' + state.phone.replace(/(\d{5})(\d{5})/, '$1 $2')]],
            pax: Array.from({ length: state.units }, (_, i) => ({ name: i === 0 ? state.name.trim() : `Guest ${i + 1}`, age: i === 0 ? 'Adult' : '—', gender: '', seat: roomNo() })),
          };
          const a = all(); a.unshift(b); saveAll(a);
          state.step = 2; success(body, b);
        });
      }
    };
    render();
  }

  return { bookTransport, bookHotel, all, cancel, showTicket, printTicket, MODE_ICON, MODE_GRAD, esc };
})();
