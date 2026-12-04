/* / : the customer app (mobile-first). Needs common.js. */
const sid = Math.random().toString(36).slice(2);
// Simple mode (/?simple): chat only, short answers, no first-use notice. For recording the competition video.
const SIMPLE = new URLSearchParams(location.search).has('simple');
if (SIMPLE) document.body.classList.add('simple', 'tab-chat');
if (SIMPLE) addEventListener('DOMContentLoaded', () => {
  const zh = () => typeof LANG === 'undefined' || LANG !== 'en';
  const set = () => { const t = document.querySelector('.chatpane .title'); if (t) t.textContent = 'PULSE';
    const g = document.querySelector('[data-i18n="greet"]'); if (g) g.textContent = zh() ? '您好，我是 PULSE。今天想處理什麼？' : "Hi, I'm PULSE. What can I help with?"; };
  set(); addEventListener('langchange', () => setTimeout(set, 0));
});
const log = $('log');
const state = { verified: false };

// ---------- suggested prompts: three, only before the first message ----------
// In English mode the prompts keep the Chinese payee name, so the bank's matching still works.
// sug.sme (the SME acquisition journey, the default demo) comes first; its sent text carries the demo login.
// The pills sit right above the composer on every turn; the workspace swaps them for the active persona's next steps.
let suggestKeys = ['sug.sme', 'sug.c008', 'sug.1'];
function renderSuggest() { const box = $('suggest'); if (!box) return; box.innerHTML = '';
  suggestKeys.slice(0, 3).forEach(k => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = T(k);
    b.onclick = () => send(I18N.zh[k + '.send'] ? T(k + '.send') : T(k), 'text'); box.appendChild(b); }); }
window.setSuggest = keys => { suggestKeys = keys; renderSuggest(); };
renderSuggest();
function hideSuggest() {}

// ---------- first-use AI notice (once per browser) ----------
const AI_NOTICE_KEY = 'pulse_ai_notice';
function aiNotice() {
  if (SIMPLE) return;
  try { if (localStorage.getItem(AI_NOTICE_KEY)) return; } catch (e) {}
  const d = document.createElement('div');
  d.className = 'grp gcard ainotice'; d.setAttribute('role', 'note'); d.setAttribute('aria-labelledby', 'ainotice-t');
  const li = ['ai.1', 'ai.2', 'ai.3', 'ai.4'].map((k, i) => `<li><b>${i + 1}</b><span>${esc(T(k))}</span></li>`).join('');
  d.innerHTML = `<div class="row"><span class="txt"><span class="t b" id="ainotice-t">${esc(T('ai.t'))}</span></span></div>
    <ol class="ai-pts">${li}</ol><p class="ai-otp">${esc(T('ai.otp'))}</p>
    <div class="row btns"><button type="button" class="primary yes">${esc(T('ai.ok'))}</button></div>`;
  d.querySelector('.yes').onclick = () => { d.remove(); try { localStorage.setItem(AI_NOTICE_KEY, '1'); } catch (e) {} };
  log.prepend(d);
}
aiNotice();

// ---------- 設定 sheet (DataTecx pattern: a <dialog> with grouped rows) ----------
const sheet = $('settings');
$('setlink').onclick = e => { e.preventDefault(); if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); };
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); }); // tap outside closes
if ($('themesel')) $('themesel').onchange = () => {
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
function scrollLog() { requestAnimationFrame(() => {
  // Desktop shell: the log itself is the scroller. Always follow to the newest line (and again once cards have laid out).
  if (['auto', 'scroll'].includes(getComputedStyle(log).overflowY)) { log.scrollTop = log.scrollHeight; setTimeout(() => { log.scrollTop = log.scrollHeight; }, 120); return; }
  const p = document.querySelector('.chatpane'); if (p && p.scrollHeight > p.clientHeight + 4) p.scrollTop = p.scrollHeight; else window.scrollTo({ top: document.documentElement.scrollHeight }); }); }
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
  d.setAttribute('aria-label', T('ap.title'));
  const code = String(p.confirm_code ?? '');
  const amt = Number(p.amount);
  const amtHtml = isFinite(amt) ? `<small>NT$</small>${Math.round(amt).toLocaleString('en-US')}` : esc(p.amount ?? '—');
  const kind = window.SME ? SME.cardKind(p) : 'pay'; // e-sign (開戶/貸款申請) or FX 放行 cards reuse the same gateway card
  d.innerHTML = `
    <div class="row hd"><span class="txt"><span class="t b">${esc(kind === 'esign' ? T('ap.esign') : kind === 'fx' ? T('ap.fx') : T('ap.title'))}</span><span class="s">${esc(T('ap.roles', LANG === 'en' ? { m: 'AI', c: T('ap.you') } : { m: p.role_maker || 'AI', c: p.role_checker || T('ap.you') }))}</span></span><span class="end cd" aria-label="${esc(T('ap.timeleft'))}"><span class="cdt">--:--</span></span></div>
    ${kind === 'esign' ? `<div class="row"><span class="txt"><span class="s">${esc(T('ap.item'))}</span><span class="t">${esc(LANG === 'en' ? actName(p.action || p.kind || '') : String(p.summary || '').split('｜經辦')[0])}</span></span></div>` : `<div class="row"><span class="txt"><span class="s">${esc(T('ap.payee'))}</span><span class="t">${esc(p.payee ?? '—')}</span></span></div>
    <div class="row"><span class="txt"><span class="s">${esc(T(kind === 'fx' ? 'ap.amount.approx' : 'ap.amount'))}</span><span class="amt">${amtHtml}</span></span></div>${kind === 'fx' && LANG !== 'en' ? `<div class="row"><span class="txt"><span class="s">${esc(String(p.summary || '').split('｜經辦')[0])}</span></span></div>` : ''}`}
    <div class="row"><span class="txt"><span class="s">${esc(T('ap.code'))}</span><span class="code" aria-label="${esc(T('ap.code'))} ${esc(code.split('').join(' '))}">${esc(code)}</span></span></div>
    <div class="row btns"><button class="btn no" type="button">${esc(T('ap.reject'))}</button><button class="primary yes" type="button">${esc(kind === 'esign' ? T('ap.sign') : T('ap.approve'))}</button></div>
    <div class="row result" role="status" hidden></div>
    <p class="cfoot">${esc(T(kind === 'pay' ? 'ap.foot' : kind === 'fx' ? 'ap.foot.fx' : 'ap.foot.esign'))}</p>`;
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
    cd.textContent = good ? T('ap.done') : T('ap.closed');
  };
  const call = async (approve) => {
    yes.disabled = no.disabled = true;
    try {
      const url = approve ? `/api/approve/${encodeURIComponent(p.approval_id)}` : `/api/reject/${encodeURIComponent(p.approval_id)}`;
      const r = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(approve ? { code } : {}) });
      let j = {}; try { j = await r.json(); } catch (e) {}
      const s = j.status || (r.ok ? 'unknown' : 'error ' + r.status);
      if (s === 'approved') {
        if (kind !== 'pay') {
          // after signing, the card becomes one plain receipt line; the stepper moves on to "with the bank"
          const hhmm = new Date().toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'zh-TW', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Taipei' });
          st.done = true;
          d.className = 'grp appr done-good receipt';
          d.innerHTML = `<p class="st-receipt">✓ ${esc(T(kind === 'fx' ? 'ap.rc.fx' : p.action === 'apply_sme_loan' ? 'ap.rc.loan' : 'ap.rc.acct', { t: hhmm }))}</p>`;
          if (window.Workspace && Workspace.refresh) Workspace.refresh();
          pollPending();
          return;
        }
        finish(true, T('ap.ok'));
      } else {
        const msg = { rejected:T('ap.rejected'), expired:T('ap.expired'), bad_code:T('ap.badcode') }[s]
          || (s + (j.detail ? ' · ' + (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)) : ''));
        finish(false, msg);
        if (approve) offerSkip();
      }
    } catch (e) { finish(false, String(e)); if (approve) offerSkip(); }
    pollPending();
  };
  // Owner rule: a failed step never blocks the demo. "Skip this step" advances it with the demo data (logged 示範略過).
  const offerSkip = () => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'linkbtn skipbtn'; b.textContent = T('skip');
    b.onclick = async () => {
      b.disabled = true;
      try { await fetch('/api/skip', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ sid, step: 'approval', approval_id: p.approval_id }) }); } catch (e) {}
      res.className = 'row result good'; res.innerHTML = `<span class="txt"><span class="t">${esc(T('st.skip'))}</span></span>`;
      if (window.Workspace && Workspace.refresh) Workspace.refresh();
      pollPending();
    };
    res.appendChild(b);
  };
  yes.onclick = () => call(true);
  no.onclick = () => call(false);
  cards.push({ cd, cdw, exp, st, expire: () => finish(false, T('ap.expired')) });
  const target = (window.Workspace && Workspace.approvalTarget(p)) || log;
  target.appendChild(d);
  // the hero: bring the card's top into view, not the bottom of the log
  bringIntoView(d); // the whole card, buttons included, when it fits
}
setInterval(() => {
  const now = Date.now();
  cards.forEach(c => {
    if (c.st.done || !isFinite(c.exp)) return;
    const s = Math.max(0, Math.round((c.exp - now) / 1000));
    c.cd.textContent = T('ap.left', { t: String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') });
    c.cdw.classList.toggle('low', s <= 60);
    if (s === 0) c.expire();
  });
}, 500);

// ---------- quota ----------
function setQuota(n) {
  const v = Number(n);
  if (!isFinite(v)) return;
  const q = $('quota');
  q.textContent = T('quota.n', { n: v });
  q.classList.toggle('low', v <= 5);
}
function limitCard() {
  const d = document.createElement('div');
  d.className = 'grp gcard'; d.setAttribute('role', 'status');
  d.innerHTML = `<div class="row"><span class="txt"><span class="t b">${esc(T('limit.t'))}</span><span class="s">${esc(T('limit.s'))}</span></span></div><a class="act" href="mailto:official@tecxmate.com?subject=Banking%20Agent%20demo">official@tecxmate.com</a>`;
  log.appendChild(d); scrollLog();
}

// ---------- verified state ----------
function setVerified(v) {
  state.verified = !!v;
  $('vbadge').textContent = T(v ? 'v.yes' : 'v.no'); $('vbadge').classList.toggle('on', !!v);
  $('vstate2').textContent = T(v ? 'v.yes' : 'v.no');
}

// ---------- chat ----------
// One turn at a time: a new message (typed, a pill, the 模擬 autoplay) waits for the reply in flight, never overlaps it.
let turnQueue = Promise.resolve();
function send(text, channel, audioId) {
  const run = turnQueue.then(() => sendNow(text, channel, audioId));
  turnQueue = run.catch(() => {});
  return run;
}
async function sendNow(text, channel, audioId) {
  if (!String(text || '').trim()) return;
  stopSpeaking(); hideSuggest();
  const me = add('msg me', '');
  if (channel === 'voice') { const s = document.createElement('span'); s.className = 'ch'; s.title = T('mic'); s.innerHTML = icon('mic'); me.appendChild(s); }
  me.appendChild(document.createTextNode(text));
  if (audioId) { const r = document.createElement('span'); r.className = 'rec-mark'; r.innerHTML = '<i class="rdot"></i>' + esc(LANG === 'en' ? 'recorded' : '已錄音'); me.appendChild(r); }
  const wait = document.createElement('div');
  wait.className = 'typing'; wait.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>' + esc(T('thinking'));
  log.appendChild(wait); scrollLog();
  try {
    const r = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(audioId ? { sid, text, channel: channel || 'voice', audio_id: audioId, lang: LANG, simple: SIMPLE } : { sid, text, channel: channel || 'text', lang: LANG, simple: SIMPLE }) });
    let j = {}; try { j = await r.json(); } catch (e) { j = { reply: 'HTTP ' + r.status }; }
    wait.remove();
    if (r.status === 429) { setQuota(j && j.quota && isFinite(Number(j.quota.left)) ? j.quota.left : 0); limitCard(); return; }
    arr(j.calls).forEach(toolLine);
    add('msg bot', String(j.reply || '(no reply)').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, ''));
    if (j.fallback === 'workspace' && window.Workspace) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ws-link'; b.textContent = T('ws.continue'); b.onclick = () => Workspace.show(null); log.appendChild(b); }
    if (j.demo_sms && window.otpBanner) { const m = String(j.demo_sms).match(/(\d{6})/); if (m) otpBanner(m[1]); }
    // Dashboard and plan cards go to the workspace (left); the rest show inline under the reply.
    const all = arr(j.cards);
    const rest = window.Workspace ? Workspace.takeCards(all) : all;
    // A card with a home in the workspace is never drawn in the chat: one small line points to it instead.
    if (window.Workspace) {
      const seen = new Set();
      all.filter(c => c && !rest.includes(c)).forEach(c => {
        const label = Workspace.stepLabel(c.template); if (seen.has(label)) return; seen.add(label);
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ws-link'; b.textContent = T('ws.updated', { s: label });
        b.onclick = () => Workspace.show(Workspace.stepOf(c)); log.appendChild(b);
      });
    }
    if (window.Cards) rest.forEach(cd => { const el = Cards.el(cd); log.appendChild(el); });
    if (window.Workspace) Workspace.afterChat(j);
    if (j.mode === 'clerk' || /行員已接手/.test(String(j.reply || ''))) setClerk(true, j.clerk);
    arr(j.calls).forEach(c => { const o = c && c.output; if (o && typeof o === 'object' && (o.status === 'PENDING_STAFF_REVIEW' || (o.change_request_id != null && o.staff_review))) reviewCard(o, c); });
    if (j.pending_approval && typeof j.pending_approval === 'object') approvalCard(j.pending_approval);
    if (window.SME) SME.afterChat(j, sid);
    if (j.verified) { setVerified(true); if (window.hideOtpBanner) hideOtpBanner(); }
    speak(j.speak || j.reply || '');
    if (j.quota && j.quota.left != null) setQuota(j.quota.left);
    scrollLog();
    return j;
  } catch (e) {
    wait.remove(); add('msg bot', T('conn.err') + e);
    // The chat failed: the workspace on the left still works; nothing waits on the reply.
  }
  finally { scrollLog(); pollPending(); if (window.SME) setTimeout(SME.refreshPhone, 600); }
}
$('f').onsubmit = e => { e.preventDefault(); const t = $('t'); const v = t.value; t.value = ''; send(v, 'text'); };
$('reset').onclick = async () => { if (!confirm(T('reset.confirm'))) return; stopSpeaking(); try { await fetch('/api/reset', { method:'POST' }); } catch (e) {} location.reload(); };

// ---------- sound: agent replies read aloud by the bank's own voice (POST /api/tts → mp3), off by default ----------
// No speechSynthesis: the browser voices sound poor. A new reply or a tap on the mic stops playback.
const player = new Audio(); player.preload = 'none';
let soundOn = false, ttsCtl = null, unlocked = false, ttsNoted = false;
try { soundOn = localStorage.getItem('sound') === '1'; } catch (e) {}
function paintSound() { const b = $('sound'); if (!b) return; b.setAttribute('aria-pressed', String(soundOn)); b.classList.toggle('on', soundOn); }
function setSound(on) { soundOn = !!on; try { localStorage.setItem('sound', on ? '1' : '0'); } catch (e) {} paintSound(); if (!on) stopSpeaking(); }
function unlockAudio() { // iOS only lets a page play audio after a tap: play a silent clip once inside the gesture
  if (unlocked) return; unlocked = true;
  try { player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; const p = player.play(); if (p) p.catch(() => {}); } catch (e) {}
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, { once:true, capture:true, passive:true }));
function stopSpeaking() { try { ttsCtl && ttsCtl.abort(); } catch (e) {} ttsCtl = null; try { player.pause(); } catch (e) {} }
function voiceUnavailable() { setSound(false); if (!ttsNoted) { ttsNoted = true; add('sysnote', T('sound.na')); } }
async function speak(text) {
  stopSpeaking();
  text = String(text || '').replace(/[*_#`>|]/g, '').trim();
  if (!soundOn || !text) return;
  const ctl = new AbortController(); ttsCtl = ctl;
  try {
    const r = await fetch('/api/tts', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ text: text.slice(0, 600), lang: LANG }), signal: ctl.signal });
    if (!r.ok) { voiceUnavailable(); return; }
    const blob = await r.blob(); if (ctl.signal.aborted) return;
    if (player.dataset.url) URL.revokeObjectURL(player.dataset.url);
    const url = URL.createObjectURL(blob); player.dataset.url = url; player.src = url;
    await player.play();
  } catch (e) { if (e && e.name === 'AbortError') return; if (!ctl.signal.aborted) voiceUnavailable(); }
}
if ($('sound')) $('sound').onclick = () => { unlockAudio(); setSound(!soundOn); };
paintSound();

// ---------- speech recognition ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = $('mic'), input = $('t');
const PH = () => T('ph');
let rec = null, listening = false;
if (!SR) { mic.disabled = true; mic.title = 'Speech recognition not supported in this browser'; $('nomic').style.display = 'block'; }
function stopListening() { listening = false; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); input.classList.remove('listening'); input.placeholder = PH(); }
// ---------- recording notice (asked once, before the first mic use) ----------
const CONSENT_KEY = 'fdb_rec_consent';
let recConsent = null;
try { recConsent = localStorage.getItem(CONSENT_KEY); } catch (e) {}
function setConsent(v) { recConsent = v; try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} applyConsent(); }
function applyConsent() {
  const typing = recConsent === 'no';
  mic.disabled = !SR || typing;
  mic.title = typing ? T('typingonly') : T('mic');
  const n = $('typingonly'); if (n) n.hidden = !typing;
}
function recordingNotice() {
  return new Promise(resolve => {
    const old = document.querySelector('.recnotice'); if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'grp gcard recnotice'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'false'); d.setAttribute('aria-labelledby', 'recnotice-t');
    d.innerHTML = `<div class="row"><span class="txt"><span class="t b" id="recnotice-t">${esc(T('rec.t'))}</span><span class="s">${esc(T('rec.s'))}</span></span></div>
      <div class="row btns"><button type="button" class="btn no">${esc(T('rec.no'))}</button><button type="button" class="primary yes">${esc(T('rec.yes'))}</button></div>`;
    d.querySelector('.yes').onclick = () => { d.remove(); setConsent('yes'); resolve(true); };
    d.querySelector('.no').onclick = () => { d.remove(); setConsent('no'); add('sysnote', T('rec.declined')); resolve(false); };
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
    rec.lang = LANG === 'en' ? 'en-US' : 'zh-TW';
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
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') add('sysnote', T('mic.denied'));
      else if (ev.error === 'network') add('sysnote', T('mic.net'));
      else if (ev.error !== 'no-speech' && ev.error !== 'aborted') add('sysnote', T('mic.err') + ev.error);
    };
    rec.onend = () => { stopListening(); if (!sent) stopRecording(); };
    rec.start();                          // start recognition inside the tap (iOS needs the gesture)
    listening = true; mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); input.classList.add('listening'); input.value = ''; input.placeholder = T('ph.listen');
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
  const what = actName((c && c.tool) || o.action || '');
  d.innerHTML = `<div class="row"><span class="txt"><span class="t b">${esc(T(post ? 'rv.post' : 'rv.sent'))}</span><span class="s">${esc(what)}${id != null ? ' · #' + esc(id) : ''}</span></span><span class="end rv-st ${post ? 'okc' : 'warnc'}">${esc(T(post ? 'rv.postst' : 'rv.pending'))}</span></div>
    <p class="cfoot">${esc(T(post ? 'rv.postnote' : 'rv.note'))}</p>`;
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

// ---------- approvals created elsewhere (the console) arrive here too ----------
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
  if (url) { renderQR($('joinqr'), url, { label: T('try.t') }); $('joinurl').textContent = url.replace(/^https?:\/\//, '').replace(/(join=.{12}).*/, '$1…'); $('try').hidden = false; }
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
    d.innerHTML = `<div class="row"><span class="txt"><span class="t b">${esc(T('clerk.t'))}</span><span class="s">${esc(T('clerk.s', { n: name || T('clerk.who') }))}</span></span><span class="end okc">${esc(T('clerk.human'))}</span></div>`;
    log.appendChild(d); scrollLog();
  } else if (!clerkOn && was) add('sysnote', T('clerk.back'));
}
function clerkMsg(m) {
  const d = document.createElement('div');
  d.className = 'msg clerk';
  const nm = String(m.clerk || (m.meta && m.meta.clerk) || '');
  d.innerHTML = `<span class="clabel">${esc(nm || T('clerk.who'))}</span>`;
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

setVerified(false);
// ---------- language switch: re-label what is already on screen ----------
window.addEventListener('langchange', () => {
  renderSuggest(); setVerified(state.verified);
  const q = $('quota'); if (q && /\d/.test(q.textContent)) setQuota(q.textContent.match(/\d+/)[0]);
  if (!listening) input.placeholder = PH();
});


// ---------- 模擬: one key types and sends the whole story, waiting for each reply (press again to stop) ----------
(() => {
  const btn = document.getElementById('simpill'); if (!btn) return;
  const SCRIPTS = {
    retail: { zh: ['我昨天在小林食堂刷了 2,500 元，好像被扣兩次。', '那東橫INN 3,200 那筆也是重複扣款嗎？', '好，小林食堂第二筆幫我申請爭議。'],
              en: ['I paid NT$2,500 at 小林食堂 yesterday and I think I was charged twice.', 'Is the 東橫INN NT$3,200 one a duplicate too?', 'OK, please dispute the second 小林食堂 charge.'] },
    sme:    { zh: ['下個月要付日本供應商 ¥3,000,000 貨款，但現金好像不夠。', '好，先幫我線上開法人帳戶。', '負責人和實質受益人都正確，請送出。',
                   '幫我準備日本貨款的外匯匯款。', '再幫我預審信保週轉金。', '好，送出週轉金申請。', '最後幫我轉介客戶經理。'],
              en: ['We must pay a Japanese supplier ¥3,000,000 next month, but cash looks tight.', 'OK, open the corporate account online first.',
                   'The representative and beneficial owners are correct; please submit.', 'Prepare the FX payment for the Japanese supplier.',
                   'Also pre-check a guaranteed working-capital loan.', 'OK, submit the loan application.', 'Finally, hand me over to a relationship manager.'] },
  };
  const AS = new URLSearchParams(location.search).get('as');
  const story = () => SCRIPTS[AS === 'lin' ? 'retail' : 'sme'][LANG === 'en' ? 'en' : 'zh'];
  const pause = ms => new Promise(r => setTimeout(r, ms));
  let running = false;
  const label = () => { btn.textContent = running ? (LANG === 'en' ? 'Stop' : '停止') : T('sim.pill'); btn.setAttribute('aria-pressed', String(running)); };
  async function typeAndSend(text) {
    ta.value = '';
    for (const ch of text) { if (!running) return null; ta.value += ch; grow(); await pause(55); }
    await pause(300); ta.value = ''; grow();
    return send(text, 'text');
  }
  // Click what a person would click: consent in the workspace, then any 簽署 / 放行 card the turn produced.
  const clickable = () => [...document.querySelectorAll('.gcard.appr .row.btns .primary.yes:not([disabled])')].filter(b => !b.dataset.simDone);
  async function pressCards() {
    for (const b of clickable()) { if (!running) return; b.dataset.simDone = '1'; if (b.offsetParent) b.scrollIntoView({ block: 'center' }); await pause(1200); b.click(); await pause(1500); }
  }
  async function consentFirst() {
    const box = document.getElementById('ws-agree'), go = document.getElementById('ws-consent-btn');
    if (box && go && !box.checked) { box.click(); await pause(600); go.click(); await pause(4000); }
  }
  async function play() {
    const note = document.querySelector('.ainotice .yes'); if (note) note.click();
    await consentFirst();
    for (const line of story()) {
      if (!running) break;
      let j = await typeAndSend(line);
      // a model hiccup: wait, then send the same line once more, then carry on with the story either way
      if (running && j && j.fallback) { await pause(1500); j = await send(line, 'text'); }
      // Not signed in yet: read the simulated SMS code and send it, then carry on.
      const code = j && j.demo_sms && String(j.demo_sms).match(/(\d{6})/);
      if (running && code && !j.verified) j = await typeAndSend((LANG === 'en' ? 'Code ' : '驗證碼 ') + code[1]);
      // The AI asks for data consent before the check-up: say yes, as the customer would.
      for (let k = 0; k < 2 && running && j && /同意嗎|同意.*[？?]|do you (agree|consent)|may I|shall I/i.test(String(j.reply || '')); k++) {
        await pause(2500); j = await typeAndSend(LANG === 'en' ? 'Yes, I agree.' : '同意。');
      }
      // Reading time for the viewer, from the reply length (about 3 minutes for the whole SME story).
      await pause(Math.min(9000, 2500 + 45 * String((j && j.reply) || '').length));
      await pause(1200); // pending 簽署 / 放行 cards arrive by poll
      await pressCards();
      scrollLog();
      await pause(1000);
    }
    running = false; label();
  }
  btn.onclick = e => { e.stopPropagation(); running = !running; label(); if (running) play(); };
  addEventListener('langchange', label);
})();
