# PULSE design system

PULSE is the product name of the AI financial consultant in this demo, built by Tecxmate for the NTU × 華南銀行 (Hua Nan Bank) FinTech Hackathon. 華南銀行 is the partner bank and is named in the header in text; the brand colour is Tecxmate purple `#8C52FF`. Layout, spacing and components keep the tecxmate base. Tokens live in `public/app.css` (`:root`, with dark-mode overrides).

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--purple` | `#8C52FF` | `#A978FF` | primary buttons, focus ring, active tab, progress |
| `--purple-dark` | `#6B3FCC` | `#D8C6FF` | links, hover, emphasis text |
| `--purple-light` | `#A978FF` | `#C7A8FF` | highlights, chart accent |
| `--purple-tint` | `rgba(140,82,255,.1)` | `rgba(169,120,255,.16)` | selected rows, soft badges |
| `--on-purple` | `#FFFFFF` | `#0F1014` | text on `--purple` |
| `--bubble-me` | `#6B3FCC` | `#A978FF` | the customer's chat bubble |
| `--night` | `#141A26` | | console footer and dark bars |
| `--success` / `--warning` / `--danger` | unchanged | unchanged | status only, never decoration |

Contrast: white on `#6B3FCC` is 6.5:1 and `#6B3FCC` on white passes AA for body text, so links and emphasis text use `--purple-dark`. White on `#8C52FF` is 4.4:1: use it for buttons with bold or large labels, not small body text. In dark mode `#0F1014` on `#A978FF` is 6.2:1.

## Type, spacing, shape

These are unchanged from the base: the system UI font stack with Noto Sans TC / PingFang TC for Chinese, the 4 px spacing scale (`--s1` to `--s12`), radii `--r-sm` 6 to `--r-xl` 16, and 44 px minimum touch targets on the phone.

## Logo

- **PULSE:** a purple (`#8C52FF`) rounded square with a white pulse line, followed by the word PULSE. The header uses an inline SVG so the word follows the theme; `public/brand/pulse-mark.svg` is the favicon.
- **Hua Nan's own logo is not used.** The header names the bank in text (華南銀行). The site is public and asks for a phone number, a birthday and an SMS code, so a real bank's logo would make it look like the bank's own login page. Add the logo only in pitch material, and only if the hackathon allows it.

## Components added with PULSE

- **First-use AI notice:** a card at the top of the chat, shown once per browser. It has four points (AI service, asks before using data, never moves money on its own, a person on request) and a red-tint line saying the bank never asks for passwords or OTPs in chat.
- **Dispute tracker (`dispute_case` card):**
  - Four steps: request sent, officer review, chargeback, refund and close.
  - The officer-review step follows the change request's status. The AI never decides a refund.
- **Pre-authorisation tag:** a 「預授權」 label on transaction rows that are holds, not charges.
