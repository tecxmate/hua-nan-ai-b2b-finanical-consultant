// Pure helpers for the three roles (staff, customer, mcp), IP keys and argument limits. No Cloudflare imports, so
// `node --experimental-strip-types` tests load it directly (test/worker.test.mjs).

export type Role = "staff" | "customer" | "mcp";
export type Auth = { role: Role; tenant: string };
export const TENANT_RE = /^[0-9a-f]{16}$/;
export const TOKEN_RE = /^[0-9a-f]{32}$/;
export const MAX_ARG = 2000; // longest string a tool argument may carry (M5)

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** The credential for one role on one tenant: HMAC-SHA256(IP_SALT, "<role>:<tenant>"), 128 bits. */
export async function roleToken(salt: string, role: Role, tenant: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(`fdb-role:${salt}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${role}:${tenant}`))).slice(0, 32);
}

/** Constant-time string compare. */
export function same(a: string, b: string): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

/** "<tenant>.<token>" for `role`, or null if the token is wrong. */
export async function checkPair(salt: string, role: Role, pair: string | null): Promise<string | null> {
  // "<tenant>.<token>" or the same 48 hex characters without the dot (what links carry: plain hex survives any parser)
  const v = pair ?? "";
  const [tenant, tok] = /^[0-9a-f]{48}$/.test(v) ? [v.slice(0, 16), v.slice(16)] : v.split(".");
  if (!TENANT_RE.test(tenant ?? "") || !TOKEN_RE.test(tok ?? "")) return null;
  return same(tok, await roleToken(salt, role, tenant)) ? tenant : null;
}

/** What the customer role may call. Everything else under /api/ is staff-only. */
export const CUSTOMER_ROUTES: [string, RegExp][] = [
  ["POST", /^\/api\/chat$/],
  ["POST", /^\/api\/audio$/],
  ["GET", /^\/api\/approvals\/pending$/],
  ["POST", /^\/api\/(approve|reject)\/\d+$/],
  ["GET", /^\/api\/messages$/],
  ["GET", /^\/api\/whoami$/],
  ["POST", /^\/api\/tts$/],
  // The SME case tracker (service plan steps only; the bank-side credit view is in /api/console, which stays staff-only).
  ["GET", /^\/api\/case$/],
  // Structured forms in the customer workspace (the tool allow-list and per-IP limit are in index.ts).
  ["POST", /^\/api\/form\/[a-z_]{1,64}$/],
  // "Skip this step" (示範略過): advances a failed step with the seeded demo data.
  ["POST", /^\/api\/skip$/],
  // PULSE customer side: the digital twin and the A/B/C options (no grade, limit or JCIC). rm/portfolio stay staff-only.
  ["GET", /^\/api\/pulse\/(twin|options)$/],
  // The 5P readiness interview and document reading in /pulse (the bank-side record is in /api/interactions).
  ["GET", /^\/api\/5p$/],
  ["POST", /^\/api\/5p\/answer$/],
  ["POST", /^\/api\/file$/],
  ["GET", /^\/api\/file\/\d+$/],
  // The anonymous check-up (/check). Its totals (/api/checkup/stats) are bank-side, so they stay staff-only.
  ["POST", /^\/api\/checkup$/],
  // A test customer from /new (a joined phone may add one to the bank it joined).
  ["POST", /^\/api\/custom-customer$/],
];
export const customerMay = (method: string, path: string) => CUSTOMER_ROUTES.some(([m, re]) => m === method && re.test(path));

/** Any string anywhere in a tool's arguments longer than MAX_ARG? */
export function tooLong(v: unknown, depth = 0): boolean {
  if (typeof v === "string") return v.length > MAX_ARG;
  if (depth > 8) return true;
  if (Array.isArray(v)) return v.length > 200 || v.some((x) => tooLong(x, depth + 1));
  if (v && typeof v === "object") return Object.entries(v).some(([k, x]) => k.length > 100 || tooLong(x, depth + 1));
  return false;
}

/** IPv4 as is; IPv6 by its /64 (M4): one subscriber usually owns a whole /64, so per-address caps are trivially dodged. */
export function ipKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.toLowerCase().split("%")[0].split("::");
  const h = head ? head.split(":") : [];
  const t = ip.includes("::") && tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return `${groups.slice(0, 4).map((g) => (g || "0").replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
