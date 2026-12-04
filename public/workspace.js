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
    'sms.demo':'簡訊',
    'si.personal':'個人', 'si.business':'企業', 'si.taxid':'統一編號', 'si.repphone':'負責人手機號碼', 'si.repbday':'負責人出生日期',
    'si.get':'取得驗證碼', 'si.sent':'驗證碼已傳送至 {p}', 'si.otp':'請輸入 6 位數簡訊驗證碼', 'si.login':'登入', 'si.resend':'重新取得',
    'si.fail':'驗證失敗，請確認手機號碼與生日。', 'si.failbiz':'驗證失敗，請確認統一編號、負責人手機號碼與生日。', 'si.badotp':'驗證碼不正確，請重新輸入。',
    'si.notify':'華南銀行', 'si.sms':'您的驗證碼為 {c}，5分鐘內有效，請勿提供他人。', 'si.now':'現在', 'si.tap':'點一下即可帶入',
    'si.lead':'登入以取得免費經營健檢與財務建議。', 'si.bdayph':'例：1983-09-17', 'si.bdaybad':'請輸入出生日期。', 'si.phonehint':'請輸入手機號碼。', 'si.taxhint':'統一編號為 8 位數字（可留空）。', 'si.codehint':'請輸入 6 位數驗證碼。',
    'sug.biz':'健檢重點', 'sug.fx':'準備外幣匯款', 'sug.loan':'預審週轉金', 'sug.acct':'開法人帳戶',
    'f.acct':'d · 線上法人開戶', 'f.loan':'c · 信保／週轉金貸款申請', 'f.fx':'b · 外匯匯款（國外供應商）', 'f.prefill':'AI 預填', 'f.load':'由 AI 預填',
    'f.company':'公司名稱', 'f.taxid':'統一編號', 'f.found':'設立日期', 'f.capital':'資本額', 'f.addr':'登記地址', 'f.rep':'負責人', 'f.ubo':'實質受益人（持股 ≥25%）',
    'f.confirm':'我確認負責人與實質受益人資料正確', 'f.esign':'送出並電子簽署', 'f.amount':'申請金額（NT$）', 'f.term':'期數（月）', 'f.purpose':'用途',
    'f.docs':'文件', 'f.upload':'上傳', 'f.recheck':'依此金額重新預審', 'f.apply':'送出申請（電子簽署）', 'f.benef':'受款人', 'f.fxamt':'匯出金額',
    'f.code':'性質別', 'f.inv':'發票號碼', 'f.vdate':'預定匯出日', 'f.fee':'手續費＋郵電費', 'f.release':'送出放行', 'f.needacct':'需先完成法人開戶（d）才能送出放行。',
    'f.from':'來源：', 'f.cards':'待您確認',
    'sug.factors':'影響貸款條件的因素', 'sug.ext':'彙整公開資訊', 'sug.tx':'最近交易', 'sug.dup':'好像被重複扣款', 'sug.dup.send':'我昨天在小林食堂刷了 2,500 元，好像被扣兩次。', 'sug.mom':'轉 5,000 元給林媽媽', 'sug.mom.send':'請轉 5,000 元給約定帳戶林媽媽（本行 999，帳號 1001-5566-0001）。', 'ws.s3p':'帳戶總覽', 'sug.cash':'現金夠用嗎？',
    // test customers from /new: a person's chips follow the need they picked
    'sug.save':'怎麼多存一點？', 'sug.save.send':'我想每個月多存一點錢，有什麼建議？', 'sug.card':'這期卡費', 'sug.card.send':'這期信用卡帳單多少？怎麼繳比較好？',
    'sug.pay':'轉帳給媽媽', 'sug.pay.send':'請轉 5,000 元給我的約定帳戶媽媽。',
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
    'sms.demo':'SMS',
    'si.personal':'Personal', 'si.business':'Business', 'si.taxid':'Company tax ID', 'si.repphone':"Representative's mobile", 'si.repbday':"Representative's birthday",
    'si.get':'Get code', 'si.sent':'Code sent to {p}', 'si.otp':'Enter the 6-digit SMS code', 'si.login':'Sign in', 'si.resend':'Send again',
    'si.fail':"We couldn't verify those details. Please check your mobile number and birthday.", 'si.failbiz':"We couldn't verify those details. Please check the tax ID, mobile number and birthday.", 'si.badotp':'That code is not right. Please try again.',
    'si.notify':'Hua Nan Bank', 'si.sms':'Hua Nan Bank: your verification code is {c}, valid for 5 minutes. Do not share it.', 'si.now':'now', 'si.tap':'Tap to fill in',
    'si.lead':'Sign in for a free business check-up and financial advice.', 'si.bdayph':'YYYY-MM-DD', 'si.bdaybad':'Please enter a birthday.', 'si.phonehint':'Please enter a mobile number.', 'si.taxhint':'The tax ID has 8 digits (or leave it empty).', 'si.codehint':'Please enter the 6-digit code.',
    'sug.biz':'Check-up summary', 'sug.fx':'Prepare FX payment', 'sug.loan':'Pre-check a loan', 'sug.acct':'Open a company account',
    'f.acct':'d · Online corporate account', 'f.loan':'c · Guaranteed working-capital loan', 'f.fx':'b · FX payment (overseas supplier)', 'f.prefill':'AI pre-filled', 'f.load':'Pre-fill with AI',
    'f.company':'Company', 'f.taxid':'Tax ID', 'f.found':'Established', 'f.capital':'Capital', 'f.addr':'Registered address', 'f.rep':'Representative', 'f.ubo':'Beneficial owners (≥25%)',
    'f.confirm':'I confirm the representative and beneficial owners are correct', 'f.esign':'Submit and e-sign', 'f.amount':'Amount (NT$)', 'f.term':'Term (months)', 'f.purpose':'Purpose',
    'f.docs':'Documents', 'f.upload':'Upload', 'f.recheck':'Re-check this amount', 'f.apply':'Submit application (e-sign)', 'f.benef':'Beneficiary', 'f.fxamt':'Amount',
    'f.code':'Purpose code', 'f.inv':'Invoice no.', 'f.vdate':'Value date', 'f.fee':'Fees + cable', 'f.release':'Submit for approval', 'f.needacct':'Open the corporate account (d) first, then submit for approval.',
    'f.from':'Source: ', 'f.cards':'Waiting for you',
    'sug.factors':'What drives my terms', 'sug.ext':'Public company data', 'sug.tx':'Recent transactions', 'sug.dup':'Charged twice?', 'sug.dup.send':'I paid NT$2,500 at 小林食堂 yesterday and I think I was charged twice.', 'sug.mom':'Send NT$5,000 to 林媽媽', 'sug.mom.send':'Please transfer NT$5,000 to my registered payee 林媽媽 (bank 999, account 1001-5566-0001).', 'ws.s3p':'Accounts', 'sug.cash':'Will cash last?',
    'sug.save':'How can I save more?', 'sug.save.send':'I want to save more each month. What do you suggest?', 'sug.card':'My card bill', 'sug.card.send':"How much is this month's card bill, and how should I pay it?",
    'sug.pay':'Send money to Mum', 'sug.pay.send':'Please transfer NT$5,000 to my registered payee, my mum.',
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
  // ?as=custom: the test customer this browser built on /new (its sign-in details are kept in localStorage 'customAs').
  const custom = (() => { try { const c = JSON.parse(localStorage.getItem('customAs') || 'null'); return c && c.phone && c.bday && (c.mode === 'biz' || c.mode === 'personal') ? c : null; } catch (e) { return null; } })();
  const preset = (() => { try { const k = new URLSearchParams(location.search).get('as') || ''; return k === 'custom' ? custom : AS[k] || null; } catch (e) { return null; } })();
  // A test company that said it has no foreign-currency bills: the FX step is not needed.
  const NOFX = Boolean(preset && preset === custom && custom.nofx);
  // customers created on the fly (N…): business tab → SME journey, personal tab → retail
  const kindOf = id => PERSONAS.find(x => x.id === id) || (id ? { id, sme: S.segment ? S.segment === 'PROSPECT' : S.mode === 'biz', biz: false } : undefined);
  const ws = document.getElementById('ws');
  if (!ws) return;
  const S = { verified: false, customer: null, persona: null, consented: false, dash: {}, plan: null, otpSent: false, smsCode: '', busy: false,
    forms: {}, fresh: {}, skipped: new Set(), edit: { acct: {}, loan: {}, fx: {}, owners: null }, view: null, seenCheckup: false, mode: preset ? preset.mode : 'personal', err: '', sentTo: '',
    inp: preset ? { phone: preset.phone, bday: preset.bday, taxid: preset.taxid || '' } : { phone: '', bday: '', taxid: '' } };
  // a persistent box for approval cards (e-sign / 放行) raised from the workspace: not rebuilt by render()
  const main = document.createElement('div'); main.id = 'ws-main'; ws.appendChild(main);
  const apprBox = document.createElement('div'); apprBox.id = 'ws-approvals'; apprBox.className = 'ws-appr'; ws.appendChild(apprBox);
  // one slot per step: an approval card (e-sign / 放行) belongs to the step that raised it
  const SLOT = {};
  ['acct', 'loan', 'fx', 'other'].forEach(k => { const el = document.createElement('div'); el.dataset.step = k; SLOT[k] = el; apprBox.appendChild(el); });
  const stepOfAction = a => ({ start_corporate_account_opening: 'acct', apply_sme_loan: 'loan', prepare_fx_remittance: 'fx' })[a] || 'other';
  const pendingIn = k => (SLOT[k] || SLOT.other).querySelector('.appr:not(.done-good):not(.done-bad)');

  async function form(tool, args = {}, retry = true) {
    const r = await fetch(`/api/form/${tool}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, args }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.detail || ('HTTP ' + r.status));
    const code = String((j.output && j.output.error) || (j.output && j.output.status === 'NEEDS_PLATFORM_AUTHORISATION' ? 'NEEDS_PLATFORM_AUTHORISATION' : ''));
    // A step whose earlier step is missing runs that step first (with the consent the customer already gave), then retries.
    if (retry && /^(NO_CHECKUP|NEEDS_PLATFORM_AUTHORISATION|NO_CASE|NO_PRECHECK|NO_DRAFT_APPLICATION)$/.test(code) && tool !== 'start_business_checkup') {
      await prerequisites(tool, code);
      return form(tool, args, false);
    }
    // a tool that answered with an error is shown as a plain direction with "Skip this step", never as raw tool text
    if (code && !/^(NEEDS_|ALREADY_)/.test(code)) S.outErr = friendly(code);
    if (j.card) takeCards([j.card]);
    if (j.approval_id != null && typeof pollPending === 'function') pollPending();
    return j;
  }
  async function prerequisites(tool, code) {
    if (code !== 'NO_PRECHECK' && code !== 'NO_DRAFT_APPLICATION') {
      const k = await form('start_business_checkup', { consent_confirmed: true }, false);
      if (k.output && !k.output.error) { S.consented = true; }
      const p = await form('create_service_plan', {}, false); if (p.output && p.output.case) S.plan = p.output.case;
    }
    if (code === 'NO_PRECHECK' || tool === 'apply_sme_loan') { const l = await form('precheck_sme_loan', {}, false); if (l.output && !l.output.error) S.forms.loan = l.output; }
    if (code === 'NO_DRAFT_APPLICATION') await form('start_corporate_account_opening', {}, false);
  }
  /** Known errors become one plain direction; unknown ones a generic sentence (never snake_case or tool names). */
  function friendly(code) {
    const zh = { NO_CHECKUP: '需先完成經營健檢。', NOT_VERIFIED: '需先確認身分。', NO_OPEN_FX_INVOICE: '目前沒有待付的外幣發票。', NOT_BUSINESS_CUSTOMER: '此功能僅適用企業。', NO_PRECHECK: '需先完成貸款預審。' };
    const en = { NO_CHECKUP: 'The check-up comes first.', NOT_VERIFIED: 'Your identity needs confirming first.', NO_OPEN_FX_INVOICE: 'There is no foreign invoice to pay right now.', NOT_BUSINESS_CUSTOMER: 'This is for businesses.', NO_PRECHECK: 'The loan pre-check comes first.' };
    return (LANG === 'en' ? en : zh)[code] || (LANG === 'en' ? 'Something went wrong.' : '系統暫時無法完成。');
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
</div>`;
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
  // ======================= the stepper (owner: "show what they need to see, what they need to do, then the next step") ==========
  // One screen per step, three parts: SEE (one thing), DO (at most two actions), NEXT (one grey line). A slim progress row above.
  const STEPS = ['consent', 'checkup', 'acct', 'loan', 'fx', 'rm'];
  const PLAN_KEY = { acct: 'account_opening', loan: 'loan_precheck', fx: 'fx_remittance', rm: 'rm_handoff' };
  const W2 = {
    zh: { consent: '資料授權', checkup: '經營健檢', acct: '法人開戶', loan: '貸款預審', fx: '外匯付款', rm: '客戶經理',
      submitted: '已送出（示範）', next: '下一步：{s}', alldone: '全部完成，客戶經理會與您聯繫。', cont: '繼續：{s}', more: '更多細節',
      agree: '同意並開始健檢', agreeNote: '按下即表示同意上述資料用於經營健檢及本行授信評估，可隨時撤回。',
      checkupGo: '繼續：法人開戶', acctLead: 'AI 會以商工登記資料預填開戶申請，您可修改任何欄位。', acctLoad: '由 AI 預填', acctGo: '確認並電子簽署', acctOk: '送出即表示您確認負責人與實質受益人資料正確。',
      loanLead: 'AI 會依現金缺口與還款能力試算信保週轉金。', loanLoad: '開始預審', loanGo: '送出申請（電子簽署）', loanRe: '依此金額重新預審',
      fxNeed: '外匯匯出需從本行法人帳戶扣款，請先完成法人開戶。', fxGoAcct: '前往法人開戶', fxLead: 'AI 會以供應商發票預填外匯申報書。', fxLoad: '準備付款', fxGo: '送出放行',
      rmLead: '客戶經理會帶著完整案件摘要接手，1 個營業日內聯繫您。', rmGo: '轉介客戶經理',
      bank: { acct: '行員正在審核您的法人開戶申請。', loan: '授信專員正在審核您的貸款申請。', fx: '外匯匯款已預約，於付款日匯出。', rm: '已轉介客戶經理。' },
      sign: '請在下方完成簽署。', fromReg: '來自商工登記', fromInv: '來自供應商發票', differs: '與來源資料不同，行員將確認', owners: '實質受益人（持股 ≥25%）',
      addOwner: '＋ 新增受益人', remove: '移除', share: '持股 %', role: '身分', name: '姓名', over: '持股合計超過 100%，請確認。',
      receipt: { consent: '已授權資料用於經營健檢與授信評估（90 天）。', checkup: '經營健檢完成。' },
      // a prospect (not yet a Hua Nan customer): the free check-up is what wins the account
      pTitle: { consent: '還不是華南客戶？先免費健檢', acct: '開立華南帳戶' }, pDot: { acct: '華南開戶' },
      pCheckupGo: '繼續：開立華南帳戶', pAcctNew: '您還不是華南客戶：線上開立公司帳戶，貸款與外匯付款就能在本行辦理。',
      pSrc: '資料來自您授權的：他行帳戶（開放銀行）· 營業稅與電子發票。不需先有華南帳戶。', noFx: '這家公司沒有外幣付款，不需要這一步。' },
    en: { consent: 'Consent', checkup: 'Check-up', acct: 'Account', loan: 'Loan', fx: 'FX payment', rm: 'Banker',
      submitted: 'Submitted (demo)', next: 'Next: {s}', alldone: 'All done. Your relationship manager will call you.', cont: 'Continue to {s}', more: 'More details',
      agree: 'Agree and run the check-up', agreeNote: "By tapping, you agree this data is used for the business check-up and the bank's credit assessment; you can revoke it at any time.",
      checkupGo: 'Continue to account opening', acctLead: 'The AI pre-fills the application from the company registry. You can change any field.', acctLoad: 'Pre-fill with AI', acctGo: 'Confirm and e-sign', acctOk: 'By submitting, you confirm the representative and beneficial owners are correct.',
      loanLead: 'The AI sizes a guaranteed working-capital loan from your cash gap and ability to repay.', loanLoad: 'Run the pre-check', loanGo: 'Submit application (e-sign)', loanRe: 'Re-check this amount',
      fxNeed: 'The FX payment is debited from your corporate account, so open it first.', fxGoAcct: 'Go to account opening', fxLead: 'The AI pre-fills the FX declaration from the supplier invoice.', fxLoad: 'Prepare the payment', fxGo: 'Submit for approval',
      rmLead: 'A relationship manager takes over with your full case summary and contacts you within 1 business day.', rmGo: 'Hand off to a banker',
      bank: { acct: 'A bank officer is checking your account application.', loan: 'A credit officer is reviewing your loan application.', fx: 'The FX payment is scheduled for the due date.', rm: 'Handed off to a relationship manager.' },
      sign: 'Sign below to continue.', fromReg: 'From company registry', fromInv: 'From the supplier invoice', differs: 'Differs from the source. The bank will check.', owners: 'Beneficial owners (≥25%)',
      addOwner: '+ Add owner', remove: 'Remove', share: 'Share %', role: 'Role', name: 'Name', over: 'Shares add up to more than 100%. Please check.',
      receipt: { consent: 'Data shared for the check-up and credit assessment (90 days).', checkup: 'Business check-up done.' },
      pTitle: { consent: 'New to Hua Nan? Get a free check-up first', acct: 'Open a Hua Nan account' }, pDot: { acct: 'Account' },
      pCheckupGo: 'Continue: open a Hua Nan account', pAcctNew: "You're new to Hua Nan: open a company account online so the loan and FX payment can run here.",
      pSrc: 'From the data you authorised: your other bank (Open Banking) · VAT and e-invoices. No Hua Nan account needed.', noFx: 'This company has no foreign-currency bills, so this step is not needed.' },
  };
  const w2 = (k, v) => { const d = W2[LANG === 'en' ? 'en' : 'zh']; let s = k.split('.').reduce((o, x) => (o || {})[x], d) ?? k; if (v) s = String(s).replace(/\{(\w+)\}/g, (m, x) => v[x] ?? ''); return s; };
  // 旭日 and other prospects bank elsewhere: their titles say so (an existing customer keeps the plain names)
  const isProspect = () => S.segment === 'PROSPECT';
  const stepTitle = k => (isProspect() && w2('pTitle.' + k) !== 'pTitle.' + k ? w2('pTitle.' + k) : w2(k));
  const dotLabel = k => (isProspect() && w2('pDot.' + k) !== 'pDot.' + k ? w2('pDot.' + k) : w2(k));
  const planStep = k => ((S.plan && S.plan.steps) || []).find(s => s.key === PLAN_KEY[k]) || {};
  const detailOf = k => { const s = planStep(k); return (LANG === 'en' ? s.detail_en : s.detail) || s.detail || ''; };
  /** done | bank (waiting on the bank) | sign (waiting for the customer's signature) | todo */
  function stateOf(k) {
    if (S.skipped.has(k)) return 'done';
    if (k === 'fx' && NOFX) return 'done';
    if (k === 'consent') return S.consented ? 'done' : 'todo';
    // a later step under way means the check-up was seen; an FX step that is done only because there are no FX bills does not count
    if (k === 'checkup') return S.seenCheckup || STEPS.slice(2).some(x => !(x === 'fx' && NOFX) && stateOf(x) !== 'todo') ? 'done' : 'todo';
    const st = planStep(k).status;
    if (st === 'done') return 'done';
    if (st === 'waiting_staff') return 'bank';
    // waiting for the customer's signature only while a signature card is actually on screen; a draft is still a form
    // An FX payment waiting for the customer always means a 放行 card: the step is the signing screen until it is approved.
    if (st === 'waiting_customer') return pendingIn(k) || k === 'fx' ? 'sign' : 'todo';
    if (k === 'fx' && st === 'in_progress') return 'todo';
    return st === 'blocked' ? 'done' : 'todo';
  }
  const autoStep = () => STEPS.find(k => !['done', 'bank'].includes(stateOf(k))) || 'done';
  const nextOf = k => { const i = STEPS.indexOf(k); return STEPS.slice(i + 1).find(x => !['done', 'bank'].includes(stateOf(x))); };
  const nextLine = k => { const n = nextOf(k); return n ? `<p class="ws-next">${esc(w2('next', { s: w2(n) }))}</p>` : ''; };
  const doRow = (primary, secondary) => `<div class="st-do">${primary || ''}${secondary || ''}</div>`;
  const btn = (id, label, cls = 'primary', extra = '') => `<button type="button" class="${cls}" id="${id}" ${extra}>${esc(label)}</button>`;
  function progressRow(cur) {
    return `<ol class="st-row" aria-label="Progress">${STEPS.map((k, i) => { const s = stateOf(k); const on = k === cur;
      return `<li><button type="button" class="st-dot ${s}${on ? ' on' : ''}" data-step="${k}"><i>${s === 'done' ? '✓' : s === 'bank' ? '…' : i + 1}</i><span>${esc(dotLabel(k))}</span></button></li>`; }).join('')}</ol>`;
  }
  // ---- editable fields with their source ----
  function efield(key, label, value, src, opts = {}) {
    const cur = S.edit[opts.form || 'acct'][key];
    const v = cur != null ? cur : value;
    const differs = cur != null && String(cur) !== String(value ?? '');
    return `<label class="ws-f ef"><span>${esc(label)}</span><input data-ef="${esc(opts.form || 'acct')}.${esc(key)}" data-src="${esc(value ?? '')}" type="${opts.type || 'text'}" ${opts.inputmode ? `inputmode="${opts.inputmode}"` : ''} value="${esc(v ?? '')}">
      <small class="ef-src">${esc(src)}</small><small class="ef-diff" ${differs ? '' : 'hidden'}>${esc(w2('differs'))}</small></label>`;
  }
  function ownersBlock(regOwners) {
    const ROLE_EN = { '董事（代表人）': 'Director (representative)', '董事': 'Director', '股東': 'Shareholder', '負責人': 'Representative' };
    const rows = S.edit.owners || regOwners.map(o => ({ name: o.name, share: String(o.share || '').replace('%', ''), role: (LANG === 'en' && ROLE_EN[o.role]) || o.role || '' }));
    S.edit.owners = rows;
    const total = rows.reduce((t, o) => t + (Number(o.share) || 0), 0);
    return `<div class="ef-owners"><span class="s">${esc(w2('owners'))}</span>${rows.map((o, i) => `<div class="ef-orow" data-i="${i}">
      <input data-ow="name" placeholder="${esc(w2('name'))}" value="${esc(o.name)}"><input data-ow="share" inputmode="numeric" placeholder="${esc(w2('share'))}" value="${esc(o.share)}"><input data-ow="role" placeholder="${esc(w2('role'))}" value="${esc(o.role)}">
      <button type="button" class="linkbtn ef-rm" data-i="${i}">${esc(w2('remove'))}</button></div>`).join('')}
      <button type="button" class="linkbtn ef-add">${esc(w2('addOwner'))}</button><small class="ef-over" ${total > 100 ? '' : 'hidden'}>${esc(w2('over'))}</small><small class="ef-src">${esc(w2('fromReg'))}</small></div>`;
  }
  // ---- the six screens ----
  function screen(k) {
    const st = stateOf(k);
    if (k === 'consent') {
      if (st === 'done') return receipt(k, S.skipped.has(k) ? w2('submitted') : w2('receipt.consent'));
      return `<div class="st-see">${consent()}<p class="st-note">${esc(w2('agreeNote'))}</p></div>` + doRow(btn('st-agree', w2('agree'))) + nextLine(k);
    }
    if (k === 'checkup' && st === 'done') return receipt(k, S.skipped.has(k) ? w2('submitted') : w2('receipt.checkup'));
    if (k === 'checkup') {
      const cf = S.dash.cashflow_chart;
      const head = cf ? (cf.data.first_negative_date ? `<p class="ws-headline bad">${esc(t('ws.d.head', { d: cf.data.first_negative_date, g: Math.round(cf.data.cash_gap || 0).toLocaleString('en-US') }))}</p>` : `<p class="ws-headline ok">${esc(t('ws.d.ok'))}</p>`) : '';
      const chart = cf ? `<div class="grp gcard tcard tc-cashflow_chart">${Cards.html(cf)}</div>` : `<p class="ws-wait">${esc(t('ws.d.wait'))}</p>`;
      const others = ['health_report', 'credit_view', 'external_profile'].map(x => S.dash[x]).filter(Boolean);
      const more = others.length ? `<details class="st-more"><summary>${esc(w2('more'))}</summary><div class="ws-cards">${others.map(c => `<div class="grp gcard tcard tc-${c.template}">${Cards.html(c)}</div>`).join('')}</div></details>` : '';
      // where the numbers come from (a prospect has no Hua Nan records: only the two sources it authorised)
      const srcLine = cf && isProspect() ? `<p class="st-sub ws-src">${esc(w2('pSrc'))}</p>` : '';
      // the button already names the next step, so no grey "Next:" line under it
      return `<div class="st-see">${head}${srcLine}${chart}${more}</div>` + (st === 'done' && S.view === 'checkup' ? '' : doRow(btn('st-checkup', w2(isProspect() ? 'pCheckupGo' : 'checkupGo'))));
    }
    if (k === 'fx' && NOFX) return receipt(k, w2('noFx'));
    if (st === 'done') return receipt(k, S.skipped.has(k) ? w2('submitted') : `${LANG === 'en' ? planStep(k).title_en : planStep(k).title_zh}: ${detailOf(k)}`);
    if (st === 'bank') {
      const n = nextOf(k);
      return `<div class="st-see"><p class="st-bank">${esc(w2('bank.' + k))}</p><p class="st-sub">${esc(detailOf(k))}</p></div>` + doRow(n ? btn('st-cont', w2('cont', { s: w2(n) }), 'primary', `data-to="${n}"`) : '') ;
    }
    if (st === 'sign') {
      // the card is fetched by the customer page's poller; ask for it now if it is not on screen yet
      if (!pendingIn(k) && typeof pollPending === 'function') setTimeout(pollPending, 0);
      return `<div class="st-see"><p class="st-sub">${esc(w2('sign'))}</p><div class="st-appr"></div></div>` + nextLine(k);
    }
    if (k === 'acct') {
      const f = S.forms.acct;
      if (!f) return `<div class="st-see">${isProspect() ? `<p class="st-bank">${esc(w2('pAcctNew'))}</p>` : ''}<p class="st-sub">${esc(w2('acctLead'))}</p></div>` + doRow(btn('st-acct-load', w2('acctLoad'))) + nextLine(k);
      const reg = f.registry || { company: f.公司名稱, founded: f.設立日期, capital: f.資本額, address: f.登記地址, representative: (f.負責人 || {}).name, owners: f.實質受益人 };
      const src = w2('fromReg');
      return `<div class="st-see"><div class="ws-grid ef-grid">${efield('company', t('f.company'), reg.company, src)}${efield('founded', t('f.found'), reg.founded, src, { type: 'date' })}
        ${efield('capital', t('f.capital'), reg.capital, src, { inputmode: 'numeric' })}${efield('address', t('f.addr'), reg.address, src)}${efield('representative', t('f.rep'), reg.representative, src)}
        <label class="ws-f ef"><span>${esc(t('f.taxid'))}</span><input value="${esc(f.統一編號 || '')}" readonly><small class="ef-src">${esc(src)}</small></label></div>
        ${ownersBlock(arr(reg.owners))}<p class="st-note">${esc(w2('acctOk'))}</p></div>` + doRow(btn('st-acct-go', w2('acctGo'))) + nextLine(k);
    }
    if (k === 'loan') {
      const f = S.forms.loan;
      if (!f) return `<div class="st-see"><p class="st-sub">${esc(w2('loanLead'))}</p></div>` + doRow(btn('st-loan-load', w2('loanLoad'))) + nextLine(k);
      const card = `<div class="grp gcard tcard tc-loan_precheck">${Cards.html({ template: 'loan_precheck', data: { ...f, demo: true } })}</div>`;
      return `<div class="st-see"><div class="ws-grid ef-grid">${efield('amount', t('f.amount'), f.amount, LANG === 'en' ? 'Suggested by the pre-check' : '預審建議', { form: 'loan', inputmode: 'numeric' })}
        ${efield('term_months', t('f.term'), f.term_months, LANG === 'en' ? 'Pre-check' : '預審', { form: 'loan', inputmode: 'numeric' })}${efield('use_of_funds', t('f.purpose'), (LANG === 'en' && f.use_of_funds_en) || f.use_of_funds || '', LANG === 'en' ? 'Pre-check' : '預審', { form: 'loan' })}</div>${card}</div>`
        + doRow(btn('st-loan-go', w2('loanGo')), btn('st-loan-re', w2('loanRe'), 'btn')) + nextLine(k);
    }
    if (k === 'fx') {
      const acctReady = ['bank', 'done'].includes(stateOf('acct'));
      if (!acctReady) return `<div class="st-see"><p class="st-sub">${esc(w2('fxNeed'))}</p></div>` + doRow(btn('st-cont', w2('fxGoAcct'), 'primary', 'data-to="acct"')) + nextLine(k);
      const f = S.forms.fx;
      if (!f) return `<div class="st-see"><p class="st-sub">${esc(w2('fxLead'))}</p></div>` + doRow(btn('st-fx-load', w2('fxLoad'))) + nextLine(k);
      const src = w2('fromInv');
      return `<div class="st-see"><div class="ws-grid ef-grid">${efield('payee', t('f.benef'), f.payee, src, { form: 'fx' })}${efield('fx_amount', `${t('f.fxamt')} (${f.currency || ''})`, f.fx_amount, src, { form: 'fx', inputmode: 'numeric' })}
        ${efield('value_date', t('f.vdate'), f.value_date, src, { form: 'fx', type: 'date' })}</div><div class="grp gcard tcard tc-fx_remittance">${Cards.html({ template: 'fx_remittance', data: f })}</div></div>`
        + doRow(btn('st-fx-go', w2('fxGo'))) + nextLine(k);
    }
    if (k === 'rm') return `<div class="st-see"><p class="st-sub">${esc(w2('rmLead'))}</p></div>` + doRow(btn('st-rm-go', w2('rmGo')));
    return '';
  }
  /** The submitted (or, for a skipped step, the seeded demo) values of a step, as a compact read-only list. */
  function receiptData(k) {
    const kv = rows => `<dl class="st-kv">${rows.filter(r => r[1] != null && r[1] !== '').map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`;
    const nt = v => (v == null || v === '' ? '' : 'NT$' + Math.round(Number(v)).toLocaleString('en-US'));
    const en = LANG === 'en';
    if (k === 'checkup') {
      const cf = S.dash.cashflow_chart;
      return cf ? `<p class="ws-headline ${cf.data.first_negative_date ? 'bad' : 'ok'}">${esc(cf.data.first_negative_date ? t('ws.d.head', { d: cf.data.first_negative_date, g: Math.round(cf.data.cash_gap || 0).toLocaleString('en-US') }) : t('ws.d.ok'))}</p><div class="grp gcard tcard tc-cashflow_chart">${Cards.html(cf)}</div>` : '';
    }
    if (k === 'acct' && S.forms.acct) {
      const f = S.forms.acct, e = S.edit.acct || {};
      const owners = (S.edit.owners || arr(f.實質受益人)).map(o => `${o.name} ${String(o.share).replace('%', '')}%`).join(en ? ', ' : '、');
      return kv([[t('f.company'), e.company ?? f.公司名稱], [t('f.taxid'), f.統一編號], [t('f.capital'), nt(e.capital ?? f.資本額)], [t('f.rep'), e.representative ?? (f.負責人 || {}).name], [t('f.ubo'), owners]]);
    }
    if (k === 'loan' && S.forms.loan) {
      const f = S.forms.loan, e = S.edit.loan || {};
      const docs = arr(f.documents).filter(d => d.status === 'missing');
      return `<div class="st-bignum"><span>${esc(t('f.amount'))}</span><b>${esc(nt(e.amount ?? f.amount))}</b></div>`
        + kv([[t('f.term'), e.term_months ?? f.term_months], [en ? 'Programme' : '方案', en ? (f.program_en || f.program) : f.program], ['DSCR', `${f.dscr_before ?? '—'} → ${f.dscr_after ?? '—'}`]])
        + (docs.length ? `<div class="st-docs"><span>${esc(en ? 'Documents still needed' : '尚缺文件')}</span>${docs.map((d, i) => `<label class="ws-check"><input type="checkbox" data-doc="${i}" ${S.docsOk && S.docsOk[d.doc] ? 'checked' : ''}><span>${esc(en ? (d.doc_en || d.doc) : d.doc)}</span></label>`).join('')}</div>` : '');
    }
    if (k === 'fx' && S.forms.fx) {
      const f = S.forms.fx;
      return kv([[t('f.fxamt'), `${f.currency || ''} ${Number(f.fx_amount || 0).toLocaleString('en-US')} ≈ ${nt(f.twd)}`], [t('f.benef'), f.payee], ['SWIFT', f.swift], [t('f.vdate'), f.value_date], [t('f.code'), f.purpose_code]]);
    }
    if (k === 'rm') {
      const sum = String((S.rm && S.rm.case_summary) || '').split('\n').slice(1, 4);
      return kv([[en ? 'Relationship manager' : '客戶經理', en ? 'Grace Lin' : '林怡君'], [en ? 'Contact' : '聯繫', en ? 'within 1 business day' : '1 個營業日內']])
        + (sum.length && !en ? `<ul class="st-sum">${sum.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    }
    return '';
  }
  function receipt(k, line) {
    const extra = k === 'consent' ? `<details class="st-more"><summary>${esc(w2('more'))}</summary>${consent()}</details>` : receiptData(k);
    // a finished step always offers the way forward (the bank may have approved while the customer was still here)
    const n = nextOf(k) || (autoStep() === 'done' ? null : autoStep());
    return `<div class="st-see"><p class="st-receipt">✓ ${esc(line)}</p>${extra}</div>` + (n && n !== k ? doRow(btn('st-cont', w2('cont', { s: w2(n) }), 'primary', `data-to="${n}"`)) : '') + nextLine(k);
  }
  function render() {
    const kind = kindOf(S.customer) || {};
    const biz = !S.verified || kind.sme || kind.biz;
    const errLine = S.err && S.errStep ? skipLine(S.err, S.errStep) : '';
    const safe = (fn, stepKey) => { try { return fn(); } catch (e) { console.warn('workspace', stepKey, e); return skipLine(humanError(e), stepKey); } };
    let body;
    if (!S.verified) body = `<p class="ws-wait">${esc(LANG === 'en' ? 'Opening your workspace…' : '正在開啟您的工作區…')}</p>`;
    else if (!biz || kind.sme === false) body = sec(1, t(biz ? 'ws.s3' : 'ws.s3p'), safe(dash, 'dashboard'), 'on');
    else {
      const auto = autoStep();
      const cur = S.view && STEPS.includes(S.view) ? S.view : auto;
      body = progressRow(cur === 'done' ? '' : cur) + (cur === 'done'
        ? `<div class="st-see"><p class="st-receipt">✓ ${esc(w2('alldone'))}</p>${STEPS.filter(x => x !== 'consent').map(x => { const d = safe(() => receiptData(x), x); return d ? `<details class="st-more"><summary>${esc(w2(x))}</summary>${d}</details>` : ''; }).join('')}</div>`
        : `<section class="st-screen" data-step="${cur}"><h2 class="st-h">${esc(stepTitle(cur))}</h2>${safe(() => screen(cur), cur)}${stateOf(cur) === 'done' ? '' : `<button type="button" class="linkbtn ws-skip st-skip" data-step="${cur}">${esc(t('skip'))}</button>`}</section>`);
    }
    main.innerHTML = `<h1 class="title ws-title">${esc(t('ws.title'))}</h1>` + errLine + body;
    // approval cards (e-sign / 放行) sit inside the step that waits for them; otherwise out of sight
    const slot = main.querySelector('.st-appr');
    const here = slot ? (slot.closest('[data-step]') || {}).dataset?.step : null;
    ws.appendChild(apprBox); apprBox.hidden = true;
    if (slot && here && SLOT[here]) { Object.values(SLOT).forEach(el => { el.hidden = el !== SLOT[here]; }); slot.appendChild(apprBox); apprBox.hidden = false; }
    wire();
    Object.values(S.dash).forEach(c => { c.fresh = false; });
    S.fresh = {};
  }
  const go = k => { S.view = k; render(); ws.scrollTo({ top: 0 }); };
  function wire() {
    const q = id => ws.querySelector('#' + id);
    ws.querySelectorAll('.st-dot').forEach(b => b.onclick = () => go(b.dataset.step === autoStep() && autoStep() !== 'done' ? null : b.dataset.step));
    ws.querySelectorAll('.ws-skip').forEach(b => b.onclick = () => { b.disabled = true; skipStep(b.dataset.step); });
    if (q('st-agree')) q('st-agree').onclick = () => giveConsent();
    if (q('st-checkup')) q('st-checkup').onclick = () => { S.seenCheckup = true; go(null); };
    if (q('st-cont')) q('st-cont').onclick = e => go(e.currentTarget.dataset.to === autoStep() ? null : e.currentTarget.dataset.to);
    if (q('st-acct-load')) q('st-acct-load').onclick = () => run(() => loadForm('acct'), 'acct');
    if (q('st-acct-go')) q('st-acct-go').onclick = () => run(async () => { await form('start_corporate_account_opening', { owner_confirmed: true, edits: editsFor('acct') }); await refreshPlan(); S.view = 'acct'; }, 'acct');
    if (q('st-loan-load')) q('st-loan-load').onclick = () => run(() => loadLoan(), 'loan');
    if (q('st-loan-re')) q('st-loan-re').onclick = () => run(async () => { const a = Number(S.edit.loan.amount); await loadLoan(a > 0 ? a : undefined); }, 'loan');
    if (q('st-loan-go')) q('st-loan-go').onclick = () => run(async () => { const a = Number(S.edit.loan.amount);
      if (a > 0 && a !== Number(S.forms.loan.amount)) await loadLoan(a);
      await form('apply_sme_loan', { ...(a > 0 ? { amount: a } : {}), edits: editsFor('loan') }); await refreshPlan(); S.view = 'loan'; }, 'loan');
    if (q('st-fx-load')) q('st-fx-load').onclick = () => run(async () => { await loadForm('fx'); S.view = 'fx'; if (typeof pollPending === 'function') pollPending(); }, 'fx');
    if (q('st-fx-go')) q('st-fx-go').onclick = () => run(async () => { const j = await form('prepare_fx_remittance', { edits: editsFor('fx') }); if (j.card) S.forms.fx = j.card.data; await refreshPlan(); S.view = 'fx'; }, 'fx');
    if (q('st-rm-go')) q('st-rm-go').onclick = () => run(async () => { const j = await form('request_rm', {}); if (j.output && !j.output.error) S.rm = j.output; await refreshPlan(); S.view = null; }, 'rm');
    // editable fields: keep the customer's values; show the "differs from the source" note live (no re-render while typing)
    ws.querySelectorAll('[data-ef]').forEach(inp => inp.addEventListener('input', () => {
      const [fm, key] = inp.dataset.ef.split('.'); S.edit[fm][key] = inp.value;
      const d = inp.parentElement.querySelector('.ef-diff'); if (d) d.hidden = String(inp.value) === String(inp.dataset.src);
    }));
    ws.querySelectorAll('.ef-orow input').forEach(inp => inp.addEventListener('input', () => {
      const i = Number(inp.closest('.ef-orow').dataset.i); S.edit.owners[i][inp.dataset.ow] = inp.value;
      const tot = S.edit.owners.reduce((t, o) => t + (Number(o.share) || 0), 0); const o = ws.querySelector('.ef-over'); if (o) o.hidden = tot <= 100;
    }));
    ws.querySelectorAll('[data-doc]').forEach(c => c.onchange = () => { const d = arr((S.forms.loan || {}).documents).filter(x => x.status === 'missing')[Number(c.dataset.doc)]; if (d) { S.docsOk = S.docsOk || {}; S.docsOk[d.doc] = c.checked; } });
    ws.querySelectorAll('.ef-rm').forEach(b => b.onclick = () => { S.edit.owners.splice(Number(b.dataset.i), 1); render(); });
    const add = ws.querySelector('.ef-add'); if (add) add.onclick = () => { S.edit.owners.push({ name: '', share: '', role: '' }); render(); };
  }
  /** Only the values the customer changed (and the owners list for the account form). */
  function editsFor(fm) {
    const out = {};
    ws.querySelectorAll(`[data-ef^="${fm}."]`).forEach(inp => { const k = inp.dataset.ef.split('.')[1]; if (String(inp.value) !== String(inp.dataset.src)) out[k] = inp.value; });
    if (fm === 'acct' && S.edit.owners) out.owners = S.edit.owners.filter(o => String(o.name).trim());
    return out;
  }
  let dashFocus = false;
  // Owner rule: a failed step never blocks the demo. Every failure shows "Skip this step" (示範略過), which advances the
  // step with the seeded demo data on the server and moves the workspace on, whatever the server answers.
  function skipLine(msg, stepKey) {
    return `<p class="ws-err" role="alert"><span>${esc(msg)}</span><button type="button" class="linkbtn ws-skip" data-step="${esc(stepKey)}">${esc(t('skip'))}</button></p>`;
  }
  async function skipStep(stepKey) {
    // Owner: "I already pressed skip but it still blocked me." Skip advances NOW, unconditionally; the server catches up.
    S.err = ''; S.errStep = '';
    const stepper = STEPS.includes(stepKey) ? stepKey : ({ dashboard: 'checkup', plan: 'checkup' })[stepKey] || null;
    if (stepper) { S.skipped.add(stepper); if (stepper === 'consent') S.consented = true; if (stepper === 'checkup') S.seenCheckup = true; }
    S.view = null; render(); syncSuggest();
    const server = { consent: 'consent', checkup: 'dashboard', acct: 'acct', loan: 'loan', fx: 'fx', rm: 'rm' }[stepper] || stepKey;
    fetch('/api/skip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, step: server }) })
      .then(r => r.json()).then(async j => {
        for (const x of arr(j && j.results)) {
          const o = x && x.output; if (!o) continue;
          if (x.tool === 'start_corporate_account_opening' && o.form) S.forms.acct = S.forms.acct || o.form;
          if (x.tool === 'precheck_sme_loan' && !o.error) S.forms.loan = S.forms.loan || o;
          if (x.tool === 'request_rm' && !o.error) S.rm = o;
        }
        if (j && j.card) { try { if (j.card.template === 'fx_remittance') S.forms.fx = S.forms.fx || j.card.data; else takeCards([j.card]); } catch (e) {} }
        try { await refreshPlan(); } catch (e) {} render();
      }).catch(() => {});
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
      if (j.output && !j.output.error && j.output.status !== 'NEEDS_CONSENT') { S.consented = true; S.view = null; await loadDash(kindOf(S.customer)); }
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
  /** Which step a workspace card belongs to (for the chat's "Updated: <step> →" line). */
  const STEP_OF = { cashflow_chart: 'checkup', health_report: 'checkup', credit_view: 'checkup', external_profile: 'checkup', loan_precheck: 'loan', fx_remittance: 'fx', service_plan: '' };
  const TOOL_STEP = { start_business_checkup: 'checkup', business_health_report: 'checkup', start_corporate_account_opening: 'acct', precheck_sme_loan: 'loan', apply_sme_loan: 'loan', prepare_fx_remittance: 'fx', request_rm: 'rm' };
  function stepLabel(template) { const k = STEP_OF[template]; return k ? w2(k) : t('ws.s4'); }
  function show(step) { tab('ws'); if (step) go(step === autoStep() ? null : step); else go(null); }
  async function afterChat(j) {
    // the AI started a step from the chat: the stepper jumps to it
    const lastStep = arr(j && j.calls).map(c => TOOL_STEP[c.tool]).filter(Boolean).pop();
    if (lastStep) S.view = lastStep === autoStep() ? null : lastStep;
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
    if (st.case && st.case.plan_created && JSON.stringify(st.case.steps) !== JSON.stringify(S.plan && S.plan.steps)) {
      const was = S.view ? stateOf(S.view) : null;
      S.plan = st.case;
      if (S.view && was !== 'done' && stateOf(S.view) === 'done') S.view = null; // approved by the bank: auto-advance
      render();
    }
  }, 4000);

  // ---------- suggestions per persona ----------
  function syncSuggest() {
    if (typeof setSuggest !== 'function') return;
    const p = kindOf(S.customer);
    if (!S.verified || !p) setSuggest(['sug.sme', 'sug.c008', 'sug.1']);
    else if (p.id === 'C007') setSuggest(['sug.sme', 'sug.acct', 'sug.loan']);
    // a test company built on /new: not the seeded 旭日 supplier-bill story; no FX chip when it has no foreign bills
    else if (preset && preset === custom && custom.mode === 'biz') setSuggest(['sug.cash', custom.nofx ? 'sug.acct' : 'sug.fx', 'sug.loan']);
    else if (p.sme && !p.ext && p.id !== 'C008') setSuggest(['sug.sme', 'sug.acct', 'sug.loan']);
    else if (p.id === 'C008') setSuggest(['sug.ext', 'sug.factors', 'sug.loan']);
    else if (p.biz) setSuggest(['sug.cash', 'sug.1', 'sug.biz']);
    else if (preset && preset === custom && custom.need) setSuggest(({ save: ['sug.save', 'sug.tx', 'sug.3'], card: ['sug.card', 'sug.tx', 'sug.dup'], pay: ['sug.pay', 'sug.tx', 'sug.save'],
      invest: ['sug.3', 'sug.save', 'sug.tx'], dispute: ['sug.dup', 'sug.tx', 'sug.card'] })[custom.need] || ['sug.dup', 'sug.tx', 'sug.save']);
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
    const k = stepOfAction(p.action);
    // a card for a step that is already done (e.g. skipped) is not shown
    if (S.skipped.has(k)) return document.createElement('div');
    tab('ws');
    // the card sits inside its step: re-render once it is attached, so the stepper shows the signing screen
    if (k !== 'other' && !S.skipped.has(k)) S.view = k === autoStep() ? null : k;
    setTimeout(() => { render(); apprBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
    return SLOT[k];
  }
  window.Workspace = { takeCards, afterChat, render, tab, approvalTarget, show, stepOf: c => STEP_OF[c.template], stepLabel, refresh: async () => { await refreshPlan(); render(); } };
})();
