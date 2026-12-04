/* /console : the bank admin panel, built for desktop and projectors. Needs common.js and qr.js. */

// ---------- tenant: MCP card + scan-to-join card ----------
(async () => {
  const w = await whoami();
  if (!w) return;
  if (w.mcp_url) { $('mcpurl').textContent = w.mcp_url; $('mcpurl').title = w.mcp_url; $('mcpaudio').textContent = w.mcp_url + '/audio'; }
  const url = joinUrl(w);
  if (url) { renderQR($('joinqr'), url); $('joinurl').textContent = url.replace(/^https?:\/\//, ''); $('joinurl').href = url; }
})();
$('copy').onclick = () => { const u = $('mcpurl').textContent; if (u && u !== '—') copyText($('copy'), u); };
$('copyaudio').onclick = () => { const u = $('mcpaudio').textContent; if (u && u !== '—') copyText($('copyaudio'), u); };
$('copyjoin').onclick = () => { const u = joinUrl(WHO); if (u) copyText($('copyjoin'), u); };
$('reset').onclick = async () => {
  if (!confirm('重設示範銀行？所有交易與紀錄會清除。Reset the demo bank? All activity is cleared.')) return;
  try { await fetch('/api/reset', { method:'POST' }); } catch (e) {}
  seen.clear(); first = true; refresh(); refreshForecast(); refreshCR();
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

function autoTable(id, rows, prefer, nId) {
  count(rows.length, nId);
  if (!rows.length) { setTable(id, null, [], 1); return; }
  const keys = prefer.filter(k => rows.some(r => r[k] != null && r[k] !== '')).slice(0, 7);
  const cols = keys.length ? keys : Object.keys(rows[0]).slice(0, 6);
  setTable(id, cols.map(k => k === 'amount' ? [k, 'num'] : k), rows.slice(0, 50).map(r => '<tr>' + cols.map(k => {
    const v = r[k];
    if (k === 'amount') return `<td class="num">${ntd(v)}</td>`;
    if (/^(ts|created|updated|executed_at)$/.test(k)) return `<td class="t">${esc(tm(v))}</td>`;
    if (k === 'status') return `<td class="${/fail|reject|block/.test(String(v)) ? 'st-bad' : /done|ok|executed|approved|complete|active/.test(String(v)) ? 'st-ok' : 'st-pend'}">${esc(v)}</td>`;
    if (/account/.test(k)) return `<td class="t">${esc(mask(v))}</td>`;
    return `<td>${esc(typeof v === 'object' && v ? JSON.stringify(v) : v)}</td>`;
  }).join('') + '</tr>'), cols.length);
}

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
      return `<tr><td>${esc(p.name)}<div class="mut sm">${esc(p.channel === 'branch' ? '臨櫃約定 branch' : p.channel === 'online' ? '網路約定 online' : p.channel || '')}${p.bank_code ? ' · ' + esc(p.bank_code) : ''} · ${esc(p.customer_id || '')}</div></td><td class="t">${esc(mask(p.account ?? p.account_masked))}</td><td class="t">${esc(eff || '—')}</td><td class="${st[0]} nowrap">${esc(st[1])}</td></tr>`; }), 4);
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
  safe(() => autoTable('transfers', arr(j.transfers), ['id', 'ts', 'created', 'customer_id', 'from_account', 'payee', 'to_account', 'payee_account', 'amount', 'channel', 'status'], 'n-transfers'));
  safe(() => autoTable('securities', arr(j.securities_applications), ['id', 'customer_id', 'status', 'risk_profile', 'settlement_account', 'created', 'updated'], 'n-securities'));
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

// ---------- 待審核變更 Change requests: fast lane / full review / done ----------
const CR_STATUS = { pending:['warn', '待審核 pending'], accepted:['on', '已核准 accepted'], executed:['on', '已生效 executed'], rejected:['bad', '已退回 rejected'], failed:['bad', '執行失敗 failed'] };
const CR_SOURCE = { staff_required:'需行員核准 staff required', policy_review:'閘道轉人工覆核 policy review', protective_post_review:'保護措施已執行，事後覆核 protective, post-review', qa_sample:'抽樣查核 QA sample' };
const OUTCOME = { accepted_as_is:['on', '原樣核准 as-is'], accepted_with_edits:['warn', '修改後核准 edited'], rejected:['bad', '退回 rejected'] };
const ROLE = { customer:'客戶 Customer', agent:'AI 行員 Agent', tool:'工具 Tool', system:'系統 System', clerk:'行員 Officer' };
const FIELD_MAP = { to_bank_code:'銀行代碼 bank', to_account:'轉入帳號 account', memo:'附言 memo', block_sms:'簡訊行銷 SMS', block_line:'LINE 行銷', block_email:'Email 行銷', block_app_push:'App 推播 push', block_messenger:'Messenger 行銷', block_cross_sell:'共同行銷 cross-sell', months:'期間 months', rate_type:'利率 rate type', new_phone:'新電話 phone', phone:'電話 phone', email:'Email', card_last4:'卡號末四碼 card' };
const FIELD = new Proxy({ amount:'金額 amount', payee:'收款人 payee', payee_account:'收款帳號 account', account:'帳號 account', card_no:'卡號 card', card:'卡號 card', deposit_id:'定存 deposit', channel:'通路 channel', channels:'通路 channels', purpose:'用途 purpose' }, { get: (t, k) => { if (typeof k !== 'string') return undefined; const base = k.replace(/^(changes|args|params)\./, ''); return t[base] || FIELD_MAP[base] || (base !== k ? base : undefined); } });
const crPill = st => { const [c, w] = CR_STATUS[st] || ['off', String(st ?? '')]; return `<span class="pill status ${c}"><i class="dot"></i>${esc(w)}</span>`; };
const asObj = v => { if (v == null || v === '') return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return v; } };
const fmtField = (k, v) => (k === 'amount' && isFinite(Number(v))) ? ntd(v) : (typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? '—'));
const isQA = q => q.source === 'qa_sample';
const laneOf = q => q.lane === 'fast' ? 'fast' : 'full';
const isOpen = q => q.status === 'pending' || (isQA(q) && !q.outcome && q.status === 'executed');
let crTab = 'fast', crRows = [], crOpen = null, crAwait = [];

document.querySelectorAll('#crq .seg button').forEach(b => b.onclick = () => {
  crTab = b.dataset.f;
  document.querySelectorAll('#crq .seg button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  renderCR();
});

// ▶ evidence clip: plays the first 5 s of the customer's recording
const player = new Audio(); let playBtn = null, playTimer = null;
function stopClip() { try { player.pause(); } catch (e) {} clearTimeout(playTimer); if (playBtn) { playBtn.classList.remove('on'); playBtn.querySelector('use').setAttribute('href', '#i-play'); } playBtn = null; }
function playClip(btn) {
  const same = playBtn === btn; stopClip(); if (same) return;
  playBtn = btn; btn.classList.add('on'); btn.querySelector('use').setAttribute('href', '#i-stop');
  player.src = '/api/audio/' + encodeURIComponent(btn.dataset.audio); player.currentTime = 0;
  player.play().catch(() => stopClip());
  playTimer = setTimeout(stopClip, 5000); player.onended = stopClip;
}
document.addEventListener('click', e => { const b = e.target.closest('.clipbtn'); if (b) { e.preventDefault(); e.stopPropagation(); playClip(b); } });
const clipBtn = id => id != null && id !== '' ? `<button type="button" class="clipbtn" data-audio="${esc(id)}" aria-label="播放 5 秒錄音 Play 5 s of the recording">${icon('play')}<span>5s</span></button>` : '';
const quoteHtml = ev => `<div class="ev-q"><span class="ev-f">${esc(FIELD[ev.field] || ev.field)}</span><q>${esc(ev.quote)}</q>${clipBtn(ev.audio_id)}<span class="ev-t">${esc(tm(ev.ts))}</span></div>`;
function checksSummary(q) {
  const c = arr(q.checks); if (!c.length) return '';
  const ok = c.filter(x => x.pass).length, all = ok === c.length;
  return `<span class="chk ${all ? 'ok' : 'bad'}" title="${esc(c.map(x => (x.pass ? '✓ ' : '✗ ') + (x.label_zh || x.id)).join('\n'))}">${icon(all ? 'check' : 'x')}${ok}/${c.length} ${all ? '檢核通過 checks passed' : '檢核未過 checks failed'}</span>`;
}
const qaMark = q => isQA(q) ? '<span class="pill qa">抽樣查核 QA sample</span>' : '';

function fastCard(q) {
  const ev = arr(q.evidence).slice(0, 3);
  return `<article class="fcard" data-id="${esc(q.id)}">
    <div class="fc-h"><span class="t">#${esc(q.id)}</span><code class="act">${esc(q.action)}</code>${qaMark(q)}<span class="sp"></span><span class="t">${esc(tm(q.created))}</span></div>
    <p class="fc-sum">${esc(q.summary)}</p>
    <div class="fc-chk">${checksSummary(q)}<span class="lane fast">快速 fast lane</span></div>
    <div class="fc-ev">${ev.map(quoteHtml).join('') || '<p class="mut sm">無證據 No evidence</p>'}</div>
    <div class="fc-f"><button type="button" class="btn secondary sm-btn" data-act="open">詳情 Details</button><span class="sp"></span>${q.status === 'pending' ? `<button type="button" class="btn primary sm-btn" data-act="accept">${icon('check')}核准 Approve</button>` : `<span class="mut sm">${esc(CR_STATUS[q.status] ? CR_STATUS[q.status][1] : q.status)}</span>`}</div>
    <div class="dr-result" role="status"></div>
  </article>`;
}
function fullRow(q) {
  const mm = arr(q.mismatches);
  return `<article class="frow" data-id="${esc(q.id)}" tabindex="0">
    <div class="fr-main"><div class="fc-h"><span class="t">#${esc(q.id)}</span><code class="act">${esc(q.action)}</code>${qaMark(q)}<span class="mut sm">${esc(CR_SOURCE[q.source] || q.source || '')}</span></div>
      <p class="fc-sum">${esc(q.summary)}</p>
      <div class="reasons-row">${mm.map(m => `<span class="mm">${icon('x')}${esc(FIELD[m.field] || m.field)}：客戶說 ${esc(m.said)} ≠ 動作 ${esc(fmtField(m.field, m.action))}</span>`).join('')}${arr(q.risk_flags).map(f => `<span class="lr" title="${esc(f.detail || f.en || '')}">${esc(f.zh || f.code)}</span>`).join('')}${(() => { const n = arr(q.lane_reasons).length - arr(q.risk_flags).length - mm.length; return n > 0 ? `<span class="lr more">+${n} 項原因 more</span>` : ''; })()}</div></div>
    <div class="fr-side">${checksSummary(q)}${crPill(q.status)}<span class="open">覆核 Review →</span></div>
  </article>`;
}
function doneRow(q) {
  const [c, w] = OUTCOME[q.outcome] || CR_STATUS[q.status] || ['off', q.status];
  return `<tr class="click" data-id="${esc(q.id)}" tabindex="0"><td class="t">${esc(q.id)}</td><td><code class="act">${esc(q.action)}</code> ${qaMark(q)}</td><td>${esc(q.summary)}</td><td><span class="pill status ${c}"><i class="dot"></i>${esc(w)}</span></td><td>${esc(q.reviewer || '—')}</td><td class="t">${esc(tm(q.reviewed_at))}</td></tr>`;
}
function renderCR() {
  const open = crRows.filter(isOpen), fast = open.filter(q => laneOf(q) === 'fast'), full = open.filter(q => laneOf(q) === 'full'), done = crRows.filter(q => !isOpen(q));
  $('n-fast').textContent = fast.length; $('n-full').textContent = full.length; $('n-done').textContent = done.length;
  const body = $('crq-body');
  const awaitNote = crAwait.length ? `<p class="await">${icon('clock')}另有 ${crAwait.length} 筆付款待客戶在 App 放行 · ${crAwait.length} payment(s) awaiting the customer's 放行: ${crAwait.slice(0, 3).map(a => esc(a.summary || a.payee || '#' + a.id)).join('；')}</p>` : '';
  if (crTab === 'fast') body.innerHTML = awaitNote + (fast.length ? `<div class="fgrid">${fast.map(fastCard).join('')}</div>` : '<p class="empty-q">沒有可快速核准的項目 Nothing in the fast lane</p>');
  else if (crTab === 'full') body.innerHTML = full.length ? `<div class="flist">${full.map(fullRow).join('')}</div>` : '<p class="empty-q">沒有需要完整覆核的項目 Nothing needs a full review</p>';
  else body.innerHTML = done.length ? `<div class="tw"><table><thead><tr><th>#</th><th>action</th><th>summary</th><th>outcome</th><th>reviewer</th><th>time</th></tr></thead><tbody>${done.map(doneRow).join('')}</tbody></table></div>` : '<p class="empty-q">尚無已處理項目 Nothing decided yet</p>';
  body.querySelectorAll('[data-id]').forEach(el => {
    const id = el.dataset.id;
    el.addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (b && b.dataset.act === 'accept') { e.stopPropagation(); quickAccept(id, el); return; }
      if (e.target.closest('.clipbtn')) return;
      openCR(id);
    });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) openCR(id); });
  });
}
let crSig = '';
async function refreshCR() {
  try {
    const r = await fetch('/api/review', { cache:'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    crRows = arr(j && j.requests).slice().sort((a, b) => Number(b.id) - Number(a.id));
    crAwait = arr(j && j.approvals);
    const sig = JSON.stringify([crRows.map(q => [q.id, q.status, q.lane, q.outcome]), crAwait.length]);
    if (sig !== crSig && !(playBtn && document.getElementById('crq-body').contains(playBtn))) { crSig = sig; renderCR(); }
    if (crOpen) { const q = crRows.find(x => String(x.id) === crOpen); if (q && $('dr-status')) $('dr-status').innerHTML = crPill(q.status); }
  } catch (e) {}
}
async function postDecision(id, accept, edits, reviewer, note) {
  const body = { accept, reviewer: reviewer || '行員 A' };
  if (note) body.note = note;
  if (edits && Object.keys(edits).length) body.edits = edits;
  const r = await fetch(`/api/review/${encodeURIComponent(id)}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  const st = j.error === 'EDIT_BLOCKED' ? '修改後被閘道阻擋 edit blocked by the gateway' : j.status || (j.request && j.request.status) || (j.error ? String(j.error) : '') || (r.ok ? (accept ? 'accepted' : 'rejected') : 'error ' + r.status);
  return { ok: r.ok && !j.error && !/fail|error|blocked/.test(st), st, j };
}
async function quickAccept(id, card) {
  const b = card.querySelector('[data-act="accept"]'); if (b) b.disabled = true;
  const res = card.querySelector('.dr-result');
  try {
    const { ok, st, j } = await postDecision(id, true, null, $('dr-reviewer').value.trim());
    res.className = 'dr-result ' + (ok ? 'good' : 'bad');
    res.innerHTML = icon(ok ? 'check' : 'x') + `<span>${esc(ok ? '已核准 Approved' : '未完成 Not done')} · ${esc(st)}${j.error ? ' · ' + esc(j.error) : ''}</span>`;
    if (!ok && b) b.disabled = false;
  } catch (e) { res.className = 'dr-result bad'; res.textContent = String(e); if (b) b.disabled = false; }
  setTimeout(() => { refreshCR(); refresh(); refreshStats(); }, 600);
}

// ---------- drawer: one request in depth ----------
function fmtVal(v) {
  if (v == null || v === '') return '<span class="mut">—</span>';
  if (typeof v === 'object') { try { return `<code>${esc(JSON.stringify(v))}</code>`; } catch (e) {} }
  return esc(v);
}
function diffHtml(before, after) {
  const b = asObj(before), a = asObj(after);
  if ((b == null || typeof b !== 'object') && (a == null || typeof a !== 'object')) {
    return `<div class="diff1"><div><span class="k">變更前 Before</span><div class="before">${fmtVal(b)}</div></div><div class="arrow" aria-hidden="true">→</div><div><span class="k">變更後 After</span><div class="after">${fmtVal(a)}</div></div></div>`;
  }
  const keys = [...new Set([...Object.keys(b || {}), ...Object.keys(a || {})])];
  return `<table class="difft"><thead><tr><th>欄位 field</th><th>變更前 before</th><th></th><th>變更後 after</th></tr></thead><tbody>${keys.map(k => {
    const bv = b ? b[k] : undefined, av = a ? a[k] : undefined;
    const changed = JSON.stringify(bv) !== JSON.stringify(av);
    return `<tr class="${changed ? 'chg' : ''}"><td class="t">${esc(k)}</td><td class="before">${fmtVal(bv)}</td><td class="arrow">${changed ? '→' : ''}</td><td class="after">${fmtVal(av)}${changed ? ' <span class="chgw">變更 changed</span>' : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function transcriptHtml(lines, mark) {
  lines = arr(lines);
  if (!lines.length) return '<p class="mut sm">此工作階段沒有對話紀錄 No transcript for this session.</p>';
  return `<ol class="tl">${lines.map(l => {
    const role = String(l.role || 'system');
    const audio = l.audio_id != null && l.audio_id !== '' ? `<div class="clip"><span class="rec-tag"><i class="rdot"></i>錄音 recording #${esc(l.audio_id)}</span><audio controls preload="none" src="/api/audio/${encodeURIComponent(l.audio_id)}"></audio></div>` : '';
    const hit = mark && mark.has(String(l.id)) ? ' hit' : '';
    return `<li class="tl-${esc(role)}${hit}"><div class="tl-h"><span class="who">${esc(ROLE[role] || role)}</span>${l.channel ? `<span class="ch">${esc(l.channel === 'voice' ? '語音 voice' : l.channel)}</span>` : ''}<span class="sp"></span><span class="t">${esc(tm(l.ts))}</span></div><div class="tl-x">${esc(l.text)}</div>${audio}</li>`;
  }).join('')}</ol>`;
}
function logsHtml(logs) {
  let audit = [], gw = [];
  if (Array.isArray(logs)) logs.forEach(r => (r && r.decision ? gw : audit).push(r));
  else if (logs && typeof logs === 'object') { audit = arr(logs.audit); gw = arr(logs.gateway || logs.gateway_log); }
  const g = gw.length ? `<table class="mini"><thead><tr><th>time</th><th>action</th><th>decision</th><th>reasons</th></tr></thead><tbody>${gw.map(x => `<tr><td class="t">${esc(tm(x.ts))}</td><td><code class="act">${esc(x.action)}</code></td><td>${decBadge(x)}</td><td class="reasons">${esc(list(x.reasons))}</td></tr>`).join('')}</tbody></table>` : '<p class="mut sm">無閘道紀錄 No gateway rows.</p>';
  const a = audit.length ? `<table class="mini"><thead><tr><th>time</th><th>tool</th><th>result</th></tr></thead><tbody>${audit.map(x => `<tr><td class="t">${esc(tm(x.ts))}</td><td>${esc(x.tool)}<br><code>${esc(typeof x.args === 'string' ? x.args : JSON.stringify(x.args ?? ''))}</code></td><td class="${x.outcome === 'ok' ? 'st-ok' : 'st-pend'}">${esc(x.outcome)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut sm">無稽核紀錄 No audit rows.</p>';
  return `<h4>風控閘道 Gateway</h4>${g}<h4>稽核紀錄 Audit</h4>${a}`;
}
function fieldsHtml(q, editable) {
  const params = asObj(q.params) || (typeof asObj(q.after) === 'object' ? asObj(q.after) : null) || {};
  const ev = arr(q.evidence), mm = arr(q.mismatches), miss = arr(q.missing_evidence).map(String);
  const keys = [...new Set([...Object.keys(params), ...ev.map(e => e.field), ...mm.map(m => m.field)])].filter(k => k !== 'session_id');
  if (!keys.length) return '<p class="mut sm">無欄位 No fields</p>';
  return `<div class="fields">${keys.map(k => {
    const v = params[k], m = mm.find(x => x.field === k), evs = ev.filter(e => e.field === k);
    const num = typeof v === 'number';
    const input = editable && (typeof v !== 'object' || v === null)
      ? `<input class="fin${m ? ' bad' : ''}" data-k="${esc(k)}" data-num="${num ? 1 : 0}" data-orig="${esc(v ?? '')}" value="${esc(v ?? '')}" ${num ? 'inputmode="numeric"' : ''} aria-label="${esc(FIELD[k] || k)}">`
      : `<div class="fval">${fmtVal(v)}</div>`;
    const status = m ? `<div class="fmm">${icon('x')}客戶說 said <b>${esc(m.said)}</b> · 動作 action <b>${esc(fmtField(k, m.action))}</b></div>`
      : miss.includes(k) ? '<div class="fmiss">無對話證據 no evidence in the conversation</div>'
      : evs.length ? '' : '';
    return `<div class="frow2${m ? ' bad' : ''}"><label class="fk">${esc(FIELD[k] || k)}${num && k === 'amount' && isFinite(v) ? `<span class="mut sm">${ntd(v)}</span>` : ''}</label><div class="fv">${input}${status}</div><div class="fev">${evs.map(quoteHtml).join('') || (m || miss.includes(k) ? '' : '<span class="mut sm">—</span>')}</div></div>`;
  }).join('')}</div>`;
}
function checksHtml(q) {
  const c = arr(q.checks); if (!c.length) return '<p class="mut sm">—</p>';
  return `<ul class="checks">${c.map(x => `<li class="${x.pass ? 'ok' : 'bad'}">${icon(x.pass ? 'check' : 'x')}<span>${esc(x.label_zh || x.id)} <span class="mut">${esc(x.label_en || '')}</span>${x.detail ? `<span class="det">${esc(x.detail)}</span>` : ''}</span></li>`).join('')}</ul>`;
}
function openCR(id) {
  const q = crRows.find(x => String(x.id) === String(id)); if (!q) return;
  stopClip();
  crOpen = String(id);
  const g = asObj(q.gateway) || {};
  const pending = q.status === 'pending';
  const full = laneOf(q) === 'full';
  const mm = arr(q.mismatches), miss = arr(q.missing_evidence), rf = arr(q.risk_flags);
  const lr = arr(q.lane_reasons).filter(r => !rf.some(f => f.zh && String(r).includes(f.zh)) && !(mm.length && /^不一致|Mismatch/.test(String(r))));
  const hits = new Set(arr(q.evidence).map(e => String(e.interaction_id)));
  const banner = full && (mm.length || lr.length || miss.length || rf.length) ? `<div class="banner">${icon('shield')}<div><b>需要完整覆核 Full review needed</b><ul>${mm.map(m => `<li class="mmli">金額／欄位不符 mismatch · ${esc(FIELD[m.field] || m.field)}：客戶說 <b>${esc(m.said)}</b>，動作為 <b>${esc(fmtField(m.field, m.action))}</b></li>`).join('')}${miss.map(f => `<li>缺少證據 no evidence · ${esc(FIELD[f] || f)}</li>`).join('')}${rf.map(f => `<li><b>${esc(f.zh || f.code)}</b> ${esc(f.en || '')}${f.detail ? ' · ' + esc(f.detail) : ''}</li>`).join('')}${lr.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div></div>` : '';
  $('dr-title').innerHTML = `#${esc(q.id)} · <code class="act">${esc(q.action)}</code>`;
  $('dr-body').innerHTML = `
    <section><div class="dr-meta"><span id="dr-status">${crPill(q.status)}</span><span class="lane ${full ? 'full' : 'fast'}">${full ? '完整覆核 full review' : '快速 fast lane'}</span>${qaMark(q)}<span class="mut sm">${esc(CR_SOURCE[q.source] || q.source || '')}</span><span class="sp"></span><span class="t">${esc(q.customer_id || '')}${q.customer_age != null ? ` · ${esc(q.customer_age)} 歲` : ''} · ${esc(tm(q.created))}</span></div>
      <p class="dr-sum">${esc(q.summary)}</p>${banner}</section>
    <section><h3>欄位與證據 Fields and evidence ${pending && full ? '<span class="mut sm">可修改 editable</span>' : ''}</h3>${fieldsHtml(q, pending)}</section>
    <section><h3>程式檢核 Checks ${checksSummary(q)}</h3>${checksHtml(q)}</section>
    ${q.before != null || q.after != null ? `<section><h3>變更內容 Change</h3>${diffHtml(q.before, q.after)}</section>` : ''}
    <section><h3>風控閘道決策 Gateway decision</h3><div class="dr-gw">${g.decision ? decBadge(g, { risk:true }) : '<span class="mut sm">—</span>'}<span class="why">${esc(list(g.reasons))}</span></div>${q.llm_check ? `<p class="sm mut">LLM 交叉檢查 cross-check: ${esc(typeof q.llm_check === 'string' ? q.llm_check : JSON.stringify(q.llm_check))}</p>` : ''}</section>
    <section><details ${full ? '' : 'open'}><summary>展開完整對話 Show full transcript <span class="n">${arr(q.transcript).length || ''}</span></summary>${transcriptHtml(q.transcript, hits)}</details></section>
    <section><details><summary>工作階段紀錄 Session logs</summary>${logsHtml(q.logs)}</details></section>
    ${!pending ? `<section><h3>審核結果 Review</h3><p class="sm">${q.outcome ? `<span class="pill status ${(OUTCOME[q.outcome] || ['off'])[0]}"><i class="dot"></i>${esc((OUTCOME[q.outcome] || [0, q.outcome])[1])}</span> ` : ''}${esc(q.reviewer || '')} ${esc(tm(q.reviewed_at))} ${esc(q.review_note || '')}</p>${q.result ? `<code>${esc(typeof q.result === 'string' ? q.result : JSON.stringify(q.result))}</code>` : ''}</section>` : ''}`;
  $('dr-foot').hidden = !pending;
  $('dr-result').className = 'dr-result'; $('dr-result').textContent = '';
  $('dr-accept').disabled = $('dr-reject').disabled = false;
  const syncAccept = () => { const n = Object.keys(collectEdits()).length; $('dr-accept').lastChild.textContent = n ? `核准（含 ${n} 項修改）Accept with edits` : '核准 Accept'; };
  $('dr-body').querySelectorAll('.fin').forEach(i => i.addEventListener('input', () => { i.classList.toggle('edited', i.value !== i.dataset.orig); syncAccept(); }));
  syncAccept();
  $('drawer').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false'); $('scrim').hidden = false;
  document.body.classList.add('drawer-open');
  setTimeout(() => $('dr-close').focus(), 50);
}
function collectEdits() {
  const e = {};
  $('dr-body').querySelectorAll('.fin').forEach(i => {
    if (i.value === i.dataset.orig) return;
    const raw = i.value.trim();
    e[i.dataset.k] = i.dataset.num === '1' && raw !== '' && isFinite(Number(raw.replace(/,/g, ''))) ? Number(raw.replace(/,/g, '')) : raw;
  });
  return e;
}
function closeCR() {
  crOpen = null; stopClip();
  $('drawer').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true'); $('scrim').hidden = true;
  document.body.classList.remove('drawer-open');
  $('dr-body').querySelectorAll('audio').forEach(a => { try { a.pause(); } catch (e) {} });
}
$('dr-close').onclick = closeCR; $('scrim').onclick = closeCR;
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (crOpen) closeCR(); else if (!$('takeover').hidden) closeTakeover(); } });
async function decideCR(accept) {
  const id = crOpen; if (!id) return;
  $('dr-accept').disabled = $('dr-reject').disabled = true;
  const res = $('dr-result');
  try {
    const edits = accept ? collectEdits() : null;
    const { ok, st, j } = await postDecision(id, accept, edits, $('dr-reviewer').value.trim(), $('dr-note').value.trim());
    res.className = 'dr-result ' + (ok ? (accept ? 'good' : 'neutral') : 'bad');
    let detail = j.error === 'EDIT_BLOCKED' && j.gateway ? list(j.gateway.reasons) : (j.result ?? j.approval ?? j.detail ?? j.message);
    detail = detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '';
    const n = edits ? Object.keys(edits).length : 0;
    res.innerHTML = icon(ok ? 'check' : 'x') + `<span>${esc(ok ? (accept ? (n ? `已核准（含 ${n} 項修改）Accepted with edits` : '已核准 Accepted') : '已退回 Rejected') : '未完成 Not done')} · ${esc(st)}${detail ? '\n' + esc(detail.slice(0, 400)) : ''}</span>`;
    if (j.gateway && j.error) res.insertAdjacentHTML('beforeend', decBadge(j.gateway, { risk:true }));
    if (ok) $('dr-status').innerHTML = crPill(st); else $('dr-accept').disabled = $('dr-reject').disabled = false;
  } catch (e) { res.className = 'dr-result bad'; res.textContent = String(e); $('dr-accept').disabled = $('dr-reject').disabled = false; }
  refreshCR(); refresh(); refreshStats();
}
$('dr-accept').onclick = () => decideCR(true);
$('dr-reject').onclick = () => decideCR(false);

// ---------- AI 修正率 Correction rate ----------
const AUTONOMY = { auto:['on', '自動 auto'], one_click:['warn', '一鍵核准 one-click'], human_led:['bad', '人工主導 human-led'] };
const pct = (n, d) => d ? Math.round(n / d * 100) : 0;
async function refreshStats() {
  try {
    const r = await fetch('/api/review/stats', { cache:'no-store' }); if (!r.ok) return;
    const j = await r.json();
    const rows = Array.isArray(j) ? j : arr(j && (j.stats || j.actions));
    setTable('corrt', ['動作 action', ['decided', 'num'], '原樣 / 修改 / 退回 as-is / edited / rejected', ['修正率 rate', 'num'], '自主層級 autonomy', '建議 recommendation'],
      rows.map(s => {
        const d = Number(s.decided) || 0, a = Number(s.accepted_as_is) || 0, e = Number(s.accepted_with_edits) || 0, x = Number(s.rejected) || 0;
        const rate = s.correction_rate != null ? Number(s.correction_rate) : (d ? (e + x) / d : 0);
        const [ac, aw] = AUTONOMY[s.autonomy] || ['off', s.autonomy || '—'];
        const simN = Number(s.simulated_decided) || 0, live = s.live_decided != null ? Number(s.live_decided) : null;
        const sim = s.simulated || simN ? `<span class="pill demo" title="${esc(s.simulated_label || '模擬試行資料（示範）')}">示範</span>` : '';
        const rec = String(s.recommendation || '');
        return `<tr><td><code class="act">${esc(s.action)}</code> ${sim}</td><td class="num">${d}${simN ? `<div class="barlbl">模擬 ${simN}${live != null ? ' + 實際 ' + live : ''}</div>` : ''}</td>
          <td><div class="bar" role="img" aria-label="原樣 ${pct(a, d)}%，修改 ${pct(e, d)}%，退回 ${pct(x, d)}%"><i class="b-a" style="width:${pct(a, d)}%"></i><i class="b-e" style="width:${pct(e, d)}%"></i><i class="b-x" style="width:${pct(x, d)}%"></i></div>
            <div class="barlbl">原樣 ${pct(a, d)}% · 修改 ${pct(e, d)}% · 退回 ${pct(x, d)}%</div></td>
          <td class="num ${rate > 0.1 ? 'st-bad' : rate < 0.02 && d ? 'st-ok' : ''}">${(rate * 100).toFixed(1)}%</td>
          <td><span class="pill status ${ac}"><i class="dot"></i>${esc(aw)}</span></td>
          <td class="${/提升/.test(rec) ? 'st-ok' : /降低/.test(rec) ? 'st-bad' : 'mut'}">${esc(rec || '維持 keep')}</td></tr>`;
      }), 6);
  } catch (e) {}
}

// ---------- 對話 Sessions + clerk takeover ----------
let toSid = null, toDraftId = null, toDraftDirty = false; const sessInfo = new Map();
async function refreshSessions() {
  try {
    const r = await fetch('/api/sessions', { cache:'no-store' }); if (!r.ok) return;
    const j = await r.json();
    const rows = Array.isArray(j) ? j : arr(j && j.sessions);
    count(rows.length, 'n-sess'); rows.forEach(r => sessInfo.set(String(r.sid), r));
    $('sesslist').innerHTML = rows.length ? rows.map(s => {
      const clerk = s.mode === 'clerk';
      const last = s.last_line || s.last || {};
      const lastText = typeof last === 'string' ? last : last.text || '';
      return `<li class="${clerk ? 'clerk' : ''}"><div class="s-main"><div class="s-h"><b>${esc(s.customer_name || s.customer || s.customer_id || '未驗證 unverified')}</b><code>${esc(s.sid)}</code>${s.unread ? `<span class="pill unread">${esc(s.unread)} 未讀 unread</span>` : ''}</div>
        <div class="s-last">${esc(lastText)}</div></div>
        <span class="pill status ${clerk ? 'warn' : 'live'}"><i class="dot"></i>${clerk ? '行員主導 ' + esc(s.clerk || 'clerk') : 'AI 處理中 agent'}</span>
        <button type="button" class="btn ${clerk ? 'secondary' : 'primary'} sm-btn" data-sid="${esc(s.sid)}" data-clerk="${clerk ? 1 : 0}">${clerk ? '開啟 Open' : '接手 Take over'}</button></li>`;
    }).join('') : '<li class="empty">目前沒有對話 No live sessions</li>';
    $('sesslist').querySelectorAll('button[data-sid]').forEach(b => b.onclick = () => takeover(b.dataset.sid, b.dataset.clerk === '1'));
  } catch (e) {}
}
async function takeover(sid, already) {
  if (!already) {
    try { await fetch(`/api/sessions/${encodeURIComponent(sid)}/takeover`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ clerk: $('dr-reviewer').value.trim() || '行員 A' }) }); } catch (e) {}
  }
  toSid = sid; toDraftId = null; toDraftDirty = false;
  const info = sessInfo.get(String(sid)) || {};
  $('to-title').innerHTML = `${esc(info.customer_name || info.customer_id || '客戶 Customer')} <code class="sm mut">${esc(sid)}</code>`;
  $('to-text').value = ''; $('to-result').className = 'dr-result';
  $('takeover').hidden = false; document.body.classList.add('drawer-open');
  refreshTakeover(); refreshSessions();
}
function closeTakeover() { toSid = null; $('takeover').hidden = true; document.body.classList.remove('drawer-open'); }
$('to-close').onclick = closeTakeover;
$('to-release').onclick = async () => {
  if (!toSid) return;
  try { await fetch(`/api/sessions/${encodeURIComponent(toSid)}/release`, { method:'POST' }); } catch (e) {}
  closeTakeover(); refreshSessions();
};
$('to-text').addEventListener('input', () => { toDraftDirty = true; });
async function refreshTakeover() {
  if (!toSid) return;
  const sid = toSid;
  try {
    const [ir, sr] = await Promise.all([fetch(`/api/interactions?sid=${encodeURIComponent(sid)}`, { cache:'no-store' }), fetch(`/api/sessions/${encodeURIComponent(sid)}/suggestions`, { cache:'no-store' })]);
    if (sid !== toSid) return;
    if (ir.ok) {
      const lines = await ir.json(); const list = Array.isArray(lines) ? lines : arr(lines && (lines.interactions || lines.lines));
      const el = $('to-tl'); const atEnd = el.parentElement.scrollTop + el.parentElement.clientHeight >= el.parentElement.scrollHeight - 30;
      const html = transcriptHtml(list).replace(/^<ol class="tl">|<\/ol>$/g, '');
      if (el.dataset.sig !== String(list.length)) { el.innerHTML = list.length ? html : '<li class="mut sm">尚無對話 No lines yet</li>'; el.dataset.sig = String(list.length); if (atEnd) el.parentElement.scrollTop = el.parentElement.scrollHeight; }
    }
    if (sr.ok) {
      const sj = await sr.json(); const sugg = Array.isArray(sj) ? sj : arr(sj && sj.suggestions);
      renderSuggestions(sugg);
    }
  } catch (e) {}
}
function renderSuggestions(sugg) {
  const open = sugg.filter(s => s.status !== 'discarded').sort((a, b) => Number(b.id) - Number(a.id));
  const latest = open.find(s => s.draft_reply && s.status !== 'sent') || null;
  const el = $('to-sugg');
  const sig = JSON.stringify(open.map(s => [s.id, s.status, arr(asObj(s.actions)).length]));
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    el.innerHTML = open.length ? open.map(s => {
      const acts = arr(asObj(s.actions));
      return `<div class="sg" data-id="${esc(s.id)}"><div class="sg-h"><span class="t">${esc(tm(s.ts))}</span><span class="mut sm">建議 #${esc(s.id)}</span>${s.status && s.status !== 'open' ? `<span class="pill status off"><i class="dot"></i>${esc(s.status)}</span>` : ''}</div>
        ${s.draft_reply ? `<div class="sg-draft"><span class="k">AI 草稿 Draft reply</span><p>${esc(s.draft_reply)}</p><button type="button" class="linkbtn" data-use="${esc(s.id)}">使用此草稿 Use this draft</button></div>` : ''}
        ${acts.map((a, i) => `<div class="sg-act"><div class="sg-ah"><code class="act">${esc(a.tool || a.name || a.action)}</code>${a.gateway ? decBadge(a.gateway) : '<span class="mut sm">執行時經風控閘道 · gateway runs on execute</span>'}<span class="sp"></span><button type="button" class="btn secondary sm-btn" data-run="${esc(s.id)}" data-i="${i}">${icon('check')}執行 Execute</button></div>
          <code class="sg-args">${esc(JSON.stringify(a.args || a.input || a.params || {}))}</code>${a.why || a.reason ? `<p class="sm mut">AI 理由 why: ${esc(a.why || a.reason)}</p>` : ''}<div class="sg-res" role="status">${a.result ? (a.result.gateway ? decBadge(a.result.gateway, { risk:true }) + ' ' : '') + `<code>${esc(JSON.stringify(a.result.output ?? a.result)).slice(0, 240)}</code>` : ''}</div></div>`).join('')}
      </div>`;
    }).join('') : '<p class="mut sm">等待客戶發言，AI 會在此提出建議 · waiting for the customer; the AI suggests here.</p>';
    el.querySelectorAll('[data-use]').forEach(b => b.onclick = () => { const s = open.find(x => String(x.id) === b.dataset.use); if (s) { $('to-text').value = s.draft_reply; toDraftId = s.id; toDraftDirty = false; $('to-draftsrc').textContent = `· AI 草稿 #${s.id}`; $('to-text').focus(); } });
    el.querySelectorAll('[data-run]').forEach(b => b.onclick = () => runSuggestion(b));
  }
  if (latest && latest.draft_reply && !toDraftDirty && toDraftId !== latest.id) { $('to-text').value = latest.draft_reply; toDraftId = latest.id; $('to-draftsrc').textContent = `· AI 草稿 #${latest.id}，可修改 editable`; }
}
async function runSuggestion(b) {
  b.disabled = true;
  const res = b.closest('.sg-act').querySelector('.sg-res');
  try {
    const r = await fetch(`/api/sessions/${encodeURIComponent(toSid)}/act`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ suggestion_id: Number(b.dataset.run) || b.dataset.run, action_index: Number(b.dataset.i) }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    const out = j.output ?? j.result ?? j.error;
    res.innerHTML = `${j.gateway ? decBadge(j.gateway, { risk:true }) + ' <span class="why">' + esc(list(j.gateway.reasons)) + '</span>' : ''}${out ? `<code>${esc(typeof out === 'string' ? out : JSON.stringify(out)).slice(0, 300)}</code>` : ''}${!r.ok ? `<span class="st-bad">HTTP ${r.status}</span>` : ''}`;
    if (!r.ok) b.disabled = false;
  } catch (e) { res.textContent = String(e); b.disabled = false; }
  refresh(); refreshCR();
}
$('to-form').onsubmit = async e => {
  e.preventDefault();
  const text = $('to-text').value.trim(); if (!text || !toSid) return;
  const res = $('to-result');
  try {
    const r = await fetch(`/api/sessions/${encodeURIComponent(toSid)}/send`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(toDraftId != null ? { text, suggestion_id: toDraftId } : { text }) });
    res.className = 'dr-result ' + (r.ok ? 'good' : 'bad');
    res.innerHTML = icon(r.ok ? 'check' : 'x') + `<span>${r.ok ? '已送出給客戶 Sent to the customer' : 'HTTP ' + r.status}</span>`;
    if (r.ok) { $('to-text').value = ''; toDraftDirty = true; $('to-draftsrc').textContent = ''; }
  } catch (err) { res.className = 'dr-result bad'; res.textContent = String(err); }
  refreshTakeover();
};

refreshCR(); setInterval(refreshCR, 2500);
refreshStats(); setInterval(refreshStats, 10000);
refreshSessions(); setInterval(refreshSessions, 3000);
setInterval(refreshTakeover, 2500);
