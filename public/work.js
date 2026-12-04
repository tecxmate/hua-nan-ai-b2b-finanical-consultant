/* Console Work view, two panes like the customer page (owner: "only show what needs to be shown").
   LEFT  客戶 Customers: one row per company (and live guests), sorted by what needs the officer.
   RIGHT the selected customer: header (ask + AI recommendation + step bar), one chart row (scorecard + tier ladder),
         a decision box only when the officer is needed, and 「AI 做了什麼」 collapsed (the existing timeline).
   Data: /api/console (opportunities, sme_cases + bank credit view), and console.js globals crRows / crAwait / tlSessions.
   Needs common.js, console.js, cards.js. */
(() => {
  const list = document.getElementById('clist'), pane = document.getElementById('cdetail');
  if (!list || !pane) return;
  const W = {
    zh: { h: '客戶', need: '待你核准', prog: '進行中', inv: '建議邀請健檢', nofin: '不需融資', fin: '建議融資', live: '對話中', guest: '訪客', nodata: '尚無資料',
      notsigned: '尚未登入', steps: '步驟 {a}/{b}', ai: 'AI 做了什麼', score: '計分卡', ladder: '金額與授權層級', req: '申請', lim: '建議額度',
      approve: '核准', edit: '修改', reject: '退回', decide: '需要你決定', will: '核准後：{w}', signoff: '簽核', demo: '示範',
      recApprove: '建議核准', recLower: '建議以 NT${l} 核准', recMore: '建議補件或擔保', recNo: '不建議無擔保授信', grade: '等級 {g}', limit: '建議額度 NT${l}',
      jcicPending: '待授權查詢', pick: '選擇左側客戶', loanAsk: '週轉金 NT${a} · 信保', wait: '等待客戶在 App 簽署或放行', done: '已完成', waitStaffNone: '目前不需要你處理',
      what: { sme_credit_review: '核准週轉金', corporate_kyc_review: '核准法人開戶' },
      after: { sme_credit_review: '進入信保送保（7 個營業日內）→ 對保 → 撥款', corporate_kyc_review: '開立法人帳戶，客戶可放行外匯匯款' },
      ok: '已核准', rej: '已退回', fail: '未完成', srcScore: '依健檢與平台資料計算（程式，非 AI）', srcLadder: '授權層級為示範門檻' },
    en: { h: 'Customers', need: 'Needs your approval', prog: 'In progress', inv: 'Invite to check-up', nofin: 'No financing needed', fin: 'Financing suggested', live: 'Live', guest: 'Guest', nodata: 'No data yet',
      notsigned: 'Not signed in yet', steps: 'Step {a}/{b}', ai: 'What the AI did', score: 'Scorecard', ladder: 'Amount and approval tier', req: 'Requested', lim: 'Suggested limit',
      approve: 'Approve', edit: 'Edit', reject: 'Reject', decide: 'Your decision', will: 'If approved: {w}', signoff: 'Sign-off', demo: 'Demo',
      recApprove: 'Approve', recLower: 'Approve at NT${l}', recMore: 'Ask for documents or collateral', recNo: 'No unsecured lending', grade: 'Grade {g}', limit: 'Suggested limit NT${l}',
      jcicPending: 'Awaiting authorisation', pick: 'Pick a customer on the left', loanAsk: 'Working capital NT${a} · guaranteed', wait: 'Waiting for the customer to sign or release in the app', done: 'Completed', waitStaffNone: 'Nothing needs you',
      what: { sme_credit_review: 'Approve working capital', corporate_kyc_review: 'Approve the corporate account opening' },
      after: { sme_credit_review: 'SMEG filing (within 7 business days) → loan signing → disbursement', corporate_kyc_review: 'The corporate account opens; the customer can release the FX payment' },
      ok: 'Approved', rej: 'Rejected', fail: 'Not done', srcScore: 'From the check-up and platform data (computed by code, not the AI)', srcLadder: 'Approval tiers are demo thresholds' },
  };
  const w = (k, v) => { const d = W[LANG === 'en' ? 'en' : 'zh']; let s = k.split('.').reduce((o, x) => (o || {})[x], d) ?? k; if (v) s = String(s).replace(/\{(\w+)\}/g, (m, x) => v[x] ?? ''); return s; };
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const shortName = s => String(s || '').replace(/(股份)?有限公司$/, '').replace(/（負責人）$/, '');
  const L = (o, k) => (o ? (LANG === 'en' && o[k + '_en'] ? o[k + '_en'] : o[k]) : '');
  let snap = null, sel = null, picked = false, seenLive = new Set(), firstLoad = true;

  function rows() {
    const opps = arr(snap && snap.opportunities), cases = arr(snap && snap.sme_cases);
    const caseOf = cid => cases.find(c => c.customer_id === cid);
    const pend = arr(typeof crRows !== 'undefined' ? crRows : []).filter(q => q.status === 'pending');
    const sess = arr(typeof tlSessions !== 'undefined' ? tlSessions : []);
    const out = opps.map(o => {
      const c = caseOf(o.customer_id), q = pend.filter(x => x.customer_id === o.customer_id);
      const live = sess.some(s => s.verified && s.customer_id === o.customer_id);
      const status = q.length ? 'need' : c && c.status !== 'completed' ? 'prog' : o.action === 'invite' ? 'inv' : o.answer === '建議融資' ? 'fin' : 'nofin';
      return { id: o.customer_id, name: shortName(o.company), full: o.company, opp: o, kase: c, crs: q, live, status, rank: Number(o.rank_score) || 0 };
    });
    // live guests (not signed in yet): a row each
    sess.filter(s => !s.verified).slice(0, 3).forEach(s => out.push({ id: 'sid:' + s.sid, sid: s.sid, name: w('guest'), guest: true, live: true, status: 'guest', rank: 0, crs: [] }));
    const ORDER = { need: 0, prog: 2, fin: 3, guest: 4, inv: 5, nofin: 6 };
    return out.sort((a, b) => (ORDER[a.status] - (a.live ? 1 : 0)) - (ORDER[b.status] - (b.live ? 1 : 0)) || b.rank - a.rank);
  }

  function bar(r) {
    const b = r.opp && r.opp.bar;
    const pct = b ? Math.round(Number(b.value) * 100) : 0;
    const label = b ? L(b, 'short') : r.guest ? '' : w('nodata');
    return `<span class="cl-bar ${b ? esc(b.kind) : 'none'}"><span class="track"><i style="width:${pct}%"></i>${b && b.marker != null ? `<em style="left:${Math.round(b.marker * 100)}%"></em>` : ''}</span><span class="v">${esc(label)}</span></span>`;
  }
  function renderList(rs) {
    list.innerHTML = rs.map(r => `<li><button type="button" class="cl-row s-${r.status}${r.id === sel ? ' on' : ''}" data-id="${esc(r.id)}">
      <span class="cl-l1">${r.status === 'need' ? '<i class="cl-dot"></i>' : ''}<b>${esc(r.name)}</b>${r.live ? `<span class="cl-live">${esc(w('live'))}</span>` : ''}</span>
      <span class="cl-l2">${bar(r)}<span class="cl-st s-${r.status}">${esc(r.guest ? w('notsigned') : w(r.status))}</span></span></button></li>`).join('');
    list.querySelectorAll('.cl-row').forEach(b => b.onclick = () => { sel = b.dataset.id; picked = true; render(); });
  }

  // ---------- right pane ----------
  function recommendation(cr) {
    if (!cr || cr.error) return null;
    const req = Number(cr.requested || 0), lim = Number(cr.suggested_limit || 0);
    const verb = cr.grade === 'E' ? ['bad', w('recNo')] : cr.grade === 'D' ? ['warn', w('recMore')]
      : req && req > lim ? ['warn', w('recLower', { l: fmt(lim) })] : ['ok', w('recApprove')];
    return `<p class="cd-rec ${verb[0]}">${esc([verb[1], w('grade', { g: cr.grade }), w('limit', { l: fmt(lim) })].join(' · '))}</p>`;
  }
  function scorecard(cr) {
    const fs = arr(cr.factors);
    const rowsH = fs.map(f => {
      const pending = f.pending, max = Number(f.max) || 1, p = pending ? 0 : Math.round(100 * Number(f.points) / max);
      return `<li class="sc-r${pending ? ' pend' : ''}"><span class="sc-l">${esc(LANG === 'en' ? f.label_en : f.label_zh)}</span><span class="sc-t"><i style="width:${pending ? 100 : p}%"></i></span><span class="sc-v">${pending ? esc(w('jcicPending')) : `${esc(f.points)}/${esc(f.max)}`}</span></li>`;
    }).join('');
        const band = `<div class="sc-band"><div class="sc-bt">${['E', 'D', 'C', 'B', 'A'].map(g => `<span class="${g === cr.grade ? 'on' : ''}">${g}</span>`).join('')}</div><i class="sc-mk" style="left:${Math.min(99, Math.max(1, Number(cr.score) || 0))}%"></i><span class="sc-score">${esc(cr.score)} / 100</span></div>`;
    return `<figure class="cd-fig"><figcaption>${esc(w('score'))}</figcaption>${band}<ul class="sc">${rowsH}</ul><p class="cd-src">${esc(w('srcScore'))}</p></figure>`;
  }
  function ladder(cr) {
    const t = cr.tier || {}, th = arr(t.thresholds), req = Number(cr.requested || 0), lim = Number(cr.suggested_limit || 0);
    const top = Math.max(req, lim, th[1] || 0) * 1.1 || 1;
    const x = v => `${Math.min(100, (100 * v) / top).toFixed(1)}%`;
    const bars = [[w('req'), req, 'req'], [w('lim'), lim, 'lim']].filter(b => b[1] > 0)
      .map(([l, v, c]) => `<div class="ld-r"><span class="ld-l">${esc(l)}</span><span class="ld-t"><i class="${c}" style="width:${x(v)}"></i></span><span class="ld-v">NT$${fmt(v)}</span></div>`).join('');
    const marks = th.map((v, i) => `<em style="left:${x(v)}">T${i + 1} | T${i + 2}</em>`).join('');
    const steps = arr(t.signoffs).map(s => `<li>${esc(LANG === 'en' ? s.en : s.zh)}</li>`).join('');
    return `<figure class="cd-fig"><figcaption>${esc(w('ladder'))} · <b>${esc(t.id || '')}</b></figcaption><div class="ld">${bars}<div class="ld-axis">${marks}</div></div>
      <p class="cd-sign">${esc(w('signoff'))}: </p><ol class="cd-signs">${steps}</ol><p class="cd-src">${esc(w('srcLadder'))}</p></figure>`;
  }
  function decision(r) {
    const q = r.crs[0];
    if (!q) return '';
    const p = asObj(q.params) || {};
    const what = `${w('what.' + q.action) !== 'what.' + q.action ? w('what.' + q.action) : actLabel(q.action)}${p.amount != null ? ' NT$' + fmt(p.amount) : ''}`;
    const after = w('after.' + q.action);
    const ev = arr(q.evidence).slice(0, 2);
    const signs = arr(r.kase && r.kase.credit && r.kase.credit.tier && r.kase.credit.tier.signoffs);
    const flow = q.action === 'sme_credit_review' && signs.length > 1
      ? `<p class="cd-flow">${signs.map((s, i) => `<span class="${i === 0 ? 'now' : ''}">${i === 0 ? '●' : '○'} ${esc(LANG === 'en' ? s.en : s.zh)}</span>`).join('<span class="ar">→</span>')} <small>${esc(w('demo'))}</small></p>` : '';
    return `<section class="cd-dec" data-id="${esc(q.id)}"><h3>${esc(w('decide'))}</h3><p class="cd-what"><b>${esc(what)}</b></p>
      ${after && after !== 'after.' + q.action ? `<p class="cd-after">${esc(w('will', { w: after }))}</p>` : ''}
      ${ev.length ? `<div class="cd-ev">${ev.map(e => `<q class="rawtext">${esc(e.quote)}</q>`).join('')}</div>` : ''}${flow}
      <div class="cd-btns"><button type="button" class="btn primary" data-act="ok">${esc(w('approve'))}</button><button type="button" class="btn secondary" data-act="edit">${esc(w('edit'))}</button><button type="button" class="btn secondary" data-act="no">${esc(w('reject'))}</button></div>
      <p class="cd-res" role="status"></p></section>`;
  }
  const tl = document.getElementById('cd-ai');
  function render() {
    const rs = rows();
    // a newly signed-in customer jumps to the top and gets selected
    const liveNow = rs.filter(r => r.live && !r.guest).map(r => r.id);
    const fresh = liveNow.find(id => !seenLive.has(id));
    liveNow.forEach(id => seenLive.add(id));
    if (fresh && !firstLoad) { sel = fresh; picked = false; }
    if (!sel || !rs.some(r => r.id === sel) || (!picked && rs[0] && rs[0].status === 'need' && sel !== rs[0].id && !fresh)) sel = rs[0] ? rs[0].id : null;
    firstLoad = false;
    renderList(rs);
    const r = rs.find(x => x.id === sel);
    const body = document.getElementById('cd-body');
    if (!r) { body.innerHTML = `<p class="cd-empty">${esc(w('pick'))}</p>`; tl.hidden = true; return; }
    const k = r.kase, cr = k && k.credit && !k.credit.error ? k.credit : null;
    const loan = cr && cr.requested ? w('loanAsk', { a: fmt(cr.requested) }) : '';
    const ask = r.guest ? w('notsigned') : loan || L(r.opp, 'signal') || '';
    const [a, b] = String((k && k.progress) || '').split('/').map(Number);
    const stepBar = k && b ? `<div class="cd-steps"><span>${esc(w('steps', { a, b }))}</span><span class="sme-bar"><span class="sme-fill" style="width:${Math.round(100 * a / b)}%"></span></span></div>` : '';
    const rec = recommendation(cr) || (r.opp ? `<p class="cd-rec ${r.status === 'fin' ? 'warn' : r.status === 'inv' ? '' : 'ok'}">${esc(L(r.opp, 'answer'))}${L(r.opp, 'product') ? ' · ' + esc(L(r.opp, 'product')) : ''}</p>` : '');
    const charts = cr ? `<div class="cd-charts">${scorecard(cr)}${ladder(cr)}</div>` : '';
    const html = `<header class="cd-h"><h2>${esc(r.guest ? w('guest') : r.full || r.name)}</h2><p class="cd-ask">${esc(ask)}</p>${rec}${stepBar}</header>${charts}${decision(r)}`;
    const sig = JSON.stringify([html.length, html.slice(0, 400), LANG]);
    if (body.dataset.sig !== sig) {
      body.innerHTML = html; body.dataset.sig = sig;
      const dec = body.querySelector('.cd-dec');
      if (dec) dec.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
        const id = dec.dataset.id, act = btn.dataset.act, res = dec.querySelector('.cd-res');
        if (act === 'edit') { if (typeof openCR === 'function') openCR(id); return; }
        dec.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try {
          const { ok } = await postDecision(id, act === 'ok', null, (document.getElementById('dr-reviewer') || {}).value || '行員 A');
          res.textContent = ok ? w(act === 'ok' ? 'ok' : 'rej') : w('fail');
          res.className = 'cd-res ' + (ok ? 'good' : 'bad');
        } catch (e) { res.textContent = w('fail'); }
        setTimeout(() => { if (typeof crSig !== 'undefined') crSig = ''; if (typeof refreshCR === 'function') refreshCR(); load(); if (typeof refreshTimeline === 'function') refreshTimeline(); }, 700);
      });
    }
    // block 4: the timeline follows the selected customer's conversation
    const s = arr(typeof tlSessions !== 'undefined' ? tlSessions : []).find(x => (r.sid && x.sid === r.sid) || (x.verified && x.customer_id === r.id));
    tl.hidden = !s;
    if (s && typeof tlSid !== 'undefined' && tlSid !== s.sid) { tlSid = s.sid; tlAuto = false; tlSig = ''; tlFirst = true; if (typeof refreshTimeline === 'function') refreshTimeline(); }
  }
  async function load() {
    const work = document.getElementById('work'); if (work && work.hidden) return;
    try { const r = await fetch('/api/console', { cache: 'no-store' }); if (r.ok) snap = await r.json(); } catch (e) {}
    render();
  }
  const sum = document.querySelector('#cd-ai > summary');
  const paintSum = () => { if (sum) sum.textContent = w('ai'); const h = document.getElementById('cl-h'); if (h) h.textContent = w('h'); };
  paintSum();
  window.addEventListener('langchange', () => { paintSum(); const b = document.getElementById('cd-body'); if (b) b.dataset.sig = ''; render(); });
  load(); setInterval(load, 3000);
})();
