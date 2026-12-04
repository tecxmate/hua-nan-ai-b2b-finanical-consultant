/* 5P credit readiness interview. Self-contained (own styles, no globals besides window.Pulse5P).
   window.Pulse5P.mount(el, {sid, lang: 'zh'|'en', onChange(state)}) → {refresh(), destroy()}
   Five bars (People, Purpose, Payment, Protection, Perspective) with %, then ONE question at a time from GET /api/5p;
   answers go to POST /api/5p/answer and the bars re-render. "Attach a document instead" mounts window.PulseDocs.
   Readiness is "what the officer needs is on file", never a score or an approval probability. 聯徵 is never asked. */
(() => {
  const CSS = `
.p5{font:inherit;color:var(--ink,#1a1a2e);display:flex;flex-direction:column;gap:14px}
.p5-h{font-size:18px;font-weight:700;margin:0}
.p5-bars{display:flex;flex-direction:column;gap:10px}
.p5-row{display:grid;grid-template-columns:7.5em 1fr 3.2em;align-items:center;gap:10px;font-size:16px}
.p5-lab{font-weight:600}
.p5-track{display:block;height:16px;border-radius:999px;background:var(--surface-2,#eef0f4);overflow:hidden}
.p5-fill{display:block;height:100%;border-radius:999px;background:var(--purple,#5b3df5);transition:width .4s ease}
.p5-fill.full{background:var(--success,#1f9d55)}
.p5-pct{text-align:right;font-variant-numeric:tabular-nums;font-weight:700}
.p5-q{border:1px solid var(--border,#e2e4ea);border-radius:var(--r-md,14px);padding:16px;background:var(--card,#fff);display:flex;flex-direction:column;gap:12px}
.p5-qp{font-size:13px;color:var(--ink-3,#777);text-transform:uppercase;letter-spacing:.04em}
.p5-qt{font-size:20px;font-weight:700;line-height:1.3}
.p5-in{font-size:20px;padding:12px 14px;border:1px solid var(--border-md,#cfd3dc);border-radius:12px;width:100%;box-sizing:border-box}
.p5-unit{display:flex;gap:8px;align-items:center;font-size:16px}
.p5-chips{display:flex;flex-wrap:wrap;gap:8px}
.p5-chip{min-height:44px;padding:8px 16px;border-radius:999px;border:1px solid var(--border-md,#cfd3dc);background:var(--card,#fff);font-size:17px;cursor:pointer}
.p5-chip[aria-pressed=true]{background:var(--purple-tint,#ece8ff);border-color:var(--purple,#5b3df5);color:var(--purple-dark,#3a22b8);font-weight:700}
.p5-act{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.p5-btn{min-height:48px;padding:10px 22px;border-radius:999px;border:0;background:var(--purple,#5b3df5);color:#fff;font-size:17px;font-weight:700;cursor:pointer}
.p5-btn[disabled]{opacity:.45;cursor:default}
.p5-link{background:none;border:0;color:var(--purple,#5b3df5);font-size:15px;text-decoration:underline;cursor:pointer;padding:8px 4px}
.p5-err{color:var(--danger,#c0392b);font-size:14px}
.p5-note{font-size:13px;color:var(--ink-3,#777);line-height:1.4}
.p5-done{font-size:18px;font-weight:700;color:var(--positive-text,#1f7a45)}
.p5-docs{margin-top:4px}`;
  const T = {
    zh: { title: '融資準備度', next: '下一步', attach: '改附文件', back: '改用回答', done: '資料都齊了，行員會接手審件。', err: '沒有存到，請再試一次', skip: '略過', again: '回到略過的問題',
      jcic: '聯徵：由行員於授權後查詢', load: '讀取中…', fail: '暫時讀不到', amt: '例如 1,000,000' },
    en: { title: 'Loan readiness', next: 'Next', attach: 'Attach a document instead', back: 'Answer instead', done: 'Everything is on file; an officer takes it from here.', err: 'Not saved, please try again', skip: 'Skip', again: 'Back to skipped questions',
      jcic: 'Credit bureau: checked by bank staff after your authorisation', load: 'Loading…', fail: 'Not available right now', amt: 'e.g. 1,000,000' },
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); };

  function mount(el, opts = {}) {
    style();
    const sid = opts.sid || 'pulse';
    let lang = opts.lang === 'en' ? 'en' : 'zh';
    const t = (k) => T[lang][k];
    const L = (o, base) => (o ? o[`${base}_${lang}`] ?? o[`${base}_zh`] ?? '' : '');
    let state = null, choice = null, mode = 'ask', err = '', busy = false, skipped = new Set(), docsHandle = null, alive = true;

    const api = async (path, body) => {
      const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error || j.detail || String(r.status));
      return j;
    };
    const load = async () => {
      try { state = await api(`/api/5p?sid=${encodeURIComponent(sid)}`); err = ''; } catch { err = t('fail'); }
      render(); opts.onChange?.(state);
    };
    const answer = async (key, value, docId) => {
      busy = true; render();
      try {
        state = await api('/api/5p/answer', { sid, key, value, ...(docId ? { doc_id: docId } : {}) });
        choice = null; err = ''; mode = 'ask';
        opts.onChange?.(state);
      } catch { err = t('err'); }
      busy = false; render();
    };
    // "Skip" only moves a question to the back for this visit; nothing is stored, so it stays missing (unknown).
    const current = () => (state?.queue || []).find((q) => !skipped.has(q.key)) || null;

    function bars() {
      return `<div class="p5-bars" role="list">${(state?.ps || []).map((p) => `
        <div class="p5-row" role="listitem" aria-label="${esc(L(p, 'label'))} ${p.readiness}%">
          <span class="p5-lab">${esc(L(p, 'label'))}</span>
          <span class="p5-track"><span class="p5-fill${p.readiness >= 100 ? ' full' : ''}" style="width:${p.readiness}%"></span></span>
          <span class="p5-pct">${p.readiness}%</span>
        </div>`).join('')}</div>`;
    }
    function question(n) {
      const pLabel = state.ps.find((p) => p.p === n.p);
      const pl = L(pLabel, 'label'), il = L(n, 'label');
      const head = `<div class="p5-qp">${esc(pl)}${il !== pl ? ` · ${esc(il)}` : ''}</div><div class="p5-qt">${esc(L(n, 'question'))}</div>`;
      if (mode === 'doc' || !n.input) {
        return `<div class="p5-q">${head}<div class="p5-docs" data-docs></div>
          <div class="p5-act">${n.input ? `<button class="p5-link" data-back>${t('back')}</button>` : ''}<button class="p5-link" data-skip>${t('skip')}</button></div></div>`;
      }
      const inp = n.input.type === 'number'
        ? `<label class="p5-unit"><input class="p5-in" data-num inputmode="numeric" placeholder="${esc(t('amt'))}" value="${esc(choice ?? '')}"><span>${esc(n.input[`unit_${lang}`])}</span></label>`
        : `<div class="p5-chips">${n.input.options.map((o) => `<button class="p5-chip" data-opt="${esc(o.value)}" aria-pressed="${choice === o.value}">${esc(o[lang])}</button>`).join('')}</div>`;
      return `<div class="p5-q">${head}${inp}${err ? `<div class="p5-err">${esc(err)}</div>` : ''}
        <div class="p5-act"><button class="p5-btn" data-next ${busy || choice == null || choice === '' ? 'disabled' : ''}>${t('next')}</button>
        ${n.doc ? `<button class="p5-link" data-doc>${t('attach')}</button>` : `<button class="p5-link" data-skip>${t('skip')}</button>`}</div></div>`;
    }
    function render() {
      if (!alive) return;
      docsHandle?.destroy?.(); docsHandle = null;
      if (!state) { el.innerHTML = `<div class="p5"><p class="p5-note">${err ? esc(err) : t('load')}</p></div>`; return; }
      const n = current();
      el.innerHTML = `<div class="p5"><h3 class="p5-h">${t('title')}</h3>${bars()}
        ${n ? question(n) : state.remaining ? `<button class="p5-link" data-again>${t('again')}</button>` : `<div class="p5-done">${t('done')}</div>`}
        <p class="p5-note">${t('jcic')}<br>${esc(L(state, 'note'))}</p></div>`;
      el.querySelector('[data-again]')?.addEventListener('click', () => { skipped = new Set(); render(); });
      if (!n) return;
      const num = el.querySelector('[data-num]');
      num?.addEventListener('input', () => { choice = num.value.replace(/[^\d.]/g, ''); el.querySelector('[data-next]').disabled = busy || !choice; });
      num?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && choice) answer(n.key, choice); });
      el.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { choice = b.dataset.opt; render(); }));
      el.querySelector('[data-next]')?.addEventListener('click', () => answer(n.key, choice));
      el.querySelector('[data-doc]')?.addEventListener('click', () => { mode = 'doc'; render(); });
      el.querySelector('[data-back]')?.addEventListener('click', () => { mode = 'ask'; render(); });
      el.querySelector('[data-skip]')?.addEventListener('click', () => { skipped.add(n.key); mode = 'ask'; choice = null; render(); });
      const slot = el.querySelector('[data-docs]');
      if (slot) {
        if (window.PulseDocs?.mount) {
          docsHandle = window.PulseDocs.mount(slot, { sid, lang, docType: n.doc,
            onApply: (fields, info) => answer(n.key, info?.type_zh ? `${info.type_zh}` : 'doc', info?.file_id) });
        } else slot.innerHTML = `<p class="p5-note">${t('fail')}</p>`;
      }
    }

    render(); load();
    return {
      refresh: load,
      setLang(l) { lang = l === 'en' ? 'en' : 'zh'; render(); },
      destroy() { alive = false; docsHandle?.destroy?.(); el.innerHTML = ''; },
    };
  }
  window.Pulse5P = { mount };
})();
