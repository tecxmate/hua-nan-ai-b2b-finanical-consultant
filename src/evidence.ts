// Deterministic evidence for staff review (CONTRACT-RELIABILITY.md, Worker §1–3). No LLM, no I/O, no imports:
// `node --experimental-strip-types` tests load it directly. Code proves what code can prove: for each key field of
// an action, find where the CUSTOMER said it, flag what disagrees or is missing, and route the item to a lane.

export type Line = { id: number; ts: string; role: string; text: string; audio_id: number | null };
export type Evidence = { field: string; value: unknown; quote: string; interaction_id: number; audio_id: number | null; ts: string };
export type Mismatch = { field: string; said: string; action: unknown };
export type Check = { id: string; label_zh?: string; label_en?: string; pass: boolean; detail?: unknown };
export type RiskFlag = { code: string; zh: string; en: string; detail?: string };

// ---------------- amounts ----------------

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_SMALL: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** Value of a numeral token such as "1.5萬", "兩萬", "一百二十萬", "3千", "20000". NaN if it is not one. */
export function parseCnNumber(tok: string): number {
  let total = 0, section = 0, num = 0, seen = false;
  const s = tok.replace(/[,，\s]/g, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      num = Number(s.slice(i, j));
      if (!Number.isFinite(num)) return Number.NaN;
      i = j - 1;
      seen = true;
    } else if (c in CN_DIGIT) {
      num = CN_DIGIT[c];
      seen = true;
    } else if (c in CN_SMALL) {
      section += (seen ? num : 1) * CN_SMALL[c];
      num = 0;
      seen = false;
    } else if (c === "萬" || c === "万") {
      total += (section + num || 1) * 1e4;
      section = num = 0;
      seen = false;
    } else if (c === "億" || c === "亿") {
      total = (total + section + num || 1) * 1e8;
      section = num = 0;
      seen = false;
    } else return Number.NaN;
  }
  return Math.round((total + section + num) * 100) / 100;
}

export type AmountHit = { value: number; raw: string; start: number; end: number };

const AMOUNT_RE =
  /(NT\$|NTD|新台幣|新臺幣|台幣|臺幣|\$)?\s?((?:\d+(?:[,，]\d{3})*(?:\.\d+)?)(?:\s?[十百千萬万億亿])*|[零〇一二兩两三四五六七八九十百千萬万億亿]+)\s?(元|塊|dollars?|NTD)?/gi;

/**
 * Every amount a line mentions, normalised: 2萬 / 2 萬元 / 兩萬 / 20,000 / NT$20000 → 20000.
 * Bare digit runs count only when they look like money: phone numbers, dates, account numbers, card digits and
 * one-time codes are skipped so they cannot pose as amounts.
 */
export function findAmounts(text: string): AmountHit[] {
  const t = text.normalize("NFKC");
  const otpLine = /驗證碼|code|otp|密碼/i.test(t);
  const hits: AmountHit[] = [];
  for (const m of t.matchAll(AMOUNT_RE)) {
    const [raw, cur, body, suffix] = m;
    const start = m.index ?? 0, end = start + raw.length;
    const hasUnit = /[十百千萬万億亿]/.test(body);
    const arabic = /^\d/.test(body);
    const value = parseCnNumber(body);
    if (!Number.isFinite(value) || value < 100) continue;
    if (!arabic && !hasUnit) continue; // lone Chinese digits are words, not amounts
    if (!arabic && !/^[零〇一二兩两三四五六七八九十]/.test(body)) continue; // 千萬別…, 萬一… are idioms
    if (arabic && !hasUnit && !cur && !suffix) {
      const digits = body.replace(/[,，]/g, "");
      const grouped = /[,，]/.test(body);
      const before = t[start - 1] ?? "", after = t[end] ?? "";
      if (/[-/:]/.test(before) || /[-/:*]/.test(after)) continue; // dates, times, account/card numbers
      if (!grouped) {
        if (digits.startsWith("0")) continue; // phone numbers, codes
        if (digits.length < 3 || digits.length > 9) continue;
        if (digits.length === 6 && otpLine) continue;
        // A line that is nothing but a 4–8 digit number is the customer reading back a code, not naming an amount.
        if (/^\s*\d{4,8}\s*$/.test(t)) continue;
        if (digits.length === 4 && /^(19|20)\d\d$/.test(digits) && /年|生日|birth/i.test(t)) continue;
      }
    }
    hits.push({ value, raw: raw.trim(), start, end });
  }
  return hits;
}

// ---------------- matching helpers ----------------

export function quoteAround(text: string, start: number, end: number, width = 40): string {
  const pad = Math.max(0, Math.floor((width - (end - start)) / 2));
  const a = Math.max(0, start - pad), b = Math.min(text.length, end + pad);
  return (a > 0 ? "…" : "") + text.slice(a, b) + (b < text.length ? "…" : "");
}

const SUFFIXES = /(股份有限公司|有限公司|企業社|工作室|公司|商行|co\.?,?\s*ltd\.?|inc\.?|ltd\.?|corp\.?)$/i;
export const normName = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "").replace(SUFFIXES, "");
const digitsOf = (s: string) => s.replace(/\D/g, "");

const CHANNEL_WORDS: Record<string, RegExp> = {
  email: /e-?mail|電子郵件|郵件|信箱|電郵/i,
  sms: /sms|簡訊|短信/i,
  app_push: /推播|push|通知|app/i,
  line: /line/i,
  messenger: /messenger|fb|臉書|facebook/i,
  cross_sell: /共同行銷|交叉行銷|子公司|cross/i,
};
const BLOCK_WORDS = /不要|不想|別再|停止|停掉|拒絕|取消|關掉|關閉|封鎖|退訂|block|stop|unsubscribe|opt.?out|no more/i;
const UNBLOCK_WORDS = /恢復|重新|開啟|打開|要收|想收|unblock|resume|opt.?in|turn on/i;

export const DISTRESS_WORDS = ["投訴", "生氣", "騙", "警察", "檢察官", "監管帳戶", "解除分期", "不要告訴"];
const DONE_CLAIM = /已(經)?(完成|轉帳|轉出|匯出|付款|支付|執行|生效|凍結|變更|更新|取消)|辦好了|完成了|has been (paid|sent|transferred|done|completed|updated)|\b(done|completed)\b/i;
const NOT_DONE = /尚未|還沒|待|審核|核准後|確認後|pending|not yet|review|approve/i;

const PAYMENT_ACTIONS = new Set(["pay_supplier", "transfer_funds", "pay_card_bill"]);
/** Free-text params are the agent's own words; only fields the customer would have said are checked. */
const KEY_FIELDS = ["amount", "payee", "payee_account", "to_account", "from_account", "card_no", "deposit_id", "source", "changes"];

// ---------------- evidence + mismatches ----------------

export function buildEvidence(
  params: Record<string, unknown>,
  lines: Line[],
): { evidence: Evidence[]; mismatches: Mismatch[]; missing_evidence: string[]; fields: string[] } {
  const said = lines.filter((l) => l.role === "customer");
  const evidence: Evidence[] = [], mismatches: Mismatch[] = [], missing: string[] = [], fields: string[] = [];
  const ev = (field: string, value: unknown, l: Line, s: number, e: number) => {
    // Offsets are on the NFKC text; quote the customer's own characters when normalising kept the length.
    const n = l.text.normalize("NFKC");
    evidence.push({ field, value, quote: quoteAround(n.length === l.text.length ? l.text : n, s, e), interaction_id: l.id, audio_id: l.audio_id, ts: l.ts });
  };

  for (const field of KEY_FIELDS) {
    const v = params[field];
    if (v == null || v === "") continue;

    if (field === "amount") {
      const want = Number(v);
      if (!Number.isFinite(want)) continue;
      fields.push(field);
      const other: AmountHit[] = [];
      let found = false;
      for (const l of said) {
        for (const h of findAmounts(l.text)) {
          if (Math.abs(h.value - want) < 0.005) {
            ev(field, want, l, h.start, h.end);
            found = true;
          } else other.push(h);
        }
      }
      if (!found && other.length) {
        mismatches.push({ field, said: other.map((h) => `${h.raw} (${h.value})`).join(", "), action: want });
      } else if (!found) missing.push(field);
      continue;
    }

    if (field === "changes" && typeof v === "object" && !Array.isArray(v)) {
      for (const [k, on] of Object.entries(v as Record<string, unknown>)) {
        const f = `changes.${k}`;
        fields.push(f);
        const chan = k.replace(/^block_/, "");
        const re = CHANNEL_WORDS[chan];
        const hit = re ? said.map((l) => ({ l, m: l.text.normalize("NFKC").match(re) })).filter((x) => x.m) : [];
        if (!hit.length) {
          missing.push(f);
          continue;
        }
        let agreed = false;
        const disagree: string[] = [];
        for (const { l, m } of hit) {
          const t = l.text.normalize("NFKC");
          const wantsBlock = BLOCK_WORDS.test(t), wantsOpen = UNBLOCK_WORDS.test(t);
          const saysOn = wantsBlock && !wantsOpen ? true : wantsOpen && !wantsBlock ? false : null;
          if (saysOn === null || saysOn === Boolean(on)) {
            ev(f, on, l, m!.index ?? 0, (m!.index ?? 0) + m![0].length);
            agreed = true;
          } else disagree.push(quoteAround(t, m!.index ?? 0, (m!.index ?? 0) + m![0].length));
        }
        if (!agreed && disagree.length) mismatches.push({ field: f, said: disagree.join(" / "), action: on });
      }
      continue;
    }

    // Text identifiers: names by normalised substring, account/card numbers by their digits (last 4 at least).
    const s = String(v);
    fields.push(field);
    let found = false;
    const isNumberish = /\d{4}/.test(s) && /^[\d\s*\-xX]+$/.test(s);
    for (const l of said) {
      const t = l.text.normalize("NFKC");
      if (isNumberish) {
        const d = digitsOf(s);
        const tail = d.slice(-4);
        const i = d.length >= 8 && t.replace(/\D/g, "").includes(d) ? t.indexOf(d.slice(0, 4)) : t.indexOf(tail);
        if (tail && i >= 0) {
          ev(field, s, l, i, i + Math.max(4, d.length >= 8 ? d.length : 4));
          found = true;
        }
      } else {
        const want = normName(s);
        if (want.length < 2) continue;
        const flat = t.toLowerCase();
        let i = flat.indexOf(s.toLowerCase());
        let len = s.length;
        if (i < 0 && normName(t).includes(want)) {
          i = flat.replace(/\s+/g, "").indexOf(want);
          len = want.length;
        }
        if (i >= 0) {
          ev(field, s, l, i, i + len);
          found = true;
        }
      }
    }
    if (!found) missing.push(field);
  }
  return { evidence, mismatches, missing_evidence: missing, fields };
}

// ---------------- risk flags + lane ----------------

export function ageOn(birthday: string | null | undefined, today: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthday ?? "");
  if (!m) return null;
  const [y, mo, d] = today.split("-").map(Number);
  let age = y - Number(m[1]);
  if (mo < Number(m[2]) || (mo === Number(m[2]) && d < Number(m[3]))) age--;
  return age;
}

export function riskFlags(input: {
  action: string;
  params: Record<string, unknown>;
  lines: Line[];
  since?: string | null;
  pending: boolean;
  priorPaymentsToPayee: number | null;
  customerAge: number | null;
  checks: Check[];
}): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const { action, params, lines } = input;
  if (PAYMENT_ACTIONS.has(action)) {
    const unregistered = input.checks.some((c) => c.id === "payee_registered" && !c.pass);
    if (input.priorPaymentsToPayee === 0 || unregistered) {
      flags.push({ code: "first_payment_to_payee", zh: "首次付款給此收款人", en: "First payment to this payee", detail: String(params.payee ?? params.to_account ?? "") });
    }
  }
  const amount = Number(params.amount);
  if (Number.isFinite(amount) && amount >= 100_000) {
    flags.push({ code: "large_amount", zh: "金額 ≥ 10 萬", en: "Amount ≥ 100k", detail: String(amount) });
  }
  if (input.customerAge != null && input.customerAge >= 65) {
    flags.push({ code: "senior_customer", zh: "高齡關懷（65 歲以上）", en: "Customer aged 65+", detail: String(input.customerAge) });
  }
  const words = new Set<string>();
  for (const l of lines) if (l.role === "customer") for (const w of DISTRESS_WORDS) if (l.text.includes(w)) words.add(w);
  if (words.size) flags.push({ code: "distress_words", zh: "客戶用語含警訊", en: "Distress or scam words", detail: [...words].join("、") });
  if (input.pending) {
    const claim = lines.find((l) => l.role === "agent" && (!input.since || l.ts >= input.since) && DONE_CLAIM.test(l.text) && !NOT_DONE.test(l.text));
    if (claim) flags.push({ code: "agent_contradicts_gateway", zh: "AI 回覆與閘道結果不符（聲稱已完成）", en: "Agent claimed done while pending", detail: quoteAround(claim.text, 0, Math.min(claim.text.length, 40)) });
  }
  return flags;
}

export function laneOf(x: { checks: Check[]; mismatches: Mismatch[]; missing_evidence: string[]; flags: RiskFlag[] }): {
  lane: "fast" | "full";
  lane_reasons: string[];
} {
  const r: string[] = [];
  if (!x.checks.length) r.push("無閘道檢核紀錄 No gateway checks recorded");
  for (const c of x.checks) if (!c.pass) r.push(`檢核未過 Check failed: ${c.label_zh ?? c.id}${c.label_en ? ` / ${c.label_en}` : ""}`);
  for (const m of x.mismatches) r.push(`不一致 Mismatch: ${m.field} 客戶說 said ${m.said} ≠ 動作 action ${JSON.stringify(m.action)}`);
  for (const f of x.missing_evidence) r.push(`缺少佐證 No evidence in what the customer said: ${f}`);
  for (const f of x.flags) r.push(`風險 Risk: ${f.zh} · ${f.en}${f.detail ? ` (${f.detail})` : ""}`);
  return { lane: r.length ? "full" : "fast", lane_reasons: r };
}
