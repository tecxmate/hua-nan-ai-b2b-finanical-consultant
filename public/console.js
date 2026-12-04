/* /console : the bank admin panel, built for desktop and projectors. Needs common.js and qr.js. */

// ---------- tenant: MCP card + scan-to-join card ----------
(async () => {
  const w = await whoami();
  if (!w) return;
  if (w.mcp_url) { $('mcpurl').textContent = w.mcp_url; $('mcpurl').title = w.mcp_url; }
  const url = joinUrl(w);
  if (url) { renderQR($('joinqr'), url); $('joinurl').textContent = url.replace(/^https?:\/\//, ''); $('joinurl').href = url; }
})();
$('copy').onclick = () => { const u = $('mcpurl').textContent; if (u && u !== '—') copyText($('copy'), u); };
$('copyjoin').onclick = () => { const u = joinUrl(WHO); if (u) copyText($('copyjoin'), u); };
$('reset').onclick = async () => {
  if (!confirm('重設示範銀行？所有交易與紀錄會清除。Reset the demo bank? All activity is cleared.')) return;
  try { await fetch('/api/reset', { method:'POST' }); } catch (e) {}
  seen.clear(); first = true; refresh(); refreshForecast();
};

// ---------- tables ----------
function setTable(id, head, rows, cols) {
  const el = $(id); if (!el) return;
  const th = head ? '<thead><tr>' + head.map(h => Array.isArray(h) ? `<th class="${h[1]}">${h[0]}</th>` : `<th>${h}</th>`).join('') + '</tr></thead>' : '';
  el.innerHTML = th + '<tbody>' + (rows.join('') || `<tr><td colspan="${cols}" class="empty">尚無資料 Nothing yet</td></tr>`) + '</tbody>';
}
function safe(fn) { try { fn(); } catch (e) { console.warn(e); } }
const mask = a => { const s = String(a ?? ''); const n = s.replace(/\D/g, '').length; if (n < 9) return s; let k = 0; return s.replace(/\d/g, c => (k++ < 4 || k > n - 4) ? c : '*'); };
const count = (n, el) => { const e = $(el); if (e) e.textContent = n ? String(n) : ''; };

// ---------- KPIs ----------
function kpis(j) {
  const gw = arr(j.gateway_log).filter(g => isToday(g.ts));
  const n = { allow:0, step_up:0, review:0, block:0 };
  gw.forEach(g => { if (g.decision in n) n[g.decision]++; });
  $('kpi-gw').textContent = gw.length;
  $('kpi-gwmix').innerHTML = Object.keys(n).map(k => `<span class="dec ${k}">${esc(DEC_LABEL[k].split(' ')[0])} ${n[k]}</span>`).join('');
  $('kpi-appr').textContent = arr(j.approvals).filter(a => String(a.status) === 'pending').length;
  const ver = new Set(arr(j.audit).filter(a => a.tool === 'confirm_otp' && a.outcome === 'ok').map(a => a.session || a.customer_id || 'x'));
  $('kpi-ver').innerHTML = ver.size ? `<span class="pill status on"><i class="dot"></i>已驗證 verified · ${ver.size}</span>` : '<span class="pill status off"><i class="dot"></i>未驗證 not verified</span>';
  $('kpi-ver-s').textContent = ver.size ? `${ver.size} 個工作階段完成簡訊 OTP · session(s) passed SMS OTP` : '等待客戶完成簡訊 OTP · waiting for SMS OTP';
  const cs = arr(j.consents);
  const active = cs.filter(c => !(c.revoked && c.revoked !== '0') && c.active !== false).length;
  if (!cs.length) $('kpi-cons').innerHTML = '<span class="pill status off"><i class="dot"></i>無授權 none</span>';
  else if (active) $('kpi-cons').innerHTML = `<span class="pill status on"><i class="dot"></i>有效 active · ${active}</span>`;
  else $('kpi-cons').innerHTML = '<span class="pill status bad"><i class="dot"></i>已撤銷 revoked</span>';
  $('kpi-cons-s').textContent = cs.length ? cs.map(c => c.source).filter(Boolean).join(', ') + ' · ' + (cs[0].purpose || '') : '多銀行開放資料 multi-bank open data';
}

// ---------- Trust Gateway live feed ----------
const seen = new Set(); let first = true;
function feed(j) {
  const rows = arr(j.gateway_log);
  const el = $('gwfeed');
  if (!rows.length) { el.innerHTML = '<li class="empty">尚無決策。用手機或 MCP 代理發起一個動作。No decisions yet: act from a phone or an MCP agent.</li>'; first = false; return; }
  el.innerHTML = rows.map(g => {
    const key = String(g.id ?? (g.ts + g.action));
    const fresh = !first && !seen.has(key); seen.add(key);
    let params = ''; try { params = g.params && typeof g.params === 'object' ? JSON.stringify(g.params) : String(g.params ?? ''); } catch (e) {}
    if (params.length > 120) params = params.slice(0, 120) + '…';
    return `<li class="ev${fresh ? ' fresh' : ''}">
      <div class="evh"><span class="t">${esc(tm(g.ts))}</span><code class="act">${esc(g.action)}</code><span class="sp"></span>${decBadge(g, { risk:true })}</div>
      <div class="why">${esc(list(g.reasons))}</div>
      <div class="meta">${esc(g.customer_id || '—')} · ${esc(g.session || '')}${params ? ' · <code>' + esc(params) + '</code>' : ''}</div></li>`;
  }).join('');
  first = false;
  count(rows.length, 'n-gw');
}

let busy = false;
async function refresh() {
  if (busy) return; busy = true;
  let j;
  try { const r = await fetch('/api/console', { cache:'no-store' }); j = await r.json(); } catch (e) { busy = false; return; }
  busy = false;
  if (!j || typeof j !== 'object') return;
  safe(() => kpis(j));
  safe(() => feed(j));
  safe(() => setTable('appr', ['#', 'payee', ['amount', 'num'], '經辦 → 放行', 'status', 'expires'],
    arr(j.approvals).map(a => { const s = String(a.status ?? ''); const cls = s === 'approved' ? 'st-ok' : s === 'pending' ? 'st-pend' : 'st-bad';
      const word = a.status_zh ? `${a.status_zh} ${s}` : ({ approved:'已放行 approved', pending:'待放行 pending', rejected:'已退回 rejected', expired:'已逾時 expired' }[s] || s);
      return `<tr><td class="t">${esc(a.id ?? a.approval_id)}</td><td>${esc(a.payee)}<div class="mut sm">${esc(a.summary)}</div></td><td class="num">${a.amount != null ? ntd(a.amount) : '—'}</td><td class="nowrap">${esc(a.role_maker || 'AI')} → ${esc(a.role_checker || '—')}</td><td class="${cls} nowrap">${esc(word)}</td><td class="t">${esc(tm(a.expires_at))}</td></tr>`; }), 6));
  safe(() => {
    const today = TZ_DAY || new Date().toISOString().slice(0, 10);
    setTable('payees', ['戶名 name', '帳號 account', '生效日 effective', '狀態 status'], arr(j.payees).map(p => {
      const eff = String(p.effective_date ?? '').slice(0, 10);
      const st = p.watchlist ? ['st-bad', '警示帳戶 watchlist'] : p.status ? [/生效|active/i.test(p.status) && !/未/.test(p.status) ? 'st-ok' : 'st-pend', p.status] : eff && eff <= today ? ['st-ok', '生效 effective'] : ['st-pend', '未生效 not yet'];
      return `<tr><td>${esc(p.name)}<div class="mut sm">${esc(p.channel === 'branch' ? '臨櫃約定 branch' : p.channel === 'online' ? '網路約定 online' : p.channel || '')}</div></td><td class="t">${esc(mask(p.account ?? p.account_masked))}</td><td class="t">${esc(eff || '—')}</td><td class="${st[0]} nowrap">${esc(st[1])}</td></tr>`; }), 4);
  });
  safe(() => setTable('consents', ['customer', 'source', 'scopes', 'expires', 'status'],
    arr(j.consents).map(c => { const rv = c.revoked && c.revoked !== '0'; return `<tr><td>${esc(c.customer_id)}</td><td>${esc(c.source)}<div class="mut sm">${esc(c.purpose)}</div></td><td>${esc(list(c.scopes))}</td><td class="t">${esc(String(c.expires ?? '').slice(0, 10))}</td><td class="${rv || c.active === false ? 'st-bad' : 'st-ok'} nowrap">${rv ? '已撤銷 revoked' : c.active === false ? '已過期 expired' : '有效 active'}</td></tr>`; }), 5));
  safe(() => setTable('sms', ['time', 'phone', 'message'], arr(j.sms).map(m => `<tr><td class="t">${esc(tm(m.ts))}</td><td class="t">${esc(m.phone)}</td><td class="smsbody">${esc(m.body)}</td></tr>`), 3));
  safe(() => setTable('audit', ['time', 'session', 'tool', 'result'],
    arr(j.audit).map(a => `<tr><td class="t">${esc(tm(a.ts))}</td><td class="t">${esc(a.session || a.customer_id || '—')}</td><td>${esc(a.tool)}<br><code>${esc(a.args)}</code></td><td class="${a.outcome === 'ok' ? 'st-ok' : /error|fail|denied|block/i.test(String(a.outcome)) ? 'st-bad' : 'st-pend'}">${esc(a.outcome)}</td></tr>`), 4));
  safe(() => setTable('tickets', ['#', 'customer', 'kind', 'priority', 'summary', 'status'],
    arr(j.tickets).map(t => `<tr><td class="t">${esc(t.id)}</td><td>${esc(t.customer_id)}</td><td>${esc(t.kind)}</td><td>${esc(t.priority)}</td><td>${esc(t.summary)}</td><td>${esc(t.status)}</td></tr>`), 6));
  safe(() => setTable('cards', ['card', 'owner', 'product', 'status'],
    arr(j.cards).map(c => `<tr><td class="t">${esc(c.no)}</td><td>${esc(c.customer_id)}</td><td>${esc(c.product)}</td><td class="${c.status === 'frozen' ? 'st-bad' : 'st-ok'}">${esc(c.status === 'frozen' ? '已凍結 frozen' : c.status === 'active' ? '正常 active' : c.status)}</td></tr>`), 4));
  safe(() => setTable('custs', ['id', 'name', 'segment', 'tags', 'RFM'],
    arr(j.customers).map(c => { const r = c.rfm || {}; return `<tr><td class="t">${esc(c.id)}</td><td>${esc(c.name)}</td><td>${esc(c.segment)}</td><td class="mut">${esc(c.tags)}</td><td class="t">R${esc(r.R)} F${esc(r.F)} M${esc(r.M)}</td></tr>`; }), 5));
  ['appr', 'payees', 'consents', 'sms', 'audit', 'tickets', 'cards', 'custs'].forEach(k => count(arr(j[{ appr:'approvals', custs:'customers' }[k] || k]).length, 'n-' + k));
}

// ---------- cash-flow chart (hand-drawn SVG, colours from tokens) ----------
function seriesOf(f) {
  if (!f || typeof f !== 'object') return null;
  const pts = [];
  const start = Number(f.start_cash);
  const m = arr(f.monthly);
  if (isFinite(start) && !m.some(p => Number(p.day) === 0)) pts.push({ day: 0, bal: start });
  m.forEach(p => { const d = Number(p.day), b = Number(p.balance); if (isFinite(d) && isFinite(b)) pts.push({ day: d, bal: b }); });
  pts.sort((a, b) => a.day - b.day);
  return pts.length ? pts : null;
}
const fmtM = v => { const a = Math.abs(v); const s = a >= 1e6 ? (a / 1e6).toFixed(a % 1e6 ? 2 : 0).replace(/\.?0+$/, '') + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : String(Math.round(a)); return (v < 0 ? '−' : '') + s; };
let lastDraw = null;
let rsT; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (lastDraw) drawChart(...lastDraw); }, 150); });
function drawChart(base, delay) {
  const S = [{ pts: base, stroke: 'var(--purple)', text: 'var(--purple-dark)', name: '準時 on-time' },
             { pts: delay, stroke: 'var(--danger)', text: 'var(--danger)', name: '延遲 50% delay' }].filter(s => s.pts);
  if (!S.length) { $('cfchart').innerHTML = '<div class="empty">預測暫無資料 Forecast unavailable</div>'; return; }
  const cw = ($('cfchart').clientWidth || 720); const W = Math.max(340, Math.min(900, cw)), H = W < 520 ? 240 : 260, L = 52, R = W < 520 ? 112 : 150, T = 16, B = 34;
  lastDraw = [base, delay];
  const all = S.flatMap(s => s.pts);
  const maxD = Math.max(90, ...all.map(p => p.day));
  let lo = Math.min(0, ...all.map(p => p.bal)), hi = Math.max(0, ...all.map(p => p.bal));
  const step = (() => { const raw = (hi - lo) / 4 || 1; const mag = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw); })();
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
  const x = d => L + (d / maxD) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const X1 = W - R;
  let g = '';
  // grid + y labels
  for (let v = lo; v <= hi + 1e-6; v += step) {
    if (Math.abs(v) < 1e-6) continue;
    g += `<line x1="${L}" x2="${X1}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--border)"/>` +
         `<text x="${L - 10}" y="${y(v) + 4}" font-size="12" text-anchor="end" style="fill:var(--ink-3)">${fmtM(v)}</text>`;
  }
  // shortfall: area below zero under each series, clipped to the negative band
  if (lo < 0) {
    g += `<clipPath id="neg"><rect x="${L}" y="${y(0)}" width="${X1 - L}" height="${y(lo) - y(0)}"/></clipPath>`;
    const worst = S[S.length - 1];
    const area = 'M' + x(worst.pts[0].day) + ' ' + y(0) + ' ' + worst.pts.map(p => 'L' + x(p.day).toFixed(1) + ' ' + y(p.bal).toFixed(1)).join(' ') + ' L' + x(worst.pts[worst.pts.length - 1].day) + ' ' + y(0) + 'Z';
    g += `<path d="${area}" clip-path="url(#neg)" style="fill:var(--shortfall)"/>`;
    g += `<text x="${L + 8}" y="${y(lo) - 8}" font-size="12" style="fill:var(--danger)">資金缺口 cash shortfall</text>`;
  }
  // x axis labels
  [0, 30, 60, 90].filter(d => d <= maxD).forEach(d => {
    if (W < 520) { g += `<text x="${x(d)}" y="${H - B + 22}" font-size="12" text-anchor="middle" style="fill:var(--ink-3)">${d ? 'day ' + d : '今天'}</text>`; return; }
    g += `<text x="${x(d)}" y="${H - B + 22}" font-size="12" text-anchor="${d === 0 ? 'start' : 'middle'}" style="fill:var(--ink-3)">${d === 0 ? '今天 today' : '第 ' + d + ' 天 day ' + d}</text>`;
  });
  // zero line in ink
  g += `<line x1="${L}" x2="${X1}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--ink)" stroke-width="1.25"/>` +
       `<text x="${L - 10}" y="${y(0) + 4}" font-size="12" font-weight="600" text-anchor="end" style="fill:var(--ink)">0</text>`;
  // series with direct end labels
  const lastY = [];
  S.forEach(s => {
    const d = s.pts.map((p, i) => (i ? 'L' : 'M') + x(p.day).toFixed(1) + ' ' + y(p.bal).toFixed(1)).join(' ');
    g += `<path d="${d}" fill="none" style="stroke:${s.stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    s.pts.forEach(p => { g += `<circle cx="${x(p.day)}" cy="${y(p.bal)}" r="3.5" style="fill:var(--card);stroke:${s.stroke}" stroke-width="2"><title>${esc(s.name)} · day ${p.day}: NT$ ${Math.round(p.bal).toLocaleString('en-US')}</title></circle>`; });
    const last = s.pts[s.pts.length - 1];
    let ly = y(last.bal); lastY.forEach(o => { if (Math.abs(o - ly) < 34) ly = o + (ly >= o ? 34 : -34); }); lastY.push(ly);
    const lx = x(last.day) + 12;
    g += `<text x="${lx}" y="${ly - 3}" font-size="12" style="fill:${s.text}">${esc(s.name)}</text>` +
         `<text x="${lx}" y="${ly + 14}" font-size="15" font-weight="600" style="fill:${s.text};font-variant-numeric:tabular-nums">NT$ ${esc(fmtM(last.bal))}</text>`;
  });
  $('cfchart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="90 天現金流預測 90-day cash-flow forecast: ${S.map(s => s.name + ' NT$ ' + fmtM(s.pts[s.pts.length - 1].bal)).join(', ')}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${g}</svg>`;
}
async function getForecast(sc) {
  try { const r = await fetch('/api/forecast?scenario=' + sc); if (!r.ok) return null; return await r.json(); } catch (e) { return null; }
}
async function refreshForecast() {
  const [b, d] = await Promise.all([getForecast('base'), getForecast('delay50')]);
  try {
    drawChart(seriesOf(b), seriesOf(d));
    const neg = d && d.first_negative_day;
    $('cfmeta').textContent = neg ? `· 延遲情境第 ${neg} 天轉負 goes negative on day ${neg}` : '';
  } catch (e) { console.warn(e); }
}


refresh(); setInterval(refresh, 2500);
refreshForecast(); setInterval(refreshForecast, 10000);
