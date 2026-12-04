/* SME acquisition journey: keeps ONE live service_plan card (the plan is also the case tracker) on the phone, and the
   case column in the console's "Agent at work" view. Rendering is cards.js's service_plan template. Needs common.js, cards.js. */
(() => {
  const ZH = {
    'sme.none':'尚無企業案件', 'sme.none2':'客戶完成免費企業財務健檢後，案件會出現在這裡。',
    'sug.sme':'日本貨款，現金不夠',
    'sug.sme.send':'下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠。',
    'ap.esign':'待本人電子簽署', 'ap.fx':'待放行 · 外匯匯款', 'ap.item':'申請項目', 'ap.sign':'簽署', 'ap.signed':'已完成電子簽署', 'ap.fxok':'已放行，預約於付款日匯出',
    'ap.amount.approx':'金額（約）',
    'sug.c008':'申請週轉金 500 萬',
    'sug.c008.send':'我們想申請 NT$5,000,000 週轉金。',
  };
  const EN = {
    'sme.none':'No business case yet', 'sme.none2':'A case appears here after the free AI business check-up.',
    'sug.sme':'Supplier bill, cash tight',
    'sug.sme.send':'We must pay a Japanese supplier ¥3,000,000 next month, but cash looks tight.',
    'ap.esign':'E-sign', 'ap.fx':'Approve FX remittance', 'ap.item':'Application', 'ap.sign':'Sign', 'ap.signed':'Signed', 'ap.fxok':'Approved; scheduled for the due date',
    'ap.amount.approx':'Amount (approx.)',
    'sug.c008':'NT$5M working capital',
    'sug.c008.send':'We would like a NT$5,000,000 working-capital loan.',
  };
  Object.assign(ZH, { 'view.label':'檢視：', 'view.cust':'客戶端', 'view.bank':'行內', 'view.line.cust':'中小企業看到的畫面', 'view.line.bank':'華南銀行行員看到的畫面（AI 經辦、閘道、覆核）',
    'roles.link':'權限', 'roles.h':'權限', 'roles.role':'角色', 'roles.look':'查詢', 'roles.prep':'準備', 'roles.approve':'放行', 'roles.sign':'核准', 'roles.codes':'讀取確認碼',
    'roles.gw':'允許・加強驗證・覆核・阻擋（固定規則，非 AI）', 'roles.own':'自己的交易', 'roles.ownapp':'自己的 App', 'roles.fix':'可修正、退回',
    'opp.h':'商機', 'opp.open':'開啟案件', 'opp.invite':'邀請健檢', 'opp.note':'依現金缺口、逾期應收、外匯需求排序（示範）；不讀取聯徵。' });
  Object.assign(EN, { 'view.label':'View:', 'view.cust':'Customer', 'view.bank':'Bank', 'view.line.cust':'What the SME sees', 'view.line.bank':'What Hua Nan staff see (AI preparer, gateway, review)',
    'roles.link':'Permissions', 'roles.h':'Permissions', 'roles.role':'Role', 'roles.look':'Look up', 'roles.prep':'Prepare', 'roles.approve':'Approve', 'roles.sign':'Sign off', 'roles.codes':'Read codes',
    'roles.gw':'allow · step up · review · block (fixed rules, not AI)', 'roles.own':'own payments', 'roles.ownapp':'own app', 'roles.fix':'can correct or reject',
    'opp.h':'Opportunities', 'opp.open':'Open case', 'opp.invite':'Invite to check-up', 'opp.note':'Ranked by cash gap, overdue receivables and FX need (demo); never reads JCIC.' });
  try { Object.assign(I18N.zh, ZH); Object.assign(I18N.en, EN); applyI18n(); } catch (e) {}
  const t = (k, v) => (typeof T === 'function' ? T(k, v) : (ZH[k] || k).replace(/\{(\w+)\}/g, (m, x) => (v || {})[x] ?? ''));
  try {
    Object.assign(ACT, { start_business_checkup:'免費企業財務健檢', business_health_report:'企業財務健檢報告', create_service_plan:'服務計畫', get_service_plan:'案件進度',
      prepare_fx_remittance:'外匯匯款', precheck_sme_loan:'信保／週轉金預審', apply_sme_loan:'貸款申請簽署', start_corporate_account_opening:'法人開戶',
      request_rm:'轉介客戶經理', sme_credit_review:'授信審核 · 專員', corporate_kyc_review:'法人開戶 KYC 覆核' });
    Object.assign(ACT_EN, { start_business_checkup:'Free business check-up', business_health_report:'Business health report', create_service_plan:'Service plan',
      get_service_plan:'Case status', prepare_fx_remittance:'FX remittance', precheck_sme_loan:'Loan pre-check', apply_sme_loan:'Loan application e-sign',
      start_corporate_account_opening:'Corporate account opening', request_rm:'Hand-off to an RM', sme_credit_review:'Credit review (staff)', corporate_kyc_review:'Corporate KYC review (staff)' });
  } catch (e) {}

  const TOOLS = new Set(['start_business_checkup', 'business_health_report', 'create_service_plan', 'get_service_plan', 'prepare_fx_remittance',
    'precheck_sme_loan', 'apply_sme_loan', 'start_corporate_account_opening', 'request_rm']);
  const lang = () => (typeof LANG !== 'undefined' ? LANG : '');
  const sigOf = v => JSON.stringify([v.case_no, v.progress, (v.steps || []).map(s => s.status + s.detail), lang()]);

  // ---------- phone: one live service_plan card, re-rendered in place, moved to the bottom when a step moves ----------
  let sid = null, planEl = null, lastSig = '', polling = null;
  function adopt(el, v) {
    if (planEl && planEl !== el) planEl.remove(); // only one live plan card
    planEl = el; lastSig = sigOf(v || {});
    if (!polling) polling = setInterval(refreshPhone, 4000);
  }
  async function refreshPhone() {
    if (!sid || !window.Cards || window.Workspace) return; // the plan lives in the workspace, never twice
    let v = null;
    try { const r = await fetch(`/api/case?sid=${encodeURIComponent(sid)}`, { cache:'no-store' }); if (!r.ok) return; v = (await r.json()).case; } catch (e) { return; }
    if (!v || !v.plan_created) return;
    const sig = sigOf(v);
    if (sig === lastSig && planEl) return;
    const log = document.getElementById('log'); if (!log) return;
    const card = { template: 'service_plan', data: v };
    if (!planEl) planEl = Cards.el(card); else planEl.innerHTML = Cards.html(card);
    log.appendChild(planEl);
    lastSig = sig;
    window.scrollTo({ top: document.documentElement.scrollHeight });
    if (!polling) polling = setInterval(refreshPhone, 4000);
  }
  /** Called by customer.js after every chat reply. */
  function afterChat(j, sessionId) {
    sid = sessionId;
    const calls = Array.isArray(j && j.calls) ? j.calls : [];
    if (calls.some(c => c && TOOLS.has(c.tool)) || lastSig) setTimeout(refreshPhone, 50);
  }

  /** Approval cards that are not payments: e-sign (開戶／貸款申請) or an FX 放行. */
  function cardKind(p) {
    const a = String(p.action || ''), s = String(p.summary || '');
    if (a === 'prepare_fx_remittance' || /^外匯匯出/.test(s)) return 'fx';
    if (['start_corporate_account_opening', 'apply_sme_loan', 'confirm_securities_application'].includes(a) || /^(法人開戶申請|週轉金貸款申請|證券開戶申請)/.test(s)) return 'esign';
    return 'pay';
  }

  // ---------- console: the case column ----------
  async function refreshConsole() {
    const list = document.getElementById('smecase-list'); if (!list || !window.Cards) return;
    const work = document.getElementById('work'); if (work && work.hidden) return;
    let j; try { const r = await fetch('/api/console', { cache:'no-store' }); if (!r.ok) return; j = await r.json(); } catch (e) { return; }
    const cases = Array.isArray(j && j.sme_cases) ? j.sme_cases : [];
    const opps = Array.isArray(j && j.opportunities) ? j.opportunities : [];
    const sig = JSON.stringify(cases.slice(0, 3).map(sigOf).concat([lang(), JSON.stringify(opps)]));
    if (list.dataset.sig === sig) return; list.dataset.sig = sig;
    // Bank view (staff route only): the plan, then the credit view with grade, factors, limit, rate band, alerts, products.
    const en = lang() === 'en';
    const L = (o, k) => (en && o[k + '_en']) || o[k] || '';
    const barOf = o => {
      const b = o.bar; if (!b) return `<span class="opp-bar none"></span>`;
      const pct = Math.round(Number(b.value) * 100);
      return `<span class="opp-bar ${esc(b.kind)}" title="${esc(L(b, 'label'))}"><span class="track"><i style="width:${pct}%"></i>${b.marker != null ? `<em style="left:${Math.round(b.marker * 100)}%"></em>` : ''}</span><span class="v">${esc(L(b, 'short') || L(b, 'label'))}</span></span>`;
    };
    const oppHtml = opps.length ? `<section class="opp"><h3 class="opp-h" title="${esc(t('opp.note'))}">${esc(t('opp.h'))}</h3><ol class="opp-list">${opps.map(o => `<li class="opp-row" title="${esc(L(o, 'signal') + ' · ' + L(o, 'product'))}">
        ${o.case_no ? `<a href="#case-${esc(o.case_no)}" class="opp-name">${esc(o.company)}</a>` : `<b class="opp-name">${esc(o.company)}</b>`}${barOf(o)}<span class="opp-ans ${o.answer === '建議融資' ? 'opp-fin' : o.action === 'invite' ? 'opp-inv' : 'opp-no'}">${esc(L(o, 'answer'))}</span></li>`).join('')}</ol></section>` : '';
    list.innerHTML = oppHtml + (cases.length ? cases.slice(0, 3).map(v => `<article class="sme-case tcard tc-service_plan" id="case-${esc(v.case_no)}">${Cards.html({ template: 'service_plan', data: v })}</article>`
      + (v.credit && !v.credit.error ? `<article class="sme-case tcard tc-credit_view">${Cards.html({ template: 'credit_view', data: { ...v.credit, variant: 'bank' } })}</article>` : '')).join('')
      : '');
  }
  if (document.getElementById('smecase')) { refreshConsole(); setInterval(refreshConsole, 3000); }

  window.SME = { afterChat, refreshPhone, adopt, cardKind, t };
})();
