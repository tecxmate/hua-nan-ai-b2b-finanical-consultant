# PULSE design system

PULSE is the product name of the AI financial consultant in this demo. The colours follow Hua Nan Bank's public website; layout, spacing and components keep the tecxmate base the app was built on. Tokens live in `public/app.css` (`:root`, with dark-mode overrides).

## Source of the colours

Read from `https://www.hncb.com.tw/hncb/asset_v2/css/styles.css` on 2026-12-04, counted by use:

| Hex | Uses | Role on hncb.com.tw | PULSE token |
|---|---|---|---|
| `#B3000E` | 113 | brand red: headers, links, buttons | `--purple` (primary) |
| `#DF0011` | 25 | bright red accents | `--purple-light` |
| `#141A26` | 15 | dark navy text and bars | `--night` |
| `#F4F4F4` | 40 | light grey panels | `--gray-100` |
| `#565656` | 13 | secondary text | close to `--ink-2` |
| `#FFEFF0` | 5 | pale red background | close to `--purple-tint` |

`--purple-dark` (`#8F000B`) is a darker step of the brand red for hover, pressed and text on light red. The token names keep `purple` from the tecxmate base so no component had to be renamed. Read them as "brand".

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--purple` | `#B3000E` | `#FF5C66` | primary buttons, focus ring, active tab, progress |
| `--purple-dark` | `#8F000B` | `#FFB3B8` | links, hover, emphasis text |
| `--purple-light` | `#DF0011` | `#FF8A92` | highlights, chart accent |
| `--purple-tint` | `rgba(179,0,14,.1)` | `rgba(255,92,102,.16)` | selected rows, soft badges |
| `--bubble-me` | `#8F000B` | `#FF5C66` | the customer's chat bubble |
| `--night` | `#141A26` | | console footer and dark bars |
| `--success` / `--warning` / `--danger` | unchanged | unchanged | status only, never decoration |

Contrast: white on `#B3000E` and `#8F000B` passes WCAG AA for body text. `#B3000E` on white passes AA too.

Because the brand is red, `--danger` is close to it. Show a danger state with an icon and words (「未通過」, 「已封鎖」), never with colour alone.

## Type, spacing, shape

These are unchanged from the base: the system UI font stack with Noto Sans TC / PingFang TC for Chinese, the 4 px spacing scale (`--s1` to `--s12`), radii `--r-sm` 6 to `--r-xl` 16, and 44 px minimum touch targets on the phone.

## Logo

- **PULSE:** a red rounded square with a white pulse line, followed by the word PULSE. The header uses an inline SVG so the word follows the theme; `public/brand/pulse-mark.svg` is the favicon.
- **Hua Nan's own logo is not used.** The header names the bank in text (華南銀行). The site is public and asks for a phone number, a birthday and an SMS code, so a real bank's logo would make it look like the bank's own login page. Add the logo only in pitch material, and only if the hackathon allows it.

## Components added with PULSE

- **First-use AI notice:** a card at the top of the chat, shown once per browser. It has four points (AI service, asks before using data, never moves money on its own, a person on request) and a red-tint line saying the bank never asks for passwords or OTPs in chat.
- **Dispute tracker (`dispute_case` card):**
  - Four steps: request sent, officer review, chargeback, refund and close.
  - The officer-review step follows the change request's status. The AI never decides a refund.
- **Pre-authorisation tag:** a 「預授權」 label on transaction rows that are holds, not charges.
