/* Customer workspace (left pane on desktop, 工作區 tab on phones): structured display and input.
   Sign in → consent → dashboard → service plan. Every submit runs the same tool through POST /api/form/:tool, so the
   Trust Gateway, audit log and approval cards are exactly those of the chat. Needs common.js, cards.js, customer.js (sid). */
(() => {
  const ZH = {
    'ws.tab':'工作區', 'ws.chat':'助理', 'ws.title':'工作區',
    'ws.s1':'登入', 'ws.s2':'資料授權', 'ws.s3':'經營儀表板', 'ws.s4':'服務計畫',
    'ws.try':'用示範身分試用', 'ws.trysub':'全部是虛構資料；點一下即可登入（示範）。', 'ws.use':'使用此身分',
    'ws.or':'或自行輸入', 'ws.phone':'手機號碼', 'ws.bday':'生日', 'ws.send':'傳送驗證碼', 'ws.otp':'簡訊驗證碼', 'ws.confirm':'確認',
    'ws.signed':'已登入', 'ws.switch':'切換身分', 'ws.hint':'示範銀行：請使用示範身分的手機與生日',
    'ws.shortcut':'示範：已模擬完成身分驗證與資料授權',
    'ws.c.lead':'以下資料將用於：', 'ws.c.items':'讀取的資料', 'ws.c.dur':'期間', 'ws.c.agree':'我同意上述資料用於經營健檢及本行授信評估，並了解可隨時撤回。',
    'ws.c.btn':'同意並開始健檢', 'ws.c.done':'已授權', 'ws.c.notread':'不讀取', 'ws.c.na':'此身分為個人戶，無需企業資料授權。',
    'ws.d.wait':'完成授權後，這裡會顯示現金流與經營健檢。', 'ws.d.ok':'未來 60 天現金不會轉負',
    'ws.d.head':'現金 {d} 轉負 · 缺口 NT${g}', 'ws.p.make':'建立服務計畫', 'ws.p.wait':'健檢完成後可建立服務計畫。',
    'ws.ai':'AI 已更新 · 請確認', 'ws.busy':'處理中…', 'ws.err':'未完成：',
    'p.c007':'旭日食品貿易', 'p.c007.d':'中小企業潛在客戶（主線）：現金缺口、外匯匯款、信保貸款、法人開戶',
    'p.c008':'北辰精密科技', 'p.c008.d':'興櫃公司（示範）：外部公開資訊、授信檢視',
    'p.c004':'福爾摩沙精密（王大明）', 'p.c004.d':'既有企業戶：現金流建議、供應商付款放行',
    'p.c001':'林美玲', 'p.c001.d':'個人戶：轉帳、信用卡、證券開戶',
    'sms.demo':'簡訊（示範）',
    'sug.biz':'我的經營健檢重點是什麼？', 'sug.fx':'幫我準備日本貨款匯款', 'sug.loan':'幫我預審週轉金貸款', 'sug.acct':'我要開法人帳戶',
    'f.acct':'d · 線上法人開戶', 'f.loan':'c · 信保／週轉金貸款申請', 'f.fx':'b · 外匯匯款（日本供應商）', 'f.prefill':'AI 預填', 'f.load':'由 AI 預填',
    'f.company':'公司名稱', 'f.taxid':'統一編號', 'f.found':'設立日期', 'f.capital':'資本額', 'f.addr':'登記地址', 'f.rep':'負責人', 'f.ubo':'實質受益人（持股 ≥25%）',
    'f.confirm':'我確認負責人與實質受益人資料正確', 'f.esign':'送出並電子簽署', 'f.amount':'申請金額（NT$）', 'f.term':'期數（月）', 'f.purpose':'用途',
    'f.docs':'文件', 'f.upload':'上傳（示範）', 'f.recheck':'依此金額重新預審', 'f.apply':'送出申請（電子簽署）', 'f.benef':'受款人', 'f.fxamt':'匯出金額',
    'f.code':'性質別', 'f.inv':'發票號碼', 'f.vdate':'預定匯出日', 'f.fee':'手續費＋郵電費', 'f.release':'送出放行', 'f.needacct':'需先完成法人開戶（d）才能送出放行。',
    'f.from':'來源：', 'f.cards':'待您確認',
    'sug.factors':'哪些因素影響我的貸款條件？', 'sug.ext':'彙整我們公司的公開資訊', 'sug.tx':'查最近 30 天交易', 'sug.cash':'未來三個月現金夠嗎？',
  };
  const EN = {
    'ws.tab':'Workspace', 'ws.chat':'Assistant', 'ws.title':'Workspace',
    'ws.s1':'Sign in', 'ws.s2':'Data consent', 'ws.s3':'Business dashboard', 'ws.s4':'Service plan',
    'ws.try':'Try as a demo persona', 'ws.trysub':'All fictional; one tap signs you in (示範 demo).', 'ws.use':'Use this persona',
    'ws.or':'Or enter it yourself', 'ws.phone':'Mobile', 'ws.bday':'Birthday', 'ws.send':'Send code', 'ws.otp':'SMS code', 'ws.confirm':'Confirm',
    'ws.signed':'Signed in', 'ws.switch':'Switch persona', 'ws.hint':"Demo bank: use a persona's phone and birthday",
    'ws.shortcut':'Demo: sign-in and data consent were simulated in one step (示範)',
    'ws.c.lead':'This data is used for:', 'ws.c.items':'Data read', 'ws.c.dur':'Duration', 'ws.c.agree':'I agree this data is used for the business check-up and the bank’s credit assessment (本行授信評估), and I can revoke it at any time.',
    'ws.c.btn':'Agree and run the check-up', 'ws.c.done':'Consent given', 'ws.c.notread':'Not read', 'ws.c.na':'A personal customer: no business data consent needed.',
    'ws.d.wait':'After consent, the cash flow and business check-up appear here.', 'ws.d.ok':'Cash stays positive for the next 60 days',
    'ws.d.head':'Cash runs out on {d} · gap NT${g}', 'ws.p.make':'Create the service plan', 'ws.p.wait':'The service plan comes after the check-up.',
    'ws.ai':'Updated by the AI · please check', 'ws.busy':'Working…', 'ws.err':'Not done: ',
    'p.c007':'旭日食品貿易 Sunrise Foods', 'p.c007.d':'SME prospect (main story): cash gap, FX payment, guaranteed loan, account opening',
    'p.c008':'北辰精密 Beichen Precision', 'p.c008.d':'Emerging-board company (demo): public data, credit view',
    'p.c004':'福爾摩沙精密 (王大明)', 'p.c004.d':'Existing SME customer: cash-flow advice, supplier payment release',
    'p.c001':'林美玲', 'p.c001.d':'Retail: transfers, credit card, securities account',
    'sms.demo':'SMS (示範 demo)',
    'sug.biz':'What does my check-up say?', 'sug.fx':'Prepare the Japanese supplier payment', 'sug.loan':'Pre-check a working-capital loan', 'sug.acct':'Open a corporate account',
    'f.acct':'d · Online corporate account', 'f.loan':'c · Guaranteed working-capital loan', 'f.fx':'b · FX payment (Japanese supplier)', 'f.prefill':'AI pre-filled', 'f.load':'Pre-fill with AI',
    'f.company':'Company', 'f.taxid':'Tax ID (統編)', 'f.found':'Established', 'f.capital':'Capital', 'f.addr':'Registered address', 'f.rep':'Representative (負責人)', 'f.ubo':'Beneficial owners (≥25%)',
    'f.confirm':'I confirm the representative and beneficial owners are correct', 'f.esign':'Submit and e-sign', 'f.amount':'Amount (NT$)', 'f.term':'Term (months)', 'f.purpose':'Purpose',
    'f.docs':'Documents', 'f.upload':'Upload (示範)', 'f.recheck':'Re-check this amount', 'f.apply':'Submit application (e-sign)', 'f.benef':'Beneficiary', 'f.fxamt':'Amount',
    'f.code':'Purpose code (性質別)', 'f.inv':'Invoice no.', 'f.vdate':'Value date', 'f.fee':'Fees + cable', 'f.release':'Submit for approval (放行)', 'f.needacct':'Open the corporate account (d) first, then submit for approval.',
    'f.from':'Source: ', 'f.cards':'Waiting for you',
    'sug.factors':'What drives my loan terms?', 'sug.ext':'Gather our public company data', 'sug.tx':'Show the last 30 days of transactions', 'sug.cash':'Will cash last three months?',
  };
  try { Object.assign(I18N.zh, ZH); Object.assign(I18N.en, EN); } catch (e) {}
  const t = (k, v) => T(k, v);
  try { applyI18n(); } catch (e) {} // the hint under the composer and the tabs use these keys
  const PERSONAS = [
    { id: 'C007', key: 'p.c007', phone: '0922555777', bday: '1983-09-17', sme: true, main: true },
    { id: 'C008', key: 'p.c008', phone: '0911666888', bday: '1975-02-20', sme: true, ext: true },
    { id: 'C004', key: 'p.c004', phone: '0933222111', bday: '1979-05-08', sme: false, biz: true },
    { id: 'C001', key: 'p.c001', phone: '0912345678', bday: '1988-03-14', sme: false },
  ];
  const ws = document.getElementById('ws');
  if (!ws) return;
  const S = { verified: false, customer: null, persona: null, consented: false, dash: {}, plan: null, otpSent: false, smsCode: '', busy: false, shortcut: false,
    forms: {}, fresh: {} };
  // a persistent box for approval cards (e-sign / 放行) raised from the workspace: not rebuilt by render()
  const main = document.createElement('div'); main.id = 'ws-main'; ws.appendChild(main);
  const apprBox = document.createElement('div'); apprBox.id = 'ws-approvals'; apprBox.className = 'ws-appr'; ws.appendChild(apprBox);

  async function form(tool, args = {}) {
    const r = await fetch(`/api/form/${tool}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, args }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.detail || ('HTTP ' + r.status));
    if (j.card) takeCards([j.card]);
    if (j.approval_id != null && typeof pollPending === 'function') pollPending();
    return j;
  }
  const codeOf = body => (String(body || '').match(/(\d{6})/) || [])[1] || '';

  // ---------- rendering ----------
  const sec = (n, title, body, state) => `<section class="ws-sec ${state || ''}" id="ws-s${n}"><h2 class="ws-h"><span class="ws-n">${n}</span>${esc(title)}</h2>${body}</section>`;
  function signIn() {
    if (S.verified) {
      const p = PERSONAS.find(x => x.id === S.customer);
      return `<div class="grp ws-done"><div class="row"><span class="txt"><span class="t b">✓ ${esc(t('ws.signed'))}${p ? '：' + esc(t(p.key)) : ''}</span>${S.shortcut ? `<span class="s ws-demo">${esc(t('ws.shortcut'))}</span>` : ''}</span><button type="button" class="btn ws-switch">${esc(t('ws.switch'))}</button></div></div>`;
    }
    const cards = PERSONAS.map(p => `<button type="button" class="ws-persona${p.main ? ' main' : ''}" data-p="${p.id}">
      <span class="t b">${esc(t(p.key))}</span><span class="s">${esc(t(p.key + '.d'))}</span>
      <span class="ws-cred"><span>📱 ${esc(p.phone)}</span><span>🎂 ${esc(p.bday)}</span></span><span class="ws-use">${esc(t('ws.use'))} →</span></button>`).join('');
    const otp = S.otpSent ? `<div class="row ws-otp"><label class="ws-f"><span>${esc(t('ws.otp'))}</span><input id="ws-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" value=""></label>
      <button type="button" class="primary" id="ws-confirm">${esc(t('ws.confirm'))}</button></div>${S.smsCode ? `<p class="ws-sms">📱 ${esc(t('sms.demo'))}：驗證碼 <b>${esc(S.smsCode)}</b></p>` : ''}` : '';
    return `<p class="ws-sub">${esc(t('ws.trysub'))}</p><div class="ws-personas">${cards}</div>
      <details class="ws-manual"${S.otpSent ? ' open' : ''}><summary>${esc(t('ws.or'))}</summary>
      <div class="grp ws-form"><div class="row"><label class="ws-f"><span>${esc(t('ws.phone'))}</span><input id="ws-phone" inputmode="tel" placeholder="0922555777"></label>
      <label class="ws-f"><span>${esc(t('ws.bday'))}</span><input id="ws-bday" placeholder="1983-09-17"></label>
      <button type="button" class="btn" id="ws-send">${esc(t('ws.send'))}</button></div>${otp}</div></details>`;
  }
  let consentInfo = null;
  function consent() {
    if (!S.verified) return `<p class="ws-wait">—</p>`;
    const p = PERSONAS.find(x => x.id === S.customer);
    if (p && !p.sme && !p.biz) return `<p class="ws-wait">${esc(t('ws.c.na'))}</p>`;
    if (S.consented) return `<div class="grp ws-done"><div class="row"><span class="txt"><span class="t b">✓ ${esc(t('ws.c.done'))}</span><span class="s">${esc((consentInfo && consentInfo.purpose) || '免費企業財務健檢（現金流預測）及本行授信評估')} · 90 天，可撤回</span></span></div></div>`;
    if (!consentInfo) return `<p class="ws-wait">${esc(t('ws.busy'))}</p>`;
    const auth = arr(consentInfo.authorisations).map(a => `<li><b>${esc(a.name)}</b><span>${esc(arr(a.items).join('、'))}</span>${a.signed_with ? `<small>${esc(a.signed_with)}</small>` : ''}</li>`).join('');
    return `<div class="grp ws-form ws-consent"><div class="row col"><span class="s">${esc(t('ws.c.lead'))}</span><ul class="ws-uses">${arr(consentInfo.used_for).map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>
      <div class="row col"><span class="s">${esc(t('ws.c.items'))}</span><ul class="ws-items">${auth}</ul></div>
      <div class="row col"><span class="s">${esc(t('ws.c.notread'))}</span><span class="t">${esc(arr(consentInfo.not_read).join('；'))}</span></div>
      <div class="row"><span class="s">${esc(t('ws.c.dur'))}</span><span class="t">${esc(consentInfo.validity || '')}</span></div>
      <label class="row ws-check"><input type="checkbox" id="ws-agree"><span>${esc(t('ws.c.agree'))}</span></label>
      <div class="row"><button type="button" class="primary" id="ws-consent-btn" disabled>${esc(t('ws.c.btn'))}</button></div></div>`;
  }
  function dash() {
    const cf = S.dash.cashflow_chart, hr = S.dash.health_report, ac = S.dash.account_summary, tx = S.dash.transactions_table, ex = S.dash.external_profile, cv = S.dash.credit_view;
    if (!cf && !hr && !ac && !tx && !ex) return `<p class="ws-wait">${esc(t('ws.d.wait'))}</p>`;
    let head = '';
    if (cf) { const d = cf.data; head = d.first_negative_date ? `<p class="ws-headline bad">${esc(t('ws.d.head', { d: d.first_negative_date, g: Math.round(d.cash_gap || 0).toLocaleString('en-US') }))}</p>` : `<p class="ws-headline ok">${esc(t('ws.d.ok'))}</p>`; }
    const box = c => c ? `<div class="grp gcard tcard tc-${c.template}${c.fresh ? ' ws-fresh' : ''}" data-template="${c.template}">${c.fresh ? `<p class="ws-ai">${esc(t('ws.ai'))}</p>` : ''}${Cards.html(c)}</div>` : '';
    return head + `<div class="ws-cards">${box(cf)}${box(hr)}${box(cv)}${box(ex)}${box(ac)}${box(tx)}</div>`;
  }
  const fld = (label, value, attrs = '') => `<label class="ws-f"><span>${esc(label)}</span><input ${attrs} value="${esc(value ?? '')}"></label>`;
  const ro = (label, value) => `<div class="ws-ro"><span>${esc(label)}</span><b>${esc(value ?? '—')}</b></div>`;
  const ntd = v => (v == null || !isFinite(Number(v)) ? '—' : 'NT$' + Math.round(Number(v)).toLocaleString('en-US'));
  const stepStatus = key => ((S.plan && S.plan.steps) || []).find(s => s.key === key) || {};
  const stepPill = key => { const s = stepStatus(key); return s.status ? `<span class="pill status ${{ done: 'on', waiting_customer: 'warn', waiting_staff: 'warn', blocked: 'bad' }[s.status] || 'off'}"><i class="dot"></i>${esc(LANG === 'en' ? s.status_en : s.status_zh)}</span>` : ''; };
  function acctForm() {
    const f = S.forms.acct;
    const done = ['done', 'waiting_staff'].includes(stepStatus('account_opening').status);
    const body = !f ? `<button type="button" class="btn" data-load="acct">${esc(t('f.load'))}</button>` : `
      <div class="ws-grid">${ro(t('f.company'), f.公司名稱)}${ro(t('f.taxid'), f.統一編號)}${ro(t('f.found'), f.設立日期)}${ro(t('f.capital'), ntd(f.資本額))}${ro(t('f.addr'), f.登記地址)}${ro(t('f.rep'), (f.負責人 || {}).name)}</div>
      <p class="ws-from">${esc(t('f.from'))}${esc(f.資料來源 || '')}</p>
      <div class="ws-ubo"><span class="s">${esc(t('f.ubo'))}</span>${arr(f.實質受益人).map(u => `<div class="ws-ro"><span>${esc(u.name)}</span><b>${esc(u.share)} · ${esc(u.role)}</b></div>`).join('')}</div>
      ${done ? '' : `<label class="ws-check"><input type="checkbox" id="acct-ok"><span>${esc(t('f.confirm'))}</span></label>
      <button type="button" class="primary" id="acct-go" disabled>${esc(t('f.esign'))}</button>`}`;
    return formBox('acct', t('f.acct'), 'account_opening', body);
  }
  function loanForm() {
    const f = S.forms.loan;
    const done = ['done', 'waiting_staff', 'waiting_customer'].includes(stepStatus('loan_precheck').status);
    const body = !f ? `<button type="button" class="btn" data-load="loan">${esc(t('f.load'))}</button>` : `
      <div class="ws-grid">${fld(t('f.amount'), f.amount, 'id="loan-amt" inputmode="numeric"')}${ro(t('f.term'), f.term_months)}${ro(t('f.purpose'), f.use_of_funds || '')}${ro('DSCR', `${f.dscr_before ?? '—'} → ${f.dscr_after ?? '—'}`)}</div>
      <p class="ws-from">${esc(f.program || '')}</p>
      <div class="ws-docs"><span class="s">${esc(t('f.docs'))}</span>${arr(f.documents).map(d => `<div class="ws-doc ${d.status === 'missing' ? 'miss' : ''}"><b>${d.status === 'missing' ? '✗' : d.status === 'pending' ? '…' : '✓'}</b><span>${esc(d.doc)}<small>${esc(d.source || '')}</small></span>${d.status === 'missing' ? `<button type="button" class="btn sm" disabled>${esc(t('f.upload'))}</button>` : ''}</div>`).join('')}</div>
      ${done ? '' : `<div class="ws-acts"><button type="button" class="btn" id="loan-re">${esc(t('f.recheck'))}</button><button type="button" class="primary" id="loan-go">${esc(t('f.apply'))}</button></div>`}`;
    return formBox('loan', t('f.loan'), 'loan_precheck', body);
  }
  function fxForm() {
    const f = S.forms.fx;
    const st = stepStatus('fx_remittance').status;
    const ready = ['waiting_staff', 'done'].includes(stepStatus('account_opening').status);
    const body = !f ? `<button type="button" class="btn" data-load="fx">${esc(t('f.load'))}</button>` : `
      <div class="ws-grid">${ro(t('f.benef'), `${f.payee || ''}（${f.country || ''}）${f.swift ? ' · ' + f.swift : ''}`)}${ro(t('f.fxamt'), `${f.currency || ''} ${Number(f.fx_amount || 0).toLocaleString('en-US')} ≈ ${ntd(f.twd)}`)}
      ${ro(t('f.code'), `${f.purpose_code || ''} ${f.purpose || ''}`)}${ro(t('f.inv'), (String(f.basis || '').match(/供應商發票 (\S+?)：/) || [])[1] || '—')}${ro(t('f.vdate'), f.value_date)}${ro(t('f.fee'), f.fees ? `${ntd(f.fees.handling)} + ${ntd(f.fees.cable)}` : '—')}</div>
      ${st === 'done' || st === 'waiting_customer' ? '' : ready ? `<button type="button" class="primary" id="fx-go">${esc(t('f.release'))}</button>` : `<p class="ws-from">${esc(t('f.needacct'))}</p>`}`;
    return formBox('fx', t('f.fx'), 'fx_remittance', body);
  }
  function formBox(key, title, step, body) {
    const open = S.fresh[key] || (S.plan && S.plan.next_action && S.plan.next_action.key === step);
    return `<details class="grp ws-step${S.fresh[key] ? ' ws-fresh' : ''}" data-k="${key}"${open ? ' open' : ''}><summary><span class="t b">${esc(title)}</span>${stepPill(step)}</summary>
      ${S.fresh[key] ? `<p class="ws-ai">${esc(t('ws.ai'))}</p>` : ''}<div class="ws-stepbody">${body}</div></details>`;
  }
  function plan() {
    if (S.plan) return `<div class="grp gcard tcard tc-service_plan">${Cards.html({ template: 'service_plan', data: S.plan })}</div>`
      + `<div class="ws-forms">${acctForm()}${loanForm()}${fxForm()}</div>`;
    if (S.consented) return `<button type="button" class="primary" id="ws-plan-btn">${esc(t('ws.p.make'))}</button>`;
    return `<p class="ws-wait">${esc(t('ws.p.wait'))}</p>`;
  }
  function render() {
    const step = !S.verified ? 1 : !S.consented && (PERSONAS.find(x => x.id === S.customer) || {}).sme !== false ? 2 : 3;
    main.innerHTML = `<h1 class="title ws-title">${esc(t('ws.title'))}</h1>` +
      sec(1, t('ws.s1'), signIn(), step === 1 ? 'on' : 'done') + sec(2, t('ws.s2'), consent(), step === 2 ? 'on' : S.consented ? 'done' : '') +
      sec(3, t('ws.s3'), dash(), S.consented || Object.keys(S.dash).length ? 'on' : '') + sec(4, t('ws.s4'), plan(), S.plan ? 'on' : '') +
      '';
    wire();
    Object.values(S.dash).forEach(c => { c.fresh = false; });
    S.fresh = {};
  }
  function wire() {
    ws.querySelectorAll('.ws-persona').forEach(b => b.onclick = () => persona(b.dataset.p));
    const q = id => ws.querySelector('#' + id);
    if (q('ws-send')) q('ws-send').onclick = () => sendCode(q('ws-phone').value.trim(), q('ws-bday').value.trim());
    if (q('ws-confirm')) q('ws-confirm').onclick = () => confirmCode(q('ws-code').value.trim());
    if (q('ws-agree')) q('ws-agree').onchange = e => { q('ws-consent-btn').disabled = !e.target.checked; };
    if (q('ws-consent-btn')) q('ws-consent-btn').onclick = () => giveConsent();
    if (q('ws-plan-btn')) q('ws-plan-btn').onclick = () => run(async () => { const j = await form('create_service_plan'); if (j.output && j.output.case) S.plan = j.output.case; });
    const sw = ws.querySelector('.ws-switch'); if (sw) sw.onclick = () => location.reload();
    ws.querySelectorAll('[data-load]').forEach(b => b.onclick = () => run(() => loadForm(b.dataset.load)));
    if (q('acct-ok')) q('acct-ok').onchange = e => { q('acct-go').disabled = !e.target.checked; };
    if (q('acct-go')) q('acct-go').onclick = () => run(async () => { await form('start_corporate_account_opening', { owner_confirmed: true }); await refreshPlan(); });
    if (q('loan-re')) q('loan-re').onclick = () => run(async () => { const a = Number(String(q('loan-amt').value).replace(/[^\d.]/g, '')); await loadLoan(a > 0 ? a : undefined); });
    if (q('loan-go')) q('loan-go').onclick = () => run(async () => { const a = Number(String(q('loan-amt').value).replace(/[^\d.]/g, ''));
      if (a > 0 && a !== Number(S.forms.loan.amount)) await loadLoan(a); await form('apply_sme_loan', a > 0 ? { amount: a } : {}); await refreshPlan(); });
    if (q('fx-go')) q('fx-go').onclick = () => run(async () => { await loadForm('fx'); await refreshPlan(); });
  }
  let dashFocus = false;
  async function run(fn) {
    if (S.busy) return; S.busy = true; ws.classList.add('busy');
    try { await fn(); } catch (e) { note(t('ws.err') + (e.message || e)); } finally {
      S.busy = false; ws.classList.remove('busy'); render(); syncSuggest();
      // after sign-in, the dashboard (headline + cards) is the point: bring its top into view, never the plan below it
      if (dashFocus) { dashFocus = false; const d = document.getElementById('ws-s3'); if (d) requestAnimationFrame(() => { const y = d.getBoundingClientRect().top + window.scrollY - 72; window.scrollTo({ top: Math.max(0, y) }); }); }
    }
  }
  const note = text => { if (typeof add === 'function') add('sysnote', text); };

  // ---------- actions ----------
  async function sendCode(phone, bday) {
    await run(async () => {
      const j = await form('verify_identity', { phone, birthday: bday });
      if (j.output && j.output.step === 'OTP_SENT') { S.otpSent = true; S.smsCode = codeOf(j.demo_sms); if (j.demo_sms && window.demoSms) demoSms(j.demo_sms); }
      else note(t('ws.err') + JSON.stringify(j.output && (j.output.error || j.output.attempts_left)));
    });
  }
  async function confirmCode(code) {
    await run(async () => {
      const j = await form('confirm_otp', { code });
      if (j.output && j.output.verified) await afterLogin();
      else note(t('ws.err') + 'OTP');
    });
  }
  async function afterLogin() {
    const st = await whoIs();
    S.verified = true; S.customer = st.customer_id;
    if (typeof setVerified === 'function') setVerified(true);
    const p = PERSONAS.find(x => x.id === S.customer);
    if (p && (p.sme || p.biz)) {
      const j = await form('start_business_checkup', {});
      if (j.output && j.output.status === 'NEEDS_CONSENT') consentInfo = j.output;
      else { S.consented = true; await loadDash(p); }
    } else if (p) {
      await form('list_accounts'); await form('get_transactions', { days: 30 });
    }
  }
  async function giveConsent() {
    await run(async () => {
      const j = await form('start_business_checkup', { consent_confirmed: true });
      if (j.output && !j.output.error && j.output.status !== 'NEEDS_CONSENT') { S.consented = true; dashFocus = true; await loadDash(PERSONAS.find(x => x.id === S.customer)); }
    });
  }
  async function loadDash(p) {
    await form('business_health_report');
    if (p && p.ext) await form('gather_external_profile');
    if (p && p.sme) { const j = await form('create_service_plan'); if (j.output && j.output.case) S.plan = j.output.case; }
  }
  /** Persona tap: the demo shortcut (login with the shown SMS code, and the consent for a business persona), visibly labelled. */
  async function persona(id) {
    const p = PERSONAS.find(x => x.id === id); if (!p) return;
    S.persona = p;
    await run(async () => {
      const v = await form('verify_identity', { phone: p.phone, birthday: p.bday });
      if (!(v.output && v.output.step === 'OTP_SENT')) throw new Error('verify');
      if (v.demo_sms && window.demoSms) demoSms(v.demo_sms);
      const c = await form('confirm_otp', { code: codeOf(v.demo_sms) });
      if (!(c.output && c.output.verified)) throw new Error('OTP');
      S.shortcut = true;
      S.verified = true; S.customer = p.id;
      if (typeof setVerified === 'function') setVerified(true);
      if (p.sme || p.biz) {
        const ck = await form('start_business_checkup', { consent_confirmed: true });
        if (ck.output && !ck.output.error) S.consented = true;
        await loadDash(p);
      } else { await form('list_accounts'); await form('get_transactions', { days: 30 }); }
      note(t('ws.shortcut'));
      tab('ws');
      dashFocus = true;
    });
  }
  async function loadLoan(amount) {
    const j = await form('precheck_sme_loan', amount ? { amount } : {});
    if (j.output && !j.output.error) S.forms.loan = j.output;
  }
  async function loadForm(k) {
    if (k === 'acct') { const j = await form('start_corporate_account_opening', {}); if (j.output && j.output.form) S.forms.acct = j.output.form; }
    if (k === 'loan') await loadLoan();
    if (k === 'fx') { const j = await form('prepare_fx_remittance', {}); if (j.card) S.forms.fx = j.card.data; }
    await refreshPlan();
  }
  async function refreshPlan() { const st = await whoIs(); if (st.case) S.plan = st.case; }
  async function whoIs() {
    try { const r = await fetch(`/api/case?sid=${encodeURIComponent(sid)}`, { cache: 'no-store' }); return r.ok ? await r.json() : {}; } catch (e) { return {}; }
  }

  // ---------- cards from forms and from the chat ----------
  const WS_TEMPLATES = new Set(['cashflow_chart', 'health_report', 'service_plan', 'account_summary', 'transactions_table', 'external_profile', 'credit_view',
    'loan_precheck', 'fx_remittance']);
  /** Takes the workspace's cards (dashboard, plan); returns the rest for the chat. */
  function takeCards(cards) {
    const rest = [];
    let took = false;
    for (const c of cards || []) {
      if (!c || !WS_TEMPLATES.has(c.template)) { rest.push(c); continue; }
      if (c.template === 'service_plan') S.plan = c.data;
      else if (c.template === 'loan_precheck') { S.forms.loan = c.data; S.fresh.loan = true; }
      else if (c.template === 'fx_remittance') { S.forms.fx = c.data; S.fresh.fx = true; }
      else S.dash[c.template] = { ...c, fresh: true };
      if (c.template === 'cashflow_chart' || c.template === 'health_report') S.consented = true;
      took = true;
    }
    if (took) { render(); badge(); }
    return rest;
  }
  async function afterChat(j) {
    // the AI pre-filled the account-opening form in the chat: show it in the workspace
    const ac = arr(j && j.calls).filter(c => c.tool === 'start_corporate_account_opening' && c.output && c.output.form).pop();
    if (ac) { S.forms.acct = ac.output.form; S.fresh.acct = true; badge(); }
    if (arr(j && j.calls).some(c => /^(apply_sme_loan|start_corporate_account_opening|prepare_fx_remittance|request_rm|precheck_sme_loan)$/.test(c.tool))) { await refreshPlan(); render(); }
    if (j && j.verified && !S.verified) {
      const st = await whoIs();
      if (st.verified) { S.verified = true; S.customer = st.customer_id; render(); syncSuggest(); }
    }
  }
  // live plan status (approvals and staff decisions happen outside the chat)
  setInterval(async () => {
    if (!S.verified) return;
    const st = await whoIs();
    if (st.case && st.case.plan_created && JSON.stringify(st.case.steps) !== JSON.stringify(S.plan && S.plan.steps)) { S.plan = st.case; render(); }
  }, 4000);

  // ---------- suggestions per persona ----------
  function syncSuggest() {
    if (typeof setSuggest !== 'function') return;
    const p = PERSONAS.find(x => x.id === S.customer);
    if (!S.verified || !p) setSuggest(['sug.sme', 'sug.c008', 'sug.1']);
    else if (p.id === 'C007') setSuggest(['sug.biz', 'sug.acct', 'sug.loan', 'sug.fx', 'sug.factors']);
    else if (p.id === 'C008') setSuggest(['sug.ext', 'sug.factors', 'sug.loan', 'sug.biz']);
    else if (p.biz) setSuggest(['sug.cash', 'sug.1', 'sug.biz']);
    else setSuggest(['sug.tx', 'sug.1', 'sug.3']);
  }

  // ---------- phone tabs ----------
  function tab(name) {
    document.body.classList.toggle('tab-ws', name === 'ws'); document.body.classList.toggle('tab-chat', name === 'chat');
    document.querySelectorAll('.wstabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    if (name === 'ws') { const b = document.querySelector('.wstabs [data-tab="ws"]'); if (b) b.classList.remove('dot'); }
  }
  function badge() { if (document.body.classList.contains('tab-chat')) { const b = document.querySelector('.wstabs [data-tab="ws"]'); if (b) b.classList.add('dot'); } }
  document.querySelectorAll('.wstabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  tab('ws');
  render();
  window.addEventListener('langchange', () => { render(); syncSuggest(); });
  /** Where an approval card (e-sign / 放行) for the SME journey goes: the workspace, which also comes to the front. */
  function approvalTarget(p) {
    if (!window.SME || SME.cardKind(p) === 'pay') return null;
    tab('ws');
    setTimeout(() => apprBox.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
    return apprBox;
  }
  window.Workspace = { takeCards, afterChat, render, tab, approvalTarget };
})();
