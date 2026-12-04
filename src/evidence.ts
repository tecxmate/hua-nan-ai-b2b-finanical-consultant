// Deterministic evidence for staff review (CONTRACT-RELIABILITY.md, Worker §1–3). No LLM, no I/O, no imports:
// `node --experimental-strip-types` tests load it directly. Code proves what code can prove: for each key field of
// an action, find where the CUSTOMER said it, flag what disagrees or is missing, and route the item to a lane.

export type Line = { id: number; ts: string; role: string; text: string; audio_id: number | null };
/** verified=false when the line came from an external agent's own transcript (role customer_reported), not our chat. */
export type Evidence = { field: string; value: unknown; quote: string; interaction_id: number; audio_id: number | null; ts: string; verified: boolean };
/** Lines that report what the customer said: our own chat (customer) and an external agent's log (customer_reported). */
export const isCustomerLine = (l: { role: string }) => l.role === "customer" || l.role === "customer_reported";
export const UNVERIFIED_REASON = "證據來自外部代理轉述 Evidence comes from an external agent's own transcript";
/** said = the customer's own words (a short quote), said_values = the amounts in them, from the line that counts. */
export type Mismatch = { field: string; said: string; action: unknown; said_values?: number[]; interaction_id?: number };
export type Check = { id: string; label_zh?: string; label_en?: string; pass: boolean; detail?: unknown };
export type RiskFlag = { code: string; zh: string; en: string; detail?: string };

// ---------------- amounts ----------------

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_SMALL: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** Value of a numeral token such as "1.5萬", "兩萬", "一百二十萬", "3千", "2萬5", "20000". NaN if it is not one. */
export function parseCnNumber(tok: string): number {
  let total = 0, section = 0, num = 0, seen = false;
  let lastUnit = 0; // the unit just before a trailing lone digit: 兩萬五 = 25000, 三千五 = 3500, 一百二 = 120
  let trailingSingle = false, sawZero = false;
  const s = tok.replace(/[,，\s]/g, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const run = s.slice(i, j);
      num = Number(run);
      if (!Number.isFinite(num)) return Number.NaN;
      trailingSingle = run.length === 1;
      i = j - 1;
      seen = true;
    } else if (c in CN_DIGIT) {
      num = CN_DIGIT[c];
      if (num === 0) sawZero = true;
      trailingSingle = num !== 0;
      seen = true;
    } else if (c in CN_SMALL) {
      section += (seen ? num : 1) * CN_SMALL[c];
      lastUnit = CN_SMALL[c];
      num = 0;
      seen = trailingSingle = false;
    } else if (c === "萬" || c === "万") {
      total += (section + num || 1) * 1e4;
      lastUnit = 1e4;
      section = num = 0;
      seen = trailingSingle = false;
    } else if (c === "億" || c === "亿") {
      total = (total + section + num || 1) * 1e8;
      lastUnit = 1e8;
      section = num = 0;
      seen = trailingSingle = false;
    } else return Number.NaN;
  }
  // Colloquial abbreviation: a lone digit right after a unit is one unit down (2萬5 = 25000), unless 零 marks a gap.
  if (seen && trailingSingle && lastUnit >= 100 && !sawZero) num *= lastUnit / 10;
  return Math.round((total + section + num) * 100) / 100;
}

export type AmountHit = { value: number; raw: string; start: number; end: number };

const CN_NUM = "零〇一二兩两三四五六七八九十百千萬万億亿";
const AMOUNT_RE = new RegExp(
  String.raw`(NT\$|NTD|TWD|US\$|新台幣|新臺幣|台幣|臺幣|\$)?\s?` +
    String.raw`((?:\d+(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s?[${CN_NUM}]|\d)*|[${CN_NUM}]+)` +
    String.raw`(\s?(?:k|thousand|million|mil|mn|m|bn|billion)\b)?` +
    String.raw`\s?(元|塊|dollars?|NTD|TWD|美元|美金|USD)?`,
  "gi",
);
const MULT: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, mn: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };
/** Words right before a number that make it an identifier, not money. */
const ID_BEFORE = /(尾號|末四碼|後四碼|末碼|卡號|帳號|戶號|編號|單號|發票|訂單|電話|手機|分機|統編|代碼|代號|銀行|bank\s*code|ending|card|account|acct|invoice|order|no\.?|#)\s*(是|為|:|：)?\s*$/i;
/** Words right after a number that make it an identifier: 812 台新銀行, 999 銀行. */
const ID_AFTER = /^\s*(?:(?![給到至向轉匯付])[\u4e00-\u9fff]){0,4}(銀行|分行)|^\s*[a-z]*\s*bank\b/i;

/**
 * Mask phone numbers written in groups (0912 345 678, +886 912-345-678, 02-2345-6789) with '#', keeping offsets,
 * so their groups can't pose as three separate amounts.
 */
function maskPhones(t: string): string {
  return t.replace(/\+?\d[\d \-()]{6,}\d/g, (m) => (m.replace(/\D/g, "").length >= 8 && /[ \-()+]/.test(m) ? "#".repeat(m.length) : m));
}

/**
 * Every amount a line mentions, normalised: 2萬 / 2 萬元 / 兩萬 / 20,000 / NT$20000 / 20k → 20000.
 * Bare digit runs count only when they look like money: phone numbers, dates, account numbers, card digits and
 * one-time codes are skipped so they cannot pose as amounts.
 */
export function findAmounts(text: string): AmountHit[] {
  const orig = text.normalize("NFKC");
  const t = maskPhones(orig);
  const otpLine = /驗證碼|簡訊碼|認證碼|\bcode\b|\botp\b|密碼/i.test(t);
  const shortLine = t.replace(/\s/g, "").length <= 14;
  const hits: AmountHit[] = [];
  for (const m of t.matchAll(AMOUNT_RE)) {
    const [raw, cur, body0, mult, suffix] = m;
    if (!body0) continue;
    const start = m.index ?? 0, end = start + raw.length;
    const body = body0.trim();
    const hasUnit = /[十百千萬万億亿]/.test(body);
    const arabic = /^\d/.test(body);
    let value = parseCnNumber(body);
    if (mult) {
      if (!arabic || hasUnit) continue;
      value *= MULT[mult.trim().toLowerCase()];
    }
    if (!Number.isFinite(value) || value < 100) continue;
    if (!arabic && !hasUnit) continue; // lone Chinese digits are words, not amounts
    if (!arabic && !/^[零〇一二兩两三四五六七八九十]/.test(body)) continue; // 千萬別…, 萬一…, 萬事達 are not amounts
    const before = t.slice(Math.max(0, start - 12), start);
    if (!cur && !hasUnit && !mult && (ID_BEFORE.test(before) || ID_AFTER.test(t.slice(end)))) continue; // 尾號 8812, 銀行代碼 999
    if (arabic && !hasUnit && !cur && !suffix && !mult) {
      const digits = body.replace(/,/g, "");
      const grouped = /,/.test(body);
      const b1 = t[start - 1] ?? "", a1 = t[end] ?? "";
      // dates, times, account/card numbers, decimals of a date (2026.12.04), percentages, ordinals
      if (/[-/:.#]/.test(b1) || /[-/:*.#%]/.test(a1) || /^[年月日號号點点歲岁次期%]/.test(t.slice(end).trimStart())) continue;
      if (!grouped) {
        if (digits.startsWith("0")) continue; // phone numbers, codes
        if (digits.length < 3 || digits.length > 9) continue;
        if (digits.length === 6 && (otpLine || shortLine)) continue; // reading back a 6-digit one-time code
        // A line that is nothing but a 4–8 digit number is the customer reading back a code, not naming an amount.
        if (/^\s*\d{4,8}\s*$/.test(t)) continue;
        if (digits.length === 4 && /^(19|20)\d\d$/.test(digits) && /年|生日|birth|born|出生/i.test(t)) continue;
      }
    }
    hits.push({ value, raw: orig.slice(start, end).trim(), start, end });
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
  app_push: /推播|\bpush\b|app\s?通知|\bapp\b/i,
  line: /\bline\b|賴/i,
  messenger: /messenger|\bfb\b|臉書|facebook/i,
  cross_sell: /共同行銷|交叉行銷|子公司|cross.?sell/i,
};
const BLOCK_WORDS = /不要|不想|別再|停止|停掉|拒絕|取消|關掉|關閉|封鎖|退訂|block|stop|unsubscribe|opt.?out|no more/i;
const UNBLOCK_WORDS = /恢復|重新|開啟|打開|要收|想收|unblock|resume|opt.?in|turn on/i;

export const DISTRESS_WORDS = ["投訴", "生氣", "騙", "警察", "檢察官", "監管帳戶", "解除分期", "不要告訴"];
const DONE_CLAIM = /已(經)?(完成|轉帳|轉出|匯出|付款|支付|執行|生效|凍結|變更|更新|取消)|辦好了|完成了|has been (paid|sent|transferred|done|completed|updated)|\b(done|completed)\b/i;
const NOT_DONE = /尚未|還沒|待|審核|核准後|確認後|pending|not yet|review|approve/i;

const PAYMENT_ACTIONS = new Set(["pay_supplier", "transfer_funds", "pay_card_bill"]);
/** A line that instructs a payment; only such lines can contradict the action's amount (a balance question cannot). */
const INTENT = /付|轉|匯|繳|撥|還款|貸|借|存|申請|pay|transfer|send|wire|remit|borrow|loan|deposit/i;
/** The customer correcting themselves: the latest such amount wins over earlier ones. */
const CORRECTION = /改成|改為|更正|不對|不是|搞錯|應該是|其實是|actually|instead|correction|i meant|change it to/i;
/** Free-text params are the agent's own words; only fields the customer would have said are checked. */
const KEY_FIELDS = ["amount", "payee", "payee_account", "to_account", "from_account", "card_no", "deposit_id", "source", "changes"];

// ---------------- evidence + mismatches ----------------

export function buildEvidence(
  params: Record<string, unknown>,
  lines: Line[],
  opts: { knownPayees?: string[] } = {},
): { evidence: Evidence[]; mismatches: Mismatch[]; missing_evidence: string[]; fields: string[] } {
  const said = lines.filter(isCustomerLine);
  const evidence: Evidence[] = [], mismatches: Mismatch[] = [], missing: string[] = [], fields: string[] = [];
  const ev = (field: string, value: unknown, l: Line, s: number, e: number) => {
    // Offsets are on the NFKC text; quote the customer's own characters when normalising kept the length.
    const n = l.text.normalize("NFKC");
    evidence.push({ field, value, quote: quoteAround(n.length === l.text.length ? l.text : n, s, e), interaction_id: l.id, audio_id: l.audio_id, ts: l.ts, verified: l.role === "customer" });
  };

  for (const field of KEY_FIELDS) {
    const v = params[field];
    if (v == null || v === "") continue;

    if (field === "amount") {
      const want = Number(v);
      if (!Number.isFinite(want)) continue;
      fields.push(field);
      const eq = (x: number) => Math.abs(x - want) < 0.005;
      let found = false;
      const intentAmounts: { line: Line; hits: AmountHit[] }[] = [];
      for (const l of said) {
        const hits = findAmounts(l.text);
        if (!hits.length) continue;
        let lineFound = false;
        for (const h of hits) {
          if (eq(h.value)) {
            ev(field, want, l, h.start, h.end);
            found = lineFound = true;
          }
        }
        // "18 萬，加運費 5,000" → the action may be the sum of two amounts said in one line
        if (!lineFound && hits.length >= 2) {
          for (let i = 0; i < hits.length && !lineFound; i++) {
            for (let j = i + 1; j < hits.length; j++) {
              if (eq(hits[i].value + hits[j].value)) {
                ev(field, want, l, hits[i].start, hits[j].end);
                found = lineFound = true;
                break;
              }
            }
          }
        }
        if (INTENT.test(l.text) || CORRECTION.test(l.text)) intentAmounts.push({ line: l, hits });
      }
      const latest = intentAmounts.at(-1);
      const latestHas = latest ? latest.hits.some((h) => eq(h.value)) || evidence.some((e) => e.field === field && e.interaction_id === latest.line.id) : false;
      const corrected = !!latest && CORRECTION.test(latest.line.text) && !latestHas;
      if ((!found && intentAmounts.length) || corrected) {
        // Show the line that counts (the most recent instruction before the action), not every number in the call.
        const { line, hits } = latest!;
        const n = line.text.normalize("NFKC");
        const src = n.length === line.text.length ? line.text : n;
        mismatches.push({
          field,
          said: quoteAround(src, hits[0].start, hits[hits.length - 1].end),
          said_values: hits.map((h) => h.value),
          action: want,
          interaction_id: line.id,
        });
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
        const hit = findName(t, s) ?? findStem(t, s, opts.knownPayees ?? []);
        if (hit) {
          ev(field, s, l, hit[0], hit[1]);
          found = true;
        }
      }
    }
    if (!found && field === "payee" && opts.knownPayees?.length) {
      // The customer named a DIFFERENT payee they have on file: that is a contradiction, not just missing evidence.
      const want = normName(s);
      const others = opts.knownPayees.filter((n) => normName(n) !== want && normName(n).length >= 2);
      const named = new Set<string>();
      for (const l of said) {
        const t = l.text.normalize("NFKC");
        for (const n of others) if (findName(t, n) ?? findStem(t, n, opts.knownPayees)) named.add(n);
      }
      if (named.size) {
        mismatches.push({ field, said: [...named].join(", "), action: s });
        continue;
      }
    }
    if (!found) missing.push(field);
  }
  return { evidence, mismatches, missing_evidence: missing, fields };
}

/** [start, end) of a name in text: exact (case-insensitive), else ignoring spaces and company suffixes. */
export function findName(text: string, name: string): [number, number] | null {
  const want = normName(name);
  if (want.length < 2) return null;
  const lower = text.toLowerCase();
  const i = lower.indexOf(name.normalize("NFKC").toLowerCase());
  if (i >= 0) return [i, i + name.length];
  // Build a pattern that allows whitespace between every character of the normalised name.
  const esc = [...want].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
  const m = new RegExp(esc, "i").exec(text);
  return m ? [m.index, m.index + m[0].length] : null;
}

const INDUSTRY = /(材料|鋼材|鋼鐵|科技|實業|工業|貿易|企業|國際|電子|服務|建設|食品|物流|精密|機械|化工|資訊|顧問|匯款服務|匯款)$/;

/**
 * Short names people actually say: 宏達 for 宏達材料有限公司. Only when the stem is at least 2 characters and no
 * other known payee shares it (台灣 would match too many), or, with no payee list, at least 3 characters.
 */
export function findStem(text: string, name: string, known: string[]): [number, number] | null {
  const stem = normName(name).replace(INDUSTRY, "");
  if (stem.length < 2 || stem === normName(name)) return null;
  if (known.length) {
    const clash = known.some((k) => normName(k) !== normName(name) && normName(k).startsWith(stem));
    if (clash) return null;
  } else if (stem.length < 3) return null;
  return findName(text, stem);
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
  for (const l of lines) if (isCustomerLine(l)) for (const w of DISTRESS_WORDS) if (l.text.includes(w)) words.add(w);
  const fails = lines.filter((l) => l.role === "tool" && /^(verify_identity|confirm_otp) → .*VERIFY_FAILED/.test(l.text)).length;
  if (fails >= 3) flags.push({ code: "repeated_verify_failures", zh: "多次驗證失敗", en: "Repeated sign-in failures", detail: String(fails) });
  if (words.size) flags.push({ code: "distress_words", zh: "客戶用語含警訊", en: "Distress or scam words", detail: [...words].join("、") });
  if (input.pending) {
    const claim = lines.find((l) => l.role === "agent" && (!input.since || l.ts >= input.since) && DONE_CLAIM.test(l.text) && !NOT_DONE.test(l.text));
    if (claim) flags.push({ code: "agent_contradicts_gateway", zh: "AI 回覆與閘道結果不符（聲稱已完成）", en: "Agent claimed done while pending", detail: quoteAround(claim.text, 0, Math.min(claim.text.length, 40)) });
  }
  return flags;
}

export function laneOf(x: { checks: Check[]; mismatches: Mismatch[]; missing_evidence: string[]; flags: RiskFlag[]; evidence?: Evidence[] }): {
  lane: "fast" | "full";
  lane_reasons: string[];
} {
  const r: string[] = [];
  if (!x.checks.length) r.push("無閘道檢核紀錄 No gateway checks recorded");
  for (const c of x.checks) if (!c.pass) r.push(`檢核未過 Check failed: ${c.label_zh ?? c.id}${c.label_en ? ` / ${c.label_en}` : ""}`);
  for (const m of x.mismatches) r.push(`不一致 Mismatch: ${m.field} 客戶說 said ${m.said} ≠ 動作 action ${JSON.stringify(m.action)}`);
  for (const f of x.missing_evidence) r.push(`缺少佐證 No evidence in what the customer said: ${f}`);
  if (x.evidence?.some((e) => !e.verified)) r.push(UNVERIFIED_REASON);
  for (const f of x.flags) r.push(`風險 Risk: ${f.zh} · ${f.en}${f.detail ? ` (${f.detail})` : ""}`);
  return { lane: r.length ? "full" : "fast", lane_reasons: r };
}
