/* SME acquisition journey: service-plan + case-tracker cards (phone) and the case column (console). Needs common.js. */
(() => {
  // ---------- i18n (merged into common.js's dictionary, so the EN/中文 toggle covers these too) ----------
  const ZH = {
    'sme.plan':'服務計畫', 'sme.case':'案件追蹤', 'sme.caseno':'案件 {n}', 'sme.next':'下一步：{s}', 'sme.alldone':'全部完成，客戶經理會與您聯繫',
    'sme.gap':'現金缺口 NT${a}，{d} 轉負', 'sme.foot':'AI 經辦只能準備；簽署與放行由您本人，授信與開戶審核由行員決定。',
    'sme.col':'服務計畫・案件', 'sme.col.en':'Service plan & case', 'sme.none':'尚無企業案件', 'sme.none2':'客戶完成免費企業財務健檢後，案件會出現在這裡。',
    'sme.st.todo':'待辦', 'sme.st.in_progress':'進行中', 'sme.st.waiting_customer':'待您確認', 'sme.st.waiting_staff':'待行員審核', 'sme.st.done':'完成', 'sme.st.blocked':'未通過',
    'sug.sme':'下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠',
    'sug.sme.send':'下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠。我們還不是貴行客戶。我是旭日食品貿易的負責人陳雅婷，手機 0922555777，生日 1983-09-17。',
    'ap.amount.approx':'金額（約）',
    'ap.esign':'待本人電子簽署', 'ap.fx':'待放行 · 外匯匯款', 'ap.item':'申請項目', 'ap.sign':'簽署', 'ap.signed':'已完成電子簽署', 'ap.fxok':'已放行，預約於付款日匯出',
  };
  const EN = {
    'sme.plan':'Service plan', 'sme.case':'Case tracker', 'sme.caseno':'Case {n}', 'sme.next':'Next: {s}', 'sme.alldone':'All done; your relationship manager will call',
    'sme.gap':'Cash gap NT${a}; negative from {d}', 'sme.foot':'The AI only prepares. You sign and approve (放行); credit and KYC decisions are made by bank staff.',
    'sme.col':'Service plan & case', 'sme.col.en':'', 'sme.none':'No business case yet', 'sme.none2':'A case appears here after the free AI business check-up.',
    'sme.st.todo':'To do', 'sme.st.in_progress':'In progress', 'sme.st.waiting_customer':'Waiting for you', 'sme.st.waiting_staff':'With bank staff', 'sme.st.done':'Done', 'sme.st.blocked':'Not approved',
    'sug.sme':'We must pay a Japanese supplier ¥3,000,000 next month, but cash is tight',
    'sug.sme.send':'We must pay a Japanese supplier ¥3,000,000 next month, but cash looks tight. We are not yet a customer. I am 陳雅婷, owner of 旭日食品貿易; mobile 0922555777, birthday 1983-09-17.',
    'ap.amount.approx':'Amount (approx.)',
    'ap.esign':'E-sign (本人電子簽署)', 'ap.fx':'Approve FX remittance (放行)', 'ap.item':'Application', 'ap.sign':'Sign', 'ap.signed':'Signed', 'ap.fxok':'Approved; scheduled for the due date',
  };
  try { Object.assign(I18N.zh, ZH); Object.assign(I18N.en, EN); } catch (e) {}
  const t = (k, v) => (typeof T === 'function' ? T(k, v) : (ZH[k] || k).replace(/\{(\w+)\}/g, (m, x) => (v || {})[x] ?? ''));
  const zh = () => typeof LANG === 'undefined' || LANG !== 'en';
  try {
    Object.assign(ACT, { start_business_checkup:'免費企業財務健檢', create_service_plan:'服務計畫', get_service_plan:'案件進度', prepare_fx_remittance:'外匯匯款',
      precheck_sme_loan:'信保／週轉金預審', apply_sme_loan:'貸款申請簽署', start_corporate_account_opening:'法人開戶', request_rm:'轉介客戶經理',
      sme_credit_review:'授信審核 · 專員', corporate_kyc_review:'法人開戶 KYC 覆核' });
    Object.assign(ACT_EN, { start_business_checkup:'Free business check-up', create_service_plan:'Service plan', get_service_plan:'Case status', prepare_fx_remittance:'FX remittance',
      precheck_sme_loan:'Loan pre-check', apply_sme_loan:'Loan application e-sign', start_corporate_account_opening:'Corporate account opening', request_rm:'Hand-off to an RM',
      sme_credit_review:'Credit review (staff)', corporate_kyc_review:'Corporate KYC review (staff)' });
  } catch (e) {}

  const TOOLS = new Set(['start_business_checkup', 'create_service_plan', 'get_service_plan', 'prepare_fx_remittance', 'precheck_sme_loan', 'apply_sme_loan',
    'start_corporate_account_opening', 'request_rm']);
  const PILL = { done:'on', waiting_customer:'warn', waiting_staff:'warn', in_progress:'off', todo:'off', blocked:'bad' };
  const pill = s => `<span class="pill status ${PILL[s] || 'off'}"><i class="dot"></i>${esc(t('sme.st.' + s))}</span>`;
  const title = s => zh() ? s.title_zh : s.title_en;
  const nt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const nextTxt = v => v.next_action ? t('sme.next', { s: zh() ? v.next_action.title_zh : v.next_action.title_en }) : t('sme.alldone');
  const bar = v => { const [a, b] = String(v.progress || '0/5').split('/').map(Number); const pct = b ? Math.round(100 * a / b) : 0;
    return `<span class="sme-bar" role="progressbar" aria-valuenow="${a}" aria-valuemin="0" aria-valuemax="${b}"><span class="sme-fill" style="width:${pct}%"></span></span>`; };

  function planHtml(v) {
    return `<div class="row hd"><span class="txt"><span class="t b">${esc(t('sme.plan'))}</span><span class="s">${esc(t('sme.caseno', { n: v.case_no }))}${v.company ? ' · ' + esc(v.company) : ''}</span></span></div>
      <ol class="sme-steps">${v.steps.map((s, i) => `<li class="sme-step ${esc(s.status)}"><span class="sme-k">${'abcde'[i] || ''}</span><span class="txt"><span class="t">${esc(title(s))}</span><span class="s">${esc(s.detail || '')}</span></span>${pill(s.status)}</li>`).join('')}</ol>
      <p class="cfoot">${esc(t('sme.foot'))}</p>`;
  }
  function trackerHtml(v) {
    const gap = v.cash_gap ? `<span class="s">${esc(t('sme.gap', { a: nt(v.cash_gap), d: v.first_negative_date || '—' }))}</span>` : '';
    return `<div class="row hd"><span class="txt"><span class="t b">${esc(t('sme.case'))} · ${esc(v.case_no)}</span>${gap}</span><span class="end sme-prog">${esc(v.progress)}</span></div>
      <div class="row">${bar(v)}</div>
      <div class="row"><span class="txt"><span class="t">${esc(nextTxt(v))}</span></span></div>`;
  }

  // ---------- phone ----------
  let sid = null, planEl = null, trackEl = null, lastSig = '', polling = null;
  async function refreshPhone() {
    if (!sid) return;
    let v = null;
    try { const r = await fetch(`/api/case?sid=${encodeURIComponent(sid)}`, { cache:'no-store' }); if (!r.ok) return; v = (await r.json()).case; } catch (e) { return; }
    if (!v) return;
    const sig = JSON.stringify([v.case_no, v.progress, v.steps.map(s => s.status + s.detail), v.plan_created, typeof LANG !== 'undefined' ? LANG : '']);
    if (sig === lastSig) return;
    const changed = lastSig !== ''; lastSig = sig;
    const log = document.getElementById('log'); if (!log) return;
    if (v.plan_created) {
      if (!planEl) { planEl = document.createElement('div'); planEl.className = 'grp gcard sme-plan'; planEl.setAttribute('role', 'group'); log.appendChild(planEl); }
      planEl.innerHTML = planHtml(v);
    }
    if (!trackEl) { trackEl = document.createElement('div'); trackEl.className = 'grp gcard sme-track'; trackEl.setAttribute('role', 'status'); trackEl.setAttribute('aria-live', 'polite'); }
    trackEl.innerHTML = trackerHtml(v);
    if (changed || !trackEl.parentNode) log.appendChild(trackEl); // the one compact card stays at the bottom when its status moves
    window.scrollTo({ top: document.documentElement.scrollHeight });
    if (!polling) polling = setInterval(refreshPhone, 4000);
  }
  /** Called by customer.js after every chat reply. */
  function afterChat(j, sessionId) {
    sid = sessionId;
    const calls = Array.isArray(j && j.calls) ? j.calls : [];
    if (calls.some(c => c && TOOLS.has(c.tool)) || lastSig) setTimeout(refreshPhone, 50);
  }

  /** Text for an approval card that is not a payment (e-sign) or is an FX 放行. */
  function cardKind(p) {
    const a = String(p.action || ''), s = String(p.summary || '');
    if (a === 'prepare_fx_remittance' || /^外匯匯出/.test(s)) return 'fx';
    if (['start_corporate_account_opening', 'apply_sme_loan', 'confirm_securities_application'].includes(a) || /^(法人開戶申請|週轉金貸款申請|證券開戶申請)/.test(s)) return 'esign';
    return 'pay';
  }

  // ---------- console: the case column in "Agent at work" ----------
  async function refreshConsole() {
    const box = document.getElementById('smecase'); if (!box) return;
    if (document.getElementById('work') && document.getElementById('work').hidden) return;
    let j; try { const r = await fetch('/api/console', { cache:'no-store' }); if (!r.ok) return; j = await r.json(); } catch (e) { return; }
    const cases = Array.isArray(j && j.sme_cases) ? j.sme_cases : [];
    const list = document.getElementById('smecase-list');
    const sig = JSON.stringify(cases.map(c => [c.case_no, c.steps.map(s => s.status + s.detail)]).concat([typeof LANG !== 'undefined' ? LANG : '']));
    if (list.dataset.sig === sig) return; list.dataset.sig = sig;
    if (!cases.length) { list.innerHTML = `<div class="calm"><p>${esc(t('sme.none'))}</p><p class="mut sm">${esc(t('sme.none2'))}</p></div>`; return; }
    list.innerHTML = cases.slice(0, 3).map(v => `<article class="sme-case">
      <div class="sme-h"><b>${esc(v.case_no)}</b><span class="mut sm">${esc(v.company || v.customer_id)}</span><span class="sp"></span><span class="sme-prog">${esc(v.progress)}</span></div>
      ${bar(v)}
      ${v.cash_gap ? `<p class="mut sm">${esc(t('sme.gap', { a: nt(v.cash_gap), d: v.first_negative_date || '—' }))}</p>` : ''}
      <ol class="sme-steps">${v.steps.map((s, i) => `<li class="sme-step ${esc(s.status)}"><span class="sme-k">${'abcde'[i] || ''}</span><span class="txt"><span class="t">${esc(title(s))}</span><span class="s">${esc(s.detail || '')}</span></span>${pill(s.status)}</li>`).join('')}</ol>
      <p class="sme-next">${esc(nextTxt(v))}</p></article>`).join('');
  }
  if (document.getElementById('smecase')) { refreshConsole(); setInterval(refreshConsole, 3000); }

  window.SME = { afterChat, refreshPhone, cardKind, t };
})();
