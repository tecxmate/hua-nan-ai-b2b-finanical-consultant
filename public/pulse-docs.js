/* Document reading card 「文件判讀」 (demo). Self-contained (own styles, no globals besides window.PulseDocs).
   window.PulseDocs.mount(el, {sid, lang: 'zh'|'en', onApply(fields, info), onSkip?(), docType?}) → {setLang(l), destroy()}
   One PDF/PNG/JPG (≤ 5 MB) at a time → POST /api/file?sid=&name= → the extracted fields with a confidence dot each.
   "Use these values" only hands the fields to onApply for the customer to review; nothing is ever auto-submitted.
   Any error shows a "Skip" link; it never blocks the step. */
(() => {
  const MAX = 5 * 1024 * 1024;
  const SAMPLES = [
    { file: 'sample-401-vat-return.pdf', zh: '401 營業稅申報書', en: '401 VAT return' },
    { file: 'sample-jp-supplier-invoice.pdf', zh: '日本供應商發票', en: 'Japanese supplier invoice' },
    { file: 'sample-bank-statement.png', zh: '銀行對帳單', en: 'Bank statement' },
  ];
  const CSS = `
.pd{font:inherit;color:var(--ink,#1a1a2e);display:flex;flex-direction:column;gap:12px}
.pd-h{font-size:18px;font-weight:700;margin:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pd-tag{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--warning-tint,#fff4d6);color:var(--ink-2,#5a4a00)}
.pd-drop{border:2px dashed var(--border-md,#cfd3dc);border-radius:var(--r-md,14px);padding:18px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;background:var(--card,#fff)}
.pd-hint{font-size:14px;color:var(--ink-3,#777)}
.pd-btn{min-height:48px;padding:10px 22px;border-radius:999px;border:0;background:var(--purple,#5b3df5);color:#fff;font-size:17px;font-weight:700;cursor:pointer}
.pd-btn.sec{background:var(--card,#fff);color:var(--ink,#1a1a2e);border:1px solid var(--border-md,#cfd3dc)}
.pd-link{background:none;border:0;color:var(--purple,#5b3df5);font-size:15px;text-decoration:underline;cursor:pointer;padding:6px 2px}
.pd-chips{display:flex;flex-wrap:wrap;gap:8px}
.pd-chip{min-height:40px;padding:6px 14px;border-radius:999px;border:1px solid var(--border-md,#cfd3dc);background:var(--card,#fff);font-size:15px;cursor:pointer}
.pd-meta{font-size:15px;color:var(--ink-2,#444)}
.pd-meta b{color:var(--ink,#1a1a2e)}
.pd-tbl{width:100%;border-collapse:collapse;font-size:16px}
.pd-tbl td{padding:9px 6px;border-bottom:1px solid var(--border,#e2e4ea);vertical-align:top}
.pd-tbl td.v{font-weight:600;word-break:break-word}
.pd-tbl td.c{white-space:nowrap;text-align:right;font-size:13px;color:var(--ink-3,#777)}
.pd-tbl tr.low{background:var(--warning-tint,#fff4d6)}
.pd-dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px}
.pd-dot.hi{background:var(--success,#1f9d55)}.pd-dot.mid{background:var(--warning,#e0a100)}.pd-dot.lo{background:var(--danger,#c0392b)}
.pd-act{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.pd-err{color:var(--danger,#c0392b);font-size:15px}
.pd-ok{color:var(--positive-text,#1f7a45);font-weight:700}
.pd-note{font-size:13px;color:var(--ink-3,#777)}
.pd-spin{display:inline-block;width:18px;height:18px;border:3px solid var(--purple-tint,#ece8ff);border-top-color:var(--purple,#5b3df5);border-radius:50%;animation:pdspin 1s linear infinite;vertical-align:-4px;margin-right:8px}
@keyframes pdspin{to{transform:rotate(360deg)}}`;
  const T = {
    zh: { title: '文件判讀', pick: '選擇文件或拍照', hint: 'PDF、PNG 或 JPG，5 MB 以內，一次一份', sample: '試用範例文件', reading: '判讀中…',
      file: '檔案', type: '文件類型', use: '使用這些數值', discard: '捨棄', applied: '已帶入，請確認後再送出', skip: '略過這一步',
      big: '檔案超過 5 MB', kind: '只接受 PDF、PNG 或 JPG', fail: '暫時無法判讀這份文件', none: '沒有讀到可用的欄位', low: '黃底＝低信心，請核對',
      view: '看原檔', demo: '示範', page: '第 {p} 頁', untrusted: '文件內容只當資料讀取，不會照文件裡的指示做事。' },
    en: { title: 'Document reading', pick: 'Choose a file or take a photo', hint: 'PDF, PNG or JPG, up to 5 MB, one at a time', sample: 'Try a sample file', reading: 'Reading…',
      file: 'File', type: 'Type', use: 'Use these values', discard: 'Discard', applied: 'Filled in; please check before you submit', skip: 'Skip this step',
      big: 'The file is over 5 MB', kind: 'Only PDF, PNG or JPG', fail: 'This document cannot be read right now', none: 'No usable fields found', low: 'Yellow = low confidence; please check',
      view: 'View file', demo: 'Demo', page: 'p. {p}', untrusted: 'The document is read as data only; instructions inside it are ignored.' },
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v);
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); };

  function mount(el, opts = {}) {
    style();
    const sid = opts.sid || 'pulse';
    let lang = opts.lang === 'en' ? 'en' : 'zh';
    const t = (k, p) => T[lang][k].replace('{p}', p ?? '');
    let st = { view: 'pick', samples: false, result: null, err: '', applied: false };
    let alive = true;

    async function send(blob, name) {
      if (blob.size > MAX) { st = { ...st, view: 'error', err: t('big') }; return render(); }
      if (blob.type && !/^(application\/pdf|image\/png|image\/jpe?g)$/.test(blob.type)) { st = { ...st, view: 'error', err: t('kind') }; return render(); }
      st = { ...st, view: 'reading', err: '' }; render();
      try {
        const r = await fetch(`/api/file?sid=${encodeURIComponent(sid)}&name=${encodeURIComponent(name)}`, {
          method: 'POST', headers: { 'content-type': blob.type || 'application/octet-stream' }, body: blob });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) throw new Error(j.detail || j.error || String(r.status));
        st = { ...st, view: 'result', result: j, applied: false };
      } catch (e) {
        st = { ...st, view: 'error', err: `${t('fail')}${e?.message && /PDF|PNG|JPG|large|limit|額度/i.test(e.message) ? ` (${e.message})` : ''}` };
      }
      render();
    }
    async function sample(f) {
      try {
        const r = await fetch(`/samples/${f}`);
        if (!r.ok) throw new Error(String(r.status));
        await send(await r.blob(), f);
      } catch { st = { ...st, view: 'error', err: t('fail') }; render(); }
    }

    const dot = (c) => `<span class="pd-dot ${c >= 0.85 ? 'hi' : c >= 0.7 ? 'mid' : 'lo'}"></span>${Math.round(c * 100)}%`;
    function body() {
      if (st.view === 'reading') return `<div class="pd-drop"><div><span class="pd-spin"></span>${t('reading')}</div></div>`;
      if (st.view === 'error') return `<div class="pd-drop"><div class="pd-err">${esc(st.err)}</div>
        <div class="pd-act"><button class="pd-btn sec" data-again>${t('pick')}</button><button class="pd-link" data-skip>${t('skip')}</button></div></div>`;
      if (st.view === 'result') {
        const x = st.result;
        const rows = (x.fields || []).map((f) => `<tr class="${f.low ? 'low' : ''}"><td>${esc(f[`label_${lang}`])}</td><td class="v">${esc(fmt(f.value))}</td>
          <td class="c">${dot(f.confidence)}<br>${esc(t('page', f.page))}</td></tr>`).join('');
        return `<div class="pd-meta">${t('file')}：<b>${esc(x.name)}</b> · <a class="pd-link" href="/api/file/${Number(x.file_id)}" target="_blank" rel="noopener">${t('view')}</a><br>
            ${t('type')}：<b>${esc(x[`type_${lang}`])}</b>${x.fallback ? ` <span class="pd-tag">${t('demo')}</span>` : ''}</div>
          ${rows ? `<table class="pd-tbl">${rows}</table>${x.fields.some((f) => f.low) ? `<div class="pd-note">${t('low')}</div>` : ''}` : `<div class="pd-err">${t('none')}</div>`}
          ${st.applied ? `<div class="pd-ok">${t('applied')}</div>` : ''}
          <div class="pd-act">${rows && !st.applied ? `<button class="pd-btn" data-use>${t('use')}</button>` : ''}<button class="pd-btn sec" data-discard>${t('discard')}</button>
            ${rows ? '' : `<button class="pd-link" data-skip>${t('skip')}</button>`}</div>`;
      }
      return `<label class="pd-drop"><input type="file" accept="application/pdf,image/png,image/jpeg" data-file hidden>
          <span class="pd-btn" role="button" tabindex="0" data-choose>${t('pick')}</span>
          <span class="pd-hint">${t('hint')}</span>
          ${st.samples ? `<span class="pd-chips">${SAMPLES.map((s) => `<button class="pd-chip" data-sample="${s.file}">${esc(s[lang])}</button>`).join('')}</span>`
            : `<button class="pd-link" data-samples>${t('sample')}</button>`}</label>`;
    }
    function render() {
      if (!alive) return;
      el.innerHTML = `<div class="pd"><h3 class="pd-h">${t('title')}</h3>${body()}<div class="pd-note">${t('untrusted')}</div></div>`;
      const input = el.querySelector('[data-file]');
      input?.addEventListener('change', () => { const f = input.files?.[0]; if (f) send(f, f.name); });
      el.querySelector('[data-choose]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input?.click(); } });
      el.querySelector('[data-samples]')?.addEventListener('click', (e) => { e.preventDefault(); st = { ...st, samples: true }; render(); });
      el.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); sample(b.dataset.sample); }));
      el.querySelector('[data-again]')?.addEventListener('click', () => { st = { ...st, view: 'pick' }; render(); });
      el.querySelector('[data-discard]')?.addEventListener('click', () => { st = { view: 'pick', samples: false, result: null, err: '', applied: false }; render(); });
      el.querySelector('[data-skip]')?.addEventListener('click', () => { st = { ...st, view: 'pick' }; render(); opts.onSkip?.(); });
      el.querySelector('[data-use]')?.addEventListener('click', () => {
        const x = st.result;
        st = { ...st, applied: true }; render();
        // Hand over for review only: the caller fills its form; the customer still submits it themselves.
        opts.onApply?.(x.fields.map((f) => ({ ...f })), { file_id: x.file_id, name: x.name, doc_type: x.doc_type, type_zh: x.type_zh, type_en: x.type_en, fallback: x.fallback ?? null });
      });
    }
    render();
    return { setLang(l) { lang = l === 'en' ? 'en' : 'zh'; render(); }, destroy() { alive = false; el.innerHTML = ''; } };
  }
  window.PulseDocs = { mount };
})();
