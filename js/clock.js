/* YatraIQ: live clock, fixed in the bottom-right corner (device local time). */
(function () {
  const el = document.createElement('div');
  el.className = 'clock-chip';
  el.setAttribute('role', 'timer');
  el.setAttribute('aria-label', 'Current time');
  el.innerHTML = '<span class="clock-time"><b id="clkTime">--:--</b><i id="clkSec">:--</i> <em id="clkAp"></em></span><small id="clkDate"></small>';
  document.body.appendChild(el);
  const t = el.querySelector('#clkTime'), s = el.querySelector('#clkSec'), ap = el.querySelector('#clkAp'), d = el.querySelector('#clkDate');
  let lastDay = '';
  function tick() {
    const n = new Date();
    let h = n.getHours(); const m = String(n.getMinutes()).padStart(2, '0');
    const suffix = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    t.textContent = `${h}:${m}`; s.textContent = ':' + String(n.getSeconds()).padStart(2, '0'); ap.textContent = suffix;
    const day = n.toDateString();
    if (day !== lastDay) { lastDay = day; d.textContent = n.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  }
  tick(); setInterval(tick, 1000);
})();
