/* HuaNan PULSE｜華企智脈 RM portal (/pulse/rm). Left: customers. Right: the selected customer in 3 tabs, one big thing each:
   Opportunity (radar), Risk (90-day stress test), Solutions (the same A/B/C the customer sees + bank extras).
   Every number comes from /api/pulse/rm (src/domain/pulse.ts, deterministic code, never the LLM). 模擬資料 · 示範.
   Needs common.js. A failure never blocks: each tab catches and shows a skip line. */
(() => {
  const D = {
    zh: { list: '客戶', opp: '商機', risk: '風險與壓力測試', sol: '解決方案', sim: '模擬資料 · 示範 · 程式計算，非 AI · 截至 {d}',
      summary: '給銀行的摘要', lend: '現在可承作', upTo: '最高 NT${l}', none: '目前不需主動聯繫', unknown: '授權前未知', unknownWhy: '客戶完成健檢授權後才會分析（公開登記資料除外）',
      invite: '發送健檢邀請', invited: '已邀請', base: '基準', safe: '安全水位 NT${l}', low: '低點 {v}（第 {d} 天）', breach: '跌破安全水位', okLine: '高於安全水位',
      verdict: { low: '風險低：所有情境高於安全水位', medium: '風險中：一個情境跌破安全水位', high: '風險高：多個情境跌破安全水位，需人工判斷' },
      agent: '代理已處理的檢查', human: '交給你決定', loan: '貸款', lowAfter: '90 天低點', pay: '每月還款', exposure: '新增曝險', income: '90 天利息收入', riskRow: '風險',
      rec: '建議', cond: '需查核的條件', day: '第 {d} 天', skip: '此區暫時無法顯示（示範略過）', decide: 'AI 不做授信決定，由行員核准', noLoan: '不需新增貸款', need401: '需融資平台 401 授權', pick: '選擇左側客戶', none2: '無', src: '來源', ctaProp: '寄送提案給客戶', ctaCredit: '送交授信人員', ctaRec: '建議方案 {o}',
      okProp: '✓ 提案已送到客戶對話', okPropLog: '✓ 提案已記錄（客戶尚未上線）', okCredit: '✓ 已送交授信人員審核（由人核准）', okRec: '✓ 已建議方案 {o}', okRecLog: '✓ 已記錄建議方案 {o}（客戶尚未上線）' },
    en: { list: 'Customers', opp: 'Opportunity', risk: 'Risk and stress test', sol: 'Solutions', sim: 'Simulated · demo · computed by code, not AI · as of {d}',
      summary: 'Summary for the bank', lend: 'Lendable now', upTo: 'Up to NT${l}', none: 'No outreach needed', unknown: 'Unknown until consent', unknownWhy: 'Analysed only after the customer consents to the check-up (public registry data aside)',
      invite: 'Send check-up invitation', invited: 'Invited', base: 'Baseline', safe: 'Safe level NT${l}', low: 'Low {v} (day {d})', breach: 'Breaches the safe level', okLine: 'Above the safe level',
      verdict: { low: 'Low risk: every scenario stays above the safe level', medium: 'Medium risk: one scenario breaches the safe level', high: 'High risk: several scenarios breach the safe level; human judgement needed' },
      agent: 'Handled by the agent', human: 'For your decision', loan: 'Loan', lowAfter: '90-day low', pay: 'Monthly payment', exposure: 'New exposure', income: '90-day interest income', riskRow: 'Risk',
      rec: 'Recommended', cond: 'Conditions to verify', day: 'day {d}', skip: 'This part is unavailable right now (demo skip)', decide: 'The AI does not decide credit; an officer approves', noLoan: 'No new loan needed', need401: 'Needs the platform 401 consent', pick: 'Pick a customer on the left', none2: 'None', src: 'Source', ctaProp: 'Send proposal to customer', ctaCredit: 'Send to credit officer', ctaRec: 'Recommend option {o}',
      okProp: '✓ Proposal sent to the customer chat', okPropLog: '✓ Proposal logged (customer not online)', okCredit: '✓ Sent to the credit officer for review (a human approves)', okRec: '✓ Option {o} recommended', okRecLog: '✓ Option {o} logged (customer not online)' },
  };
  try {
    Object.assign(I18N.zh, { 'view.label': '檢視：', 'view.cust': '客戶端', 'view.bank': '行內', 'brand.bank': '華南銀行' });
    Object.assign(I18N.en, { 'view.label': 'View:', 'view.cust': 'Customer', 'view.bank': 'Bank', 'brand.bank': 'Hua Nan Bank' });
    applyI18n();
  } catch (e) {}
  const t = (k, v) => { const d = D[LANG === 'en' ? 'en' : 'zh']; let s = k.split('.').reduce((o, x) => (o || {})[x], d) ?? k; if (v) s = String(s).replace(/\{(\w+)\}/g, (m, x) => v[x] ?? ''); return s; };
  const L = (o, k) => (o ? (LANG === 'en' ? (o[k + '_en'] ?? o.en ?? o[k]) : (o[k + '_zh'] ?? o.zh ?? o[k])) : '');
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const money = n => `${Number(n) < 0 ? '−' : ''}NT$${fmt(Math.abs(Number(n) || 0))}`;
  const axis = v => (v === 0 ? 'NT$0' : `${v < 0 ? '−' : ''}${Math.abs(v) >= 1e6 ? +(Math.abs(v) / 1e6).toFixed(1) + 'M' : Math.round(Math.abs(v) / 1e3) + 'k'}`);
  const niceTicks = (lo, hi) => { const r = v => Math.round(v / 1e5) * 1e5 || 0; return [...new Set([r(hi), 0, ...(lo < -5e4 ? [r(lo)] : [])])]; };
  const short = s => String(s || '').replace(/(股份)?有限公司$/, '');
  const qs = new URLSearchParams(location.search);
  let opps = [], sel = qs.get('cid'), tab = 'opp', data = {}, acts = [];

  async function j(url, opt) { const r = await fetch(url, Object.assign({ cache: 'no-store' }, opt)); if (!r.ok) throw new Error(r.status); return r.json(); }
  async function loadList() {
    try { const s = await j('/api/console'); opps = arr(s.opportunities); } catch (e) { opps = []; }
    try { acts = arr((await j('/api/pulse/acts')).acts); } catch (e) {}
    if (!sel || !opps.some(o => o.customer_id === sel)) sel = opps[0] ? opps[0].customer_id : null;
  }
  async function loadOne(cid) { try { data[cid] = await j('/api/pulse/rm?cid=' + encodeURIComponent(cid)); } catch (e) { data[cid] = { error: String(e) }; } }

  function renderList() {
    $('prm-lh').textContent = t('list');
    $('prm-cl').innerHTML = opps.map(o => {
      const d = data[o.customer_id], st = d && d.state;
      const tag = st === 'unknown' || o.action === 'invite' ? t('unknown') : st === 'healthy' ? t('none') : d && d.lendable != null ? t('upTo', { l: fmt(d.lendable) }) : '';
      return `<li><button type="button" class="prm-row${o.customer_id === sel ? ' on' : ''}" data-id="${esc(o.customer_id)}"><b>${esc(short(o.company))}</b><span>${esc(tag)}</span></button></li>`;
    }).join('');
    $('prm-cl').querySelectorAll('.prm-row').forEach(b => b.onclick = async () => { sel = b.dataset.id; history.replaceState(null, '', '?cid=' + sel); render(); await loadOne(sel); render(); });
  }

  // ---------- tabs ----------
  function opportunity(d) {
    if (d.state === 'unknown') {
      const inv = acts.some(a => a.cid === d.customer_id && a.kind === 'invite');
      const kn = d.known || {};
      return `<p class="prm-hl">${esc(t('lend'))}</p><p class="prm-big">${esc(t('unknown'))}</p><p class="prm-cap">${esc(t('unknownWhy'))}</p>
        ${kn.industry_zh ? `<p class="prm-cap">${esc(LANG === 'en' ? kn.industry_en : kn.industry_zh)} · ${esc(L(kn.src, ''))}</p>` : ''}
        ${CTA('invite', t('invite'))}`;
    }
    const sum = `<section class="prm-sum"><h3>${esc(t('summary'))}</h3><ul>${arr(d.summary).map(s => `<li><span>${esc(L(s, ''))}</span><small>${esc(L(s.src, ''))}</small></li>`).join('')}</ul></section>`;
    const big = d.state === 'healthy' ? `<p class="prm-hl">${esc(t('lend'))}</p><p class="prm-big">${esc(t('none'))}</p>`
      : `<p class="prm-hl">${esc(t('lend'))}</p><p class="prm-big">${d.lendable != null ? esc(t('upTo', { l: fmt(d.lendable) })) : esc(t('need401'))}</p>`;
    const pts = arr(d.points).map(p => `<li><b>${esc(L(p, ''))} → ${esc(LANG === 'en' ? p.product_en : p.product_zh)}</b><span>${esc(LANG === 'en' ? p.why_en : p.why_zh)} · ${esc(arr(p.src).map(s => L(s, '')).join('、'))}</span></li>`).join('');
    return `${big}${CTA('proposal', t('ctaProp'))}${pts ? `<ol class="prm-pts">${pts}</ol>` : ''}${sum}`;
  }

  const receiptOf = (kind, note, sid) => kind === 'proposal' ? t(sid ? 'okProp' : 'okPropLog') : kind === 'credit' ? t('okCredit') : kind === 'recommend' ? t(sid ? 'okRec' : 'okRecLog', { o: note }) : kind === 'invite' ? '✓ ' + t('invited') : '✓';
  const CTA = (kind, label, note) => { const done = acts.find(a => a.cid === sel && a.kind === kind && (!note || a.note === note));
    return `<div class="prm-cta"><button type="button" class="btn primary prm-btn" data-act="${kind}" data-note="${esc(note || '')}"${done ? ' disabled' : ''}>${esc(label)}</button><span class="prm-res" role="status">${done ? esc(receiptOf(kind, note, done.sid)) : ''}</span></div>`; };
  const COLORS = { base: 'var(--ink)', collect: 'var(--danger)', cost: 'var(--warning)', rate: '#5b7cfa' };
  function stressChart(st) {
    const W = 760, H = 300, P = { l: 70, r: 16, t: 14, b: 28 };
    const lines = [{ key: 'base', zh: t('base'), en: t('base'), points: st.base.points, low: st.base.low, breach: st.base.breach }, ...arr(st.lines)];
    const vals = lines.flatMap(l => l.points.map(p => p.balance)).concat([st.safe_level, 0]);
    const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1;
    const y = v => P.t + (H - P.t - P.b) * (1 - (v - (lo - pad)) / (hi + pad - (lo - pad)));
    const x = d => P.l + (W - P.l - P.r) * d / st.horizon;
    const step = pts => pts.map((p, i) => (i ? `H${x(p.day).toFixed(1)}V${y(p.balance).toFixed(1)}` : `M${x(p.day).toFixed(1)},${y(p.balance).toFixed(1)}`)).join('');
    const ticks = niceTicks(lo, hi).map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${axis(v)}</text>`).join('');
    const xt = [0, 30, 60, 90].filter(d => d <= st.horizon).map(d => `<text x="${x(d)}" y="${H - 8}" text-anchor="${d === 0 ? 'start' : d >= st.horizon ? 'end' : 'middle'}">${esc(t('day', { d }))}</text>`).join('');
    const paths = lines.map(l => `<path d="${step(l.points)}" fill="none" stroke="${COLORS[l.key]}" stroke-width="${l.key === 'base' ? 3 : 2}"${l.key === 'base' ? '' : ' stroke-opacity=".9"'}/>
      <circle cx="${x(l.low.day)}" cy="${y(l.low.balance)}" r="4.5" fill="${COLORS[l.key]}"/>`).join('');
    const safe = `<line x1="${P.l}" x2="${W - P.r}" y1="${y(st.safe_level)}" y2="${y(st.safe_level)}" stroke="var(--ink-2)" stroke-dasharray="5 4"/><text x="${P.l + 4}" y="${y(st.safe_level) + 15}" text-anchor="start" class="prm-safe">${esc(t('safe', { l: fmt(st.safe_level) }))}</text>`;
    const zero = lo < 0 ? `<line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" stroke="var(--border-md)"/>` : '';
    const svg = `<svg class="prm-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('risk'))}"><g class="prm-ax">${ticks}${xt}</g>${zero}${safe}${paths}</svg>`;
    const legend = `<ul class="prm-leg">${lines.map(l => `<li><i style="background:${COLORS[l.key]}"></i><b>${esc(L(l, ''))}</b><span>${esc(t('low', { v: money(l.low.balance), d: l.low.day }))}</span><em class="${l.breach ? 'bad' : 'ok'}">${esc(t(l.breach ? 'breach' : 'okLine'))}</em></li>`).join('')}</ul>`;
    return svg + legend;
  }
  function risk(d) {
    if (d.state === 'unknown') return `<p class="prm-big">${esc(t('unknown'))}</p><p class="prm-cap">${esc(t('unknownWhy'))}</p>${CTA('invite', t('invite'))}`;
    const st = d.stress;
    const checks = arr(d.checks);
    const ok = checks.filter(c => c.ok), no = checks.filter(c => !c.ok);
    return `<p class="prm-verdict ${esc(st.verdict)}">${esc(t('verdict.' + st.verdict))}</p>${CTA('credit', t('ctaCredit'))}${stressChart(st)}
      <div class="prm-checks"><section><h3>${esc(t('agent'))}</h3><ul>${ok.map(c => `<li class="ok"><span>${esc(L(c, ''))}</span><small>${esc(L(c.src, ''))}</small></li>`).join('') || `<li>${esc(t('none2'))}</li>`}</ul></section>
      <section><h3>${esc(t('human'))}</h3><ul>${no.map(c => `<li class="bad"><span>${esc(L(c, ''))}</span><small>${esc(L(c.src, ''))}</small></li>`).join('') || `<li>${esc(t('none2'))}</li>`}</ul></section></div>`;
  }
  function solutions(d) {
    if (d.state === 'unknown') return `<p class="prm-big">${esc(t('unknown'))}</p><p class="prm-cap">${esc(t('unknownWhy'))}</p>${CTA('invite', t('invite'))}`;
    const s = d.solutions, os = arr(s.options), safe = Number(s.safe_level);
    const maxLow = Math.max(safe * 2, ...os.map(o => o.low_after));
    const bar = o => `<span class="prm-mini"><i class="${o.breach ? 'bad' : 'ok'}" style="width:${Math.max(2, Math.round(100 * Math.max(0, o.low_after) / maxLow))}%"></i><em style="left:${Math.round(100 * safe / maxLow)}%"></em></span>`;
    const head = `<tr><th></th>${os.map(o => `<th class="${o.id === s.recommended ? 'rec' : ''}"><b>${esc(o.id)}</b> ${esc(L(o, 'title'))}${o.id === s.recommended ? `<small>${esc(t('rec'))}</small>` : ''}</th>`).join('')}</tr>`;
    const row = (label, f, cls) => `<tr class="${cls || ''}"><th>${esc(label)}</th>${os.map(o => `<td class="${o.id === s.recommended ? 'rec' : ''}">${f(o)}</td>`).join('')}</tr>`;
    return `${os.length === 1 ? `<p class="prm-big">${esc(t('noLoan'))}</p>` : ''}${CTA('recommend', t('ctaRec', { o: s.recommended }), s.recommended)}<table class="prm-sol"><thead>${head}</thead><tbody>
      ${row(t('loan'), o => money(o.loan))}
      ${row(t('lowAfter'), o => `${money(o.low_after)}${bar(o)}`)}
      ${row(t('pay'), o => o.monthly_payment ? money(o.monthly_payment) : '—')}
      ${row(t('exposure'), o => money(o.loan), 'bk')}
      ${row(t('income'), o => o.interest_90d ? money(o.interest_90d) : '—', 'bk')}
      ${row(t('riskRow'), o => `<span class="${o.breach ? 'bad' : 'ok'}">${esc(t(o.breach ? 'breach' : 'okLine'))}</span>`, 'bk')}
      </tbody></table>
      <h3 class="prm-h3">${esc(t('cond'))}</h3><ul class="prm-cond">${arr(s.conditions).map(c => `<li>${esc(L(c, ''))}</li>`).join('')}</ul><p class="prm-cap">${esc(t('decide'))}</p>`;
  }

  const TABS = [['opp', opportunity], ['risk', risk], ['sol', solutions]];
  function render() {
    renderList();
    $('prm-tabs').innerHTML = TABS.map(([k]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-tab="${k}">${esc(t(k))}</button>`).join('');
    $('prm-tabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
    const o = opps.find(x => x.customer_id === sel), d = data[sel];
    $('prm-co').textContent = o ? o.company : t('pick');
    $('prm-sub').textContent = o ? L(o, 'signal') : '';
    $('prm-sim').textContent = t('sim', { d: (d && d.as_of) || (typeof TZ_DAY !== 'undefined' ? TZ_DAY : '') });
    const body = $('prm-body');
    if (!o) { body.innerHTML = ''; return; }
    if (!d) { body.innerHTML = '<p class="prm-cap">…</p>'; return; }
    try {
      if (d.error) throw new Error(d.error);
      body.innerHTML = TABS.find(([k]) => k === tab)[1](d);
    } catch (e) { console.warn('pulse-rm', e); body.innerHTML = `<p class="prm-cap">${esc(t('skip'))}</p>`; }
    body.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const kind = b.dataset.act, note = b.dataset.note || '';
      try { const r = await j('/api/pulse/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cid: sel, kind, note }) });
        if (r.error) throw new Error(r.error);
        acts.unshift({ cid: sel, kind: r.kind, note, sid: r.delivered ? 'sent' : null }); render(); }
      catch (e) { b.disabled = false; const res = body.querySelector('.prm-res'); if (res) res.textContent = t('skip'); }
    });
  }
  window.addEventListener('langchange', render);
  (async () => {
    await loadList();
    render();
    await Promise.all(opps.map(o => loadOne(o.customer_id)));
    render();
    setInterval(async () => { await loadList(); if (sel) await loadOne(sel); render(); }, 10000);
  })();
})();
