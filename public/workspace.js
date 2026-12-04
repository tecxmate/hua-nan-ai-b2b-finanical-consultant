/* Customer workspace (left pane on desktop, 工作區 tab on phones): structured display and input.
   Sign in → consent → dashboard → service plan. Every submit runs the same tool through POST /api/form/:tool, so the
   Trust Gateway, audit log and approval cards are exactly those of the chat. Needs common.js, cards.js, customer.js (sid). */
(() => {
  const ZH = {
    'ws.tab':'工作區', 'ws.chat':'助理', 'ws.title':'工作區',
    'ws.s1':'登入', 'ws.s2':'資料授權', 'ws.s3':'經營儀表板', 'ws.s4':'服務計畫',
    'ws.try':'用示範身分試用', 'ws.trysub':'全部是虛構資料；點一下即可登入（示範）。', 'ws.use':'使用此身分',
    'ws.or':'或自行輸入', 'ws.phone':'手機號碼', 'ws.bday':'生日', 'ws.send':'傳送驗證碼', 'ws.otp':'簡訊驗證碼', 'ws.confirm':'確認',
    'ws.signed':'已登入', 'ws.c.given':'已授權資料（90 天）', 'ws.next':'下一步：', 'ws.c.donesub':'免費企業財務健檢（現金流預測）及本行授信評估 · 90 天，可撤回', 'ws.switch':'登出', 'ws.hint':'示範銀行：請使用示範身分的手機與生日',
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
    'si.personal':'個人', 'si.business':'企業', 'si.taxid':'統一編號', 'si.repphone':'負責人手機號碼', 'si.repbday':'負責人出生日期',
    'si.get':'取得驗證碼', 'si.sent':'驗證碼已傳送至 {p}', 'si.otp':'請輸入 6 位數簡訊驗證碼', 'si.login':'登入', 'si.resend':'重新取得',
    'si.fail':'驗證失敗，請確認手機號碼與生日。', 'si.failbiz':'驗證失敗，請確認統一編號、負責人手機號碼與生日。', 'si.badotp':'驗證碼不正確，請重新輸入。',
    'si.notify':'華南銀行', 'si.sms':'您的驗證碼為 {c}，5分鐘內有效，請勿提供他人。', 'si.now':'現在', 'si.tap':'點一下即可帶入',
    'si.lead':'登入以取得免費經營健檢與財務建議。', 'si.bdayph':'例：1983-09-17', 'si.bdaybad':'請輸入出生日期。', 'si.phonehint':'請輸入手機號碼。', 'si.taxhint':'統一編號為 8 位數字（可留空）。', 'si.codehint':'請輸入 6 位數驗證碼。',
    'sug.biz':'健檢重點', 'sug.fx':'準備日本匯款', 'sug.loan':'預審週轉金', 'sug.acct':'開法人帳戶',
    'f.acct':'d · 線上法人開戶', 'f.loan':'c · 信保／週轉金貸款申請', 'f.fx':'b · 外匯匯款（日本供應商）', 'f.prefill':'AI 預填', 'f.load':'由 AI 預填',
    'f.company':'公司名稱', 'f.taxid':'統一編號', 'f.found':'設立日期', 'f.capital':'資本額', 'f.addr':'登記地址', 'f.rep':'負責人', 'f.ubo':'實質受益人（持股 ≥25%）',
    'f.confirm':'我確認負責人與實質受益人資料正確', 'f.esign':'送出並電子簽署', 'f.amount':'申請金額（NT$）', 'f.term':'期數（月）', 'f.purpose':'用途',
    'f.docs':'文件', 'f.upload':'上傳（示範）', 'f.recheck':'依此金額重新預審', 'f.apply':'送出申請（電子簽署）', 'f.benef':'受款人', 'f.fxamt':'匯出金額',
    'f.code':'性質別', 'f.inv':'發票號碼', 'f.vdate':'預定匯出日', 'f.fee':'手續費＋郵電費', 'f.release':'送出放行', 'f.needacct':'需先完成法人開戶（d）才能送出放行。',
    'f.from':'來源：', 'f.cards':'待您確認',
    'sug.factors':'影響貸款條件的因素', 'sug.ext':'彙整公開資訊', 'sug.tx':'最近交易', 'sug.dup':'好像被重複扣款', 'sug.dup.send':'我昨天在小林食堂刷了 2,500 元，好像被扣兩次。', 'sug.mom':'轉 5,000 元給林媽媽', 'ws.s3p':'帳戶總覽', 'sug.cash':'現金夠用嗎？',
  };
  const EN = {
    'ws.tab':'Workspace', 'ws.chat':'Assistant', 'ws.title':'Workspace',
    'ws.s1':'Sign in', 'ws.s2':'Data consent', 'ws.s3':'Business dashboard', 'ws.s4':'Service plan',
    'ws.try':'Try as a demo persona', 'ws.trysub':'All fictional; one tap signs you in (demo).', 'ws.use':'Use this persona',
    'ws.or':'Or enter it yourself', 'ws.phone':'Mobile', 'ws.bday':'Birthday', 'ws.send':'Send code', 'ws.otp':'SMS code', 'ws.confirm':'Confirm',
    'ws.signed':'Signed in', 'ws.c.given':'Consent given (90 days)', 'ws.next':'Next: ', 'ws.c.donesub':"Free business check-up and the bank's credit assessment · 90 days, revocable", 'ws.switch':'Sign out', 'ws.hint':"Demo bank: use a persona's phone and birthday",
    'ws.shortcut':'Demo: sign-in and data consent were simulated in one step',
    'ws.c.lead':'This data is used for:', 'ws.c.items':'Data read', 'ws.c.dur':'Duration', 'ws.c.agree':'I agree this data is used for the business check-up and the bank\'s credit assessment, and I can revoke it at any time.',
    'ws.c.btn':'Agree and run the check-up', 'ws.c.done':'Consent given', 'ws.c.notread':'Not read', 'ws.c.na':'A personal customer: no business data consent needed.',
    'ws.d.wait':'After consent, the cash flow and business check-up appear here.', 'ws.d.ok':'Cash stays positive for the next 60 days',
    'ws.d.head':'Cash runs out on {d} · gap NT${g}', 'ws.p.make':'Create the service plan', 'ws.p.wait':'The service plan comes after the check-up.',
    'ws.ai':'Updated by the AI · please check', 'ws.busy':'Working…', 'ws.err':'Not done: ',
    'p.c007':'Sunrise Foods', 'p.c007.d':'SME prospect (main story): cash gap, FX payment, guaranteed loan, account opening',
    'p.c008':'Beichen Precision', 'p.c008.d':'Emerging-board company (demo): public data, credit view',
    'p.c004':'Formosa Precision', 'p.c004.d':'Existing SME customer: cash-flow advice, supplier payment release',
    'p.c001':'Lin Mei-ling', 'p.c001.d':'Retail: transfers, credit card, securities account',
    'sms.demo':'SMS (demo)',
    'si.personal':'Personal', 'si.business':'Business', 'si.taxid':'Company tax ID', 'si.repphone':"Representative's mobile", 'si.repbday':"Representative's birthday",
    'si.get':'Get code', 'si.sent':'Code sent to {p}', 'si.otp':'Enter the 6-digit SMS code', 'si.login':'Sign in', 'si.resend':'Send again',
    'si.fail':"We couldn't verify those details. Please check your mobile number and birthday.", 'si.failbiz':"We couldn't verify those details. Please check the tax ID, mobile number and birthday.", 'si.badotp':'That code is not right. Please try again.',
    'si.notify':'Hua Nan Bank', 'si.sms':'Hua Nan Bank: your verification code is {c}, valid for 5 minutes. Do not share it.', 'si.now':'now', 'si.tap':'Tap to fill in',
    'si.lead':'Sign in for a free business check-up and financial advice.', 'si.bdayph':'YYYY-MM-DD', 'si.bdaybad':'Please enter a birthday.', 'si.phonehint':'Please enter a mobile number.', 'si.taxhint':'The tax ID has 8 digits (or leave it empty).', 'si.codehint':'Please enter the 6-digit code.',
    'sug.biz':'Check-up summary', 'sug.fx':'Prepare FX payment', 'sug.loan':'Pre-check a loan', 'sug.acct':'Open a company account',
    'f.acct':'d · Online corporate account', 'f.loan':'c · Guaranteed working-capital loan', 'f.fx':'b · FX payment (Japanese supplier)', 'f.prefill':'AI pre-filled', 'f.load':'Pre-fill with AI',
    'f.company':'Company', 'f.taxid':'Tax ID', 'f.found':'Established', 'f.capital':'Capital', 'f.addr':'Registered address', 'f.rep':'Representative', 'f.ubo':'Beneficial owners (≥25%)',
    'f.confirm':'I confirm the representative and beneficial owners are correct', 'f.esign':'Submit and e-sign', 'f.amount':'Amount (NT$)', 'f.term':'Term (months)', 'f.purpose':'Purpose',
    'f.docs':'Documents', 'f.upload':'Upload (demo)', 'f.recheck':'Re-check this amount', 'f.apply':'Submit application (e-sign)', 'f.benef':'Beneficiary', 'f.fxamt':'Amount',
    'f.code':'Purpose code', 'f.inv':'Invoice no.', 'f.vdate':'Value date', 'f.fee':'Fees + cable', 'f.release':'Submit for approval', 'f.needacct':'Open the corporate account (d) first, then submit for approval.',
    'f.from':'Source: ', 'f.cards':'Waiting for you',
    'sug.factors':'What drives my terms', 'sug.ext':'Public company data', 'sug.tx':'Recent transactions', 'sug.dup':'Charged twice?', 'sug.dup.send':'I paid NT$2,500 at 小林食堂 yesterday and I think I was charged twice.', 'sug.mom':'Send NT$5,000 to 林媽媽', 'ws.s3p':'Accounts', 'sug.cash':'Will cash last?',
  };
  try { Object.assign(I18N.zh, ZH); Object.assign(I18N.en, EN); } catch (e) {}
  const t = (k, v) => T(k, v);
  try { applyI18n(); } catch (e) {} // the hint under the composer and the tabs use these keys
  // What each seeded customer is (drives the next sections; nothing here is shown in the UI).
  const PERSONAS = [
    { id: 'C007', key: 'p.c007', sme: true }, { id: 'C008', key: 'p.c008', sme: true, ext: true },
    { id: 'C004', key: 'p.c004', sme: false, biz: true }, { id: 'C001', key: 'p.c001', sme: false },
  ];
  // Presenter access lives only in the URL (?as=…), documented in README/DEPLOY: it pre-fills the real form, nothing more.
  const AS = { sunrise: { mode: 'biz', taxid: '90070071', phone: '0922555777', bday: '1983-09-17' }, beichen: { mode: 'biz', taxid: '90080088', phone: '0911666888', bday: '1975-02-20' },
    formosa: { mode: 'biz', taxid: '90040044', phone: '0933222111', bday: '1979-05-08' }, lin: { mode: 'personal', phone: '0912345678', bday: '1988-03-14' } };
  const preset = (() => { try { return AS[new URLSearchParams(location.search).get('as') || ''] || null; } catch (e) { return null; } })();
  // customers created on the fly (N…): business tab → SME journey, personal tab → retail
  const kindOf = id => PERSONAS.find(x => x.id === id) || (id ? { id, sme: S.segment ? S.segment === 'PROSPECT' : S.mode === 'biz', biz: false } : undefined);
  const ws = document.getElementById('ws');
  if (!ws) return;
  const S = { verified: false, customer: null, persona: null, consented: false, dash: {}, plan: null, otpSent: false, smsCode: '', busy: false,
    forms: {}, fresh: {}, mode: preset ? preset.mode : 'personal', err: '', sentTo: '',
    inp: preset ? { phone: preset.phone, bday: preset.bday, taxid: preset.taxid || '' } : { phone: '', bday: '', taxid: '' } };
  // a persistent box for approval cards (e-sign / 放行) raised from the workspace: not rebuilt by render()
  const main = document.createElement('div'); main.id = 'ws-main'; ws.appendChild(main);
  const apprBox = document.createElement('div'); apprBox.id = 'ws-approvals'; apprBox.className = 'ws-appr'; ws.appendChild(apprBox);

  async function form(tool, args = {}) {
    const r = await fetch(`/api/form/${tool}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, args }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.detail || ('HTTP ' + r.status));
    // a tool that answered with an error is shown with "Skip this step", never as a dead end
    if (j.output && j.output.error && !/^(NEEDS_|ALREADY_)/.test(String(j.output.error))) S.outErr = String(j.output.message || j.output.error).slice(0, 160);
    if (j.card) takeCards([j.card]);
    if (j.approval_id != null && typeof pollPending === 'function') pollPending();
    return j;
  }
  const codeOf = body => (String(body || '').match(/(\d{6})/) || [])[1] || '';

  // ---------- rendering ----------
  const fldTop = (label, value, attrs = '') => `<label class="ws-f"><span>${esc(label)}</span><input ${attrs} value="${esc(value ?? '')}"></label>`;
  const sec = (n, title, body, state) => `<section class="ws-sec ${state || ''}" id="ws-s${n}"><h2 class="ws-h"><span class="ws-n">${n}</span>${esc(title)}</h2>${body}</section>`;
  function signIn() {
    if (S.verified) {
      return `<div class="grp ws-done"><div class="row"><span class="txt"><span class="t b">${esc(t('ws.signed'))}</span></span><button type="button" class="linkbtn ws-switch">${esc(t('ws.switch'))}</button></div></div>`;
    }
    const biz = S.mode === 'biz';
    const seg = `<div class="si-seg" role="tablist"><button type="button" role="tab" data-mode="personal" aria-selected="${!biz}">${esc(t('si.personal'))}</button><button type="button" role="tab" data-mode="biz" aria-selected="${biz}">${esc(t('si.business'))}</button></div>`;
    const fields = `${biz ? fldTop(t('si.taxid'), S.inp.taxid, 'id="si-taxid" inputmode="numeric" autocomplete="off"') : ''}
      ${fldTop(biz ? t('si.repphone') : t('ws.phone'), S.inp.phone, 'id="si-phone" inputmode="tel" autocomplete="tel"')}
      ${fldTop(biz ? t('si.repbday') : t('ws.bday'), S.inp.bday, `id="si-bday" inputmode="numeric" autocomplete="bday" placeholder="${esc(t('si.bdayph'))}"`)}`;
    const otp = S.otpSent ? `<div class="si-otp"><p class="si-sent">${esc(t('si.sent', { p: S.sentTo }))}</p>
      <label class="ws-f"><span>${esc(t('si.otp'))}</span><input id="si-code" class="si-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" value=""></label>
      <div class="ws-acts"><button type="button" class="primary si-big" id="si-login">${esc(t('si.login'))}</button><button type="button" class="btn" id="si-resend">${esc(t('si.resend'))}</button></div></div>` : '';
    return `<p class="ws-sub">${esc(t('si.lead'))}</p><div class="grp ws-form si-form">${seg}<div class="si-fields">${fields}</div>
      ${S.otpSent ? '' : `<button type="button" class="primary si-big" id="si-get">${esc(t('si.get'))}</button>`}
      ${S.err ? `<p class="si-err" role="alert">${esc(S.err)}</p>` : ''}${otp}</div>`;
  }
  let consentInfo = null;
  function consent() {
    if (!S.verified) return `<p class="ws-wait">—</p>`;
    const p = kindOf(S.customer);
    if (p && !p.sme && !p.biz) return `<p class="ws-wait">${esc(t('ws.c.na'))}</p>`;
    if (S.consented) return `<div class="grp ws-done"><div class="row"><span class="txt"><span class="t b">✓ ${esc(t('ws.c.done'))}</span><span class="s">${esc(t('ws.c.donesub'))}</span></span></div></div>`;
    if (!consentInfo) return `<p class="ws-wait">${esc(t('ws.busy'))}</p>`;
    const ci = LANG === 'en' && consentInfo.en ? { ...consentInfo, ...consentInfo.en } : consentInfo;
    const auth = arr(ci.authorisations).map(a => `<li><b>${esc(a.name)}</b><span>${esc(arr(a.items).join(LANG === 'en' ? ', ' : '、'))}</span>${a.signed_with ? `<small>${esc(a.signed_with)}</small>` : ''}</li>`).join('');
    return `<div class="grp ws-form ws-consent"><div class="row col"><span class="s">${esc(t('ws.c.lead'))}</span><ul class="ws-uses">${arr(ci.used_for).map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>
      <div class="row col"><span class="s">${esc(t('ws.c.items'))}</span><ul class="ws-items">${auth}</ul></div>
      <div class="row col"><span class="s">${esc(t('ws.c.notread'))}</span><span class="t">${esc(arr(ci.not_read).join(LANG === 'en' ? '; ' : '；'))}</span></div>
      <div class="row"><span class="s">${esc(t('ws.c.dur'))}</span><span class="t">${esc(ci.validity || '')}</span></div>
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
    const kind = kindOf(S.customer) || {};
    const biz = !S.verified || kind.sme || kind.biz;
    const step = !S.verified ? 1 : biz && !S.consented && kind.sme !== false ? 2 : 3;
    // Only what matters now: one status line for what is done, the current step, and one grey "Next: …" line.
    const status = S.verified && S.consented ? `<p class="ws-status"><span>✓ ${esc(t('ws.c.given'))}</span></p>` : '';
    // Numbers as the customer sees them now that sign-in is gone: 1 Consent · 2 Dashboard · 3 Plan.
    const names = { consent: t('ws.s2'), dash: t(biz ? 'ws.s3' : 'ws.s3p'), plan: t('ws.s4') };
    const nextLine = list => (list.length ? `<p class="ws-next">${esc(t('ws.next'))}${esc(list.join(' → '))}</p>` : '');
    // One renderer's exception never blanks the workspace: it becomes an error line with "Skip this step".
    const safe = (fn, stepKey) => { try { return fn(); } catch (e) { console.warn('workspace', stepKey, e); return skipLine(humanError(e), stepKey); } };
    let body;
    if (step === 1) body = `<p class="ws-wait">${esc(LANG === 'en' ? 'Opening your workspace…' : '正在開啟您的工作區…')}</p>`;
    else if (step === 2) body = sec(1, names.consent, safe(consent, 'consent'), 'on') + nextLine([names.dash, names.plan]);
    else if (!biz) body = sec(1, names.dash, safe(dash, 'dashboard'), 'on');
    else body = sec(2, names.dash, safe(dash, 'dashboard'), 'on')
      + (S.plan ? sec(3, names.plan, safe(plan, 'plan'), 'on') : `<div class="ws-planbtn">${safe(plan, 'plan')}</div>${nextLine([names.plan])}`);
    const errLine = S.err && S.errStep ? skipLine(S.err, S.errStep) : '';
    main.innerHTML = `<h1 class="title ws-title">${esc(t('ws.title'))}</h1>` + status + errLine + body;
    wire();
    Object.values(S.dash).forEach(c => { c.fresh = false; });
    S.fresh = {};
  }
  function wire() {
    const q = id => ws.querySelector('#' + id);
    const keep = () => { const ph = q('si-phone'); if (ph) { const v = ph.value.replace(/[^\d+]/g, ''); if (v !== ph.value) ph.value = v; } const tx = q('si-taxid'); if (tx) { const v = tx.value.replace(/\D/g, ''); if (v !== tx.value) tx.value = v; } if (q('si-phone')) S.inp.phone = q('si-phone').value.trim(); if (q('si-bday')) S.inp.bday = q('si-bday').value.trim(); if (q('si-taxid')) S.inp.taxid = q('si-taxid').value.trim(); };
    ws.querySelectorAll('.si-seg button').forEach(b => b.onclick = () => { keep(); S.mode = b.dataset.mode; S.err = ''; render(); });
    if (q('si-bday')) q('si-bday').addEventListener('input', e => { const d = e.target.value.replace(/\D/g, '').slice(0, 8);
      e.target.value = d.length > 6 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d; });
    ['si-phone', 'si-taxid'].forEach(id => { const el = q(id); if (el) el.addEventListener('input', () => { const v = el.value.replace(id === 'si-phone' ? /[^\d+]/g : /\D/g, ''); if (v !== el.value) el.value = v; }); });
    if (q('si-get')) q('si-get').onclick = () => { keep(); const h = hintOf(); if (h) { S.err = h; render(); return; } sendCode(); };
    if (q('si-resend')) q('si-resend').onclick = () => { S.otpSent = false; sendCode(); };
    if (q('si-login')) q('si-login').onclick = () => confirmCode(q('si-code').value.trim());
    if (q('si-code')) { q('si-code').addEventListener('keydown', e => { if (e.key === 'Enter') confirmCode(q('si-code').value.trim()); }); if (S.otpSent) setTimeout(() => q('si-code') && q('si-code').focus({ preventScroll: true }), 50); }
    if (q('ws-agree')) q('ws-agree').onchange = e => { q('ws-consent-btn').disabled = !e.target.checked; };
    if (q('ws-consent-btn')) q('ws-consent-btn').onclick = () => giveConsent();
    if (q('ws-plan-btn')) q('ws-plan-btn').onclick = () => run(async () => { const j = await form('create_service_plan'); if (j.output && j.output.case) S.plan = j.output.case; }, 'plan');
    ws.querySelectorAll('.ws-skip').forEach(b => b.onclick = () => { b.disabled = true; skipStep(b.dataset.step); });
    const sw = ws.querySelector('.ws-switch'); if (sw) sw.onclick = () => { hideBanner(); location.reload(); };
    ws.querySelectorAll('[data-load]').forEach(b => b.onclick = () => run(() => loadForm(b.dataset.load), b.dataset.load));
    if (q('acct-ok')) q('acct-ok').onchange = e => { q('acct-go').disabled = !e.target.checked; };
    if (q('acct-go')) q('acct-go').onclick = () => run(async () => { await form('start_corporate_account_opening', { owner_confirmed: true }); await refreshPlan(); }, 'acct');
    if (q('loan-re')) q('loan-re').onclick = () => run(async () => { const a = Number(String(q('loan-amt').value).replace(/[^\d.]/g, '')); await loadLoan(a > 0 ? a : undefined); }, 'loan');
    if (q('loan-go')) q('loan-go').onclick = () => run(async () => { const a = Number(String(q('loan-amt').value).replace(/[^\d.]/g, ''));
      if (a > 0 && a !== Number(S.forms.loan.amount)) await loadLoan(a); await form('apply_sme_loan', a > 0 ? { amount: a } : {}); await refreshPlan(); }, 'loan');
    if (q('fx-go')) q('fx-go').onclick = () => run(async () => { await loadForm('fx'); await refreshPlan(); }, 'fx');
  }
  let dashFocus = false;
  // Owner rule: a failed step never blocks the demo. Every failure shows "Skip this step" (示範略過), which advances the
  // step with the seeded demo data on the server and moves the workspace on, whatever the server answers.
  function skipLine(msg, stepKey) {
    return `<p class="ws-err" role="alert"><span>${esc(msg)}</span><button type="button" class="linkbtn ws-skip" data-step="${esc(stepKey)}">${esc(t('skip'))}</button></p>`;
  }
  async function skipStep(stepKey) {
    S.err = ''; S.errStep = '';
    let j = {};
    try { const r = await fetch('/api/skip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, step: stepKey }) }); j = await r.json(); } catch (e) {}
    if (j && j.card) { try { takeCards([j.card]); } catch (e) {} }
    try {
      if (stepKey === 'consent') { S.consented = true; await loadDash(kindOf(S.customer) || { sme: true }); }
      else if (stepKey === 'dashboard') { try { await loadDash(kindOf(S.customer) || { sme: true }); } catch (e) {} }
      else await refreshPlan();
    } catch (e) {}
    if (stepKey === 'plan' && !S.plan) S.plan = { case_no: '—', progress: '0/5', steps: [], plan_created: true };
    render(); syncSuggest();
  }
  async function run(fn, stepKey = '') {
    if (S.busy) return; S.busy = true; ws.classList.add('busy');
    S.err = ''; S.errStep = stepKey; S.outErr = '';
    try { await fn(); if (S.outErr && stepKey) S.err = S.outErr; } catch (e) { S.err = humanError(e); } finally {
      if (!S.err) S.errStep = '';
      S.busy = false; ws.classList.remove('busy'); render(); syncSuggest();
      // after sign-in, the dashboard (headline + cards) is the point: bring its top into view, never the plan below it
      if (dashFocus) { dashFocus = false; const d = document.getElementById('ws-s2') || document.getElementById('ws-s1'); if (d) requestAnimationFrame(() => { if (ws.scrollHeight > ws.clientHeight + 4) ws.scrollTo({ top: Math.max(0, d.offsetTop - ws.offsetTop - 8) }); else { const y = d.getBoundingClientRect().top + window.scrollY - 72; window.scrollTo({ top: Math.max(0, y) }); } }); }
    }
  }
  const note = text => { if (typeof add === 'function') add('sysnote', text); };

  // ---------- actions ----------
  /** One plain sentence for any failure; raw tool status never reaches the customer. */
  function humanError(e) {
    const m = String((e && e.message) || e || '');
    if (/額度|limit/i.test(m)) return m; // quota: say so plainly
    return LANG === 'en' ? 'Something went wrong. Please try again.' : '系統暫時無法完成，請再試一次。';
  }
  const maskP = p => String(p || '').replace(/^(\d{4})\d+(\d{3})$/, '$1***$2');
  /** Only an inline hint for something truly unusable; any real-looking input is admitted (demo rule). */
  const normDate = v => { const m = /^(\d{4})[-/.]?(\d{1,2})[-/.]?(\d{1,2})$/.exec(String(v || '').trim()); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  function hintOf() {
    const ph = S.inp.phone.replace(/\D/g, '');
    if (!ph.length) return t('si.phonehint');
    if (!String(S.inp.bday || '').trim()) return t('si.bdaybad');
    return '';
  }
  async function sendCode() {
    await run(async () => {
      S.err = '';
      const args = { phone: S.inp.phone.replace(/\D/g, ''), birthday: normDate(S.inp.bday) || String(S.inp.bday || '').trim(), kind: S.mode === 'biz' ? 'business' : 'personal' };
      if (S.mode === 'biz' && S.inp.taxid) args.tax_id = S.inp.taxid.replace(/\D/g, '');
      const j = await form('verify_identity', args);
      if (j.output && j.output.step === 'OTP_SENT') {
        S.otpSent = true; S.sentTo = maskP(args.phone); S.smsCode = codeOf(j.demo_sms);
        if (S.smsCode) otpBanner(S.smsCode);
      } else S.err = hintOf() || (LANG === 'en' ? 'Something went wrong. Please try again.' : '系統暫時無法完成，請再試一次。');
    });
  }
  async function confirmCode(code) {
    await run(async () => {
      S.err = '';
      const j = await form('confirm_otp', { code });
      if (j.output && j.output.verified) { hideBanner(); await afterLogin(); dashFocus = true; }
      else S.err = t('si.codehint');
    });
  }
  // ---------- the OTP arrives like a real SMS: a phone notification banner (illustration of the delivery channel) ----------
  let bannerEl = null, bannerT = null;
  function hideBanner() {
    if (!bannerEl) return;
    const el = bannerEl; el.classList.remove('on'); clearTimeout(bannerT);
    bannerT = setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, 400);
  }
  window.hideOtpBanner = hideBanner;
  function otpBanner(code) {
    if (!bannerEl) { bannerEl = document.createElement('button'); bannerEl.type = 'button'; bannerEl.className = 'otp-banner'; document.body.appendChild(bannerEl); }
    bannerEl.innerHTML = `<span class="ob-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/></svg></span>
      <span class="ob-tx"><span class="ob-h"><b>${esc(t('si.notify'))}</b><span>${esc(t('si.now'))}</span></span><span class="ob-m">${esc(t('si.sms', { c: code }))}</span><span class="ob-tap">${esc(t('si.tap'))}</span></span>`;
    bannerEl.onclick = (e) => { e.preventDefault(); hideBanner(); bannerEl.blur(); const i = document.getElementById('si-code'); if (i) { i.value = code; i.focus({ preventScroll: true }); }
      else { const tx = document.getElementById('t'); if (tx && !S.verified) { tx.value = code; tx.focus({ preventScroll: true }); } } };
    bannerEl.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => bannerEl.classList.add('on')));
    clearTimeout(bannerT); bannerT = setTimeout(hideBanner, 8000);
  }
  window.otpBanner = otpBanner;
  async function afterLogin() {
    const st = await whoIs();
    S.verified = true; S.customer = st.customer_id; S.segment = st.segment || null; hideBanner();
    if (typeof setVerified === 'function') setVerified(true);
    syncSuggest();
    const p = kindOf(S.customer);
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
      if (j.output && !j.output.error && j.output.status !== 'NEEDS_CONSENT') { S.consented = true; dashFocus = true; await loadDash(kindOf(S.customer)); }
      else if (!S.outErr) S.outErr = LANG === 'en' ? 'Consent was not recorded.' : '授權未完成。';
    }, 'consent');
  }
  async function loadDash(p) {
    await form('business_health_report');
    if (p && p.ext) await form('gather_external_profile');
    if (p && p.sme) { const j = await form('create_service_plan'); if (j.output && j.output.case) S.plan = j.output.case; }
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
      if (st.verified) { S.verified = true; S.customer = st.customer_id; S.segment = st.segment || null; hideBanner(); render(); syncSuggest(); }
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
    const p = kindOf(S.customer);
    if (!S.verified || !p) setSuggest(['sug.sme', 'sug.c008', 'sug.1']);
    else if (p.id === 'C007') setSuggest(['sug.sme', 'sug.acct', 'sug.loan']);
    else if (p.sme && !p.ext && p.id !== 'C008') setSuggest(['sug.sme', 'sug.acct', 'sug.loan']);
    else if (p.id === 'C008') setSuggest(['sug.ext', 'sug.factors', 'sug.loan']);
    else if (p.biz) setSuggest(['sug.cash', 'sug.1', 'sug.biz']);
    else setSuggest(['sug.dup', 'sug.tx', 'sug.mom']);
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
  // Owner rule: no sign-in step in the demo. The workspace opens already signed in (presenter can pick a persona with ?as=).
  // Every failure falls back to the next option, so the demo is never blocked here.
  (async function autoSignIn() {
    const order = [preset || AS.sunrise, AS.sunrise, AS.lin].filter(Boolean);
    for (const p of order) {
      try {
        const args = { phone: p.phone, birthday: p.bday, kind: p.mode === 'biz' ? 'business' : 'personal' };
        if (p.mode === 'biz' && p.taxid) args.tax_id = p.taxid;
        const v = await form('verify_identity', args);
        const code = codeOf(v.demo_sms) || '123456';
        const c = await form('confirm_otp', { code });
        if (c.output && c.output.verified) { S.mode = p.mode; await afterLogin(); render(); syncSuggest(); return; }
      } catch (e) { console.warn('auto sign-in', e); }
    }
    S.verified = true; render(); syncSuggest(); // never leave the presenter on a blank screen
  })();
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
