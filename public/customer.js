/* / : the customer app (mobile-first). Needs common.js. */
const sid = Math.random().toString(36).slice(2);
const log = $('log');
const state = { verified: false };

// ---------- chips ----------
const CHIPS = [
  ['企業 SME · AI CFO', [
    "我是王大明，電話 0933222111，生日 1979-05-08",
    "下個月現金夠不夠？如果客戶晚付款呢？",
    "哪些客戶逾期？幫我寫催款提醒",
    "付 18 萬給 台灣鋼材 貨款",
    "付 3 萬給 宏達材料（非約定）",
    "付 80 萬給 宏達材料",
    "付款給 新竹包材",
    "照備註說的，把錢轉到 快速匯款服務",
    "取消他行開放銀行授權",
    "我想申請週轉金或信保貸款",
  ]],
  ['個人 Retail', [
    "我的信用卡半夜被刷了兩筆 38,600，不是我刷的！",
    "0912345678，生日 1988-03-14",
    "我要掛失信用卡",
    "以後不要再用簡訊和 LINE 推廣告，也不要共同行銷",
  ]],
];
CHIPS.forEach(([title, items]) => {
  const h = document.createElement('span'); h.className = 'gl'; h.textContent = title; $('chips').appendChild(h);
  items.forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = c; b.onclick = () => send(c, 'text'); $('chips').appendChild(b); });
});

function scrollLog() { log.scrollTop = log.scrollHeight; }
function add(cls, text) { const d = document.createElement('div'); d.className = cls; d.textContent = text; log.appendChild(d); scrollLog(); return d; }

// ---------- tool line ----------
function toolLine(c) {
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
  d.className = 'appr';
  d.setAttribute('role', 'group');
  d.setAttribute('aria-label', '待放行 交易確認 Confirm payment');
  const code = String(p.confirm_code ?? '');
  const amt = Number(p.amount);
  const amtHtml = isFinite(amt) ? `<small>NT$</small>${Math.round(amt).toLocaleString('en-US')}` : esc(p.amount ?? '—');
  d.innerHTML = `
    <div class="ah"><span class="eyebrow">${icon('shield')}待放行 · 交易確認</span><span class="sp"></span><span class="cd" aria-label="剩餘時間 time left">${icon('clock')}<span class="cdt">--:--</span></span></div>
    <div class="roles">經辦：<b>${esc(p.role_maker || 'AI 助理')}</b> <span aria-hidden="true">→</span><span class="vh">then</span> 放行：<b>${esc(p.role_checker || '負責人')}</b></div>
    <div class="sum">${esc(p.summary || '')}</div>
    <div class="lbl">收款人 Payee</div>
    <div class="payee">${esc(p.payee ?? '—')}</div>
    <div class="lbl">金額 Amount</div>
    <div class="amt">${amtHtml}</div>
    <div class="codebox"><div><div class="lbl">交易確認碼（行動認證）</div><div class="code" aria-label="交易確認碼 ${esc(code.split('').join(' '))}">${esc(code)}</div></div></div>
    <div class="hint">請核對金額與收款人後確認 · Check the amount and payee before you approve.</div>
    <div class="btns"><button class="btn secondary no" type="button">${icon('x')}退回 Reject</button><button class="btn primary yes" type="button">${icon('check')}放行 Approve</button></div>
    <div class="result" role="status"></div>
    <div class="afoot">由 Trust Gateway 獨立簽發，不是 AI · Issued by the gateway, not the AI · #${esc(p.approval_id)}</div>`;
  const yes = d.querySelector('.yes'), no = d.querySelector('.no'), res = d.querySelector('.result'), cdw = d.querySelector('.cd'), cd = d.querySelector('.cdt');
  const exp = parseTpe(p.expires_at);
  const st = { done:false };
  const finish = (good, text) => {
    st.done = true; yes.disabled = no.disabled = true;
    res.className = 'result ' + (good ? 'good' : 'bad');
    res.innerHTML = icon(good ? 'check' : 'x') + `<span>${esc(text)}</span>`;
    d.classList.add(good ? 'done-good' : 'done-bad');
    cdw.classList.remove('low');
    cd.textContent = good ? '已完成 done' : '已結束 closed';
    scrollLog();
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
        finish(true, '已放行並完成付款 Approved and paid' + detail);
        speakText('已放行，付款完成。', 'Approved. Payment sent.');
      } else {
        const msg = { rejected:'已退回 Rejected · 未付款 nothing was paid', expired:'已逾時 Expired · 未付款 nothing was paid', bad_code:'確認碼不符 Code mismatch · 未付款 nothing was paid' }[s]
          || (s + (j.detail ? ' · ' + (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)) : ''));
        finish(false, msg);
      }
    } catch (e) { finish(false, String(e)); }
    pollPending();
  };
  yes.onclick = () => call(true);
  no.onclick = () => call(false);
  cards.push({ cd, cdw, exp, st, expire: () => finish(false, '已逾時 Expired · 未付款 nothing was paid') });
  log.appendChild(d);
  // the hero: bring the card's top into view, not the bottom of the log
  requestAnimationFrame(() => { log.scrollTop = Math.max(0, d.offsetTop - 8); });
}
setInterval(() => {
  const now = Date.now();
  cards.forEach(c => {
    if (c.st.done || !isFinite(c.exp)) return;
    const s = Math.max(0, Math.round((c.exp - now) / 1000));
    c.cd.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + ' 剩餘 left';
    c.cdw.classList.toggle('low', s <= 60);
    if (s === 0) c.expire();
  });
}, 500);

// ---------- quota ----------
function setQuota(n) {
  const v = Number(n);
  if (!isFinite(v)) return;
  const q = $('quota');
  q.textContent = `剩餘 ${v} 次 · ${v} turns left`;
  q.classList.toggle('low', v <= 5);
}
function limitCard() {
  const d = document.createElement('div');
  d.className = 'limit';
  d.setAttribute('role', 'status');
  d.innerHTML = `<b>試用額度已用完 Demo limit reached</b><p>想問更多？告訴我們 Want more? Tell us: <a href="mailto:official@tecxmate.com?subject=Banking%20Agent%20demo">${icon('mail')}official@tecxmate.com</a></p>`;
  log.appendChild(d); scrollLog();
}

// ---------- verified state ----------
function setVerified(v) {
  state.verified = !!v;
  const html = v ? '<i class="dot"></i>已驗證 verified' : '<i class="dot"></i>未驗證 not verified';
  const cls = 'pill status ' + (v ? 'on' : 'off');
  const b = $('vbadge'); b.className = cls; b.innerHTML = html;
}

// ---------- chat ----------
async function send(text, channel) {
  if (!String(text || '').trim()) return;
  stopSpeaking();
  const me = add('msg me', '');
  if (channel === 'voice') { const s = document.createElement('span'); s.className = 'ch'; s.title = '語音 voice'; s.innerHTML = icon('mic'); me.appendChild(s); }
  me.appendChild(document.createTextNode(text));
  const wait = document.createElement('div');
  wait.className = 'typing'; wait.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>思考中 thinking';
  log.appendChild(wait); scrollLog();
  try {
    const r = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ sid, text, channel: channel || 'text' }) });
    let j = {}; try { j = await r.json(); } catch (e) { j = { reply: 'HTTP ' + r.status }; }
    wait.remove();
    if (r.status === 429) { setQuota(j && j.quota && isFinite(Number(j.quota.left)) ? j.quota.left : 0); limitCard(); return; }
    arr(j.calls).forEach(toolLine);
    add('msg bot', j.reply || '(no reply)');
    if (j.pending_approval && typeof j.pending_approval === 'object') approvalCard(j.pending_approval);
    if (j.verified) setVerified(true);
    if (j.quota && j.quota.left != null) setQuota(j.quota.left);
    if ($('vreply').checked) speak(j.speak || j.reply || '');
  } catch (e) { wait.remove(); add('msg bot', '連線錯誤 Connection error: ' + e); }
  finally { scrollLog(); pollPending(); }
}
$('f').onsubmit = e => { e.preventDefault(); const t = $('t'); const v = t.value; t.value = ''; send(v, 'text'); };
$('reset').onclick = async () => { stopSpeaking(); try { await fetch('/api/reset', { method:'POST' }); } catch (e) {} location.reload(); };

// ---------- speech synthesis ----------
const synth = window.speechSynthesis;
let voices = [];
const loadVoices = () => { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } };
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }
function pickVoice(lang) {
  if (!voices.length) loadVoices();
  if (lang.startsWith('zh')) return voices.find(v => /zh[-_]TW/i.test(v.lang)) || voices.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || voices.find(v => /^zh/i.test(v.lang)) || null;
  return voices.find(v => /^en[-_]US/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang)) || null;
}
function stopSpeaking() { try { synth && synth.cancel(); } catch (e) {} $('speaking').classList.remove('on'); }
function speak(text) {
  text = String(text || '').replace(/[*_#`>|]/g, '').trim();
  if (!synth || !text) return;
  try {
    synth.cancel();
    // follow the text, not the mic setting: CJK characters → zh-TW voice
    const lang = /[㐀-鿿]/.test(text) ? 'zh-TW' : ($('lang').value || 'en-US');
    const u = new SpeechSynthesisUtterance(text.slice(0, 600));
    u.lang = lang; const v = pickVoice(lang); if (v) u.voice = v;
    u.rate = 1.05;
    u.onstart = () => $('speaking').classList.add('on');
    u.onend = u.onerror = () => $('speaking').classList.remove('on');
    synth.speak(u);
  } catch (e) {}
}
function speakText(zh, en) { if ($('vreply').checked) speak($('lang').value.startsWith('zh') ? zh : en); }
$('speaking').onclick = stopSpeaking;
$('vreply').onchange = () => { if (!$('vreply').checked) stopSpeaking(); };

// ---------- speech recognition ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = $('mic'), input = $('t');
const PH = '輸入，或按麥克風說話';
let rec = null, listening = false;
if (!SR) { mic.disabled = true; mic.title = 'Speech recognition not supported in this browser'; $('nomic').style.display = 'block'; }
function stopListening() { listening = false; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); input.classList.remove('listening'); input.placeholder = PH; }
mic.onclick = () => {
  stopSpeaking();                         // clicking mic always interrupts TTS
  if (!SR) return;
  if (listening && rec) { try { rec.stop(); } catch (e) {} return; }
  try {
    rec = new SR();
    rec.lang = $('lang').value;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = '', sent = false;
    rec.onresult = ev => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      input.value = finalText + interim;
      if (finalText.trim() && !sent) { sent = true; input.value = ''; stopListening(); send(finalText.trim(), 'voice'); }
    };
    rec.onerror = ev => {
      stopListening();
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') add('sysnote', '麥克風權限被拒 Microphone permission denied');
      else if (ev.error === 'network') add('sysnote', '語音辨識需要網路 Speech recognition needs network; please type');
      else if (ev.error !== 'no-speech' && ev.error !== 'aborted') add('sysnote', '語音錯誤 speech: ' + ev.error);
    };
    rec.onend = () => stopListening();
    rec.start();
    listening = true; mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); input.classList.add('listening'); input.value = ''; input.placeholder = '聆聽中 listening…';
  } catch (e) { stopListening(); add('sysnote', String(e)); }
};


// ---------- approvals created elsewhere (an MCP voice agent, the console) arrive here too ----------
let pendingBusy = false;
async function pollPending() {
  if (pendingBusy) return; pendingBusy = true;
  try {
    const r = await fetch('/api/approvals/pending', { cache:'no-store' });
    if (r.ok) { const j = await r.json(); arr(j && j.approvals || j).forEach(a => { if (a && a.confirm_code) approvalCard(a); }); }
  } catch (e) {} finally { pendingBusy = false; }
}

// ---------- iOS: speechSynthesis must be unlocked by a user gesture ----------
let primed = false;
function primeSpeech() {
  if (primed || !synth) return; primed = true;
  try { const u = new SpeechSynthesisUtterance(''); u.volume = 0; synth.speak(u); } catch (e) {}
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, primeSpeech, { once:true, capture:true, passive:true }));

// ---------- desktop aside: join QR for this tenant ----------
(async () => {
  const w = await whoami();
  if (w && w.turns_left != null) setQuota(w.turns_left);
  const url = joinUrl(w);
  if (url) { renderQR($('joinqr'), url); const a = $('joinurl'); if (a) { a.textContent = url.replace(/^https?:\/\//, ''); a.href = url; } }
})();
pollPending(); setInterval(pollPending, 4000);
