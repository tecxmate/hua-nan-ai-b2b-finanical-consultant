/* Shared by / (customer app) and /console (bank admin): helpers, icons, theme, gateway badges, tenant + QR. */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr = x => Array.isArray(x) ? x : [];
const ntd = n => { const v = Number(n); return isFinite(v) ? 'NT$ ' + Math.round(v).toLocaleString('en-US') : esc(n); };
const tm = s => { s = String(s ?? ''); return s.length > 11 && (s[10] === 'T' || s[10] === ' ') ? s.slice(11, 19) : s; };
const list = v => { if (Array.isArray(v)) return v.join(', '); if (typeof v === 'string') { try { const p = JSON.parse(v); if (Array.isArray(p)) return p.join(', '); } catch (e) {} } return String(v ?? ''); };
const icon = (name, cls) => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;


// ---------- icons (Lucide, ISC licence): one inline sprite injected into every page ----------
(() => {
  const SYMBOLS = [
    '<symbol id="i-play" viewBox="0 0 24 24"><path d="M6 3.8a1 1 0 0 1 1.5-.87l12 8.2a1 1 0 0 1 0 1.73l-12 8.2A1 1 0 0 1 6 20.2Z"/></symbol>',
    '<symbol id="i-stop" viewBox="0 0 24 24"><rect width="14" height="14" x="5" y="5" rx="2"/></symbol>',
    '<symbol id="i-user" viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></symbol>',
    "<symbol id=\"i-mic\" viewBox=\"0 0 24 24\"><path d=\"M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z\"/><path d=\"M19 10v2a7 7 0 0 1-14 0v-2\"/><path d=\"M12 19v3\"/></symbol>",
    "<symbol id=\"i-send\" viewBox=\"0 0 24 24\"><path d=\"M3.7 3.3a.5.5 0 0 0-.7.6L5.9 12l-2.9 8.1a.5.5 0 0 0 .7.6l17-8.2a.5.5 0 0 0 0-.9Z\"/><path d=\"M6 12h16\"/></symbol>",
    "<symbol id=\"i-shield\" viewBox=\"0 0 24 24\"><path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/></symbol>",
    "<symbol id=\"i-copy\" viewBox=\"0 0 24 24\"><rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/></symbol>",
    "<symbol id=\"i-refresh\" viewBox=\"0 0 24 24\"><path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/></symbol>",
    "<symbol id=\"i-phone\" viewBox=\"0 0 24 24\"><rect width=\"14\" height=\"20\" x=\"5\" y=\"2\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/></symbol>",
    "<symbol id=\"i-check\" viewBox=\"0 0 24 24\"><path d=\"M20 6 9 17l-5-5\"/></symbol>",
    "<symbol id=\"i-x\" viewBox=\"0 0 24 24\"><path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/></symbol>",
    "<symbol id=\"i-sun\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2\"/><path d=\"M12 20v2\"/><path d=\"m4.93 4.93 1.41 1.41\"/><path d=\"m17.66 17.66 1.41 1.41\"/><path d=\"M2 12h2\"/><path d=\"M20 12h2\"/><path d=\"m6.34 17.66-1.41 1.41\"/><path d=\"m19.07 4.93-1.41 1.41\"/></symbol>",
    "<symbol id=\"i-moon\" viewBox=\"0 0 24 24\"><path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\"/></symbol>",
    "<symbol id=\"i-volume\" viewBox=\"0 0 24 24\"><path d=\"M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z\"/><path d=\"M16 9a5 5 0 0 1 0 6\"/><path d=\"M19.4 18.4a9 9 0 0 0 0-12.8\"/></symbol>",
    "<symbol id=\"i-clock\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/></symbol>",
    "<symbol id=\"i-globe\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\"/><path d=\"M2 12h20\"/></symbol>",
    "<symbol id=\"i-mail\" viewBox=\"0 0 24 24\"><rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\"/><path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\"/></symbol>",
    "<symbol id=\"i-external\" viewBox=\"0 0 24 24\"><path d=\"M15 3h6v6\"/><path d=\"M10 14 21 3\"/><path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/></symbol>",
    "<symbol id=\"i-qr\" viewBox=\"0 0 24 24\"><rect width=\"5\" height=\"5\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"16\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/><path d=\"M21 16h-3a2 2 0 0 0-2 2v3\"/><path d=\"M21 21v.01\"/><path d=\"M12 7v3a2 2 0 0 1-2 2H7\"/><path d=\"M3 12h.01\"/><path d=\"M12 3h.01\"/><path d=\"M12 16v.01\"/><path d=\"M16 12h1\"/><path d=\"M21 12v.01\"/><path d=\"M12 21v-1\"/></symbol>"
  ];
  const holder = document.createElement('div');
  holder.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + SYMBOLS.join('') + '</svg>';
  document.body.prepend(holder.firstChild);
})();

// ---------- theme ----------
function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
if ($('theme')) $('theme').onclick = () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) {}
};

// ---------- gateway badge ----------
const DEC_LABEL = { allow:'允許 allow', step_up:'加強驗證 step-up', review:'人工覆核 review', block:'阻擋 block' };
function decBadge(g, opts) {
  if (!g || !g.decision) return '';
  const d = String(g.decision);
  const cls = DEC_LABEL[d] ? d : 'unk';
  const reasons = list(g.reasons);
  const title = `risk: ${g.risk ?? '?'}${reasons ? ' · ' + reasons : ''}${g.policy_version ? ' · ' + g.policy_version : ''}`;
  const risk = opts && opts.risk && g.risk ? ` <span class="rk">· ${esc(g.risk)}</span>` : '';
  return `<span class="dec ${cls}" title="${esc(title)}">${icon('shield')}${esc(DEC_LABEL[d] || d)}${risk}</span>`;
}

// ---------- tenant: whoami, join link, QR ----------
let WHO = null;
async function whoami() {
  try { const r = await fetch('/api/whoami', { cache:'no-store' }); if (!r.ok) return null; WHO = await r.json(); return WHO; } catch (e) { return null; }
}
const joinUrl = w => w && w.tenant ? `${location.origin}/?join=${encodeURIComponent(w.tenant)}` : null;
function renderQR(el, url) {
  if (!el || !url || !window.QR) return;
  try { el.innerHTML = QR.svg(url, { label: '加入連結 QR code: ' + url }); } catch (e) { el.textContent = url; }
}
async function copyText(btn, text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) {}
  }
  const lbl = btn.querySelector('span'), use = btn.querySelector('use'), old = lbl ? lbl.textContent : '';
  btn.classList.toggle('done', ok);
  if (use) use.setAttribute('href', ok ? '#i-check' : '#i-copy');
  if (lbl) lbl.textContent = ok ? '已複製 Copied' : '請手動複製 Copy manually';
  setTimeout(() => { btn.classList.remove('done'); if (use) use.setAttribute('href', '#i-copy'); if (lbl) lbl.textContent = old; }, 1800);
}

// ---------- time: the bank writes Taipei wall-clock ISO strings without an offset ----------
const TZ_DAY = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Taipei' }).format(new Date()); } catch (e) { return ''; } })();
function isToday(ts) {
  const s = String(ts ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
  const d = new Date(); const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = s.slice(0, 10);
  return day === local || day === TZ_DAY;
}
/** Parse an ISO time; one with no Z/offset is Taipei time (+08:00), whatever the viewer's zone. */
function parseTpe(s) {
  s = String(s ?? '');
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) return Date.parse(s.replace(' ', 'T') + '+08:00');
  return Date.parse(s);
}
