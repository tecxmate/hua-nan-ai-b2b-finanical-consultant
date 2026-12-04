// One language at a time (owner rule): with the English toggle on, no card shows Chinese, except proper nouns
// (registered company / person / merchant names, which stay as registered). Renders every template through the real
// browser renderer (public/common.js + public/cards.js) in a stub DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { memoryDb } from "./sqlite-adapter.mjs";
import * as rt from "../src/domain/runtime.ts";

const T0 = new Date("2026-12-04T03:00:00Z");
const CJK = /[㐀-鿿（）：；、。「」]/;

function renderer(lang) {
  const el = () => null;
  const doc = { getElementById: el, querySelector: el, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, dataset: {} }),
    documentElement: { dataset: {}, lang: "", setAttribute() {}, classList: { toggle() {} } }, body: { classList: { toggle() {}, add() {}, remove() {} }, appendChild() {}, prepend() {}, insertAdjacentHTML() {} }, title: "" };
  const ctx = { document: doc, localStorage: { getItem: (k) => (k === "lang" ? lang : null), setItem() {}, removeItem() {} },
    navigator: { language: lang }, location: { search: "", origin: "http://x" }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, dispatchEvent() {}, CustomEvent: class {}, Intl, console, setTimeout, clearTimeout, requestAnimationFrame: () => 0 };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ["public/common.js", "public/cards.js"]) vm.runInContext(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), ctx, { filename: f });
  return ctx.window.Cards;
}

function allCards() {
  const db = memoryDb(); rt.resetAll(db, T0);
  const out = [];
  const ex = (sid, name, args = {}) => {
    const r = rt.execute(db, sid, name, args, T0);
    const c = rt.cardFor(db, sid, name, r.output, T0);
    if (c) out.push({ tool: name, card: c });
    return r.output;
  };
  const sign = (sid, phone, birthday) => {
    ex(sid, "verify_identity", { phone, birthday });
    const code = String(db.all("SELECT body FROM sms ORDER BY id DESC")[0].body).match(/(\d{6})/)[1];
    ex(sid, "confirm_otp", { code });
  };
  sign("a", "0922555777", "1983-09-17"); // 旭日 (SME journey)
  ex("a", "start_business_checkup", { consent_confirmed: true });
  for (const n of ["get_cashflow_forecast", "business_health_report", "create_service_plan", "get_service_plan", "precheck_sme_loan", "prepare_fx_remittance", "get_credit_factors"]) ex("a", n);
  sign("b", "0911666888", "1975-02-20"); // 北辰 (external profile)
  ex("b", "gather_external_profile");
  sign("c", "0912345678", "1988-03-14"); // 林美玲 (retail)
  for (const n of ["list_accounts", "get_transactions"]) ex("c", n);
  // the bank-side credit view
  const snap = rt.consoleSnapshot(db, T0);
  for (const v of snap.sme_cases ?? []) if (v.credit && !v.credit.error) out.push({ tool: "console", card: { template: "credit_view", data: { ...v.credit, variant: "bank" } } });
  return { out, db };
}

/** Proper nouns that stay as registered in either language. */
function allowList(db) {
  const names = new Set();
  for (const r of db.all("SELECT company, representative FROM company_profiles")) { names.add(String(r.company)); names.add(String(r.representative)); }
  for (const r of db.all("SELECT name FROM customers")) names.add(String(r.name));
  for (const r of db.all("SELECT DISTINCT merchant FROM txns")) names.add(String(r.merchant));
  for (const r of db.all("SELECT DISTINCT supplier FROM fx_invoices")) names.add(String(r.supplier));
  for (const r of db.all("SELECT DISTINCT counterparty FROM invoices")) names.add(String(r.counterparty));
  return [...names].filter(Boolean).sort((a, b) => b.length - a.length);
}

test("EN mode: no Chinese on any card outside proper nouns", () => {
  const Cards = renderer("en");
  const { out, db } = allCards();
  const allow = allowList(db);
  const templates = new Set(out.map((o) => o.card.template));
  for (const tpl of ["cashflow_chart", "health_report", "loan_precheck", "fx_remittance", "service_plan", "credit_view", "external_profile", "account_summary", "transactions_table"]) {
    assert.ok(templates.has(tpl), `template ${tpl} was rendered`);
  }
  const bad = [];
  for (const { tool, card } of out) {
    let text = Cards.html(card).replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");
    for (const n of allow) text = text.split(n).join(" ");
    const hits = text.split(/\s{2,}|\n/).map((s) => s.trim()).filter((s) => CJK.test(s));
    if (hits.length) bad.push(`${card.template} (${tool}): ${hits.slice(0, 6).join(" | ")}`);
  }
  assert.deepEqual(bad, []);
});
