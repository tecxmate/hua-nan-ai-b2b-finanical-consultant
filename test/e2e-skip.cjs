// Run against a dev server: node test/e2e-skip.cjs [base-url]  (Playwright must be installed). Owner rule: Skip never blocks.
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787';
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const lang of ['en', 'zh']) {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.addInitScript(l => localStorage.setItem('lang', l), lang);
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/'); await p.waitForSelector('.st-skip', { timeout: 15000 });
    const seen = [];
    for (let i = 0; i < 6; i++) { seen.push(await p.textContent('.st-h').catch(() => '?')); await p.click('.st-skip'); await p.waitForTimeout(250); }
    await p.waitForTimeout(2500);
    out['skip6-' + lang] = { seen, receipt: await p.textContent('.st-receipt').catch(() => null), banners: await p.$$eval('.ws-err', x => x.length), errs };
    await c.close();
  }
  // fresh → tap the Account dot → Pre-fill: must work with no error
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.addInitScript(() => localStorage.setItem('lang', 'en'));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + '/'); await p.waitForSelector('#st-agree', { timeout: 15000 });
  await p.click('.st-dot[data-step="acct"]'); await p.waitForTimeout(400);
  await p.click('#st-acct-load'); await p.waitForTimeout(4000);
  out.jump = { h: await p.textContent('.st-h'), form: !!(await p.$('[data-ef="acct.capital"]')), banners: await p.$$eval('.ws-err', x => x.map(e => e.textContent)), errs };

  console.log(JSON.stringify(out, null, 1)); await b.close();
  const bad = ['skip6-en', 'skip6-zh'].some(k => !/All done|全部完成/.test(out[k].receipt || '') || out[k].banners || out[k].errs.length) || !out.jump.form || out.jump.banners.length || out.jump.errs.length;
  process.exit(bad ? 1 : 0);
})();
