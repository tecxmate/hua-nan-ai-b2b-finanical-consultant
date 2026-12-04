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
      notsigned: '尚未登入', steps: '步驟 {a}/{b}', ai: 'AI 作業紀錄', score: '計分卡', ladder: '金額與授權層級', req: '申請', lim: '建議額度',
      approve: '核准', edit: '修改', reject: '退回', decide: '需要你決定', will: '核准後：{w}', signoff: '簽核', demo: '示範',
      recApprove: '建議核准', recLower: '建議以 NT${l} 核准', recMore: '建議補件或擔保', recNo: '不建議無擔保授信', grade: '等級 {g}', limit: '建議額度 NT${l}',
      jcicPending: '待授權查詢', pick: '選擇左側客戶', loanAsk: '週轉金 NT${a} · 信保', wait: '等待客戶在 App 簽署或放行', done: '已完成', waitStaffNone: '目前不需要你處理',
      what: { sme_credit_review: '核准週轉金', corporate_kyc_review: '核准法人開戶' },
      after: { sme_credit_review: '進入信保送保（7 個營業日內）→ 對保 → 撥款', corporate_kyc_review: '開立法人帳戶，客戶可放行外匯匯款' },
      ok: '已核准', rej: '已退回', fail: '未完成', signed: '已簽核（{r}），待 {n}', as: '簽核身分', why: '分級原因', memo: 'AI 5P 徵信摘要', visitor: '訪客（未登入）',
      tiers: '分層核決（示範）', credit: '授信檢視', chatting: '對話中', reqM: '申請', limM: '建議額度', srcScore: '依健檢與平台資料計算（程式，非 AI）', srcLadder: '授權層級為示範門檻',
      hInvite: '本行已知（公開資料）', ctaInvite: '發送健檢邀請', invited: '已邀請', ctaOpenCust: '開啟客戶畫面', unknownTill: '授權前未知', whyList: '列入原因：{r}',
      hLend: '現在可承作', lendUpTo: '最高 NT${l}', ctaReview: '檢視案件', ctaScore: '計分卡與層級', hReq: '申請 vs 建議額度', sugg: '建議額度 NT${l}',
      hOverdue: '逾期應收', ctaRecv: '提供應收帳款管理服務', taskLogged: '已建立待辦：應收帳款管理', ctaPulse: '開啟 PULSE RM',
      hLast: '客戶最後一句', ctaTake: '接手對話', sending: '處理中…', sent: '邀請已送到客戶對話', sentLog: '邀請已記錄（客戶尚未上線）',
      srcMops: '來源：公開資訊觀測站（示範）', srcReg: '來源：商工登記（示範）', srcCode: '程式計算（非 AI）', founded: '成立 {y} · 員工 {e} 人',
      recv: '建議催收', gradeIg: '等級 {g}（{i}）', ig: '投資等級', nig: '非投資等級', igKey: 'A–C 投資等級 · D–E 非投資等級（示範對照）',
      tagProspect: '潛在客戶', tagWon: '潛在客戶 → 新客戶' },
    en: { h: 'Customers', need: 'Needs your approval', prog: 'In progress', inv: 'Invite to check-up', nofin: 'No financing needed', fin: 'Financing suggested', live: 'Live', guest: 'Guest', nodata: 'No data yet',
      notsigned: 'Not signed in yet', steps: 'Step {a}/{b}', ai: 'AI activity log', score: 'Scorecard', ladder: 'Amount and approval tier', req: 'Requested', lim: 'Suggested limit',
      approve: 'Approve', edit: 'Edit', reject: 'Reject', decide: 'Your decision', will: 'If approved: {w}', signoff: 'Sign-off', demo: 'Demo',
      recApprove: 'Approve', recLower: 'Approve at NT${l}', recMore: 'Ask for documents or collateral', recNo: 'No unsecured lending', grade: 'Grade {g}', limit: 'Suggested limit NT${l}',
      jcicPending: 'Awaiting authorisation', pick: 'Pick a customer on the left', loanAsk: 'Working capital NT${a} · guaranteed', wait: 'Waiting for the customer to sign or release in the app', done: 'Completed', waitStaffNone: 'Nothing needs you',
      what: { sme_credit_review: 'Approve working capital', corporate_kyc_review: 'Approve the corporate account opening' },
      after: { sme_credit_review: 'SMEG filing (within 7 business days) → loan signing → disbursement', corporate_kyc_review: 'The corporate account opens; the customer can release the FX payment' },
      ok: 'Approved', rej: 'Rejected', fail: 'Not done', signed: 'Signed ({r}); waiting for {n}', as: 'Sign as', why: 'Why this tier', memo: 'AI 5P credit memo', visitor: 'Visitor (not signed in)',
      tiers: 'Approval tiers (demo)', credit: 'Credit view', chatting: 'Chatting now', reqM: 'Requested', limM: 'Suggested limit', srcScore: 'From the check-up and platform data (computed by code, not the AI)', srcLadder: 'Approval tiers are demo thresholds',
      hInvite: 'What the bank already knows (public data)', ctaInvite: 'Send check-up invitation', invited: 'Invited', ctaOpenCust: 'Open customer view', unknownTill: 'Unknown until consent', whyList: 'On the list because: {r}',
      hLend: 'Lendable now', lendUpTo: 'Up to NT${l}', ctaReview: 'Review case', ctaScore: 'Scorecard and tier', hReq: 'Requested vs suggested', sugg: 'Suggested limit NT${l}',
      hOverdue: 'Overdue receivables', ctaRecv: 'Offer receivables management', taskLogged: 'Task logged: receivables management', ctaPulse: 'Open PULSE RM',
      hLast: 'Last message from the customer', ctaTake: 'Take over chat', sending: 'Working…', sent: 'Invitation sent to the customer chat', sentLog: 'Invitation logged (customer not online yet)',
      srcMops: 'Source: MOPS public data (demo)', srcReg: 'Source: company registry (demo)', srcCode: 'Computed by code (not AI)', founded: 'Founded {y} · {e} employees',
      recv: 'Collect receivables', gradeIg: 'Grade {g} ({i})', ig: 'investment grade', nig: 'sub-investment grade', igKey: 'A–C investment grade · D–E sub-investment grade (demo mapping)',
      tagProspect: 'Prospect', tagWon: 'Prospect → new customer' },
  };
  const w = (k, v) => { const d = W[LANG === 'en' ? 'en' : 'zh']; let s = k.split('.').reduce((o, x) => (o || {})[x], d) ?? k; if (v) s = String(s).replace(/\{(\w+)\}/g, (m, x) => v[x] ?? ''); return s; };
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const fmtV = v => (typeof v === 'number' || /^\d{5,}$/.test(String(v)) ? 'NT$' + fmt(v) : String(v ?? '—'));
  const shortName = s => String(s || '').replace(/(股份)?有限公司$/, '').replace(/（負責人）$/, '');
  const L = (o, k) => (o ? (LANG === 'en' && o[k + '_en'] ? o[k + '_en'] : o[k]) : '');
  let snap = null, sel = null, picked = false, seenLive = new Set(), firstLoad = true, acts = [], ACTS_AT = 0;
  const pcache = {}; // cid -> {t, d}: /api/pulse/rm (deterministic radar)

  function rows() {
    const opps = arr(snap && snap.opportunities), cases = arr(snap && snap.sme_cases);
    const caseOf = cid => cases.find(c => c.customer_id === cid);
    const pend = arr(typeof crRows !== 'undefined' ? crRows : []).filter(q => q.status === 'pending');
    const sess = arr(typeof tlSessions !== 'undefined' ? tlSessions : []);
    const out = opps.map(o => {
      const c = caseOf(o.customer_id), q = pend.filter(x => x.customer_id === o.customer_id);
      const live = sess.some(s => s.verified && s.customer_id === o.customer_id);
      const status = q.length ? 'need' : c && c.status !== 'completed' ? 'prog' : o.action === 'invite' ? 'inv' : o.answer === '建議融資' ? 'fin'
        : o.bar && o.bar.kind === 'overdue' && Number(o.bar.value) >= Number(o.bar.marker ?? 0.3) ? 'recv' : 'nofin';
      return { id: o.customer_id, name: shortName(o.company), full: o.company, opp: o, kase: c, crs: q, live, status, rank: Number(o.rank_score) || 0 };
    });
    // live guests (not signed in yet): a row each
    const fresh = s => { const t = parseTpe((s.last || {}).ts); return !isFinite(t) || Date.now() - t < 30 * 60e3; };
    sess.filter(s => !s.verified && Number(s.lines) > 0 && s.last_customer && fresh(s)).slice(0, 3)
      .forEach(s => out.push({ id: 'sid:' + s.sid, sid: s.sid, name: w('visitor'), guest: true, live: true, status: 'guest', rank: 0, crs: [] }));
    const ORDER = { need: 0, prog: 2, fin: 3, recv: 3.5, guest: 4, inv: 5, nofin: 6 };
    return out.sort((a, b) => (ORDER[a.status] - (a.live ? 1 : 0)) - (ORDER[b.status] - (b.live ? 1 : 0)) || b.rank - a.rank);
  }

  function bar(r) {
    const b = r.opp && r.opp.bar;
    if (r.guest) return `<span class="cl-none">${esc(w('chatting'))}</span>`;
    if (!b) {
      // a prospect with public data gets a small preview figure instead of "No data yet"
      const pv = r.opp && r.opp.preview;
      if (pv) return `<span class="cl-bar pv"><span class="track"><i style="width:${Math.round(Math.min(1, Math.abs(Number(pv.value))) * 100)}%"></i></span><span class="v">${esc(L(pv, 'label'))}</span></span>`;
      return `<span class="cl-none">${esc(w('nodata'))}</span>`;
    }
    const pct = b ? Math.round(Number(b.value) * 100) : 0;
    const label = b ? L(b, 'short') : r.guest ? '' : w('nodata');
    const over = b && b.marker != null && Number(b.value) > Number(b.marker) ? Math.round(100 * Number(b.marker) / Number(b.value)) : null;
    return `<span class="cl-bar ${b ? esc(b.kind) : 'none'}"><span class="track"><i style="width:${pct}%${over != null ? `;background:linear-gradient(90deg, var(--purple) 0 ${over}%, var(--danger, #c41a2e) ${over}% 100%)` : ''}"></i>${b && b.marker != null ? `<em style="left:${Math.round(b.marker * 100)}%"></em>` : ''}</span><span class="v">${esc(label)}</span></span>`;
  }
  function renderList(rs) {
    list.innerHTML = rs.map(r => `<li><button type="button" class="cl-row s-${r.status}${r.id === sel ? ' on' : ''}" data-id="${esc(r.id)}">
      <span class="cl-l1">${r.status === 'need' ? '<i class="cl-dot"></i>' : ''}<b>${esc(r.name)}</b>${r.live && !r.guest ? `<span class="cl-live">${esc(w('live'))}</span>` : ''}</span>
      <span class="cl-l2">${bar(r)}<span class="cl-st s-${r.status}">${esc(r.guest ? '' : w(r.status))}</span></span></button></li>`).join('');
    list.querySelectorAll('.cl-row').forEach(b => b.onclick = () => { sel = b.dataset.id; picked = true; render(); });
  }

  // ---------- right pane ----------
  const igOf = g => (['A', 'B', 'C'].includes(String(g)) ? w('ig') : w('nig'));
  function recommendation(cr) {
    if (!cr || cr.error) return null;
    const req = Number(cr.requested || 0), lim = Number(cr.suggested_limit || 0);
    const verb = cr.grade === 'E' ? ['bad', w('recNo')] : cr.grade === 'D' ? ['warn', w('recMore')]
      : req && req > lim ? ['warn', w('recLower', { l: fmt(lim) })] : ['ok', w('recApprove')];
    return `<p class="cd-rec ${verb[0]}">${esc([verb[1], w('gradeIg', { g: cr.grade, i: igOf(cr.grade) }), w('limit', { l: fmt(lim) })].join(' · '))}</p>`;
  }
  function scorecard(cr) {
    const fs = arr(cr.factors);
    const rowsH = fs.map(f => {
      const pending = f.pending, max = Number(f.max) || 1, p = pending ? 0 : Math.round(100 * Number(f.points) / max);
      return `<li class="sc-r${pending ? ' pend' : ''}"><span class="sc-l">${esc(LANG === 'en' ? f.label_en : f.label_zh)}</span><span class="sc-t"><i style="width:${pending ? 100 : p}%"></i></span><span class="sc-v">${pending ? esc(w('jcicPending')) : `${esc(f.points)}/${esc(f.max)}`}</span></li>`;
    }).join('');
        const band = `<div class="sc-band"><div class="sc-bt">${['E', 'D', 'C', 'B', 'A'].map(g => `<span class="${g === cr.grade ? 'on' : ''}">${g}</span>`).join('')}</div><i class="sc-mk" style="left:${Math.min(99, Math.max(1, Number(cr.score) || 0))}%"><b>${esc(cr.score)}</b></i></div>`;
    return `<figure class="cd-fig"><figcaption>${esc(w('score'))}</figcaption>${band}<ul class="sc">${rowsH}</ul><p class="cd-src">${esc(w('igKey'))}</p><p class="cd-src">${esc(w('srcScore'))}</p></figure>`;
  }
  const roleName = r => (LANG === 'en' ? r.en : r.zh);
  function steps(tier, signed) {
    const done = new Set(arr(signed).map(x => x.role));
    return `<ol class="cd-signs">${arr(tier.required_signoffs).map(r => `<li class="${done.has(r.role) ? 'on' : ''}">${done.has(r.role) ? '●' : '○'} ${esc(roleName(r))}</li>`).join('<li class="ar" aria-hidden="true">→</li>')}</ol>`;
  }
  function ladder(cr, q, executed) {
    const p = q ? (asObj(q.params) || {}) : {};
    const t = p.tier || cr.tier || {}, th = arr(t.thresholds).length ? arr(t.thresholds) : [1e6, 5e6];
    const req = Number(p.amount || cr.requested || 0), lim = Number(cr.suggested_limit || 0);
    // equal-width tiers (amount scale inside each), so T1 is readable next to T3
    const top = Math.max(req, lim, th[1] * 2);
    const x = v => v <= th[0] ? (v / th[0]) * 100 / 3 : v <= th[1] ? 100 / 3 + ((v - th[0]) / (th[1] - th[0])) * 100 / 3 : 200 / 3 + Math.min(1, (v - th[1]) / (top - th[1])) * 100 / 3;
    const seg = [[0, th[0], 'T1'], [th[0], th[1], 'T2'], [th[1], top, 'T3']]
      .map(([a, b, id]) => `<span class="ld-seg${t.tier === id ? ' on' : ''}" style="left:${x(a).toFixed(1)}%;width:${(x(b) - x(a)).toFixed(1)}%"><b>${id}</b></span>`).join('');
    const mk = (v, cls) => v > 0 ? `<span class="ld-mk ${cls}" style="left:${x(v).toFixed(1)}%"><i></i></span>` : '';
    const money = v => (LANG === 'en' ? `NT$${v >= 1e6 ? fmt(v / 1e6) + 'M' : fmt(v / 1e3) + 'k'}` : `${fmt(v / 1e4)} 萬`);
    const legend = `<p class="ld-lg">${req ? `<span class="req"><i></i>${esc(w('reqM'))} NT$${fmt(req)}</span>` : ''}${lim ? `<span class="lim"><i></i>${esc(w('limM'))} NT$${fmt(lim)}</span>` : ''}</p>`;
    return `<figure class="cd-fig"><figcaption>${esc(w('tiers'))}${t.tier ? ` · <b>${esc(t.tier)}</b>` : ''}</figcaption>
      <div class="ld2"><div class="ld-track">${seg}</div>${mk(lim, 'lim')}${mk(req, 'req')}</div>
      <div class="ld-ax"><span>0</span><span style="left:${x(th[0]).toFixed(1)}%">${money(th[0])}</span><span style="left:${x(th[1]).toFixed(1)}%">${money(th[1])}</span></div>${legend}
      ${t.required_signoffs ? `<p class="cd-sign">${esc(w('signoff'))}</p>${steps(t, executed ? arr(t.required_signoffs) : p.signoffs)}` : ''}<p class="cd-src">${esc(w('srcLadder'))}</p></figure>`;
  }
  function decision(r) {
    const q = r.crs[0];
    if (!q) return '';
    const p = asObj(q.params) || {};
    const what = `${w('what.' + q.action) !== 'what.' + q.action ? w('what.' + q.action) : actLabel(q.action)}${p.amount != null ? ' NT$' + fmt(p.amount) : ''}`;
    const after = w('after.' + q.action);
    const ev = arr(q.evidence).slice(0, 2);
    const tier = p.tier || null, signed = arr(p.signoffs);
    const open = tier ? arr(tier.required_signoffs).filter(x => !signed.some(s => s.role === x.role)) : [];
    const t1 = tier && tier.tier === 'T1';
    const flow = tier ? `<div class="cd-tier"><b class="cd-tid">${esc(tier.tier)}</b>${steps(tier, signed)}</div>
      <p class="cd-why">${arr(tier.reasons).slice(0, 3).map(x => esc(LANG === 'en' ? x.en : x.zh)).join(' · ')}</p>
      ${p.memo_5p ? `<details class="cd-memo"><summary>${esc(w('memo'))}</summary><ul>${arr(p.memo_5p.items).map(m => `<li><b>${esc(m.p)}</b> ${esc(LANG === 'en' ? m.en : m.zh)}</li>`).join('')}</ul></details>` : ''}
      ${!t1 && open.length ? `<label class="cd-as">${esc(w('as'))} <select class="cd-role">${open.map(x => `<option value="${esc(x.zh)}">${esc(roleName(x))}</option>`).join('')}</select></label>` : ''}` : '';
    return `<section class="cd-dec" data-id="${esc(q.id)}"><h3>${esc(w('decide'))}</h3><p class="cd-what"><b>${esc(what)}</b></p>
      ${after && after !== 'after.' + q.action ? `<p class="cd-after">${esc(w('will', { w: after }))}</p>` : ''}
      ${ev.length ? `<div class="cd-ev">${ev.map(e => `<q class="rawtext">${esc(e.quote)}</q>`).join('')}</div>` : ''}
      ${arr(p.differs).length ? `<ul class="cd-diffs">${arr(p.differs).map(d => `<li>${esc(LANG === 'en' ? d.label_en : d.label_zh)}: ${esc(LANG === 'en' ? (d.src === 'registry' ? 'registry' : 'source') : (d.src === 'registry' ? '登記' : '來源'))} ${esc(fmtV(d.source))} → <b>${esc(LANG === 'en' ? 'customer' : '客戶')} ${esc(fmtV(d.customer))}</b></li>`).join('')}</ul>` : ''}${flow}
      <div class="cd-btns"><button type="button" class="btn primary cd-cta-btn" data-act="ok">${esc(w('approve'))}</button>${t1 ? '' : `<details class="cd-moremenu"><summary class="btn secondary">${esc(LANG === 'en' ? 'More' : '更多')}</summary><div class="cd-menu"><button type="button" class="linkbtn" data-act="edit">${esc(w('edit'))}</button><button type="button" class="linkbtn" data-act="no">${esc(w('reject'))}</button></div></details>`}</div>
      <p class="cd-res" role="status"></p></section>`;
  }
  // ---------- ONE big SEE + ONE primary CTA, for every state (owner rule) ----------
  const pulseOf = cid => {
    const c = pcache[cid];
    if (!c || Date.now() - c.t > 15000) {
      pcache[cid] = { t: Date.now(), d: c ? c.d : null };
      fetch('/api/pulse/rm?cid=' + encodeURIComponent(cid), { cache: 'no-store' }).then(x => x.ok ? x.json() : null)
        .then(d => { if (d && !d.error) { pcache[cid] = { t: Date.now(), d }; const b = document.getElementById('cd-body'); if (b) b.dataset.sig = ''; try { render(); } catch (e) {} } }).catch(() => {});
    }
    return c ? c.d : null;
  };
  const actOf = (cid, kind) => acts.find(a => a.cid === cid && a.kind === kind);
  function hero(r, cr) {
    const H = (label, big, cap, btns, extra) => `<section class="cd-hero"><p class="cd-hl">${esc(label)}</p><p class="cd-big${/\d/.test(big) ? '' : ' txt'}">${big}</p>${extra || ''}${cap ? `<p class="cd-cap">${esc(cap)}</p>` : ''}<div class="cd-cta">${btns}</div><p class="cd-hres" role="status"></p></section>`;
    const B = (cta, label, primary) => `<button type="button" class="btn ${primary ? 'primary cd-cta-btn' : 'secondary'}" data-cta="${cta}">${esc(label)}</button>`;
    if (r.guest) {
      const s = arr(typeof tlSessions !== 'undefined' ? tlSessions : []).find(x => x.sid === r.sid) || {};
      return H(w('hLast'), `<q class="cd-quote">${esc(String(s.last_customer || '—').slice(0, 140))}</q>`, '', B('take', w('ctaTake'), true));
    }
    if (r.crs.length) {
      const p = asObj(r.crs[0].params) || {};
      const req = Number(p.amount || (cr && cr.requested) || 0), lim = Number((cr && cr.suggested_limit) || 0);
      return `<section class="cd-hero"><p class="cd-hl">${esc(w('hReq'))}</p><p class="cd-big">NT$${fmt(req)}</p>${lim ? `<p class="cd-cap">${esc(w('sugg', { l: fmt(lim) }))} · ${esc(w('srcCode'))}</p>` : ''}</section>`;
    }
    const pu = pulseOf(r.id);
    if (r.status === 'inv' || (pu && pu.state === 'unknown')) {
      const inv = actOf(r.id, 'invite');
      const pv = r.opp && r.opp.preview, kn = pu && pu.known;
      const big = pv ? esc(L(pv, 'label')) : kn ? esc(LANG === 'en' ? kn.industry_en : kn.industry_zh) : esc(w('unknownTill'));
      const cap = pv ? w('srcMops') : kn ? `${w('founded', { y: kn.founded || '—', e: kn.employees ?? '—' })} · ${w('srcReg')}` : w('whyList', { r: L(r.opp, 'signal') });
      const btns = inv ? `<span class="cd-done">${esc(w('invited'))}</span>${B('cust', w('ctaOpenCust'), true)}` : B('invite', w('ctaInvite'), true);
      return H(w('hInvite'), big, `${cap} · ${w('unknownTill')}`, btns, '');
    }
    if (r.status === 'nofin' || r.status === 'recv') {
      const b = r.opp && r.opp.bar, task = actOf(r.id, 'nba');
      const v = b ? Math.round(Number(b.value) * 100) : null;
      const big = v != null ? `${v}%` : esc(L(r.opp, 'answer'));
      const meter = b ? `<span class="cd-meter"><i style="width:${Math.min(100, v)}%"></i>${b.marker != null ? `<em style="left:${Math.round(b.marker * 100)}%"></em>` : ''}</span>` : '';
      const btns = task ? `<span class="cd-done">${esc(w('taskLogged'))}</span>${B('pulse', w('ctaPulse'), true)}` : B('recv', w('ctaRecv'), true);
      return H(b && b.kind === 'overdue' ? w('hOverdue') : L(r.opp, 'answer'), big, `${L(b, 'label') || ''} · ${w('srcCode')}`, btns, meter);
    }
    const lend = pu && pu.lendable != null ? pu.lendable : cr ? cr.suggested_limit : null;
    const top = pu && arr(pu.points)[0];
    const capTop = top ? `${LANG === 'en' ? top.en : top.zh} → ${LANG === 'en' ? top.product_en : top.product_zh}` : String(L(r.opp, 'signal') || '');
    return H(w('hLend'), lend != null ? esc(w('lendUpTo', { l: fmt(lend) })) : esc(w('unknownTill')), `${capTop} · ${w('srcCode')}`,
      B('pulse', w('ctaReview'), true) + (cr ? B('score', w('ctaScore'), false) : ''));
  }
  async function onCta(btn, r) {
    const res = btn.closest('.cd-hero').querySelector('.cd-hres');
    const cta = btn.dataset.cta;
    if (cta === 'take') { if (typeof takeover === 'function') takeover(r.sid); return; }
    if (cta === 'cust') { window.open('/', '_blank', 'noopener'); return; }
    if (cta === 'pulse') { location.href = '/pulse/rm?cid=' + encodeURIComponent(r.id); return; }
    if (cta === 'score') { const f = document.querySelector('#cd-body .cd-charts'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    btn.disabled = true; res.textContent = w('sending');
    try {
      const x = await fetch('/api/pulse/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cid: r.id, kind: cta === 'invite' ? 'invite' : 'nba', note: cta }) });
      const j = await x.json();
      if (!x.ok || j.error) throw new Error(j.error || x.status);
      acts.unshift({ cid: r.id, kind: j.kind });
      res.textContent = cta === 'invite' ? w(j.delivered ? 'sent' : 'sentLog') : w('taskLogged');
      setTimeout(() => { const b = document.getElementById('cd-body'); if (b) b.dataset.sig = ''; try { render(); } catch (e) {} }, 1500);
    } catch (e) { res.textContent = w('fail'); btn.disabled = false; }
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
    const ask = r.guest ? w('notsigned') : loan || String(L(r.opp, 'signal') || '').split(/；|; /)[0];
    const [a, b] = String((k && k.progress) || '').split('/').map(Number);
    const stepBar = k && b ? `<div class="cd-steps"><span>${esc(w('steps', { a, b }))}</span><span class="sme-bar"><span class="sme-fill" style="width:${Math.round(100 * a / b)}%"></span></span></div>` : '';
    const rec = recommendation(cr) || (r.opp ? `<p class="cd-rec ${r.status === 'fin' ? 'warn' : r.status === 'inv' ? '' : 'ok'}">${esc(L(r.opp, 'answer'))}${L(r.opp, 'product') ? ' · ' + esc(L(r.opp, 'product')) : ''}</p>` : '');
    const day = typeof TZ_DAY !== 'undefined' ? TZ_DAY : '';
    const charts = cr ? `<section class="cd-sec"><h4 class="cd-eye">${esc(w('credit'))}</h4><div class="cd-charts">${scorecard(cr)}${(() => { const pq = r.crs.find(q => q.action === 'sme_credit_review');
      // after execution there is no pending CR: read the decided one, and show every required sign-off as done
      const dq = pq ? null : arr(typeof crRows !== 'undefined' ? crRows : []).find(q => q.customer_id === r.id && q.action === 'sme_credit_review' && q.status !== 'pending');
      const ok = !!dq && !/reject|declin/i.test(String(dq.status) + ' ' + String(dq.outcome || ''));
      return ladder(cr, pq || dq, ok || (k && arr(k.steps).some(s => s.key === 'loan_precheck' && s.status === 'done'))); })()}</div><p class="cd-sim">${esc(LANG === 'en' ? `Simulated · as of ${day}` : `模擬資料 · 截至 ${day}`)}</p></section>` : '';
    let heroH = '';
    try { heroH = hero(r, cr); } catch (e) { console.warn('hero', e); }
    const line = r.crs.length && rec ? rec : `<p class="cd-ask">${esc(ask)}</p>`;
    const tag = r.opp && r.opp.prospect ? `<span class="cd-tag">${esc(w('tagProspect'))}</span>` : r.opp && r.opp.won ? `<span class="cd-tag won">${esc(w('tagWon'))}</span>` : '';
    const html = `<header class="cd-h"><h2>${esc(r.guest ? w('visitor') : r.full || r.name)}${tag}</h2>${line}${stepBar}</header>${heroH}${decision(r)}${charts}`;
    const sig = JSON.stringify([html.length, html.slice(0, 400), LANG]);
    if (body.dataset.sig !== sig) {
      body.innerHTML = html; body.dataset.sig = sig;
      body.querySelectorAll('[data-cta]').forEach(btn => btn.onclick = () => onCta(btn, r));
      const dec = body.querySelector('.cd-dec');
      if (dec) dec.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
        const id = dec.dataset.id, act = btn.dataset.act, res = dec.querySelector('.cd-res');
        if (act === 'edit') { if (typeof openCR === 'function') openCR(id); return; }
        dec.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try {
          const role = dec.querySelector('.cd-role');
          const who = role ? role.value : ((document.getElementById('dr-reviewer') || {}).value || '經辦');
          const { ok, j } = await postDecision(id, act === 'ok', null, who);
          const left = arr(j && j.remaining);
          const ROLE = { officer: ['經辦', 'Officer'], manager: ['主管', 'Branch manager'], committee: ['授審會', 'Credit committee'] };
          const nm = k => (ROLE[k] || [k, k])[LANG === 'en' ? 1 : 0];
          res.textContent = ok && left.length ? w('signed', { r: nm(j.signed_off), n: left.map(nm).join(LANG === 'en' ? ', ' : '、') }) : ok ? w(act === 'ok' ? 'ok' : 'rej') : w('fail');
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
    if (Date.now() - ACTS_AT > 5000) { ACTS_AT = Date.now(); try { const r = await fetch('/api/pulse/acts', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); acts = arr(j.acts); } } catch (e) {} }
    try { render(); } catch (e) { console.warn('work view', e); }
  }
  const sum = document.querySelector('#cd-ai > summary');
  const paintSum = () => { if (sum) sum.textContent = w('ai'); const h = document.getElementById('cl-h'); if (h) h.textContent = w('h'); };
  paintSum();
  window.addEventListener('langchange', () => { paintSum(); const b = document.getElementById('cd-body'); if (b) b.dataset.sig = ''; render(); });
  load(); setInterval(load, 3000);
})();
