/* Template cards: one renderer per template, shared by the phone and the console. Needs common.js (esc, T, LANG, I18N).
   The server picks the template from the tool that ran and fills it from the tool's output; nothing here is model-made. */
(() => {
  const ZH = {
    'c.cash':'現金流預測（未來 60 天）', 'c.cash90':'現金流預測（未來 90 天）', 'c.base':'準時收款', 'c.delay':'收款延遲', 'c.neg':'第 {d} 天轉負', 'c.gap':'最大缺口',
    'c.health':'企業財務健檢', 'c.loan':'信保／週轉金 預審', 'c.fx':'外匯匯款（申報書預填）', 'c.plan':'服務計畫・案件', 'c.tx':'交易明細', 'c.stmt':'信用卡帳單',
    'c.acct':'帳戶總覽', 'c.src':'資料來源', 'c.demo':'示範', 'c.total':'合計', 'c.more':'另有 {n} 筆',
    'c.amount':'建議額度', 'c.ratet':'利率／期數', 'c.pay':'每月還款', 'c.dscr':'DSCR 貸前 → 貸後', 'c.prog':'方案', 'c.docs':'文件', 'c.stages':'流程',
    'c.indic':'初步評估，非核貸承諾；授信由本行決定。',
    'c.fxamt':'匯出金額', 'c.twd':'約當新臺幣', 'c.rate':'參考匯率', 'c.code':'性質別', 'c.payee':'受款人', 'c.date':'預定匯出日', 'c.fee':'手續費＋郵電費',
    'c.cutoff':'截止', 'c.rules':'申報規定', 'c.feenote':'國外銀行費用另計',
    'c.due':'本期應繳', 'c.min':'最低應繳', 'c.duedate':'繳款截止', 'c.unbilled':'未出帳', 'c.months':'{n} 個月', 'c.disputed':'爭議中',
    'c.next':'下一步：{s}', 'c.alldone':'全部完成，客戶經理會與您聯繫', 'c.caseno':'案件 {n}',
    'c.valcaveat':'僅供融資討論參考，非鑑價或投資建議', 'st.card':'顯示',
  };
  const EN = {
    'c.cash':'Cash-flow forecast (next 60 days)', 'c.cash90':'Cash-flow forecast (next 90 days)', 'c.base':'Paid on time', 'c.delay':'Collections late', 'c.neg':'Negative on day {d}', 'c.gap':'Largest gap',
    'c.health':'Business check-up', 'c.loan':'Guaranteed loan pre-check (信保)', 'c.fx':'FX remittance (申報書 pre-filled)', 'c.plan':'Service plan & case', 'c.tx':'Transactions', 'c.stmt':'Card statement',
    'c.acct':'Accounts', 'c.src':'Sources', 'c.demo':'示範 demo', 'c.total':'Total', 'c.more':'{n} more',
    'c.amount':'Suggested amount', 'c.ratet':'Rate / term', 'c.pay':'Monthly payment', 'c.dscr':'DSCR before → after', 'c.prog':'Programme', 'c.docs':'Documents', 'c.stages':'Steps',
    'c.indic':'Indicative only, not an offer; the bank makes the credit decision.',
    'c.fxamt':'Amount', 'c.twd':'In TWD (approx.)', 'c.rate':'Reference rate', 'c.code':'Purpose code (性質別)', 'c.payee':'Beneficiary', 'c.date':'Value date', 'c.fee':'Fees + cable',
    'c.cutoff':'Cut-off', 'c.rules':'Declaration rules', 'c.feenote':'Foreign bank charges extra',
    'c.due':'Total due', 'c.min':'Minimum due', 'c.duedate':'Due date', 'c.unbilled':'Unbilled', 'c.months':'{n} months', 'c.disputed':'disputed',
    'c.next':'Next: {s}', 'c.alldone':'All done; your relationship manager will call', 'c.caseno':'Case {n}',
    'c.valcaveat':'For financing discussions only; not a valuation or investment advice', 'st.card':'Showed',
  };
  const SRC = {
    zh: { own:'本行交易', ob:'他行（開放銀行）', einv:'電子發票（融資服務平台）', f401:'401 營業稅申報（融資服務平台）', labor:'勞保（融資服務平台）', jcic:'聯徵（行員查詢）',
      reg:'商工登記', invoice:'供應商發票', fx:'本行牌告匯率', calc:'本行計算（程式，非 AI）', bench:'財政部 同業利潤標準', stat:'財政部統計處 銷售額統計' },
    en: { own:'This bank', ob:'Other bank (Open Banking)', einv:'E-invoices (SME financing platform)', f401:'401 VAT returns (platform)', labor:'Labour insurance (platform)', jcic:'JCIC (staff only)',
      reg:'Company registry (商工登記)', invoice:'Supplier invoice', fx:'Board FX rate', calc:'Computed by code, not the AI', bench:'MOF industry profit standard', stat:'MOF sales statistics' },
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
  const pct = v => (num(v) == null ? '—' : (num(v) * 100).toFixed(1) + '%');
  const src = keys => arr(keys).map(k => (SRC[en() ? 'en' : 'zh'][k] || k)).filter((x, i, a) => a.indexOf(x) === i).join(' · ');
  const head = (title, sub, demo) => `<div class="row hd"><span class="txt"><span class="t b">${esc(title)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ''}</span>${demo ? `<span class="end tc-demo">${esc(t('c.demo'))}</span>` : ''}</div>`;
  const foot = (keys, extra) => `<p class="cfoot tc-src">${keys && arr(keys).length ? esc(t('c.src')) + '：' + esc(src(keys)) : ''}${extra ? (keys && arr(keys).length ? ' · ' : '') + esc(extra) : ''}</p>`;
  const kv = (k, v, cls) => `<tr><th scope="row">${esc(k)}</th><td class="${cls || ''}">${v}</td></tr>`;
  const ST = { done:'✓', todo:'·', in_progress:'…', waiting_customer:'…', waiting_staff:'…', blocked:'✗' };
  const STC = { done:'ok', blocked:'bad', waiting_customer:'warn', waiting_staff:'warn' };

  // ---------- cashflow_chart: hand-drawn SVG step lines, shortfall shaded, the negative day marked ----------
  function cashflow(d) {
    const W = 340, H = 168, L = 40, R = 8, TOP = 12, B = 24;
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
    const stats = d.cash_gap != null ? `<table class="tc-kv">${kv(t('c.gap'), esc(ntd(d.cash_gap)), 'num bad')}${d.first_negative_date ? kv(en() ? 'Turns negative' : '轉負日', esc(d.first_negative_date), 'num') : ''}</table>` : '';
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
    const docs = arr(d.documents).map(x => { const [i, c] = docIcon(x.status); return `<li class="tc-chk ${c}"><b>${i}</b><span>${esc(x.doc)}<small>${esc(x.source || '')}</small></span></li>`; }).join('');
    const stages = arr(d.stages).map(s => `<li class="tc-stg ${STC[s.status] || ''}" title="${esc(s.who || '')}"><b>${ST[s.status] || '·'}</b>${esc(en() ? s.title_en : s.title_zh)}</li>`).join('');
    const table = `<table class="tc-kv">${kv(t('c.amount'), esc(ntd(d.amount)), 'num strong')}${kv(t('c.ratet'), esc(`${num(d.rate) != null ? (num(d.rate) * 100).toFixed(1) + '%' : '—'} · ${d.term_months ?? '—'} ${en() ? 'months' : '期'}（${t('c.demo')}）`), 'num')}
      ${kv(t('c.pay'), esc(ntd(d.monthly_payment)), 'num')}${kv(t('c.dscr'), esc(`${d.dscr_before ?? '—'} → ${d.dscr_after ?? '—'}`), 'num')}${kv(t('c.prog'), esc(d.program || ''), '')}</table>`;
    return head(t('c.loan'), t('c.indic'), d.demo) + `<div class="tc-body">${table}<h4 class="tc-h4">${esc(t('c.docs'))}</h4><ul class="tc-chks">${docs}</ul><h4 class="tc-h4">${esc(t('c.stages'))}</h4><ol class="tc-stgs">${stages}</ol></div>` + foot(d.sources);
  }

  // ---------- fx_remittance: a table ----------
  function fx(d) {
    const f = d.fees || {};
    const rules = arr(d.thresholds).map(r => `<li class="tc-chk ${r.hit ? 'warn' : 'ok'}"><b>${r.hit ? '!' : '✓'}</b><span>${esc(r.rule)}</span></li>`).join('');
    const table = `<table class="tc-kv">${kv(t('c.fxamt'), esc(`${d.currency || ''} ${int(d.fx_amount)}`), 'num strong')}${kv(t('c.twd'), esc(`${ntd(d.twd)}${d.usd != null ? ` ≈ US$${int(d.usd)}` : ''}`), 'num')}
      ${kv(t('c.rate'), esc(String(d.rate || '—')), 'num')}${kv(t('c.code'), `<b>${esc(d.purpose_code || '—')}</b> ${esc(d.purpose || '')}${d.basis ? `<small class="mut tc-basis">${esc(d.basis)}</small>` : ''}`, '')}
      ${kv(t('c.payee'), esc(`${d.payee || '—'}（${d.country || ''}）${d.swift ? ' · ' + d.swift : ''}`), '')}${kv(t('c.date'), esc(d.value_date || '—'), 'num')}
      ${kv(t('c.fee'), esc(`${ntd(f.handling)} + ${ntd(f.cable)} = ${ntd(f.total)}`), 'num')}${kv(t('c.cutoff'), esc(d.cutoff || ''), '')}</table>`;
    return head(t('c.fx'), d.status === 'PREPARED' ? (en() ? 'Pre-filled; sent for approval (放行) once the corporate account is opened' : '已預填；法人開戶後送出放行') : '', d.demo) + `<div class="tc-body">${table}<h4 class="tc-h4">${esc(t('c.rules'))}</h4><ul class="tc-chks">${rules}</ul></div>` + foot(d.sources, t('c.feenote'));
  }

  // ---------- service_plan: the goal checklist, also the case tracker ----------
  function plan(v) {
    const [a, b] = String(v.progress || '0/5').split('/').map(Number); const p = b ? Math.round(100 * a / b) : 0;
    const steps = arr(v.steps).map((s, i) => `<li class="sme-step ${esc(s.status)}"><span class="sme-k">${'abcde'[i] || ''}</span><span class="txt"><span class="t">${esc(en() ? s.title_en : s.title_zh)}</span><span class="s">${esc(s.detail || '')}</span></span><span class="pill status ${{ done:'on', waiting_customer:'warn', waiting_staff:'warn', blocked:'bad' }[s.status] || 'off'}"><i class="dot"></i>${esc(en() ? s.status_en : s.status_zh)}</span></li>`).join('');
    const next = v.next_action ? t('c.next', { s: en() ? v.next_action.title_en : v.next_action.title_zh }) : t('c.alldone');
    return `<div class="row hd"><span class="txt"><span class="t b">${esc(t('c.plan'))}</span><span class="s">${esc(t('c.caseno', { n: v.case_no }))}${v.company ? ' · ' + esc(v.company) : ''}</span></span><span class="end sme-prog">${esc(v.progress || '')}</span></div>
      <div class="tc-body"><span class="sme-bar" role="progressbar" aria-valuenow="${a}" aria-valuemin="0" aria-valuemax="${b}"><span class="sme-fill" style="width:${p}%"></span></span>
      <p class="sme-next">${esc(next)}</p><ol class="sme-steps">${steps}</ol></div>`;
  }

  // ---------- transactions_table (also statement items) ----------
  function tx(d) {
    const stmt = d.kind === 'statement';
    const rows = arr(d.rows).map(r => `<tr><td class="num mut">${esc(String(r.time || '').slice(5, 10))}</td><td>${esc(r.merchant || '')}${r.unbilled ? ` <small class="mut">${esc(t('c.unbilled'))}</small>` : ''}${r.disputed ? ` <small class="bad">${esc(t('c.disputed'))}</small>` : ''}</td><td class="num ${num(r.amount) < 0 ? '' : 'pos'}">${esc((num(r.amount) < 0 ? '−' : '+') + int(Math.abs(num(r.amount) || 0)))}</td></tr>`).join('');
    const top = stmt ? `<table class="tc-kv">${kv(t('c.due'), esc(ntd(d.total_due)), 'num strong')}${kv(t('c.min'), esc(ntd(d.minimum_due)), 'num')}${kv(t('c.duedate'), esc(d.due_date || '—'), 'num')}</table>` : '';
    const more = num(d.total_rows) > arr(d.rows).length ? `<p class="mut sm">${esc(t('c.more', { n: num(d.total_rows) - arr(d.rows).length }))}</p>` : '';
    return head(stmt ? t('c.stmt') : t('c.tx'), stmt ? `${d.card_no || ''} · ${d.month || ''}` : '', d.demo) + `<div class="tc-body">${top}<table class="tc-tbl"><tbody>${rows}</tbody></table>${more}</div>` + foot(d.sources);
  }

  // ---------- account_summary ----------
  function accts(d) {
    const rows = arr(d.accounts).map(a => `<tr><td>${esc(a.type || '')}<small class="mut">${esc(a.account || '')}${a.bank ? ' · ' + esc(a.bank) : ''}</small></td><td class="num">${esc(a.currency === 'TWD' ? ntd(a.balance) : `${a.currency} ${int(a.balance)}`)}</td></tr>`).join('');
    return head(t('c.acct'), '', false) + `<div class="tc-body"><table class="tc-tbl tc-acct"><tbody>${rows}<tr class="tc-tot"><td>${esc(t('c.total'))} TWD</td><td class="num">${esc(ntd(d.total_twd))}</td></tr></tbody></table></div>` + foot(d.sources);
  }

  const R = { cashflow_chart: cashflow, health_report: health, loan_precheck: loan, fx_remittance: fx, service_plan: plan, transactions_table: tx, account_summary: accts };
  /** HTML for a card (no wrapper), or '' for an unknown template. */
  function html(card) {
    const f = card && R[card.template];
    try { return f ? f(card.data || {}) : ''; } catch (e) { console.warn('card', card && card.template, e); return ''; }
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
