/* Template cards: one renderer per template, shared by the phone and the console. Needs common.js (esc, T, LANG, I18N).
   The server picks the template from the tool that ran and fills it from the tool's output; nothing here is model-made. */
(() => {
  const ZH = {
    'c.cash':'現金流預測（未來 60 天）', 'c.cash90':'現金流預測（未來 90 天）', 'c.base':'準時收款', 'c.delay':'收款延遲', 'c.neg':'第 {d} 天轉負', 'c.gap':'最大缺口',
    'c.health':'企業財務健檢', 'c.loan':'信保／週轉金 預審', 'c.fx':'外匯匯款（申報書預填）', 'c.plan':'服務計畫・案件', 'c.tx':'交易明細', 'c.stmt':'信用卡帳單',
    'c.acct':'帳戶總覽', 'c.src':'資料來源', 'c.demo':'示範', 'c.jcicline':'聯徵資料僅用於授信審查，不回流行銷', 'c.total':'合計', 'c.more':'另有 {n} 筆',
    'c.amount':'建議額度', 'c.ratet':'利率／期數', 'c.pay':'每月還款', 'c.dscr':'DSCR 貸前 → 貸後', 'c.prog':'方案', 'c.docs':'文件', 'c.stages':'流程',
    'c.indic':'初步評估，非核貸承諾；授信由本行決定。',
    'c.fxamt':'匯出金額', 'c.twd':'約當新臺幣', 'c.rate':'參考匯率', 'c.code':'性質別', 'c.payee':'受款人', 'c.date':'預定匯出日', 'c.fee':'手續費＋郵電費',
    'c.cutoff':'截止', 'c.rules':'申報規定', 'c.feenote':'國外銀行費用另計',
    'c.due':'本期應繳', 'c.min':'最低應繳', 'c.duedate':'繳款截止', 'c.unbilled':'未出帳', 'c.months':'{n} 個月', 'c.disputed':'爭議中',
    'c.next':'下一步：{s}', 'c.alldone':'全部完成，客戶經理會與您聯繫', 'c.caseno':'案件 {n}',
    'c.valcaveat':'僅供融資討論參考，非鑑價或投資建議', 'st.card':'顯示', 'st.form':'客戶表單送出',
    'c.credsme':'影響融資條件的因素', 'c.credsmefoot':'核貸與利率由本行審核決定；聯徵由行員於授權後查詢。', 'c.credbank':'授信檢視（行員）',
    'c.grade':'評等', 'c.limit':'建議額度', 'c.req':'申請', 'c.band':'利率區間（示範）', 'c.factors':'計分因子', 'c.alerts':'貸後警示', 'c.products':'產品建議',
    'c.officer':'AI 試算，行員決定；AI 不核准。', 'c.ext':'外部',
    'c.ext.h':'外部公開資訊', 'c.close':'收盤價', 'c.mcap':'市值', 'c.turn':'日均成交', 'c.yoy':'月營收年增', 'c.q4':'近 4 季（MOPS）', 'c.rev':'營收', 'c.gm':'毛利率', 'c.dr':'負債比',
    'c.reg':'商工登記', 'c.cap':'資本額', 'c.rep':'負責人', 'c.est':'設立日期', 'c.sig':'新聞訊號（待查核）', 'c.noadv':'非投資建議',
    'c.preauth':'預授權', 'c.disp':'爭議帳款・案件追蹤', 'c.disp.foot':'AI 不會自行決定退款；由專員審核。時程為示範。',
    'd.submitted':'申請已送出', 'd.submitted.s':'交易明細與對話摘要已附上，專員不用再問一次', 'd.review':'專員審核', 'd.review.s':'確認是否重複請款',
    'd.chargeback':'向收單機構查詢', 'd.chargeback.s':'發卡行提出扣款（剔退）', 'd.closed':'退款入帳・結案', 'd.closed.s':'有結果會通知您',
    'd.done':'完成', 'd.current':'進行中', 'd.todo':'待處理', 'd.blocked':'未通過',
  };
  const EN = {
    'c.cash':'Cash-flow forecast (next 60 days)', 'c.cash90':'Cash-flow forecast (next 90 days)', 'c.base':'Paid on time', 'c.delay':'Collections late', 'c.neg':'Negative on day {d}', 'c.gap':'Largest gap',
    'c.health':'Business check-up', 'c.loan':'Guaranteed loan pre-check', 'c.fx':'FX remittance (declaration pre-filled)', 'c.plan':'Service plan & case', 'c.tx':'Transactions', 'c.stmt':'Card statement',
    'c.acct':'Accounts', 'c.src':'Sources', 'c.demo':'Demo', 'c.jcicline':'JCIC data is used only for credit review, never for marketing', 'c.total':'Total', 'c.more':'{n} more',
    'c.amount':'Suggested amount', 'c.ratet':'Rate / term', 'c.pay':'Monthly payment', 'c.dscr':'DSCR before → after', 'c.prog':'Programme', 'c.docs':'Documents', 'c.stages':'Steps',
    'c.indic':'Indicative only, not an offer; the bank makes the credit decision.',
    'c.fxamt':'Amount', 'c.twd':'In TWD (approx.)', 'c.rate':'Reference rate', 'c.code':'Purpose code', 'c.payee':'Beneficiary', 'c.date':'Value date', 'c.fee':'Fees + cable',
    'c.cutoff':'Cut-off', 'c.rules':'Declaration rules', 'c.feenote':'Foreign bank charges extra',
    'c.due':'Total due', 'c.min':'Minimum due', 'c.duedate':'Due date', 'c.unbilled':'Unbilled', 'c.months':'{n} months', 'c.disputed':'disputed',
    'c.next':'Next: {s}', 'c.alldone':'All done; your relationship manager will call', 'c.caseno':'Case {n}',
    'c.valcaveat':'For financing discussions only; not a valuation or investment advice', 'st.card':'Showed', 'st.form':'Customer form submitted',
    'c.credsme':'What shapes your financing terms', 'c.credsmefoot':'The bank decides approval and pricing; JCIC is checked by staff after your authorisation.', 'c.credbank':'Credit view (staff)',
    'c.grade':'Grade', 'c.limit':'Suggested limit', 'c.req':'requested', 'c.band':'Rate band (demo)', 'c.factors':'Scorecard factors', 'c.alerts':'Watch after lending', 'c.products':'Product match',
    'c.officer':'AI computes, the officer decides; the AI never approves.', 'c.ext':'external',
    'c.ext.h':'Public information', 'c.close':'Last close', 'c.mcap':'Market cap', 'c.turn':'Avg daily turnover', 'c.yoy':'Monthly revenue YoY', 'c.q4':'Last 4 quarters (MOPS)', 'c.rev':'Revenue', 'c.gm':'Gross margin', 'c.dr':'Debt ratio',
    'c.reg':'Company registry', 'c.cap':'Capital', 'c.rep':'Representative', 'c.est':'Established', 'c.sig':'News signals (to check)', 'c.noadv':'not investment advice',
    'c.preauth':'pre-auth', 'c.disp':'Card dispute · case tracker', 'c.disp.foot':'The AI never decides a refund; a bank officer reviews it. Timings are a demo.',
    'd.submitted':'Request sent', 'd.submitted.s':'Transactions and a chat summary are attached, so no one asks again', 'd.review':'Officer review', 'd.review.s':'Confirms the duplicate charge',
    'd.chargeback':'Chargeback to the acquirer', 'd.chargeback.s':'The card issuer claims the amount back (剔退)', 'd.closed':'Refund and close', 'd.closed.s':'We will notify you of the result',
    'd.done':'Done', 'd.current':'In progress', 'd.todo':'To do', 'd.blocked':'Declined',
  };
  const SRC = {
    zh: { own:'本行交易', ob:'他行（開放銀行）', einv:'電子發票（融資服務平台）', f401:'401 營業稅申報（融資服務平台）', labor:'勞保（融資服務平台）', jcic:'聯徵（行員查詢）',
      reg:'商工登記', invoice:'供應商發票', fx:'本行牌告匯率', calc:'本行計算（程式，非 AI）', bench:'財政部 同業利潤標準', stat:'財政部統計處 銷售額統計' },
    en: { own:'This bank', ob:'Other bank (Open Banking)', einv:'E-invoices (SME financing platform)', f401:'401 VAT returns (platform)', labor:'Labour insurance (platform)', jcic:'JCIC (staff only)',
      reg:'Company registry', invoice:'Supplier invoice', fx:'Board FX rate', calc:'Computed by code, not the AI', bench:'MOF industry profit standard', stat:'MOF sales statistics' },
  };
  try { Object.assign(I18N.zh, ZH); Object.assign(I18N.en, EN); } catch (e) {}
  const en = () => typeof LANG !== 'undefined' && LANG === 'en';
  const t = (k, v) => (typeof T === 'function' ? T(k, v) : (ZH[k] || k).replace(/\{(\w+)\}/g, (m, x) => (v || {})[x] ?? ''));
  const arr = v => (Array.isArray(v) ? v : []);
  const num = v => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
  const int = v => (num(v) == null ? '—' : Math.round(num(v)).toLocaleString('en-US'));
  const ntd = v => (num(v) == null ? '—' : 'NT$' + int(v));
  /** Compact money: 萬 in Chinese, k/M in English. */
  const money = v => {
    const n = num(v); if (n == null) return '—';
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    if (en()) return s + 'NT$' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : a >= 1e4 ? Math.round(a / 1e3) + 'k' : Math.round(a).toLocaleString('en-US'));
    return s + (a >= 1e4 ? (Math.round(a / 1e3) / 10).toLocaleString('en-US') + ' 萬' : 'NT$' + Math.round(a).toLocaleString('en-US'));
  };
  /** The field in the current language: obj[k + '_en'] in English when present, else obj[k]. */
  const L = (o, k) => (o ? (en() && o[k + '_en'] != null && o[k + '_en'] !== '' ? o[k + '_en'] : o[k]) : '');
  const colon = () => (en() ? ': ' : '：');
  const paren = s => (en() ? ` (${s})` : `（${s}）`);
  const pct = v => (num(v) == null ? '—' : (num(v) * 100).toFixed(1) + '%');
  const src = keys => arr(keys).map(k => (SRC[en() ? 'en' : 'zh'][k] || k)).filter((x, i, a) => a.indexOf(x) === i).join(' · ');
  const head = (title, sub, demo) => `<div class="row hd"><span class="txt"><span class="t b">${esc(title)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ''}</span></div>`;
  const foot = (keys, extra) => `<p class="cfoot tc-src">${keys && arr(keys).length ? esc(t('c.src')) + colon() + esc(src(keys)) : ''}${extra ? (keys && arr(keys).length ? ' · ' : '') + esc(extra) : ''}</p>`;
  const kv = (k, v, cls) => `<tr><th scope="row">${esc(k)}</th><td class="${cls || ''}">${v}</td></tr>`;
  const ST = { done:'✓', todo:'·', in_progress:'…', waiting_customer:'…', waiting_staff:'…', blocked:'✗' };
  const STC = { done:'ok', blocked:'bad', waiting_customer:'warn', waiting_staff:'warn' };

  // ---------- cashflow_chart: hand-drawn SVG step lines, shortfall shaded, the negative day marked ----------
  function cashflow(d) {
    const W = 340, H = 168, L = 52, R = 8, TOP = 12, B = 24;
    const series = arr(d.series).filter(s => arr(s.points).length);
    const horizon = num(d.horizon) || 60;
    const all = series.flatMap(s => s.points.map(p => num(p.balance) || 0)).concat([0]);
    let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const x = day => L + (W - L - R) * (num(day) / horizon), y = v => TOP + (H - TOP - B) * (1 - (v - lo) / (hi - lo));
    const path = pts => { let p = ''; pts.forEach((pt, i) => { const X = x(pt.day).toFixed(1), Y = y(num(pt.balance)).toFixed(1); p += i ? ` H${X} V${Y}` : `M${X} ${Y}`; }); return p; };
    const y0 = y(0);
    const ticks = [0, horizon / 2, horizon].map(dd => `<text x="${x(dd).toFixed(1)}" y="${H - 6}" text-anchor="${dd === 0 ? 'start' : dd === horizon ? 'end' : 'middle'}">${en() ? 'day ' + dd : '第 ' + dd + ' 天'}</text>`).join('');
    const yl = [hi - pad, 0, lo + pad].filter((v, i, a) => a.indexOf(v) === i).map(v => `<text x="${L - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${esc(money(v))}</text>`).join('');
    const neg = num(d.first_negative_day);
    const mark = neg != null ? `<line x1="${x(neg).toFixed(1)}" x2="${x(neg).toFixed(1)}" y1="${TOP}" y2="${H - B}" class="tc-mark"/><text x="${Math.min(x(neg) + 4, W - 70).toFixed(1)}" y="${TOP + 10}" class="tc-marktxt">${esc(t('c.neg', { d: neg }))}</text>` : '';
    const lines = series.map(s => `<path d="${path(s.points)}" class="tc-line ${s.key === 'delay' ? 'tc-delay' : 'tc-base'}"/>`).join('');
    const svg = `<svg class="tc-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t(horizon > 60 ? 'c.cash90' : 'c.cash'))}">
      ${lo < 0 ? `<rect x="${L}" y="${y0.toFixed(1)}" width="${W - L - R}" height="${(H - B - y0).toFixed(1)}" class="tc-short"/>` : ''}
      <line x1="${L}" x2="${W - R}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="tc-zero"/>${lines}${mark}<g class="tc-ax">${ticks}${yl}</g></svg>`;
    const legend = `<div class="tc-legend"><span><i class="tc-sw tc-base"></i>${esc(t('c.base'))}</span><span><i class="tc-sw tc-delay"></i>${esc(t('c.delay'))}</span></div>`;
    const stats = num(d.cash_gap) > 0 ? `<table class="tc-kv">${kv(t('c.gap'), esc(ntd(d.cash_gap)), 'num bad')}${d.first_negative_date ? kv(en() ? 'Turns negative' : '轉負日', esc(d.first_negative_date), 'num') : ''}</table>` : '';
    return head(t(horizon > 60 ? 'c.cash90' : 'c.cash'), d.as_of ? (en() ? 'as of ' : '截至 ') + d.as_of : '', d.demo) + `<div class="tc-body">${svg}${legend}${stats}</div>` + foot(d.sources);
  }

  // ---------- health_report: six rows, each a number and one plain sentence ----------
  function headline(r) {
    const v = r.value || {};
    switch (r.key) {
      case 'financials': return money(v.revenue_12m);
      case 'ability_to_pay': return 'DSCR ' + (v.dscr ?? '—');
      case 'tax': return money(v.vat_last_period);
      case 'runway': return t('c.months', { n: v.runway_months ?? '—' });
      case 'benchmark': return `${pct(v.net_margin)} / ${pct(v.industry_net_margin)}`;
      case 'valuation': return v.low != null ? `${money(v.low)}–${money(v.high).replace(/^NT\$/, '')}` : '—';
      default: return '';
    }
  }
  function health(d) {
    const rows = arr(d.rows).map(r => `<li class="tc-hr"><div class="tc-hrh"><span class="tc-hrl">${esc(en() ? r.label_en : r.label_zh)}</span><span class="tc-hrv">${esc(headline(r))}</span></div>
      <p class="tc-hrt">${esc(en() ? r.text_en : r.text_zh)}</p><p class="tc-hrs">${esc(src(r.src))}</p></li>`).join('');
    return head(t('c.health'), d.company || '', d.demo) + `<ol class="tc-hlist">${rows}</ol>` + foot(null, en() ? 'Business and financial analysis only; not investment advice.' : '僅供營運與財務分析，非投資建議。');
  }

  // ---------- loan_precheck: a table plus the document checklist and the steps ----------
  function loan(d) {
    const docIcon = s => (s === 'missing' ? ['✗', 'bad'] : s === 'pending' ? ['…', 'warn'] : ['✓', 'ok']);
    const docs = arr(d.documents).map(x => { const [i, c] = docIcon(x.status); return `<li class="tc-chk ${c}"><b>${i}</b><span>${esc(L(x, 'doc'))}<small>${esc(L(x, 'source') || '')}</small></span></li>`; }).join('');
    const stages = arr(d.stages).map(s => `<li class="tc-stg ${STC[s.status] || ''}" title="${esc(s.who || '')}"><b>${ST[s.status] || '·'}</b>${esc(en() ? s.title_en : s.title_zh)}</li>`).join('');
    // why this amount, in one line (shown on the customer page too: it links the cash gap to the loan)
    const why = d.why_zh && Number(d.amount) === Number(d.suggested_amount) ? `<small class="tc-why">${esc(en() ? d.why_en : d.why_zh)}</small>` : '';
    const table = `<table class="tc-kv">${kv(t('c.amount'), esc(ntd(d.amount)) + why, 'num strong')}${kv(t('c.ratet'), esc(`${num(d.rate) != null ? (num(d.rate) * 100).toFixed(1) + '%' : '—'} · ${d.term_months ?? '—'} ${en() ? 'months' : '期'}${paren(t('c.demo'))}`), 'num')}
      ${kv(t('c.pay'), esc(ntd(d.monthly_payment)), 'num')}${kv(t('c.dscr'), esc(`${d.dscr_before ?? '—'} → ${d.dscr_after ?? '—'}`), 'num')}${kv(t('c.prog'), esc(L(d, 'program') || ''), '')}</table>`;
    return head(t('c.loan'), t('c.indic'), d.demo) + `<div class="tc-body">${table}<h4 class="tc-h4">${esc(t('c.docs'))}</h4><ul class="tc-chks">${docs}</ul><h4 class="tc-h4">${esc(t('c.stages'))}</h4><ol class="tc-stgs">${stages}</ol></div>` + foot(d.sources);
  }

  // ---------- fx_remittance: a table ----------
  function fx(d) {
    const f = d.fees || {};
    const E = en() && d.en ? d.en : null;
    const rules = arr(d.thresholds).map((r, i) => `<li class="tc-chk ${r.hit ? 'warn' : 'ok'}"><b>${r.hit ? '!' : '✓'}</b><span>${esc(E && E.thresholds && E.thresholds[i] ? E.thresholds[i] : r.rule)}</span></li>`).join('');
    const table = `<table class="tc-kv">${kv(t('c.fxamt'), esc(`${d.currency || ''} ${int(d.fx_amount)}`), 'num strong')}${kv(t('c.twd'), esc(`${ntd(d.twd)}${d.usd != null ? ` ≈ US$${int(d.usd)}` : ''}`), 'num')}
      ${kv(t('c.rate'), esc(String((E ? E.rate : d.rate) || '—')), 'num')}${kv(t('c.code'), `<b>${esc(d.purpose_code || '—')}</b> ${esc((E ? E.purpose : d.purpose) || '')}${d.basis ? `<small class="mut tc-basis">${esc(E ? E.basis : d.basis)}</small>` : ''}`, '')}
      ${kv(t('c.payee'), esc(`${d.payee || '—'}${paren((E ? E.country : d.country) || '')}${d.swift ? ' · ' + d.swift : ''}`), '')}${kv(t('c.date'), esc(d.value_date || '—'), 'num')}
      ${kv(t('c.fee'), esc(`${ntd(f.handling)} + ${ntd(f.cable)} = ${ntd(f.total)}`), 'num')}${kv(t('c.cutoff'), esc((E ? E.cutoff : d.cutoff) || ''), '')}</table>`;
    return head(t('c.fx'), d.status === 'PREPARED' ? (en() ? 'Pre-filled; sent for release once the corporate account is opened' : '已預填；法人開戶後送出放行') : '', d.demo) + `<div class="tc-body">${table}<h4 class="tc-h4">${esc(t('c.rules'))}</h4><ul class="tc-chks">${rules}</ul></div>` + foot(d.sources, t('c.feenote'));
  }

  // ---------- service_plan: the goal checklist, also the case tracker ----------
  function plan(v) {
    const [a, b] = String(v.progress || '0/5').split('/').map(Number); const p = b ? Math.round(100 * a / b) : 0;
    const steps = arr(v.steps).map((s, i) => `<li class="sme-step ${esc(s.status)}"><span class="sme-k">${'abcde'[i] || ''}</span><span class="txt"><span class="t">${esc(en() ? s.title_en : s.title_zh)}</span><span class="s">${esc((en() ? s.detail_en : s.detail) || s.detail || '')}</span></span><span class="pill status ${{ done:'on', waiting_customer:'warn', waiting_staff:'warn', blocked:'bad' }[s.status] || 'off'}"><i class="dot"></i>${esc(en() ? s.status_en : s.status_zh)}</span></li>`).join('');
    const next = v.next_action ? t('c.next', { s: en() ? v.next_action.title_en : v.next_action.title_zh }) : t('c.alldone');
    return `<div class="row hd"><span class="txt"><span class="t b">${esc(t('c.plan'))}</span><span class="s">${esc(t('c.caseno', { n: v.case_no }))}${v.company ? ' · ' + esc(v.company) : ''}</span></span><span class="end sme-prog">${esc(v.progress || '')}</span></div>
      <div class="tc-body"><span class="sme-bar" role="progressbar" aria-valuenow="${a}" aria-valuemin="0" aria-valuemax="${b}"><span class="sme-fill" style="width:${p}%"></span></span>
      <p class="sme-next">${esc(next)}</p><ol class="sme-steps">${steps}</ol></div>`;
  }

  // ---------- transactions_table (also statement items) ----------
  function tx(d) {
    const stmt = d.kind === 'statement';
    const rows = arr(d.rows).map(r => `<tr><td class="num mut">${esc(String(r.time || '').slice(5, 10))}</td><td>${esc(r.merchant || '')}${r.unbilled ? ` <small class="mut">${esc(t('c.unbilled'))}</small>` : ''}${r.authorized ? ` <small class="mut">${esc(t('c.preauth'))}</small>` : ''}${r.disputed ? ` <small class="bad">${esc(t('c.disputed'))}</small>` : ''}</td><td class="num ${num(r.amount) < 0 ? '' : 'pos'}">${esc((num(r.amount) < 0 ? '−' : '+') + int(Math.abs(num(r.amount) || 0)))}</td></tr>`).join('');
    const top = stmt ? `<table class="tc-kv">${kv(t('c.due'), esc(ntd(d.total_due)), 'num strong')}${kv(t('c.min'), esc(ntd(d.minimum_due)), 'num')}${kv(t('c.duedate'), esc(d.due_date || '—'), 'num')}</table>` : '';
    const more = num(d.total_rows) > arr(d.rows).length ? `<p class="mut sm">${esc(t('c.more', { n: num(d.total_rows) - arr(d.rows).length }))}</p>` : '';
    return head(stmt ? t('c.stmt') : t('c.tx'), stmt ? `${d.card_no || ''} · ${d.month || ''}` : '', d.demo) + `<div class="tc-body">${top}<table class="tc-tbl"><tbody>${rows}</tbody></table>${more}</div>` + foot(d.sources);
  }

  // ---------- dispute_case: 爭議帳款 tracker (the change request's status drives the steps) ----------
  function dispute(d) {
    const steps = arr(d.steps);
    const done = steps.filter(s => s.status === 'done').length;
    const pill = { done:'on', current:'warn', blocked:'bad' };
    const li = steps.map((s, i) => `<li class="sme-step ${esc(s.status)}"><span class="sme-k">${i + 1}</span><span class="txt"><span class="t">${esc(t('d.' + s.key))}</span></span><span class="pill status ${pill[s.status] || 'off'}"><i class="dot"></i>${esc(t('d.' + s.status))}</span></li>`).join('');
    const rows = arr(d.rows).map(r => `<tr><td class="num mut">${esc(String(r.time || '').slice(5, 16).replace('T', ' '))}</td><td>${esc(r.merchant || '')}</td><td class="num">${esc(ntd(Math.abs(num(r.amount) || 0)))}</td></tr>`).join('');
    return `<div class="row hd"><span class="txt"><span class="t b">${esc(t('c.disp'))}</span><span class="s">${esc(t('c.caseno', { n: d.case_no }))}</span></span><span class="end sme-prog">${done}/${steps.length}</span></div>
      <div class="tc-body"><table class="tc-tbl"><tbody>${rows}</tbody></table><ol class="sme-steps">${li}</ol></div>` + foot(null, t('c.disp.foot'));
  }

  // ---------- account_summary ----------
  function accts(d) {
    const rows = arr(d.accounts).map(a => `<tr><td>${esc(oneLang(a.type || ''))}<small class="mut">${esc(a.account || '')}${a.bank ? ' · ' + esc(a.bank) : ''}</small></td><td class="num">${esc(a.currency === 'TWD' ? ntd(a.balance) : `${a.currency} ${int(a.balance)}`)}</td></tr>`).join('');
    return head(t('c.acct'), '', false) + `<div class="tc-body"><table class="tc-tbl tc-acct"><tbody>${rows}<tr class="tc-tot"><td>${esc(t('c.total'))} TWD</td><td class="num">${esc(ntd(d.total_twd))}</td></tr></tbody></table></div>` + foot(d.sources);
  }


  // ---------- credit_view: SME variant (factors, how to improve) and bank variant (grade, factors, limit, rate, alerts, products) ----------
  const LV = { strong: ['ok', '✓'], fair: ['warn', '•'], weak: ['bad', '!'] };
  function credit(d) {
    const bank = d.variant === 'bank';
    const factors = arr(d.factors).map(f => {
      const [c, i] = LV[f.level] || ['', '·'];
      const imp = en() ? f.improve_en : f.improve_zh;
      return `<li class="tc-chk ${c}"><b>${i}</b><span>${esc(en() ? f.label_en : f.label_zh)}${f.external ? ` <small class="mut">${esc(t('c.ext'))}</small>` : ''}
        <small>${esc(L(f, 'display') || '')}${bank && f.reason_zh ? ' · ' + esc(en() ? (f.reason_en || '') : f.reason_zh) : ''}</small>${imp ? `<small class="tc-imp">→ ${esc(imp)}</small>` : ''}</span>${bank ? `<em class="tc-pts">${f.pending ? '—' : `${esc(f.points)}/${esc(f.max)}`}</em>` : ''}</li>`;
    }).join('');
    if (!bank) return head(t('c.credsme'), d.company || '', d.demo) + `<div class="tc-body"><ul class="tc-chks">${factors}</ul></div>` + foot(null, t('c.credsmefoot'));
    const alerts = arr(d.alerts).map(a => `<li class="tc-chk ${a.level === 'high' ? 'bad' : 'warn'}"><b>!</b><span>${esc(en() ? (a.en || a.zh) : a.zh)}</span></li>`).join('');
    const prods = arr(d.products).map(p => `<li class="tc-chk ${p.fit ? 'ok' : ''}"><b>${p.fit ? '✓' : '·'}</b><span>${esc(L(p, 'product'))}<small>${esc(L(p, 'reason') || '')}</small></span></li>`).join('');
    const table = `<table class="tc-kv">${kv(t('c.grade'), `<b class="tc-grade">${esc(d.grade)}</b> <span class="mut">${esc(d.score)} / 100</span>`, '')}
      ${kv(t('c.limit'), esc(ntd(d.suggested_limit)) + (d.requested ? ` <small class="mut">${esc(t('c.req'))} ${esc(ntd(d.requested))}</small>` : ''), 'num')}
      ${kv(t('c.band'), esc(L(d, 'rate_band') || '—'), 'num')}</table>`;
    return head(t('c.credbank'), d.company || '', false) + `<div class="tc-body">${table}<p class="mut sm">${esc(L(d, 'limit_basis') || '')}</p>
      <h4 class="tc-h4">${esc(t('c.factors'))}</h4><ul class="tc-chks">${factors}</ul>
      <h4 class="tc-h4">${esc(t('c.alerts'))}</h4><ul class="tc-chks">${alerts}</ul>
      <h4 class="tc-h4">${esc(t('c.products'))}</h4><ul class="tc-chks">${prods}</ul><p class="tc-jcic">${esc(t('c.jcicline'))}</p></div>` + foot(null, t('c.officer'));
  }

  // ---------- external_profile: sparkline, 4 quarters, registry, news signals ----------
  function spark(prices) {
    const ps = arr(prices).map(p => num(p.close)).filter(v => v != null); if (ps.length < 2) return '';
    const W = 300, H = 56, lo = Math.min(...ps), hi = Math.max(...ps), r = hi - lo || 1;
    const pts = ps.map((v, i) => `${(i * W / (ps.length - 1)).toFixed(1)},${(H - 4 - (v - lo) / r * (H - 8)).toFixed(1)}`).join(' ');
    return `<svg class="tc-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="6M"><polyline points="${pts}" class="tc-line tc-base"/></svg>`;
  }
  function extp(d) {
    const st = d.stock || {}, fin = d.financials || {}, reg = d.registry || {}, sig = d.signals || {};
    const q = arr(fin.quarters);
    const qt = `<table class="tc-tbl tc-q"><thead><tr><th></th>${q.map(x => `<th class="num">${esc(x.q)}</th>`).join('')}</tr></thead><tbody>
      <tr><td>${esc(t('c.rev'))}</td>${q.map(x => `<td class="num">${esc(money(x.revenue))}</td>`).join('')}</tr>
      <tr><td>${esc(t('c.gm'))}</td>${q.map(x => `<td class="num">${esc(pct(x.gross_margin))}</td>`).join('')}</tr>
      <tr><td>EPS</td>${q.map(x => `<td class="num">${esc(x.eps)}</td>`).join('')}</tr>
      <tr><td>${esc(t('c.dr'))}</td>${q.map(x => `<td class="num">${esc(pct(x.debt_ratio))}</td>`).join('')}</tr></tbody></table>`;
    const tone = { positive: ['ok', '+'], neutral: ['', '·'], watch: ['warn', '?'] };
    const news = arr(sig.items).map(n => { const [c, i] = tone[n.tone] || ['', '·']; return `<li class="tc-chk ${c}"><b>${i}</b><span>${esc(L(n, 'text'))}<small>${esc(n.date || '')}</small></span></li>`; }).join('');
    const regRows = `<table class="tc-kv">${kv(t('c.cap'), esc(ntd(reg.capital)), 'num')}${kv(t('c.rep'), esc(reg.representative || '—'), '')}${kv(t('c.est'), esc(reg.founded || '—'), 'num')}
      ${arr(reg.changes).map(c => kv(c.date, esc(L(c, 'item')), '')).join('')}</table>`;
    const top = `<table class="tc-kv">${kv(t('c.close'), esc(`${st.last_close ?? '—'}${paren(`6M ${num(st.change_6m) != null ? (num(st.change_6m) >= 0 ? '+' : '') + pct(st.change_6m) : '—'}`)}`), 'num strong')}
      ${kv(t('c.mcap'), esc(money(st.market_cap)), 'num')}${kv(t('c.turn'), esc(money(st.avg_daily_turnover)), 'num')}${kv(t('c.yoy'), esc(pct(fin.monthly_revenue_yoy)) + ` <small class="mut">${esc(fin.monthly_revenue_month || '')}</small>`, 'num')}</table>`;
    const srcs = [L(st, 'src'), L(fin, 'src'), L(reg, 'src'), L(sig, 'src')].filter(Boolean);
    return head(t('c.ext.h'), `${d.company || ''} · ${d.ticker || ''} ${L(d, 'market') || ''}`, d.demo)
      + `<div class="tc-body">${spark(st.prices)}${top}<h4 class="tc-h4">${esc(t('c.q4'))}</h4><div class="tc-scroll">${qt}</div>
        <h4 class="tc-h4">${esc(t('c.reg'))}</h4>${regRows}<h4 class="tc-h4">${esc(t('c.sig'))}</h4><p class="mut sm">${esc(L(sig, 'note') || '')}</p><ul class="tc-chks">${news}</ul></div>`
      + `<p class="cfoot tc-src">${esc(t('c.src'))}${colon()}${esc(srcs.join(' · '))} · ${esc(t('c.noadv'))}</p>`;
  }

  const R = { cashflow_chart: cashflow, health_report: health, loan_precheck: loan, fx_remittance: fx, service_plan: plan, transactions_table: tx, account_summary: accts, credit_view: credit, external_profile: extp, dispute_case: dispute };
  /** HTML for a card (no wrapper), or '' for an unknown template. */
  function html(card) {
    const f = card && R[card.template];
    try {
      if (!f) return '';
      const d = card.data || {};
      const day = typeof TZ_DAY !== 'undefined' && TZ_DAY ? TZ_DAY : '';
      return f(d) + (d.demo ? `<p class="tc-sim">${esc(en() ? `Simulated · as of ${day}` : `模擬資料 · 截至 ${day}`)}</p>` : '');
    } catch (e) { console.warn('card', card && card.template, e); return ''; }
  }
  /** A wrapped card element. */
  function el(card) {
    const d = document.createElement('div');
    d.className = `grp gcard tcard tc-${card.template}`; d.setAttribute('role', 'group'); d.dataset.template = card.template;
    d.innerHTML = html(card);
    return d;
  }
  window.Cards = { html, el, templates: Object.keys(R) };
})();
