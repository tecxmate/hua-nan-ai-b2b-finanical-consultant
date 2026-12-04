# PULSE intro film (hackathon, 2026-12-04)

`pulse-intro-zh.mp4`: 2 min 20 s, 1920×1080, 30 fps, Chinese narration with captions. No music, no logo (the
PULSE name is text only). Every scene carries 「示範資料 · 模擬情境」.

## Story

One agent serves both sides. The SME gets a free financial adviser; the bank gets a credit assistant that
understands the SME. Both sides use the same conversation, but only the bank sees the grade, the limit and the
rate band.

| # | Time | View | Scene |
|---|------|------|-------|
| 1 | 0:00 | none | The problem: cash runs out before the SME walks into a branch |
| 2 | 0:10 | none | One agent, two sides (企業 ↔ PULSE ↔ 銀行) |
| 3 | 0:22 | 行內 | Prospect list: 旭日 is not yet a customer; invite a free check-up |
| 4 | 0:35 | 客戶端 | Consent: what is read, what for, for how long; 聯徵 never read here |
| 5 | 0:45 | 客戶端 | Check-up: 60-day cash chart, turns negative on day 28, gap NT$461,300 |
| 6 | 0:57 | 客戶端 | The plan: collect overdue, open account, pre-review loan, FX payment |
| 7 | 1:07 | 客戶端 | Say it; AI prefills; the owner releases every money step |
| 8 | 1:17 | 行內 | Same conversation, bank view: the transparent scorecard |
| 9 | 1:34 | 行內 | Score 81 → grade B, NT$650,000, raised to T2 (經辦 + 主管) |
| 10 | 1:46 | 行內 | Who sees what |
| 11 | 1:54 | 行內 | Rules gateway and the real audit log |
| 12 | 2:02 | 行內 | 福爾摩沙精密: no loan needed; offer receivables management |
| 13 | 2:08 | none | Tagline |

## Sources

- **Screens:** captured from the live demo (formosa-demo-bank.niko-tecx.workers.dev) on 2026-12-04 at 2×,
  `?as=sunrise` and `/console`. All figures come from those screens.
- **Voice:** ElevenLabs stock voice "Alice" (premade), model `eleven_v3`, `language_code: zh`. Each line was
  checked by a Deepgram transcript (`build/voice-report.json`). Narration text is in `build/lines.csv`. Two
  narration lines were reworded so the voice says them clearly (the screens keep the app's wording):
  「華南的 AI，財務顧問」 (a pause stops 財務 being misread) and 「規則把關」 instead of 「規則閘道」.
- **Fonts:** Noto Sans TC and Inter (SIL OFL), subset into `film/assets/fonts`.
- **Render:** HyperFrames 0.10.2 with GSAP 3.15.

## Notes on the figures

- 旭日's exact overdue share is not shown in the app, so scene 5 draws a bar past the 30% alert line, labelled
  「超過三成」, with no number. The tier bump to T2 is what the app shows.
- Scene 11's four outcomes come from `src/domain/gateway.ts` (`allow / step_up / review / block`); only 允許
  appears in the real log, so 加強驗證, 轉人工審核 and 拒絕 are our translations.

## Rebuild

```sh
cd docs/video/intro/build
python3 voice.py                    # only to re-voice; needs ELEVENLABS_API_KEY and DEEPGRAM_API_KEY
python3 gen.py                      # writes film/index.html
python3 fonts.py ../film <fontsrc>  # <fontsrc>: unpacked @fontsource variable Noto Sans TC, Sora and Inter
cd ../film && npx hyperframes render --fps 30 -o ../pulse-intro-zh.mp4
```

`voice.py` re-voices every line in `lines.csv` (about 560 characters a run) and keeps the best of three takes per
line.
