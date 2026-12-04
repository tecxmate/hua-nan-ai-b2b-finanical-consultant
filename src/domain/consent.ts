// Data-sharing consents (gateway.py consent section). Kept separate so bank/sme can use it without an import cycle.
import type { Ctx, Row } from "./util.ts";
import { all, nowIso, one, parseTpe, pyDumps, run, shift, tpeIso } from "./util.ts";

export function consentRow(ctx: Ctx, r: Row): Row {
  const d: Row = { ...r };
  d.scopes = JSON.parse(String(d.scopes));
  d.active = d.revoked === null && parseTpe(String(d.expires)) > ctx.now.getTime();
  d.label = "開放銀行（第二階段 消費者資訊查詢）授權連結 — 他行（示範）";
  d.revoke_note = "隨時可於設定中取消連結 (revocable at any time; effective immediately)";
  return d;
}

export function consentValid(ctx: Ctx, customerId: string | null, source: string, scope: string): boolean {
  const rows = all(ctx, "SELECT * FROM consents WHERE customer_id=? AND source=? AND revoked IS NULL", customerId, source);
  return rows.some((r) => {
    const c = consentRow(ctx, r);
    return c.active === true && (c.scopes as string[]).includes(scope);
  });
}

export function listConsents(ctx: Ctx, customerId: string | null): Row[] {
  return all(ctx, "SELECT * FROM consents WHERE customer_id=? ORDER BY id", customerId).map((r) => consentRow(ctx, r));
}

export function grantConsent(ctx: Ctx, customerId: string | null, source: string, scopes: string[], purpose: unknown, days = 365): Row {
  const now = nowIso(ctx);
  // a new grant supersedes the old one
  run(ctx, "UPDATE consents SET revoked=? WHERE customer_id=? AND source=? AND revoked IS NULL", now, customerId, source);
  const { lastId } = run(
    ctx,
    "INSERT INTO consents (customer_id, source, scopes, purpose, granted, expires, revoked) VALUES (?,?,?,?,?,?,NULL)",
    customerId, source, pyDumps(scopes), purpose == null ? null : String(purpose), now,
    tpeIso(shift(ctx.now, Math.trunc(days) * 86400000)),
  );
  return consentRow(ctx, one(ctx, "SELECT * FROM consents WHERE id=?", lastId) as Row);
}

export function revokeConsent(ctx: Ctx, customerId: string | null, source: unknown): Row {
  const n = run(ctx, "UPDATE consents SET revoked=? WHERE customer_id=? AND source=? AND revoked IS NULL",
    nowIso(ctx), customerId, source as string).changes;
  return { source, revoked: n > 0, revoked_count: n };
}
