'use strict';
const sid = Math.random().toString(36).slice(2);
const $ = id => document.getElementById(id);
const log = $('log');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr = x => Array.isArray(x) ? x : [];
const ntd = n => { const v = Number(n); return isFinite(v) ? 'NT$ ' + Math.round(v).toLocaleString('en-US') : esc(n); };
const tm = s => { s = String(s ?? ''); return s.length > 11 && (s[10] === 'T' || s[10] === ' ') ? s.slice(11, 19) : s; };
const list = v => { if (Array.isArray(v)) return v.join(', '); if (typeof v === 'string') { try { const p = JSON.parse(v); if (Array.isArray(p)) return p.join(', '); } catch (e) {} } return String(v ?? ''); };
const icon = (name, cls) => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const state = { verified: false };

// ---------- theme ----------
function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
$('theme').onclick = () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) {}
};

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

// ---------- gateway badge ----------
const DEC_LABEL = { allow:'允許 allow', step_up:'加強驗證 step-up', review:'人工覆核 review', block:'阻擋 block' };
function decBadge(g, opts) {
  if (!g || !g.decision) return '';
  const d = String(g.decision);
  const cls = DEC_LABEL[d] ? d : 'unk';
  const reasons = list(g.reasons);
  const title = `risk: ${g.risk ?? '?'}${reasons ? ' · ' + reasons : ''}${g.policy_version ? ' · ' + g.policy_version : ''}`;
  const risk = opts && opts.risk && g.risk ? ` <span class="rk">· ${esc(g.risk)}</span>` : '';
  return `<span class="dec ${cls}" title="${esc(title)}">${icon('shield')}${esc(DEC_LABEL[d] || d)}${risk}</span>`;
}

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
function approvalCard(p) {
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
  const exp = Date.parse(p.expires_at);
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
    refresh();
  };
  yes.onclick = () => call(true);
  no.onclick = () => call(false);
  cards.push({ cd, cdw, exp, st, expire: () => finish(false, '已逾時 Expired · 未付款 nothing was paid') });
  log.appendChild(d);
  scrollLog();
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
  $('kpi-ver').innerHTML = `<span class="${cls}">${html}</span>`;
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
  finally { scrollLog(); refresh(); }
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
const PH = '輸入，或按麥克風說話 Type, or tap the mic to talk';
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

// ---------- whoami / MCP ----------
async function whoami() {
  try {
    const r = await fetch('/api/whoami'); if (!r.ok) return;
    const j = await r.json();
    if (j && j.mcp_url) { $('mcpurl').textContent = j.mcp_url; $('mcpurl').title = j.mcp_url; }
    if (j && j.turns_left != null) setQuota(j.turns_left);
  } catch (e) {}
}
$('copy').onclick = async () => {
  const url = $('mcpurl').textContent;
  if (!url || url === '—') return;
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) {}
  }
  const b = $('copy'), lbl = b.querySelector('span');
  b.classList.toggle('done', ok);
  b.querySelector('use').setAttribute('href', ok ? '#i-check' : '#i-copy');
  lbl.textContent = ok ? '已複製 Copied' : '請手動複製 Copy manually';
  setTimeout(() => { b.classList.remove('done'); b.querySelector('use').setAttribute('href', '#i-copy'); lbl.textContent = '複製 Copy'; }, 1800);
};

// ---------- console ----------
function setTable(id, head, rows, cols) {
  const el = $(id); if (!el) return;
  const th = head ? '<thead><tr>' + head.map(h => Array.isArray(h) ? `<th class="${h[1]}">${h[0]}</th>` : `<th>${h}</th>`).join('') + '</tr></thead>' : '';
  el.innerHTML = th + '<tbody>' + (rows.join('') || `<tr><td colspan="${cols}" class="empty">尚無資料 Nothing yet</td></tr>`) + '</tbody>';
}
function safe(fn) { try { fn(); } catch (e) { console.warn(e); } }
const TZ_DAY = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Taipei' }).format(new Date()); } catch (e) { return ''; } })();
function isToday(ts) {
  const s = String(ts ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
  const d = new Date(); const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = s.slice(0, 10);
  return day === local || day === TZ_DAY;
}
function kpis(j) {
  const gw = arr(j.gateway_log).filter(g => isToday(g.ts));
  const n = { allow:0, step_up:0, review:0, block:0 };
  gw.forEach(g => { if (g.decision in n) n[g.decision]++; });
  $('kpi-gw').textContent = gw.length;
  $('kpi-gwmix').innerHTML = Object.keys(n).map(k => `<span class="dec ${k}">${esc(DEC_LABEL[k].split(' ')[0])} ${n[k]}</span>`).join('');
  $('kpi-appr').textContent = arr(j.approvals).filter(a => String(a.status) === 'pending').length;
  const cs = arr(j.consents);
  const active = cs.filter(c => !(c.revoked && c.revoked !== '0') && c.active !== false).length;
  if (!cs.length) { $('kpi-cons').innerHTML = '<span class="pill status off"><i class="dot"></i>無授權 none</span>'; }
  else if (active) { $('kpi-cons').innerHTML = `<span class="pill status on"><i class="dot"></i>有效 active · ${active}</span>`; }
  else { $('kpi-cons').innerHTML = '<span class="pill status bad"><i class="dot"></i>已撤銷 revoked</span>'; }
  $('kpi-cons-s').textContent = cs.length ? cs.map(c => c.source).filter(Boolean).join(', ') + ' · ' + (cs[0].purpose || '') : '多銀行開放資料 multi-bank open data';
}
async function refresh() {
  let j;
  try { const r = await fetch('/api/console'); j = await r.json(); } catch (e) { return; }
  if (!j || typeof j !== 'object') return;
  safe(() => kpis(j));
  safe(() => setTable('gwlog', ['time', 'customer', 'action', 'decision', 'reasons', 'policy'],
    arr(j.gateway_log).map(g => `<tr><td class="t">${esc(tm(g.ts))}</td><td>${esc(g.customer_id || '—')}</td><td><code style="color:var(--ink);font-size:12px">${esc(g.action)}</code></td><td>${decBadge(g, { risk:true })}</td><td class="reasons">${esc(list(g.reasons))}</td><td style="white-space:nowrap"><code>${esc(g.policy_version)}</code></td></tr>`), 6));
  safe(() => setTable('appr', ['#', 'customer', 'payee', ['amount', 'num'], 'status', 'expires'],
    arr(j.approvals).map(a => { const s = String(a.status ?? ''); const cls = s === 'approved' ? 'st-ok' : s === 'pending' ? 'st-pend' : 'st-bad';
      const word = { approved:'已放行 approved', pending:'待放行 pending', rejected:'已退回 rejected', expired:'已逾時 expired' }[s] || s;
      return `<tr><td class="t">${esc(a.id ?? a.approval_id)}</td><td>${esc(a.customer_id)}</td><td>${esc(a.payee)}<div class="mut" style="font-size:12px">${esc(a.summary)}</div></td><td class="num">${a.amount != null ? ntd(a.amount) : '—'}</td><td class="${cls}">${esc(word)}</td><td class="t">${esc(tm(a.expires_at))}</td></tr>`; }), 6));
  safe(() => setTable('consents', ['customer', 'source', 'scopes', 'expires', 'status'],
    arr(j.consents).map(c => { const rv = c.revoked && c.revoked !== '0'; return `<tr><td>${esc(c.customer_id)}</td><td>${esc(c.source)}<div class="mut" style="font-size:12px">${esc(c.purpose)}</div></td><td>${esc(list(c.scopes))}</td><td class="t">${esc(String(c.expires ?? '').slice(0, 10))}</td><td class="${rv || c.active === false ? 'st-bad' : 'st-ok'}">${rv ? '已撤銷 revoked' + (typeof c.revoked === 'string' ? ' ' + esc(tm(c.revoked)) : '') : c.active === false ? '已過期 expired' : '有效 active'}</td></tr>`; }), 5));
  safe(() => {
    const ps = arr(j.payees), card = $('payees-card');
    if (!ps.length) { card.hidden = true; return; }
    card.hidden = false;
    const pick = (o, ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
    setTable('payees', ['戶名 name', '帳號 account', '生效日 effective', '狀態 status'], ps.map(p => {
      const st = String(pick(p, ['status', 'state']) ?? '');
      const warn = /警示|alert|flag|block/i.test(st) || p.alert === true || p.flagged === true;
      const ok = !warn && /生效|active|effective/i.test(st) && !/未生效|pending|inactive/i.test(st);
      const word = warn ? (/警示/.test(st) ? st : '警示帳戶 ' + st) : st || '—';
      const acct = pick(p, ['account_masked', 'masked_account', 'account', 'acct', 'account_no']);
      const bank = pick(p, ['bank', 'bank_code']);
      return `<tr><td>${esc(pick(p, ['name', 'payee', 'label']) ?? '—')}${bank ? `<div class="mut" style="font-size:12px">${esc(bank)}</div>` : ''}</td><td class="t">${esc(acct ?? '—')}</td><td class="t">${esc(String(pick(p, ['effective_date', 'effective_at', 'effective', 'active_from', 'activated_at']) ?? '—').slice(0, 16))}</td><td class="${warn ? 'st-bad' : ok ? 'st-ok' : 'st-pend'}">${esc(word)}</td></tr>`; }), 4);
  });
  safe(() => setTable('sms', ['time', 'phone', 'message'], arr(j.sms).map(m => `<tr><td class="t">${esc(tm(m.ts))}</td><td class="t">${esc(m.phone)}</td><td class="smsbody">${esc(m.body)}</td></tr>`), 3));
  safe(() => setTable('audit', ['time', 'customer', 'tool', 'result'],
    arr(j.audit).map(a => `<tr><td class="t">${esc(tm(a.ts))}</td><td>${esc(a.customer_id || '—')}</td><td>${esc(a.tool)}<br><code>${esc(a.args)}</code></td><td class="${a.outcome === 'ok' ? 'st-ok' : /error|fail|denied|block/i.test(String(a.outcome)) ? 'st-bad' : 'st-pend'}">${esc(a.outcome)}</td></tr>`), 4));
  safe(() => setTable('tickets', ['#', 'customer', 'kind', 'priority', 'summary', 'status'],
    arr(j.tickets).map(t => `<tr><td class="t">${esc(t.id)}</td><td>${esc(t.customer_id)}</td><td>${esc(t.kind)}</td><td>${esc(t.priority)}</td><td>${esc(t.summary)}</td><td>${esc(t.status)}</td></tr>`), 6));
  safe(() => setTable('cards', ['card', 'owner', 'product', 'status'],
    arr(j.cards).map(c => `<tr><td class="t">${esc(c.no)}</td><td>${esc(c.customer_id)}</td><td>${esc(c.product)}</td><td class="${c.status === 'frozen' ? 'st-bad' : 'st-ok'}">${esc(c.status === 'frozen' ? '已凍結 frozen' : c.status === 'active' ? '正常 active' : c.status)}</td></tr>`), 4));
  safe(() => setTable('custs', ['id', 'name', 'segment', 'tags', 'RFM'],
    arr(j.customers).map(c => { const r = c.rfm || {}; return `<tr><td class="t">${esc(c.id)}</td><td>${esc(c.name)}</td><td>${esc(c.segment)}</td><td class="mut">${esc(c.tags)}</td><td class="t">R${esc(r.R)} F${esc(r.F)} M${esc(r.M)}</td></tr>`; }), 5));
}

// ---------- cash-flow chart (hand-drawn SVG, colours from tokens) ----------
function seriesOf(f) {
  if (!f || typeof f !== 'object') return null;
  const pts = [];
  const start = Number(f.start_cash);
  const m = arr(f.monthly);
  if (isFinite(start) && !m.some(p => Number(p.day) === 0)) pts.push({ day: 0, bal: start });
  m.forEach(p => { const d = Number(p.day), b = Number(p.balance); if (isFinite(d) && isFinite(b)) pts.push({ day: d, bal: b }); });
  pts.sort((a, b) => a.day - b.day);
  return pts.length ? pts : null;
}
const fmtM = v => { const a = Math.abs(v); const s = a >= 1e6 ? (a / 1e6).toFixed(a % 1e6 ? 2 : 0).replace(/\.?0+$/, '') + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : String(Math.round(a)); return (v < 0 ? '−' : '') + s; };
let lastDraw = null;
let rsT; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (lastDraw) drawChart(...lastDraw); }, 150); });
function drawChart(base, delay) {
  const S = [{ pts: base, stroke: 'var(--purple)', text: 'var(--purple-dark)', name: '準時 on-time' },
             { pts: delay, stroke: 'var(--danger)', text: 'var(--danger)', name: '延遲 50% delay' }].filter(s => s.pts);
  if (!S.length) { $('cfchart').innerHTML = '<div class="empty">預測暫無資料 Forecast unavailable</div>'; return; }
  const cw = ($('cfchart').clientWidth || 720); const W = Math.max(340, Math.min(900, cw)), H = W < 520 ? 240 : 260, L = 52, R = W < 520 ? 112 : 150, T = 16, B = 34;
  lastDraw = [base, delay];
  const all = S.flatMap(s => s.pts);
  const maxD = Math.max(90, ...all.map(p => p.day));
  let lo = Math.min(0, ...all.map(p => p.bal)), hi = Math.max(0, ...all.map(p => p.bal));
  const step = (() => { const raw = (hi - lo) / 4 || 1; const mag = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw); })();
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
  const x = d => L + (d / maxD) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const X1 = W - R;
  let g = '';
  // grid + y labels
  for (let v = lo; v <= hi + 1e-6; v += step) {
    if (Math.abs(v) < 1e-6) continue;
    g += `<line x1="${L}" x2="${X1}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--border)"/>` +
         `<text x="${L - 10}" y="${y(v) + 4}" font-size="12" text-anchor="end" style="fill:var(--ink-3)">${fmtM(v)}</text>`;
  }
  // shortfall: area below zero under each series, clipped to the negative band
  if (lo < 0) {
    g += `<clipPath id="neg"><rect x="${L}" y="${y(0)}" width="${X1 - L}" height="${y(lo) - y(0)}"/></clipPath>`;
    const worst = S[S.length - 1];
    const area = 'M' + x(worst.pts[0].day) + ' ' + y(0) + ' ' + worst.pts.map(p => 'L' + x(p.day).toFixed(1) + ' ' + y(p.bal).toFixed(1)).join(' ') + ' L' + x(worst.pts[worst.pts.length - 1].day) + ' ' + y(0) + 'Z';
    g += `<path d="${area}" clip-path="url(#neg)" style="fill:var(--shortfall)"/>`;
    g += `<text x="${L + 8}" y="${y(lo) - 8}" font-size="12" style="fill:var(--danger)">資金缺口 cash shortfall</text>`;
  }
  // x axis labels
  [0, 30, 60, 90].filter(d => d <= maxD).forEach(d => {
    if (W < 520) { g += `<text x="${x(d)}" y="${H - B + 22}" font-size="12" text-anchor="middle" style="fill:var(--ink-3)">${d ? 'day ' + d : '今天'}</text>`; return; }
    g += `<text x="${x(d)}" y="${H - B + 22}" font-size="12" text-anchor="${d === 0 ? 'start' : 'middle'}" style="fill:var(--ink-3)">${d === 0 ? '今天 today' : '第 ' + d + ' 天 day ' + d}</text>`;
  });
  // zero line in ink
  g += `<line x1="${L}" x2="${X1}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--ink)" stroke-width="1.25"/>` +
       `<text x="${L - 10}" y="${y(0) + 4}" font-size="12" font-weight="600" text-anchor="end" style="fill:var(--ink)">0</text>`;
  // series with direct end labels
  const lastY = [];
  S.forEach(s => {
    const d = s.pts.map((p, i) => (i ? 'L' : 'M') + x(p.day).toFixed(1) + ' ' + y(p.bal).toFixed(1)).join(' ');
    g += `<path d="${d}" fill="none" style="stroke:${s.stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    s.pts.forEach(p => { g += `<circle cx="${x(p.day)}" cy="${y(p.bal)}" r="3.5" style="fill:var(--card);stroke:${s.stroke}" stroke-width="2"><title>${esc(s.name)} · day ${p.day}: NT$ ${Math.round(p.bal).toLocaleString('en-US')}</title></circle>`; });
    const last = s.pts[s.pts.length - 1];
    let ly = y(last.bal); lastY.forEach(o => { if (Math.abs(o - ly) < 34) ly = o + (ly >= o ? 34 : -34); }); lastY.push(ly);
    const lx = x(last.day) + 12;
    g += `<text x="${lx}" y="${ly - 3}" font-size="12" style="fill:${s.text}">${esc(s.name)}</text>` +
         `<text x="${lx}" y="${ly + 14}" font-size="15" font-weight="600" style="fill:${s.text};font-variant-numeric:tabular-nums">NT$ ${esc(fmtM(last.bal))}</text>`;
  });
  $('cfchart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="90 天現金流預測 90-day cash-flow forecast: ${S.map(s => s.name + ' NT$ ' + fmtM(s.pts[s.pts.length - 1].bal)).join(', ')}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${g}</svg>`;
}
async function getForecast(sc) {
  try { const r = await fetch('/api/forecast?scenario=' + sc); if (!r.ok) return null; return await r.json(); } catch (e) { return null; }
}
async function refreshForecast() {
  const [b, d] = await Promise.all([getForecast('base'), getForecast('delay50')]);
  try {
    drawChart(seriesOf(b), seriesOf(d));
    const neg = d && d.first_negative_day;
    $('cfmeta').textContent = neg ? `· 延遲情境第 ${neg} 天轉負 goes negative on day ${neg}` : '';
  } catch (e) { console.warn(e); }
}

whoami();
refresh(); setInterval(refresh, 3000);
refreshForecast(); setInterval(refreshForecast, 15000);
