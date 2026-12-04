/* Shared by / (customer app) and /console (bank admin): helpers, icons, theme, gateway badges, tenant + QR. */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr = x => Array.isArray(x) ? x : [];
const ntd = n => { const v = Number(n); return isFinite(v) ? 'NT$ ' + Math.round(v).toLocaleString('en-US') : esc(n); };
const tm = s => { s = String(s ?? ''); return s.length > 11 && (s[10] === 'T' || s[10] === ' ') ? s.slice(11, 19) : s; };
const list = v => { if (Array.isArray(v)) return v.join(', '); if (typeof v === 'string') { try { const p = JSON.parse(v); if (Array.isArray(p)) return p.join(', '); } catch (e) {} } return String(v ?? ''); };
const icon = (name, cls) => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;


// ---------- icons (Lucide, ISC licence): one inline sprite injected into every page ----------
(() => {
  const SYMBOLS = [
    '<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></symbol>',
    '<symbol id="i-volume-x" viewBox="0 0 24 24"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></symbol>',
    '<symbol id="i-more" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></symbol>',
    '<symbol id="i-plug" viewBox="0 0 24 24"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></symbol>',
    '<symbol id="i-lock" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></symbol>',
    '<symbol id="i-play" viewBox="0 0 24 24"><path d="M6 3.8a1 1 0 0 1 1.5-.87l12 8.2a1 1 0 0 1 0 1.73l-12 8.2A1 1 0 0 1 6 20.2Z"/></symbol>',
    '<symbol id="i-stop" viewBox="0 0 24 24"><rect width="14" height="14" x="5" y="5" rx="2"/></symbol>',
    '<symbol id="i-user" viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></symbol>',
    "<symbol id=\"i-mic\" viewBox=\"0 0 24 24\"><path d=\"M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z\"/><path d=\"M19 10v2a7 7 0 0 1-14 0v-2\"/><path d=\"M12 19v3\"/></symbol>",
    "<symbol id=\"i-send\" viewBox=\"0 0 24 24\"><path d=\"M3.7 3.3a.5.5 0 0 0-.7.6L5.9 12l-2.9 8.1a.5.5 0 0 0 .7.6l17-8.2a.5.5 0 0 0 0-.9Z\"/><path d=\"M6 12h16\"/></symbol>",
    "<symbol id=\"i-shield\" viewBox=\"0 0 24 24\"><path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/></symbol>",
    "<symbol id=\"i-copy\" viewBox=\"0 0 24 24\"><rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/></symbol>",
    "<symbol id=\"i-refresh\" viewBox=\"0 0 24 24\"><path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/></symbol>",
    "<symbol id=\"i-phone\" viewBox=\"0 0 24 24\"><rect width=\"14\" height=\"20\" x=\"5\" y=\"2\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/></symbol>",
    "<symbol id=\"i-check\" viewBox=\"0 0 24 24\"><path d=\"M20 6 9 17l-5-5\"/></symbol>",
    "<symbol id=\"i-x\" viewBox=\"0 0 24 24\"><path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/></symbol>",
    "<symbol id=\"i-sun\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2\"/><path d=\"M12 20v2\"/><path d=\"m4.93 4.93 1.41 1.41\"/><path d=\"m17.66 17.66 1.41 1.41\"/><path d=\"M2 12h2\"/><path d=\"M20 12h2\"/><path d=\"m6.34 17.66-1.41 1.41\"/><path d=\"m19.07 4.93-1.41 1.41\"/></symbol>",
    "<symbol id=\"i-moon\" viewBox=\"0 0 24 24\"><path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\"/></symbol>",
    "<symbol id=\"i-volume\" viewBox=\"0 0 24 24\"><path d=\"M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z\"/><path d=\"M16 9a5 5 0 0 1 0 6\"/><path d=\"M19.4 18.4a9 9 0 0 0 0-12.8\"/></symbol>",
    "<symbol id=\"i-clock\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/></symbol>",
    "<symbol id=\"i-globe\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\"/><path d=\"M2 12h20\"/></symbol>",
    "<symbol id=\"i-mail\" viewBox=\"0 0 24 24\"><rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\"/><path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\"/></symbol>",
    "<symbol id=\"i-external\" viewBox=\"0 0 24 24\"><path d=\"M15 3h6v6\"/><path d=\"M10 14 21 3\"/><path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/></symbol>",
    "<symbol id=\"i-qr\" viewBox=\"0 0 24 24\"><rect width=\"5\" height=\"5\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"16\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/><path d=\"M21 16h-3a2 2 0 0 0-2 2v3\"/><path d=\"M21 21v.01\"/><path d=\"M12 7v3a2 2 0 0 1-2 2H7\"/><path d=\"M3 12h.01\"/><path d=\"M12 3h.01\"/><path d=\"M12 16v.01\"/><path d=\"M16 12h1\"/><path d=\"M21 12v.01\"/><path d=\"M12 21v-1\"/></symbol>"
  ];
  const holder = document.createElement('div');
  holder.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + SYMBOLS.join('') + '</svg>';
  document.body.prepend(holder.firstChild);
})();

// ---------- theme ----------
function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
// the header's theme button, and its copy in the phone menu (.tm-theme)
document.querySelectorAll('#theme, .tm-theme').forEach(b => b.onclick = () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) {}
});

// ---------- gateway badge ----------
const DEC_LABEL = { allow:1, step_up:1, review:1, block:1 };
function decBadge(g, opts) {
  if (!g || !g.decision) return '';
  const d = String(g.decision);
  const cls = DEC_LABEL[d] ? d : 'unk';
  const reasons = arr(g.reasons).map(pickLang).join(', ') || list(g.reasons);
  const title = `risk: ${g.risk ?? '?'}${reasons ? ' · ' + reasons : ''}${g.policy_version ? ' · ' + g.policy_version : ''}`;
  const risk = opts && opts.risk && g.risk ? ` <span class="rk">· ${esc(g.risk)}</span>` : '';
  return `<span class="dec ${cls}" title="${esc(title)}">${icon('shield')}${esc(DEC_LABEL[d] ? T('dec.' + d) : d)}${risk}</span>`;
}

// ---------- tenant: whoami, join link, QR ----------
let WHO = null;
async function whoami() {
  try { const r = await fetch('/api/whoami', { cache:'no-store' }); if (!r.ok) return null; WHO = await r.json(); return WHO; } catch (e) { return null; }
}
const joinUrl = w => w && w.join_url ? w.join_url : w && w.tenant ? `${location.origin}/?join=${encodeURIComponent(w.tenant)}` : null;
function renderQR(el, url) {
  if (!el || !url || !window.QR) return;
  try { el.innerHTML = QR.svg(url, { label: '加入連結 QR code: ' + url }); } catch (e) { el.textContent = url; }
}
async function copyText(btn, text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) {}
  }
  const lbl = btn.querySelector('span'), use = btn.querySelector('use'), old = lbl ? lbl.textContent : '';
  btn.classList.toggle('done', ok);
  if (use) use.setAttribute('href', ok ? '#i-check' : '#i-copy');
  if (lbl) lbl.textContent = ok ? T('copied') : T('copyfail');
  setTimeout(() => { btn.classList.remove('done'); if (use) use.setAttribute('href', '#i-copy'); if (lbl) lbl.textContent = old; }, 1800);
}

// ---------- time: the bank writes Taipei wall-clock ISO strings without an offset ----------
const TZ_DAY = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Taipei' }).format(new Date()); } catch (e) { return ''; } })();
function isToday(ts) {
  const s = String(ts ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
  const d = new Date(); const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = s.slice(0, 10);
  return day === local || day === TZ_DAY;
}
/** Parse an ISO time; one with no Z/offset is Taipei time (+08:00), whatever the viewer's zone. */
function parseTpe(s) {
  s = String(s ?? '');
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) return Date.parse(s.replace(' ', 'T') + '+08:00');
  return Date.parse(s);
}

// ---------- plain-language action names (both pages) ----------
const ACT = { pay_supplier:'付款', transfer_funds:'轉帳', update_contact_preferences:'變更行銷設定', open_dispute:'申請爭議帳款', renew_deposit:'定存續存',
  request_financing_consult:'週轉金諮詢', grant_consent:'授權他行資料', revoke_consent:'取消他行授權', freeze_card:'停用信用卡', report_lost_debit_card:'掛失金融卡',
  pay_card_bill:'繳信用卡費', terminate_deposit:'定存解約', confirm_securities_application:'證券開戶核准', start_securities_account_opening:'證券開戶',
  submit_risk_profile:'投資屬性問卷', choose_settlement_account:'交割帳戶', verify_identity:'身分驗證', confirm_otp:'簡訊驗證碼', get_cards:'信用卡',
  list_accounts:'帳戶餘額', get_transactions:'交易明細', get_cashflow_forecast:'現金流預測', list_invoices:'應收應付帳款', get_contact_preferences:'行銷設定',
  get_card_statement:'信用卡帳單', get_time_deposits:'定存', get_fx_rates:'匯率', search_faq:'常見問題', get_customer_profile:'客戶資料', list_consents:'他行授權',
  get_linked_accounts:'他行帳戶', draft_collection_reminder:'催款提醒草稿', handoff_to_human:'轉接真人', get_securities_application:'證券開戶進度', suggest_action:'建議動作' };
const actLabel = a => actName(a);

// =================== language: one language at a time (中文 or English) ===================
// Banking terms keep their Chinese name in English mode, glossed once, e.g. "Approve (放行)".
const I18N = {
  zh: {
    // top bar
    'nav.chat':'對話', 'sound.label':'朗讀回覆', 'sound.na':'語音暫時無法使用', 'nav.settings':'設定', 'nav.new':'建立測試客戶', 'nav.console':'行員後台', 'nav.work':'工作', 'nav.system':'系統', 'nav.join':'手機加入', 'nav.mcp':'MCP', 'nav.customer':'客戶 App',
    'lang.name':'繁體中文', 'lang.code':'中', 'lang.menu':'語言', 'theme':'切換深色／淺色', 'menu':'選單', 'ctx.console':'行員後台',
    // phone
    'chat.title':'PULSE', 'bank':'華南銀行', 'brand.bank':'華南銀行', 'proto.foot':'NTU × 華南銀行 FinTech Hackathon 原型 · 資料皆為模擬', 'v.no':'未驗證', 'v.yes':'已驗證',
    'greet':'您好，我是 PULSE。今天想處理什麼？',
    'sug.1':'付 2 萬給台灣鋼材', 'sug.2':'我的信用卡被盜刷了', 'sug.3':'我想開證券戶', 'sug.label':'試試看',
    'ph':'輸入，或按麥克風說話', 'ph.listen':'聆聽中・錄音中…', 'send':'送出', 'mic':'按一下開始說話', 'msg':'訊息',
    'typingonly':'已選擇不錄音，只能打字。', 'typingonly.change':'改為同意錄音', 'nomic':'此瀏覽器不支援語音辨識，請直接打字。',
    'try.h':'在手機上試用', 'try.t':'用手機相機掃描', 'try.s':'手機會加入這家示範銀行，行員後台即時更新。', 'try.open':'開啟行員後台',
    'set.h':'設定', 'set.id':'身分', 'set.quota':'剩餘次數', 'set.open':'開啟行員後台', 'set.reset':'重設示範銀行', 'set.done':'完成',
    'set.foot':'示範銀行代碼 999 · 非真實銀行。所有銀行、人物與公司皆為虛構。Built by tecxmate.', 'reset.confirm':'重設示範銀行？對話與交易都會清除。',
    'quota.n':'{n} 次', 'thinking':'思考中', 'conn.err':'連線錯誤：',
    'limit.t':'試用額度已用完', 'limit.s':'想問更多？告訴我們。',
    'sim.pill':'模擬', 'sim.note':'所有資料皆為模擬，非真實銀行。NTU × 華南銀行 FinTech 黑客松原型。',
    'ai.t':'使用前', 'ai.1':'我是 AI，重要決定由您確認', 'ai.2':'用資料前會先問您', 'ai.3':'不會自己動用您的錢', 'ai.4':'隨時可轉真人', 'ai.otp':'我們不會索取密碼或 OTP', 'ai.ok':'我了解',
    'rec.t':'錄音告知', 'rec.s':'本服務將錄音並保存對話紀錄，以確保服務品質與交易安全（示範）。錄音保存到示範銀行重設為止。', 'rec.no':'不同意', 'rec.yes':'同意', 'rec.declined':'已選擇不錄音，請用打字。',
    'mic.denied':'麥克風權限被拒', 'mic.net':'語音辨識需要網路，請改用打字', 'mic.err':'語音錯誤：',
    'ap.title':'待放行 · 交易確認', 'ap.roles':'經辦：{m} → 放行：{c}', 'ap.you':'您本人', 'ap.payee':'收款人', 'ap.amount':'金額', 'ap.code':'交易確認碼（行動認證）',
    'ap.approve':'放行', 'ap.reject':'退回', 'ap.foot':'由風控閘道獨立簽發，不是 AI。請核對金額與收款人。', 'ap.left':'剩 {t}', 'ap.done':'已完成', 'ap.closed':'已結束', 'ap.timeleft':'剩餘時間',
    'ap.ok':'已放行並完成付款', 'ap.rejected':'已退回，未付款', 'ap.expired':'已逾時，未付款', 'ap.badcode':'確認碼不符，未付款',
    'rv.sent':'已送行員審核', 'rv.post':'已先為您處理', 'rv.pending':'審核中', 'rv.postst':'行員事後覆核',
    'rv.note':'行員核准後才會生效，結果會通知您。', 'rv.postnote':'為保護您的權益已立即生效，行員會再確認。',
    'clerk.t':'行員已接手', 'clerk.s':'{n} 會直接回覆您；AI 只在旁提供建議。', 'clerk.human':'真人', 'clerk.who':'行員', 'clerk.back':'AI 行員已回到對話',
    // console
    'aw.h':'AI 財務顧問 正在做什麼', 'nd.h':'需要你', 'perm':'權限',
    'actor.ai':'AI 經辦', 'actor.gw':'風控閘道', 'actor.cust':'客戶本人', 'actor.staff':'行員', 'actor.mcp':'外部代理 MCP',
    'p.ai.can':'查詢・準備', 'p.ai.cannot':'放行・核准', 'p.gw':'允許・加強驗證・覆核・阻擋', 'p.cust':'放行 自己的交易', 'p.staff':'核准・修正・退回', 'p.mcp.actor':'外部語音代理 MCP', 'p.mcp.cannot':'放行・核准・讀取確認碼',
    'st.heard':'聽到', 'st.looked':'查詢', 'st.prep':'準備', 'st.gw':'風控閘道', 'st.waitstaff':'等待行員核准', 'st.waitcust':'等待客戶放行', 'st.done':'完成',
    'st.staffok':'行員已核准', 'st.staffno':'行員已退回', 'st.notdone':'未完成', 'st.reply':'回覆', 'st.clerk':'行員回覆', 'st.sys':'系統',
    'st.edited':'（含修正）', 'st.custdone':'客戶已放行並完成', 'st.mmfix':'說法與動作不符，需修正後核准', 'st.steps':'{n} 步',
    'gw.mini':'閘道 {d}', 'override':'AI 無法推翻此規則。', 'mm.rule':'說法與動作不符（客戶說 {s}）',
    'dec.allow':'允許', 'dec.step_up':'加強驗證', 'dec.review':'轉人工覆核', 'dec.block':'阻擋',
    'aw.wait':'等待客戶開始對話…', 'aw.wait2':'掃描 QR 碼，在手機上對話。', 'aw.unverified':'未驗證客戶', 'aw.clerk':' · 行員主導', 'aw.others':'其他對話', 'ws.continue':'在工作區繼續 →', 'restart':'重新開始', 'restart.confirm':'重新開始示範？所有資料會回到初始狀態。', 'ws.updated':'已更新至工作區：{s} →', 'ap.foot.esign':'請核對您要簽署的內容；確認碼由銀行簽發，不是 AI。', 'ap.foot.fx':'請核對金額與受款人；確認碼由銀行簽發，不是 AI。',
    'ap.rc.acct':'您已於 {t} 簽署法人開戶申請，行員正在審核。', 'ap.rc.loan':'您已於 {t} 簽署貸款申請，授信專員正在審核。', 'ap.rc.fx':'您已於 {t} 放行外匯付款，將於付款日匯出。', 'st.skip':'示範略過', 'skip':'略過此步驟', 'aw.guest':'訪客', 'st.viaform':'（表單）', 'sme.h':'服務計畫・案件',
    'nd.staff':'需行員核准：{a}', 'nd.cust':'需客戶放行：{a}', 'nd.qa':'抽樣查核：{a}（已執行）', 'nd.mm':'說法與動作不符：客戶說 {s}，動作為 {a}',
    'nd.custonly':'只有客戶本人能放行', 'nd.accept':'核准', 'nd.acceptn':'核准（修正 {n} 項）', 'nd.reject':'退回', 'nd.details':'詳情', 'nd.qa.tag':'抽樣',
    'nd.ok':'已核准', 'nd.oke':'已核准（含修正）', 'nd.rej':'已退回', 'nd.fail':'未完成', 'nd.calm':'沒有待審項目', 'nd.calm2':'AI 經辦只能準備；它不能自己做的事，都會出現在這裡。',
    'qr.h':'手機掃描加入', 'mcp.h':'MCP · 連接你的語音代理', 'mcp.s':'任何支援 MCP 的語音代理都能接到這裡；它操作同一家銀行，經過同一個風控閘道。',
    'copy':'複製', 'copied':'已複製', 'copyfail':'請手動複製',
    'sys.set':'設定', 'sys.theme':'外觀', 'sys.reset':'重設示範銀行', 'sys.resetq':'重設示範銀行？所有交易與紀錄會清除。',
    // join page
    'join.h':'加入這個示範銀行？', 'join.p':'你的手機會和展示中的行員後台使用同一家示範銀行，對話與交易都會即時顯示在後台。',
    'join.fine':'示範銀行代碼 999 · 非真實銀行。所有銀行、人物與公司皆為虛構。本服務會錄音並保存對話紀錄（示範）。', 'join.yes':'加入', 'join.no':'取消',
  },
  en: {
    'nav.chat':'Chat', 'sound.label':'Read replies aloud', 'sound.na':'Voice unavailable', 'nav.settings':'Settings', 'nav.new':'New test customer', 'nav.console':'Console', 'nav.work':'Work', 'nav.system':'System', 'nav.join':'Join', 'nav.mcp':'MCP', 'nav.customer':'Customer app',
    'lang.name':'English', 'lang.code':'EN', 'lang.menu':'Language', 'theme':'Toggle theme', 'menu':'Menu', 'ctx.console':'Bank console',
    'chat.title':'PULSE', 'bank':'Hua Nan Bank', 'brand.bank':'Hua Nan Bank', 'proto.foot':'NTU × Hua Nan Bank FinTech Hackathon prototype · simulated data', 'v.no':'Not verified', 'v.yes':'Verified',
    'greet':"Hi, I'm PULSE. What can I help with?",
    'sug.1':'Pay NT$20,000 to 台灣鋼材', 'sug.2':'My credit card was charged twice', 'sug.3':'I want to open a securities account', 'sug.label':'Try',
    'ph':'Type or tap the mic', 'ph.listen':'Listening and recording…', 'send':'Send', 'mic':'Tap to talk', 'msg':'Message',
    'typingonly':'You chose not to be recorded, so typing only.', 'typingonly.change':'Allow recording', 'nomic':'This browser has no speech recognition; please type.',
    'try.h':'Try it on your phone', 'try.t':'Scan with your phone camera', 'try.s':'Your phone joins this demo bank and the console updates live.', 'try.open':'Open the bank console',
    'set.h':'Settings', 'set.id':'Identity', 'set.quota':'Turns left', 'set.open':'Open the bank console', 'set.reset':'Reset the demo bank', 'set.done':'Done',
    'set.foot':'Demo bank code 999, not a real bank. All banks, people and companies here are fictional. Built by tecxmate.', 'reset.confirm':'Reset the demo bank? The chat and all transactions are cleared.',
    'quota.n':'{n} turns', 'thinking':'Thinking', 'conn.err':'Connection error: ',
    'limit.t':'Demo limit reached', 'limit.s':'Want more? Tell us.',
    'sim.pill':'Simulated', 'sim.note':'All data is simulated; not a real bank. NTU × Hua Nan Bank FinTech Hackathon prototype.',
    'ai.t':'Before you start', 'ai.1':'I am AI; you confirm what matters', 'ai.2':'I ask before using your data', 'ai.3':'I never move your money on my own', 'ai.4':'A person is always one step away', 'ai.otp':'We never ask for passwords or OTPs', 'ai.ok':'Got it',
    'rec.t':'Recording notice', 'rec.s':'This service records the call and keeps the conversation log for service quality and transaction security (demo). Clips are kept until the demo bank is reset.', 'rec.no':'Decline', 'rec.yes':'Agree', 'rec.declined':'Recording declined; please type.',
    'mic.denied':'Microphone permission denied', 'mic.net':'Speech recognition needs a network; please type', 'mic.err':'Speech error: ',
    'ap.title':'Approve payment', 'ap.roles':'Prepared by {m} · approved by {c}', 'ap.you':'you', 'ap.payee':'Payee', 'ap.amount':'Amount', 'ap.code':'Confirmation code',
    'ap.approve':'Approve', 'ap.reject':'Reject', 'ap.foot':'Issued by the Trust Gateway, not the AI. Check the amount and the payee.', 'ap.left':'{t} left', 'ap.done':'Done', 'ap.closed':'Closed', 'ap.timeleft':'Time left',
    'ap.ok':'Approved and paid', 'ap.rejected':'Rejected; nothing was paid', 'ap.expired':'Expired; nothing was paid', 'ap.badcode':'Code mismatch; nothing was paid',
    'rv.sent':'Sent to a bank officer', 'rv.post':'Done for you', 'rv.pending':'In review', 'rv.postst':'Officer will confirm',
    'rv.note':'Nothing changes until a bank officer approves it. You will be notified.', 'rv.postnote':'Done at once to protect you; an officer will confirm it.',
    'clerk.t':'A bank officer has joined', 'clerk.s':'{n} replies to you directly; the AI only makes suggestions.', 'clerk.human':'Human', 'clerk.who':'Officer', 'clerk.back':'The AI banker is back',
    'aw.h':'AI consultant at work', 'nd.h':'Needs you', 'perm':'Permissions',
    'actor.ai':'AI preparer', 'actor.gw':'Trust Gateway', 'actor.cust':'Customer', 'actor.staff':'Officer', 'actor.mcp':'External agent (MCP)',
    'p.ai.can':'look up · prepare', 'p.ai.cannot':'approve · sign off', 'p.gw':'allow · step up · review · block', 'p.cust':'approve own payments', 'p.staff':'sign off · correct · reject', 'p.mcp.actor':'External voice agent (MCP)', 'p.mcp.cannot':'approve · sign off · read codes',
    'st.heard':'Heard', 'st.looked':'Looked up', 'st.prep':'Prepared', 'st.gw':'Trust Gateway', 'st.waitstaff':'Waiting for an officer', 'st.waitcust':'Waiting for the customer', 'st.done':'Done',
    'st.staffok':'Officer approved', 'st.staffno':'Officer rejected', 'st.notdone':'Not done', 'st.reply':'Replied', 'st.clerk':'Officer replied', 'st.sys':'System',
    'st.edited':' (corrected)', 'st.custdone':'The customer approved; done', 'st.mmfix':'What was said and the action differ; correct before approving', 'st.steps':'{n} steps',
    'gw.mini':'gateway: {d}', 'override':'The AI cannot override this rule.', 'mm.rule':'Said one thing, did another (customer said {s})',
    'dec.allow':'Allowed', 'dec.step_up':'Step-up', 'dec.review':'Sent for review', 'dec.block':'Blocked',
    'aw.wait':'Waiting for a customer…', 'aw.wait2':'Scan the QR code to chat on your phone.', 'aw.unverified':'Unverified customer', 'aw.clerk':' · officer-led', 'aw.others':'Other conversations', 'ws.continue':'Continue in your workspace →', 'restart':'Restart demo', 'restart.confirm':'Restart the demo? All data goes back to the start.', 'ws.updated':'Updated in your workspace: {s} →', 'ap.foot.esign':'Check what you are signing. The code comes from the bank, not the AI.', 'ap.foot.fx':'Check the amount and the beneficiary. The code comes from the bank, not the AI.',
    'ap.rc.acct':'You signed the corporate account application at {t}. A bank officer is checking it now.', 'ap.rc.loan':'You signed the loan application at {t}. A credit officer is reviewing it.', 'ap.rc.fx':'You released the FX payment at {t}. It goes out on the due date.', 'st.skip':'Demo skip', 'skip':'Skip this step', 'aw.guest':'Guest', 'st.viaform':'(form)', 'sme.h':'Service plan & case',
    'nd.staff':'Officer sign-off: {a}', 'nd.cust':'Customer approval: {a}', 'nd.qa':'QA sample: {a}, already done', 'nd.mm':'Said one thing, did another: the customer said {s}; the action is {a}',
    'nd.custonly':'Only the customer can approve this', 'nd.accept':'Approve', 'nd.acceptn':'Approve ({n} corrected)', 'nd.reject':'Reject', 'nd.details':'Details', 'nd.qa.tag':'QA',
    'nd.ok':'Approved', 'nd.oke':'Approved with corrections', 'nd.rej':'Rejected', 'nd.fail':'Not done', 'nd.calm':'Nothing to review', 'nd.calm2':'The AI can only prepare; anything it cannot do on its own lands here.',
    'qr.h':'Scan to join on your phone', 'mcp.h':'MCP · connect your voice agent', 'mcp.s':'Point any MCP-capable voice agent here; it acts on this same bank, through the same Trust Gateway.',
    'copy':'Copy', 'copied':'Copied', 'copyfail':'Copy it manually',
    'sys.set':'Settings', 'sys.theme':'Appearance', 'sys.reset':'Reset the demo bank', 'sys.resetq':'Reset the demo bank? All transactions and logs are cleared.',
    'join.h':'Join this demo bank?', 'join.p':'Your phone uses the same demo bank as the console on screen; your chat and transactions show up there live.',
    'join.fine':'Demo bank code 999, not a real bank. All banks, people and companies here are fictional. Conversations are recorded and kept (demo).', 'join.yes':'Join', 'join.no':'Cancel',
  },
};
// Plain-language action names in English (the Chinese ones are ACT, below)
const ACT_EN = { pay_supplier:'Pay a supplier', transfer_funds:'Transfer', update_contact_preferences:'Change marketing settings', open_dispute:'Dispute a charge', renew_deposit:'Renew a time deposit',
  request_financing_consult:'Working-capital consultation', grant_consent:'Share data with another bank', revoke_consent:'Revoke data sharing', freeze_card:'Stop a credit card', report_lost_debit_card:'Report a lost debit card',
  pay_card_bill:'Pay the card bill', terminate_deposit:'Close a time deposit', confirm_securities_application:'Approve securities account', start_securities_account_opening:'Securities account opening',
  submit_risk_profile:'Risk questionnaire', choose_settlement_account:'Settlement account', verify_identity:'Identity check', confirm_otp:'SMS code', get_cards:'Cards',
  list_accounts:'Account balances', get_transactions:'Transactions', get_cashflow_forecast:'Cash-flow forecast', list_invoices:'Receivables and payables', get_contact_preferences:'Marketing settings',
  get_card_statement:'Card statement', get_time_deposits:'Time deposits', get_fx_rates:'FX rates', search_faq:'FAQ', get_customer_profile:'Customer profile', list_consents:'Data-sharing consents',
  get_linked_accounts:'Linked accounts', draft_collection_reminder:'Payment reminder draft', handoff_to_human:'Hand-off to a person', get_securities_application:'Securities application status', suggest_action:'Suggested action' };
const PASS_EN = { identity_verified:'Identity verified', within_nonreg_limits:'Within non-registered limits', payee_registered:'Registered payee (約定帳號)',
  payee_effective:'Registered payee is effective', not_alert_account:'Not a flagged account (警示帳戶)', no_injection:'No third-party instructions',
  sufficient_balance:'Sufficient balance', consent_valid:'Valid data-sharing consent', age_ok:'Age rule met', under_internal_threshold:'Under the internal threshold' };
// A failed check shown as what went wrong, in English
const FAIL_EN = { identity_verified:'Identity not verified', within_nonreg_limits:'Over the limit for non-registered payees', payee_registered:'Payee is not a registered payee (約定帳號)',
  payee_effective:'Registered payee (約定帳號) not yet effective', not_alert_account:'Payee is a flagged account (警示帳戶)', no_injection:'Contains instructions from a third party',
  sufficient_balance:'Insufficient balance', consent_valid:'No valid data-sharing consent', age_ok:'Under 18', under_internal_threshold:'Above the internal review threshold' };

let LANG = (() => {
  try { const s = localStorage.getItem('lang'); if (s === 'en' || s === 'zh') return s; } catch (e) {}
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
})();
const T = (k, vars) => {
  let s = (I18N[LANG] && I18N[LANG][k]) ?? I18N.zh[k] ?? k;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, v) => vars[v] ?? '');
  return s;
};
/** A backend string that carries both languages ("中文 · English", "中文／English"): keep the half for this mode. */
const CJK = /[㐀-鿿]/;
function pickLang(s) {
  s = String(s ?? '');
  const parts = s.split(/\s+·\s+|／|\s\/\s/).map(x => x.trim()).filter(Boolean);
  if (parts.length < 2) return s;
  const zh = parts.filter(p => CJK.test(p)), en = parts.filter(p => !CJK.test(p) && /[A-Za-z]{3}/.test(p));
  if (LANG === 'en' && en.length) return en.join(' · ');
  if (LANG === 'zh' && zh.length) return zh.join(' · ');
  return s;
}
/** One language at a time: a seeded "中文 English" string shows only the half for the current language. */
function oneLang(s) {
  s = String(s ?? '');
  // "中文 English" (the Chinese half first, an English tail with no Chinese in it)
  const m = /^(\s*.*[\u3400-\u9fff）)。：][^A-Za-z\u3400-\u9fff]*?)\s*([A-Za-z][^\u3400-\u9fff]*)$/.exec(s);
  if (m && /[a-z]{2}/.test(m[2])) return LANG === 'en' ? m[2].trim() : m[1].trim();
  // "English (中文)": the Chinese gloss goes in English mode
  if (LANG === 'en') return s.replace(/\s*[（(][^()（）]*[\u3400-\u9fff][^()（）]*[)）]/g, '');
  return s;
}
// One language at a time (owner rule), as a display layer: any text node or label that still carries both languages shows
// only the current one. Customer and officer words (chat, transcripts, quotes, inputs) are never touched.
(() => {
  const ORIG = new WeakMap();
  const SKIP = '.chatlog, .msg, .tl, .q, q, .quote, blockquote, textarea, input, code, pre, script, style, .heard .s-txt, .oconv, .sg-draft, .rawtext, [data-raw]';
  const both = t => /[\u3400-\u9fff]/.test(t) && /[A-Za-z]{2}/.test(t);
  let busy = false;
  function fixNode(n) {
    const p = n.parentElement; if (!p || p.closest(SKIP)) return;
    const cur = n.nodeValue; let o = ORIG.get(n);
    if (o == null || (o.shown !== cur)) o = { src: cur, shown: cur };
    if (!both(o.src)) return;
    const out = oneLang(o.src);
    o.shown = out; ORIG.set(n, o);
    if (out !== cur) n.nodeValue = out;
  }
  function fixAttrs(el) {
    if (el.closest && el.closest(SKIP)) return;
    for (const a of ['title', 'aria-label', 'placeholder']) {
      const v = el.getAttribute && el.getAttribute(a); if (!v || !both(v)) continue;
      const k = 'ol' + a.replace(/-/g, ''); if (!el.dataset[k] || el.dataset[k + 'x'] !== v) { el.dataset[k] = v; }
      const out = oneLang(el.dataset[k]); el.dataset[k + 'x'] = out; if (out !== v) el.setAttribute(a, out);
    }
  }
  function walk(root) {
    if (!root) return;
    busy = true;
    try {
      if (root.nodeType === 3) { fixNode(root); return; }
      if (root.nodeType !== 1) return;
      fixAttrs(root);
      const tw = document.createTreeWalker(root, 5 /* element | text */);
      let n; while ((n = tw.nextNode())) { if (n.nodeType === 3) fixNode(n); else fixAttrs(n); }
    } finally { busy = false; }
  }
  window.oneLangDom = walk;
  if (typeof MutationObserver === 'undefined' || !document.body || typeof document.createTreeWalker !== 'function') return;
  const mo = new MutationObserver(ms => { if (busy) return; for (const m of ms) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); if (m.type === 'attributes') fixAttrs(m.target); } });
  const start = () => { walk(document.body); mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('langchange', () => walk(document.body));
})();
const actName = a => LANG === 'en' ? (ACT_EN[a] || a) : (typeof ACT !== 'undefined' && ACT[a]) || a;
function applyI18n(root) {
  root = root || document;
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-attr]').forEach(el => el.dataset.i18nAttr.split(',').forEach(p => { const [a, k] = p.split(':').map(x => x.trim()); el.setAttribute(a, T(k)); }));
  document.documentElement.lang = LANG === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('.tm-lang .name').forEach(el => { el.textContent = T('lang.name'); });
  document.querySelectorAll('.tm-lang .code').forEach(el => { el.textContent = T('lang.code'); });
  document.querySelectorAll('.tm-menu [data-lang]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === LANG)));
  document.querySelectorAll('.langseg [data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
}
function setLang(l) {
  if (l !== 'en' && l !== 'zh') return;
  LANG = l;
  try { localStorage.setItem('lang', l); } catch (e) {}
  applyI18n();
  window.dispatchEvent(new Event('langchange'));
}

// =================== the tecxmate.com top bar: wordmark, centred text nav, globe + language, moon, ☰ ===================
(() => {
  const bar = document.querySelector('.tmbar'); if (!bar) return;
  const lb = bar.querySelector('.tm-lang'), lm = bar.querySelector('.tm-menu'), burger = bar.querySelector('.tm-burger'), nav = bar.querySelector('.tm-nav');
  const closeAll = () => { if (lm) { lm.hidden = true; lb.setAttribute('aria-expanded', 'false'); } if (burger && nav) { bar.classList.remove('nav-open'); burger.setAttribute('aria-expanded', 'false'); } };
  if (lb && lm) {
    lb.onclick = e => { e.stopPropagation(); const open = lm.hidden; closeAll(); lm.hidden = !open; lb.setAttribute('aria-expanded', String(open)); if (open) { const c = lm.querySelector('[aria-checked="true"]') || lm.querySelector('button'); c && c.focus(); } };
    lm.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { setLang(b.dataset.lang); closeAll(); lb.focus(); });
  }
  if (burger && nav) burger.onclick = e => { e.stopPropagation(); const open = !bar.classList.contains('nav-open'); closeAll(); bar.classList.toggle('nav-open', open); burger.setAttribute('aria-expanded', String(open)); };
  if (nav) nav.addEventListener('click', e => { if (e.target.closest('a, button') && !e.target.closest('.popwrap')) { bar.classList.remove('nav-open'); burger && burger.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('click', e => { if (!e.target.closest('.tmbar')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
})();
applyI18n();

// =================== draggable pane divider (desktop): drag, double-click to reset, ←/→ by 24px; ratio kept per page ===================
(() => {
  const MIN = 280, STEP = 24;
  document.querySelectorAll('.splitter[data-split]').forEach(sp => {
    const box = sp.parentElement, key = 'split:' + sp.dataset.split;
    const width = () => box.getBoundingClientRect().width;
    const set = px => {
      const max = width() - MIN - sp.offsetWidth;
      const v = Math.max(MIN, Math.min(max, px));
      box.style.setProperty('--split-l', v + 'px');
      try { localStorage.setItem(key, String(v / width())); } catch (e) {}
    };
    const current = () => (sp.previousElementSibling ? sp.previousElementSibling.getBoundingClientRect().width : MIN);
    try { const r = Number(localStorage.getItem(key)); if (r > 0 && r < 1) box.style.setProperty('--split-l', (r * 100).toFixed(2) + '%'); } catch (e) {}
    sp.addEventListener('pointerdown', e => {
      e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add('drag');
      const left = box.getBoundingClientRect().left + parseFloat(getComputedStyle(box).paddingLeft || '0');
      const move = ev => set(ev.clientX - left - sp.offsetWidth / 2);
      const up = () => { sp.classList.remove('drag'); sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); };
      sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up);
    });
    sp.addEventListener('dblclick', () => { box.style.removeProperty('--split-l'); try { localStorage.removeItem(key); } catch (e) {} });
    sp.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set(current() + (e.key === 'ArrowLeft' ? -STEP : STEP)); } });
  });
})();

// one-tap language segment [中 | EN]
document.querySelectorAll('.langseg [data-lang]').forEach(b => { b.onclick = () => setLang(b.dataset.lang); });
try { applyI18n(); } catch (e) {}

// One "模擬" key in the header holds the demo disclaimer, instead of a 示範/模擬 tag on every card.
(() => { const b = document.getElementById('simpill'), p = document.getElementById('simpop'); if (!b || !p) return;
  b.onclick = e => { e.stopPropagation(); const r = b.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(r.left, innerWidth - 256)) + 'px'; p.style.top = (r.bottom + 8) + 'px'; p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); };
  document.addEventListener('click', () => { if (!p.hidden) { p.hidden = true; b.setAttribute('aria-expanded', 'false'); } }); })();

// "Restart demo": resets this bank (both pages share it) and reloads. One-language confirm.
(() => {
  document.querySelectorAll('.tm-restart').forEach(b => {
    b.onclick = async () => {
      if (!confirm(T('restart.confirm'))) return;
      b.disabled = true;
      try { await fetch('/api/reset', { method: 'POST' }); } catch (e) {}
      try { sessionStorage.clear(); } catch (e) {}
      location.reload();
    };
  });
})();
