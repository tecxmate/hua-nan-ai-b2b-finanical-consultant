/* / : the customer app (mobile-first). Needs common.js. */
const sid = Math.random().toString(36).slice(2);
const log = $('log');
const state = { verified: false };

// ---------- suggested prompts: three, only before the first message ----------
// The SME acquisition journey is the default demo: a prospect (旭日食品貿易, demo data) that banks elsewhere.
const SME_PROMPT = { label: (window.SME ? SME.t('sug.sme') : '下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠'),
  text: '下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠。我們還不是貴行客戶。我是旭日食品貿易的負責人陳雅婷，手機 0922555777，生日 1983-09-17。' };
const SUGGEST = [SME_PROMPT, '付 2 萬給台灣鋼材', '我想開證券戶'];
SUGGEST.forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = c.label || c; b.onclick = () => send(c.text || c, 'text'); $('suggest').appendChild(b); });
function hideSuggest() { const s = $('suggest'); if (s) s.remove(); }

// ---------- 設定 sheet (DataTecx pattern: a <dialog> with grouped rows) ----------
const sheet = $('settings');
$('setlink').onclick = e => { e.preventDefault(); if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); };
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); }); // tap outside closes
try { $('themesel').value = localStorage.getItem('theme') || ''; } catch (e) {}
$('themesel').onchange = () => {
  const v = $('themesel').value;
  if (v) document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme;
  try { v ? localStorage.setItem('theme', v) : localStorage.removeItem('theme'); } catch (e) {}
};
// the composer: Enter sends, Shift+Enter is a new line, the field grows with its text
const ta = $('t');
const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
ta.addEventListener('input', grow);
ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('f').requestSubmit(); } });

// The page scrolls (not the log): keep the newest line just above the pinned composer.
function scrollLog() { requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight })); }
function bringIntoView(d) { requestAnimationFrame(() => { const room = window.innerHeight - 190; d.scrollIntoView({ block: d.offsetHeight <= room ? 'end' : 'start' }); }); }
function add(cls, text) { const d = document.createElement('div'); d.className = cls; d.textContent = text; log.appendChild(d); scrollLog(); return d; }

// ---------- tool line ----------
function toolLine(c) {
  // The phone stays calm: tool calls and gateway decisions are shown on the bank console, not to the customer.
  return;
}
function toolLineVerbose(c) {
  const out = c && c.output;
  const isErr = out && typeof out === 'object' && out.error;
  const d = document.createElement('div');
  d.className = 'tool' + (isErr ? ' err' : '');
  let args = ''; try { args = JSON.stringify(c.input ?? {}); } catch (e) {}
  if (args.length > 140) args = args.slice(0, 140) + '…';
  d.innerHTML = `<span class="sig" title="${esc(c.tool + args)}"><b>${esc(c.tool)}</b>(${esc(args)})</span><span class="res">→ ${esc(isErr ? 'error: ' + out.error : 'ok')}</span>${decBadge(c.gateway)}`;
  log.appendChild(d);
}

// ---------- approval card ----------
const cards = [];
const shown = new Set();
function approvalCard(p) {
  if (p.approval_id == null && p.id != null) p = { ...p, approval_id: p.id };
  if (shown.has(String(p.approval_id))) return;
  shown.add(String(p.approval_id));
  const d = document.createElement('div');
  d.className = 'grp gcard appr';
  d.setAttribute('role', 'group');
  d.setAttribute('aria-label', '待放行 交易確認 Confirm payment');
  const code = String(p.confirm_code ?? '');
  const amt = Number(p.amount);
  const amtHtml = isFinite(amt) ? `<small>NT$</small>${Math.round(amt).toLocaleString('en-US')}` : esc(p.amount ?? '—');
  const kind = window.SME ? SME.cardKind(p) : 'pay'; // e-sign (開戶/貸款申請) or FX 放行 cards reuse the same gateway card
  const tt = k => SME.t(k);
  d.innerHTML = `
    <div class="row hd"><span class="txt"><span class="t b">${kind === 'esign' ? esc(tt('ap.esign')) : kind === 'fx' ? esc(tt('ap.fx')) : '待放行 · 交易確認'}</span><span class="s">經辦：${esc(p.role_maker || 'AI 助理')} → 放行：${esc(p.role_checker || '您本人')}</span></span><span class="end cd" aria-label="剩餘時間 time left"><span class="cdt">--:--</span></span></div>
    ${kind === 'esign' ? `<div class="row"><span class="txt"><span class="s">${esc(tt('ap.item'))}</span><span class="t">${esc(String(p.summary || '').split('｜經辦')[0])}</span></span></div>` : `<div class="row"><span class="txt"><span class="s">收款人</span><span class="t">${esc(p.payee ?? '—')}</span></span></div>
    <div class="row"><span class="txt"><span class="s">金額${kind === 'fx' ? '（約）' : ''}</span><span class="amt">${amtHtml}</span></span></div>${kind === 'fx' ? `<div class="row"><span class="txt"><span class="s">${esc(String(p.summary || '').split('｜經辦')[0])}</span></span></div>` : ''}`}
    <div class="row"><span class="txt"><span class="s">交易確認碼（行動認證）</span><span class="code" aria-label="交易確認碼 ${esc(code.split('').join(' '))}">${esc(code)}</span></span></div>
    <div class="row btns"><button class="btn no" type="button">退回</button><button class="primary yes" type="button">${kind === 'esign' ? esc(tt('ap.sign')) : '放行'}</button></div>
    <div class="row result" role="status" hidden></div>
    <p class="cfoot">由風控閘道獨立簽發，不是 AI。請核對金額與收款人。#${esc(p.approval_id)}</p>`;
  const yes = d.querySelector('.yes'), no = d.querySelector('.no'), res = d.querySelector('.result'), cdw = d.querySelector('.cd'), cd = d.querySelector('.cdt');
  const exp = parseTpe(p.expires_at);
  const st = { done:false };
  const finish = (good, text) => {
    st.done = true; yes.disabled = no.disabled = true;
    res.hidden = false; res.className = 'row result ' + (good ? 'good' : 'bad');
    res.innerHTML = `<span class="txt"><span class="t">${esc(text)}</span></span>`;
    d.querySelector('.btns').hidden = true;
    d.classList.add(good ? 'done-good' : 'done-bad');
    cdw.classList.remove('low');
    cd.textContent = good ? '已完成' : '已結束';
  };
  const call = async (approve) => {
    yes.disabled = no.disabled = true;
    try {
      const url = approve ? `/api/approve/${encodeURIComponent(p.approval_id)}` : `/api/reject/${encodeURIComponent(p.approval_id)}`;
      const r = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(approve ? { code } : {}) });
      let j = {}; try { j = await r.json(); } catch (e) {}
      const s = j.status || (r.ok ? 'unknown' : 'error ' + r.status);
      if (s === 'approved') {
        let detail = ''; if (j.result) { try { detail = '\n' + (typeof j.result === 'string' ? j.result : JSON.stringify(j.result)); } catch (e) {} }
        finish(true, kind === 'esign' ? tt('ap.signed') : kind === 'fx' ? tt('ap.fxok') : '已放行並完成付款');
      } else {
        const msg = { rejected:'已退回，未付款', expired:'已逾時，未付款', bad_code:'確認碼不符，未付款' }[s]
          || (s + (j.detail ? ' · ' + (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)) : ''));
        finish(false, msg);
      }
    } catch (e) { finish(false, String(e)); }
    pollPending();
  };
  yes.onclick = () => call(true);
  no.onclick = () => call(false);
  cards.push({ cd, cdw, exp, st, expire: () => finish(false, '已逾時，未付款') });
  log.appendChild(d);
  // the hero: bring the card's top into view, not the bottom of the log
  bringIntoView(d); // the whole card, buttons included, when it fits
}
setInterval(() => {
  const now = Date.now();
  cards.forEach(c => {
    if (c.st.done || !isFinite(c.exp)) return;
    const s = Math.max(0, Math.round((c.exp - now) / 1000));
    c.cd.textContent = '剩 ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    c.cdw.classList.toggle('low', s <= 60);
    if (s === 0) c.expire();
  });
}, 500);

// ---------- quota ----------
function setQuota(n) {
  const v = Number(n);
  if (!isFinite(v)) return;
  const q = $('quota');
  q.textContent = `${v} 次`;
  q.classList.toggle('low', v <= 5);
}
function limitCard() {
  const d = document.createElement('div');
  d.className = 'grp gcard'; d.setAttribute('role', 'status');
  d.innerHTML = `<div class="row"><span class="txt"><span class="t b">試用額度已用完</span><span class="s">想問更多？告訴我們。</span></span></div><a class="act" href="mailto:official@tecxmate.com?subject=Banking%20Agent%20demo">official@tecxmate.com</a>`;
  log.appendChild(d); scrollLog();
}

// ---------- verified state ----------
function setVerified(v) {
  state.verified = !!v;
  $('vbadge').textContent = v ? '已驗證' : '未驗證'; $('vbadge').classList.toggle('on', !!v);
  $('vstate2').textContent = v ? '已驗證' : '未驗證';
}

// ---------- chat ----------
async function send(text, channel, audioId) {
  if (!String(text || '').trim()) return;
  stopSpeaking(); hideSuggest();
  const me = add('msg me', '');
  if (channel === 'voice') { const s = document.createElement('span'); s.className = 'ch'; s.title = '語音 voice'; s.innerHTML = icon('mic'); me.appendChild(s); }
  me.appendChild(document.createTextNode(text));
  if (audioId) { const r = document.createElement('span'); r.className = 'rec-mark'; r.innerHTML = '<i class="rdot"></i>已錄音 recorded'; me.appendChild(r); }
  const wait = document.createElement('div');
  wait.className = 'typing'; wait.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>思考中 thinking';
  log.appendChild(wait); scrollLog();
  try {
    const r = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(audioId ? { sid, text, channel: channel || 'voice', audio_id: audioId } : { sid, text, channel: channel || 'text' }) });
    let j = {}; try { j = await r.json(); } catch (e) { j = { reply: 'HTTP ' + r.status }; }
    wait.remove();
    if (r.status === 429) { setQuota(j && j.quota && isFinite(Number(j.quota.left)) ? j.quota.left : 0); limitCard(); return; }
    arr(j.calls).forEach(toolLine);
    add('msg bot', String(j.reply || '(no reply)').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, ''));
    if (j.mode === 'clerk' || /行員已接手/.test(String(j.reply || ''))) setClerk(true, j.clerk);
    arr(j.calls).forEach(c => { const o = c && c.output; if (o && typeof o === 'object' && (o.status === 'PENDING_STAFF_REVIEW' || (o.change_request_id != null && o.staff_review))) reviewCard(o, c); });
    if (j.pending_approval && typeof j.pending_approval === 'object') approvalCard(j.pending_approval);
    if (window.SME) SME.afterChat(j, sid);
    if (j.verified) setVerified(true);
    if (j.quota && j.quota.left != null) setQuota(j.quota.left);
  } catch (e) { wait.remove(); add('msg bot', '連線錯誤 Connection error: ' + e); }
  finally { scrollLog(); pollPending(); if (window.SME) setTimeout(SME.refreshPhone, 600); }
}
$('f').onsubmit = e => { e.preventDefault(); const t = $('t'); const v = t.value; t.value = ''; send(v, 'text'); };
$('reset').onclick = async () => { if (!confirm('重設示範銀行？對話與交易都會清除。Reset the demo bank?')) return; stopSpeaking(); try { await fetch('/api/reset', { method:'POST' }); } catch (e) {} location.reload(); };

// ---------- spoken replies: off (browser TTS sounds poor; a proper voice will come from the voice stack) ----------
function stopSpeaking() {}

// ---------- speech recognition ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = $('mic'), input = $('t');
const PH = '輸入，或按麥克風說話';
let rec = null, listening = false;
if (!SR) { mic.disabled = true; mic.title = 'Speech recognition not supported in this browser'; $('nomic').style.display = 'block'; }
function stopListening() { listening = false; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); input.classList.remove('listening'); input.placeholder = PH; }
// ---------- recording notice (asked once, before the first mic use) ----------
const CONSENT_KEY = 'fdb_rec_consent';
let recConsent = null;
try { recConsent = localStorage.getItem(CONSENT_KEY); } catch (e) {}
function setConsent(v) { recConsent = v; try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} applyConsent(); }
function applyConsent() {
  const typing = recConsent === 'no';
  mic.disabled = !SR || typing;
  mic.title = typing ? '已選擇不錄音，請打字 Typing only' : mic.title;
  const n = $('typingonly'); if (n) n.hidden = !typing;
}
function recordingNotice() {
  return new Promise(resolve => {
    const old = document.querySelector('.recnotice'); if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'grp gcard recnotice'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'false'); d.setAttribute('aria-labelledby', 'recnotice-t');
    d.innerHTML = `<div class="row"><span class="txt"><span class="t b" id="recnotice-t">錄音告知</span><span class="s">本服務將錄音並保存對話紀錄，以確保服務品質與交易安全（示範）。錄音保存到示範銀行重設為止。</span></span></div>
      <div class="row btns"><button type="button" class="btn no">不同意</button><button type="button" class="primary yes">同意</button></div>`;
    d.querySelector('.yes').onclick = () => { d.remove(); setConsent('yes'); resolve(true); };
    d.querySelector('.no').onclick = () => { d.remove(); setConsent('no'); add('sysnote', '已選擇不錄音，請用打字。'); resolve(false); };
    log.appendChild(d); bringIntoView(d); setTimeout(() => d.querySelector('.yes').focus({ preventScroll: true }), 50);
  });
}

// ---------- MediaRecorder: records the same utterance as speech recognition ----------
const REC_MAX_MS = 60000;
const REC_MIME = (() => {
  if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
})();
let recorder = null, recChunks = [], recStream = null, recStopped = null, recTimer = null, recStart = 0;
async function startRecording() {
  if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  try {
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = REC_MIME ? new MediaRecorder(recStream, { mimeType: REC_MIME }) : new MediaRecorder(recStream);
    recChunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
    recStopped = new Promise(res => { recorder.onstop = res; });
    recorder.start(); recStart = Date.now();
    clearTimeout(recTimer);
    recTimer = setTimeout(() => { try { rec && rec.stop(); } catch (e) {} stopRecording(); }, REC_MAX_MS); // cap each clip at 60 s
    return true;
  } catch (e) { recorder = null; releaseStream(); return false; }
}
function releaseStream() { try { recStream && recStream.getTracks().forEach(t => t.stop()); } catch (e) {} recStream = null; }
/** Stops the recorder and resolves to a Blob (or null). Safe to call twice. */
async function stopRecording() {
  clearTimeout(recTimer);
  const r = recorder; recorder = null;
  if (!r) return null;
  try { if (r.state !== 'inactive') r.stop(); await recStopped; } catch (e) {}
  releaseStream();
  const type = (r.mimeType || REC_MIME || 'audio/webm').split(';')[0];
  const blob = recChunks.length ? new Blob(recChunks, { type }) : null;
  recChunks = [];
  return blob && blob.size > 0 ? blob : null;
}
async function uploadClip(blob) {
  if (!blob) return null;
  if (blob.size > 2 * 1024 * 1024) return null; // server caps clips at 2 MB
  try {
    const r = await fetch(`/api/audio?sid=${encodeURIComponent(sid)}&role=customer`, { method:'POST', headers:{ 'Content-Type': blob.type || 'audio/webm' }, body: blob });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.audio_id != null ? j.audio_id : null;
  } catch (e) { return null; }
}

mic.onclick = async () => {
  stopSpeaking();                         // clicking mic always interrupts TTS
  if (!SR) return;
  if (listening && rec) { try { rec.stop(); } catch (e) {} return; }
  if (recConsent !== 'yes') { const ok = await recordingNotice(); if (!ok) return; }
  try {
    rec = new SR();
    rec.lang = $('lang').value;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = '', sent = false;
    const finish = async (text) => {
      sent = true; input.value = ''; stopListening();
      const blob = await stopRecording();
      const audioId = await uploadClip(blob);
      send(text, 'voice', audioId);
    };
    rec.onresult = ev => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      input.value = finalText + interim;
      if (finalText.trim() && !sent) finish(finalText.trim());
    };
    rec.onerror = ev => {
      stopListening(); if (!sent) stopRecording();
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') add('sysnote', '麥克風權限被拒 Microphone permission denied');
      else if (ev.error === 'network') add('sysnote', '語音辨識需要網路 Speech recognition needs network; please type');
      else if (ev.error !== 'no-speech' && ev.error !== 'aborted') add('sysnote', '語音錯誤 speech: ' + ev.error);
    };
    rec.onend = () => { stopListening(); if (!sent) stopRecording(); };
    rec.start();                          // start recognition inside the tap (iOS needs the gesture)
    listening = true; mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); input.classList.add('listening'); input.value = ''; input.placeholder = '聆聽中・錄音中 listening, recording…';
    startRecording();                     // same utterance, recorded alongside
  } catch (e) { stopListening(); stopRecording(); add('sysnote', String(e)); }
};
applyConsent();
$('typingonly-change') && ($('typingonly-change').onclick = () => { setConsent(''); try { localStorage.removeItem(CONSENT_KEY); } catch (e) {} recConsent = null; applyConsent(); });

// ---------- 已送行員審核: change requests wait for a bank officer ----------
const reviewCards = new Map();
function reviewCard(o, c) {
  const id = o.change_request_id;
  if (id != null && reviewCards.has(String(id))) return;
  const d = document.createElement('div');
  d.className = 'grp gcard review-card'; d.setAttribute('role', 'status');
  const post = o.status !== 'PENDING_STAFF_REVIEW';
  const what = actLabel((c && c.tool) || o.action || '');
  d.innerHTML = `<div class="row"><span class="txt"><span class="t b">${post ? '已先為您處理' : '已送行員審核'}</span><span class="s">${esc(what)}${id != null ? ' · #' + esc(id) : ''}</span></span><span class="end rv-st ${post ? 'okc' : 'warnc'}">${post ? '行員事後覆核' : '審核中'}</span></div>
    <p class="cfoot">${post ? '為保護您的權益已立即生效，行員會再確認。' : '行員核准後才會生效，結果會通知您。'}</p>`;
  log.appendChild(d); scrollLog();
  if (id != null) reviewCards.set(String(id), d);
}
const RV_WORD = { pending:['warn', '審核中 pending'], accepted:['on', '行員已核准 accepted'], executed:['on', '已核准並生效 done'], rejected:['bad', '行員已退回 rejected'], failed:['bad', '執行失敗 failed'] };
async function pollReviews() {
  if (!reviewCards.size) return;
  try {
    const r = await fetch('/api/review', { cache:'no-store' }); if (!r.ok) return;
    const j = await r.json();
    arr(j && j.requests).forEach(q => {
      const d = reviewCards.get(String(q.id)); if (!d) return;
      const [cls, word] = RV_WORD[q.status] || ['off', String(q.status)];
      const st = d.querySelector('.rv-st'); const next = `rv-st pill status ${cls}`;
      if (st.className !== next) { st.className = next; st.innerHTML = `<i class="dot"></i>${esc(word)}${q.reviewer ? ' · ' + esc(q.reviewer) : ''}`; d.classList.toggle('done', q.status !== 'pending'); }
    });
  } catch (e) {}
}
// The customer role may not read /api/review (403): a card keeps its status until messages say otherwise.

// ---------- approvals created elsewhere (an MCP voice agent, the console) arrive here too ----------
let pendingBusy = false;
async function pollPending() {
  if (pendingBusy) return; pendingBusy = true;
  try {
    const r = await fetch('/api/approvals/pending', { cache:'no-store' });
    if (r.ok) { const j = await r.json(); arr(j && j.approvals || j).forEach(a => { if (a && a.confirm_code) approvalCard(a); }); }
  } catch (e) {} finally { pendingBusy = false; }
}

// ---------- desktop aside: join QR for this tenant ----------
(async () => {
  const w = await whoami();
  if (w && w.turns_left != null) setQuota(w.turns_left);
  const url = joinUrl(w);
  if (url) { renderQR($('joinqr'), url, { label: '加入連結' }); $('joinurl').textContent = url.replace(/^https?:\/\//, '').replace(/(join=.{12}).*/, '$1…'); $('try').hidden = false; }
})();
pollPending(); setInterval(pollPending, 4000);


// ---------- clerk-led mode: messages from a bank officer ----------
let msgAfter = '', clerkOn = false;
const seenMsg = new Set();
function setClerk(on, name) {
  const was = clerkOn; clerkOn = !!on;
  if (clerkOn && !was) {
    const d = document.createElement('div');
    d.className = 'grp gcard clerkcard'; d.setAttribute('role', 'status');
    d.innerHTML = `<div class="row"><span class="txt"><span class="t b">行員已接手</span><span class="s">${esc(name || '行員')} 會直接回覆您；AI 只在旁提供建議。</span></span><span class="end okc">真人</span></div>`;
    log.appendChild(d); scrollLog();
  } else if (!clerkOn && was) add('sysnote', 'AI 行員已回到對話 · The AI assistant is back');
}
function clerkMsg(m) {
  const d = document.createElement('div');
  d.className = 'msg clerk';
  const nm = String(m.clerk || (m.meta && m.meta.clerk) || '');
  d.innerHTML = `<span class="clabel">${esc(/^行員/.test(nm) ? nm : ('行員 ' + (nm || '')))}</span>`;
  d.appendChild(document.createTextNode(String(m.text ?? '')));
  log.appendChild(d); scrollLog();
}
async function pollMessages() {
  try {
    const r = await fetch(`/api/messages?sid=${encodeURIComponent(sid)}${msgAfter !== '' ? '&after=' + encodeURIComponent(msgAfter) : ''}`, { cache:'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const msgs = Array.isArray(j) ? j : arr(j && j.messages);
    if (j && !Array.isArray(j) && j.mode) setClerk(j.mode === 'clerk', j.clerk);
    msgs.forEach(m => {
      const key = String(m.id ?? (m.ts + m.text));
      if (m.id != null) msgAfter = m.id;
      if (seenMsg.has(key)) return; seenMsg.add(key);
      if (m.role === 'clerk') { const nm = m.clerk || (m.meta && m.meta.clerk) || (j && j.clerk); setClerk(true, nm); clerkMsg({ ...m, clerk: nm }); }
      else if (m.role === 'system' && /交還|released|返回 AI/.test(String(m.text))) { setClerk(false); add('sysnote', m.text); }
    });
  } catch (e) {}
}
pollMessages(); setInterval(pollMessages, 3000);
