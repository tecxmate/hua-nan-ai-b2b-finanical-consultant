# Hua Nan Bank (華南銀行) and Taiwan SME digital banking: research for a hackathon demo

Compiled 2026-12-04. Every bullet carries a URL. **[UNCONFIRMED]** marks a claim I could not check against a primary source, or one where sources disagree.

**Method note:** hncb.com.tw refused direct fetches from this environment (connection reset). Facts about hncb.com.tw pages come from search-engine extracts of those pages, cited by their hncb.com.tw URL. Media reports (CNA 中央社, 工商時報, UDN, iThome) fill in where the primary page was unreachable. Re-check anything load-bearing in a browser before showing it to judges.

---

## 1. Digital channels and current official names

- **Retail mobile app is 「華南銀行+」** (official page title "華南銀行+APP"). Its push notifications moved to a new system on 2024-10-01. Sources: https://www.hncb.com.tw/wps/portal/HNCB/per_finance/finance/platform/mobile_banking ; https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c0/113B34 ; App Store: https://apps.apple.com/app/id1616828713
- **Corporate channels:**
  - 企業網路銀行 is marketed as **「企業網銀-全球財務通」**. The bank's own description: 「最彈性的企業財務內部流程控管，滿足企業財務管理分權分工需求」. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/finance/digi_platform/online_banking
  - The 企業行動銀行 app is **「華銀企業行動+」**. It offers 「多人模式整批預約轉帳及整批薪資轉帳放行服務」, and users log in with their 網路銀行簽入代號/密碼. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/finance/digi_platform/mobile_banking
  - A separate binding and transaction-authentication app, **「華銀隨行保鑣」** (corporate page: 「企業戶隨行保鑣」), is applied for at a branch counter. Once a device is bound, it authenticates transactions. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/digital/cor_bodyguards
  - **[UNCONFIRMED]** The app name and the counter-application step come from search extracts. I could not open the page.
- **Digital account brand is 「SnY」 (SnY數位帳戶, "Smart and Young").** The FAQ PDF (dated 107/01/01) says that once the account is opened, the customer transacts through 網路銀行/行動銀行. https://www.hncb.com.tw/sny/QA/snyqa.pdf . The "Smart and Young" expansion and the 「SnY行動生活圈」 label come only from secondary reports, e.g. https://roo.cash/blog/hncb-sny-digital-bank/ **[secondary]**
- **「華南金融Fast-ID」 is a separate FIDO app.** It is not part of 華南銀行+.
  - Registration takes one 晶片金融卡 check, after which the customer binds a device and signs in with fingerprint or face. https://apps.apple.com/app/id6752013819
  - Hua Nan was one of the first banks on the cross-institution **「金融Fast-ID驗證轉接中心」**, which went live on 2025-09-25 with 4 公股 and 3 民營 banks. https://ec.ltn.com.tw/article/breakingnews/5198669
- **Chatbot, LINE and voice:**
  - An older Hua Nan "AI網路銀行" let customers transfer money in everyday language (e.g. say 「孝敬父母」). A voice assistant called **「小n」** (華南AI金融助理) is reported. https://www.bnext.com.tw/article/55656 **[UNCONFIRMED that 小n is the current chatbot name]**
  - Hua Nan is reported as the first 泛公股 bank with a LINE official account, in 2015-02. https://www.ithome.com.tw/news/134529 **[UNCONFIRMED: the search extract did not tie this claim to a specific URL]**
  - **Voice/IVR:** the **「智能語音平台」**, launched in 民國114 (2025), uses STT + NLU and has served over 500,000 calls at ≥95% recognition accuracy. Over 85% of needs are completed without staff, and **「智能質檢」** reviews 100% of recordings.
  - Planned next: generative-AI **「文字客服2.0」** and **「智能OutBound服務」**, under the overall label **「客服2.0」**. https://www.ctee.com.tw/news/20260706700850-430301 (工商時報, 2026-07-06)
- **AI and genAI, 2025–2026:**
  - **「雙軌制(Dual-Track) AI」** combines an 「AI應用平台」 with 「AI代理人」 (2025-07).
  - The internal staff assistant **「華寶」** answers questions about operating rules for over 8,000 staff, cuts lookup time by more than half and gets over 92% positive feedback.
  - Sources: https://news.cnyes.com/news/id/6044787 ; https://tw.news.yahoo.com/華南銀雙軌制ai-開啟數位金融新紀元-122025557.html . A related iThome piece ("一年創造50多名數位勞動力") returned 403: https://www.ithome.com.tw/news/169617
- **Fraud AI is the 「雷神識詐模型」**, part of the 「雷神智能防護網」. The network has four layers: 守門網、聯防網、科技網、識詐網.
  - In 2024 (民國113), branch counters stopped 394 scam cases worth about NT$3.6億, which ranked 8th among all institutions.
  - Sources: https://www.cna.com.tw/news/afe/202508070194.aspx (2025-08-07) ; https://www.ctee.com.tw/news/20250730701793-431201 ; 2026 「數位公平待客獎」: https://www.ctee.com.tw/news/20261007701919-431201
  - Hua Nan signed an anti-fraud MOU with 刑事局: https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c2/055-1140513

## 2. 企業網路銀行 authorisation model (maker / checker)

- **Hua Nan's roles:** its 企業網銀 tutorials list **FXML憑證** application paths for two roles, **「主授權人員（管理者）」** (admin) and **「副授權人員（一般使用者）」** (general user). https://ibank.hncb.com.tw/netbank/pages/jsp/Login/html/Company_learn.jsp
- **Hua Nan's certificate is the iKey.** Hua Nan likens it to a **取款印鑑** (withdrawal seal) and says to insert it for transfers and remove it afterwards.
  - Companies may hold several 企業憑證 and must 啟用 each one before use. A suspended certificate (暫禁) can only be unblocked at a branch.
  - Sources: https://www.hncb.com.tw/ibankqa/ebanking_FxmlQuestion2.shtml ; logout page for iKey users: https://ibank.hncb.com.tw/netbank/pages/jsp/Logout/html/logout_ok_company_ikey.jsp
- **The general Taiwan pattern** (from other banks' manuals, not Hua Nan's):
  - **權限/授權層級:** an admin can restrict transfers to **常用/約定帳號** only, or allow any account.
  - **放行:** 放行人員 must set 放行方式, normally **憑證放行**. A password-based 放行 can be added, but the chain still requires a 憑證 step.
  - Source: 三信銀行 manual https://www.cotabank.com.tw/web/wp-content/uploads/files/service/manual_cbank1.pdf
- **Admin setup and limits:** application forms ask the company to choose 1 or 2 **系統管理者**, or a no-admin 簡易模式. They also set per-account **每日轉出上限** and 經辦驗印帳號.
  - Sources: https://static.nextbank.com.tw/static/ofw/nextbank/disclosure/20230719104730105971.pdf ; https://www.sc.com/global/av/tw-sme-apply.pdf
- **TWCA 憑證:** TWCA issues a 晶片卡 holding the certificate, plus PIN mailers. The certificate is valid for one year and can be renewed in the month before expiry. https://www.twca.com.tw/upload/downloadArea/filePage/20210209/690865a184444548b1cb255a8755d0c0/690865a184444548b1cb255a8755d0c0.pdf
- **Transaction types on Hua Nan's 全球財務通 / 企業行動+:**
  - **整批薪資轉帳**, done online through 「整批轉帳線上編輯服務」 with no extra contract.
  - **整批預約轉帳**
  - **外匯整批付款**, for overseas payables.
  - **台幣/外幣全方位代收**, covered under §3.
  - Sources: https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/digital/global ; https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/deposit/deposit_service/salary_transfer_deposit
  - **[UNCONFIRMED]** Hua Nan's exact 經辦→主管→放行 chain configuration screens. No primary page found.

## 3. SME services an "AI CFO" could connect to

- **週轉金貸款:** short-term working capital for up to one year. A 國內應付帳款週轉金貸款 variant also exists. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/loan/corp_loan/working_capital_loan
- **應收帳款承購 (factoring):**
  - Includes free 買方徵信 and TWD or FX financing.
  - Without recourse (無追索權, and only where there is no commercial dispute), the bank takes 100% of buyer credit risk.
  - An international version exists.
  - https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/loan/corp_loan/account_receivable_offtake
- **信保-linked loans:**
  - 獨資企業線上申貸 requires eligibility for 中小企業信用保證基金 guarantees, lends up to NT$600萬 and runs up to 5 years. https://www.hncb.com.tw/wps/portal/HNCB/per_finance/apply/cor_loan/business_loan_apply
  - 微型創業鳳凰貸款 is moved to 信保 unless collateral is given. https://www.hncb.com.tw/wps/portal/HNCB/per_finance/loan/business/mini_phoenix_loan
  - 企業小頭家貸款 / 財政部中小暨微型企業振興融資方案: https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/loan/policy_loan/small_biz_loan
- **Collections:**
  - Hua Nan calls its collection service **「全方位代收」** (台幣/外幣). It offers many payment channels and returns 入帳資訊 so the company can 銷帳/核帳. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/digital/global ; https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/finance/collection_and_payment/servic_operation_system
  - **Virtual accounts (虛擬帳號) exist.** Hua Nan's netbank FAQ says 整批代發 can pay into 虛擬帳戶 (12 digits; B2B 12 or 14 digits). https://www.hncb.com.tw/ibankqa/ebanking_trans_q4.shtml ; older 代收服務(虛擬帳號) coverage: https://www.ithome.com.tw/news/9893 **[old]**
  - So the demo can call it 「虛擬帳號代收/全方位代收」.
- **入帳通知:** 華銀企業行動+ lets users set a tracked amount and account for 入帳 notifications. https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/finance/digi_platform/mobile_banking
- **電子發票 / 收款 e-invoice service:** **[UNCONFIRMED]**. I found no Hua Nan-specific 電子發票 product. Do not claim one.

## 4. Open Banking (開放銀行 / 開放API)

- **財金公司「開放API管理平台」 phases and participants:**
  - **Phase 1, 公開資料查詢**: rates, FX, branches and ATMs, products. 25 institutions.
  - **Phase 2, 消費者資訊查詢**: balances and 交易明細, card statements, simple product applications. 18 institutions.
  - **Phase 3, 交易面資訊**: 4 institutions listed.
  - 財金 sets the common specs and runs the platform. Each TSP signs a contract with each bank, and an independent 資安評估報告 is required.
  - https://www.fisc.com.tw/TC/Business/detail.aspx?CAID=219ca7b9-2ae0-4fee-aedb-510430c01771
- **Phase 3 scope and timing:** the FSC approved Phase 3 self-regulation and security standards on 2024-01-16. Scope is 5 categories and 35 items: 存款、信用卡、貸款、支付、手機門號轉帳. Security bars are higher than in Phases 1–2 because money moves. https://www.ithome.com.tw/news/160855 ; https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=cfba86d6-bab6-4767-a76d-f07a97e5f844
- **Hua Nan's participation:**
  - Phase 2 approved 2020-12-31, the first 公股 bank, partnering with 集保. https://www.ctee.com.tw/news/20201231700657-439803
  - Phase 3 approved 6/25 (2025, per 民國114 release 055-1140626), the first bank, building NT$ transfer for 「集保e手掌握APP」. https://wm.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c2/055-1140626
- **集保 e手掌握:**
  - Since 2021-04 it has linked to 17 institutions via 財金 for balance and 交易明細 lookups (開放銀行2.0).
  - From 2025-11, 4 pilot banks (一銀、華南、玉山、中信) offer NT$ transfer, 活存轉定存 and 定存解約 in the app.
  - Consent validity was reportedly extended from 3 months to 1 year. https://wantrich.chinatimes.com/news/20251107900444-420501 . **[CONFLICT]** Taishin's page still says 90 days: https://www.taishinbank.com.tw/TSB/personal/digital/Innovative-Service/Open-Finance/TSBankGridPage-000188/
  - The app keeps no account data, and users can revoke a link in-app (same Taishin page).
- **What a third party can get:** with the customer's own consent (「在消費者本人同意下」), account and card data and product applications in Phase 2, and transactions in Phase 3. https://data.gov.tw/news/27549
  - **[UNCONFIRMED] How consent is captured on screen.** No primary page found. The common description, from the TSP flows above, is: link the bank inside the TSP app, authenticate with the bank, grant scoped and time-limited access, revoke in-app. Present it as typical, not as the standard.
- **Corporate (SME) accounts in Open Banking:** **[UNCONFIRMED]** all cited services are retail. Treat "consented Other Bank A for an SME" as forward-looking.
- **Phase 3 TSPs are scarce:** 工商時報 reported in 2025-12 that 財金 was discussing with 集保 becoming a Phase 3 TSP. https://www.ctee.com.tw/news/20251227700093-430304

## 5. FSC (金管會) AI guidance

- **Core principles** (「金融業運用人工智慧(AI)之核心原則與相關推動政策」, 2023-10). There are six: 建立治理及問責機制, 重視公平性及以人為本 (incl. human controllability), 保護隱私及客戶權益 (incl. right to choose not to use AI), 確保系統穩健性與安全性 (incl. third-party oversight), 落實透明性與可解釋性 (disclose when AI interacts with consumers), 促進永續發展. https://www.bnext.com.tw/article/77081/financial-supervisory-commission-ai-industry ; https://finance.technews.tw/2023/10/17/fintech-ai-6-principles/
- **「金融業運用人工智慧(AI)指引」 issued 2024-06-20:**
  - It is administrative guidance, not binding law, and risk-based with self-assessment.
  - It works through the lifecycle: 系統規劃、資料蒐集、模型建立與驗證、部署監控.
  - Sources: https://www.leeandli.com/TW/NewslettersDetail/7287.htm ; https://tw.stock.yahoo.com/news/金管會ai指引正式上路-108家金融業將導入-29家有聊天機器人-084811139.html
- **Agentic AI (代理AI) consultation paper, 2026-10-13:**
  - It covers **安全治理、風險分級、權限控管**, with a 30-day comment period.
  - It treats an agent as a **non-human identity with the power to act**, governed by 零信任, 最小權限 and 持續驗證.
  - Each 應用場景 is the unit of control: which data an agent may access and which tools it may call.
  - The focus is agents that connect to, operate or trigger institutional systems. The FSC chair said agents should be managed like 數位員工, on their permissions.
  - Sources: https://www.cna.com.tw/news/afe/202610130306.aspx ; https://www.ithome.com.tw/news/179681 ; https://www.chinatimes.com/realtimenews/20261013004290-260410
  - **[UNCONFIRMED]** final version after the consultation. None found as of 2026-12-04.
- **Context:** in 2026-05 the FSC told the Legislative Yuan it would bring AI agents into the AI guidelines. https://www.epochtimes.com/b5/26/5/7/n14758846.htm . The survey figure of 33 of 383 institutions using agentic AI, mostly internally, comes from a secondary blog: https://maygoddejia.com.tw/fsc-agentic-ai-survey-33-financial-institutions/ **[secondary]**

## 6. Recent fraud and incident context (Nov–Dec 2026)

- **2026-11-03, 永豐銀 (SinoPac):**
  - Unauthorised transfers hit about 418 customers, 427 transfers, NT$4,176萬. 永豐 blamed an external hacker exploiting a security setting at the **new netbank system's vendor**.
  - The money was returned. 北檢 opened a case (妨害電腦使用).
  - The FSC called in senior management and ordered a 重大偶發報告.
  - Sources: https://www.cna.com.tw/news/asoc/202611040200.aspx ; https://www.cna.com.tw/news/afe/202611050282.aspx ; https://www.ctee.com.tw/news/20261105702097-430304
- **2026-11-11, FSC response:** front and back ends were defended, but this attack came through the **中台** (middle tier). Institutions must harden it across the board and strengthen supply-chain security. https://www.cna.com.tw/news/afe/202611110080.aspx
- **2026-11-19, multi-bank 網銀盜轉:**
  - 4 banks reported 5 cases totalling NT$566,512: **北富銀, 華南銀, 玉山銀, 中信銀**.
  - The FSC said every transfer **passed 雙重驗證** and no bank system was hacked. Customer devices and malware are under police investigation.
  - Controls requested: vulnerability patching, stronger 身分驗證/交易控管, supply-chain security, anomaly detection.
  - https://www.cna.com.tw/news/afe/202611190359.aspx
- **2026-11-26:** 8 banks had reported 10 customers and about NT$182萬. 合庫、彰銀、一銀、台新 had joined the list. https://news.cts.com.tw/cna/money/202611/202611263105664.html
- **Early Dec 2026:**
  - 刑事局 counted 100+ cases and over NT$1,742萬 from September to 11-21. Victims were mostly on Android, with fake streaming apps installed from unofficial sources that intercepted OTPs.
  - FSC chair 彭金隆 asked the bankers' association to move away from **SMS OTP** toward stronger digital ID and biometrics, starting with **轉帳**. The association reports in 2027-02.
  - 銀行局 says there will be no "one-size-fits-all" cut-off; the change will be risk-tiered.
  - Sources: https://money.udn.com/money/story/5613/9911848 ; https://news.nextapple.com/finance/20261204/F54DF101927B28176D6E4EC1ADB9002E . Counts vary across outlets: 9 banks and NT$199萬 on 12-01; elsewhere, victims at 22 institutions. **[numbers inconsistent across media]**
- **Separate Hua Nan item:** in 2026-06 the FSC fined Hua Nan NT$800萬 for internal-control failures after former staff at 3 branches misappropriated NT$462.86萬 from 9 customers. https://finance.ettoday.net/news/3189815 . Be aware of this; don't reference it in the demo.

## 7. Hua Nan basics

- **Bank code 008.** Listed in the CBC (央行) bank code list: https://www.cbc.gov.tw/public/data/8839533471.pdf . Also https://www.cardu.com.tw/card/bank_info.php?bi_pk=8 . Branch codes are 008 plus a 4-digit branch number.
- **Customer service:**
  - Toll-free **0800-487888** (landline only).
  - 24h **(02)2181-0101** (mobile and overseas).
  - Card loss 0800-231-039.
  - https://www.hncb.com.tw/wps/portal/HNCB/customer_center ; https://event.hncb.com.tw/wps/portal/HNCB/about-hncb/area3/contact/services_line
- **Headquarters:** 台北市信義區松仁路123號 (registered address since the 2015 move; older listings show 重慶南路一段38號). https://www.hncb.com.tw/wps/portal/HNCB/locations **[address from search extract; verify on the page]**
- **Branches:** the CBC 「金融機構一覽表」 for 民國114 (2025) lists Hua Nan with **185** domestic units. https://www.cbc.gov.tw/public/data/ebookxls/wlist.pdf **[snapshot dated 2025-03/04 month-end; the bank is consolidating branches, so the current count may differ: https://udn.com/news/story/7239/9320954]**
- **Parent:** 華南金控 (Hua Nan Financial Holdings, hnfhc.com.tw). The 114年度年報 exists, but I could not extract the branch count from it.

---

## Map to the demo

Keep the bank fictional, e.g. 「示範商業銀行」 with bank code 999. Use no Hua Nan logo, name, app names (華南銀行+, 華銀企業行動+, 隨行保鑣, Fast-ID, 雷神, 華寶) or phone numbers. Use the **generic Taiwan vocabulary** below so Hua Nan judges recognise the patterns.

| Demo step | Rename / reshape to Taiwan corporate-banking reality |
|---|---|
| **Verify identity** | Show 「企業網銀登入：統一編號 + 使用者代號 + 密碼」, then device binding (「裝置綁定」) and **FIDO 生物辨識** for step-up. Show biometrics, not SMS OTP: that matches the Dec-2026 FSC direction (§6). Mention 晶片卡/軟體憑證 (TWCA-style) as the signing credential for 放行. |
| **Cash-flow forecast from own bank + consented Other Bank A** | Own bank: 「帳戶餘額/交易明細」 plus 代收入帳資訊. Other Bank A: label it 「開放銀行（第二階段 消費者資訊查詢）授權連結」, and show a consent screen with scope (餘額, 交易明細), validity (e.g. 1 year, revocable) and 「隨時可於設定中取消連結」. Add a small caveat that Open Banking for 法人 accounts is **forward-looking** (§4). |
| **Draft collection reminders** | Frame as **應收帳款管理** over 「虛擬帳號代收／全方位代收」 data: unmatched 入帳 → 「待銷帳」 list → AI drafts 催收通知. The AI **drafts** only; the owner sends. Optionally show 「應收帳款承購」 as an option for overdue large buyers. |
| **Pay supplier via step-up approval** | Model 經辦/放行: **AI = 經辦 (maker)** prepares a 「台幣付款／整批付款」 batch. **Owner = 主管 / 放行者 (checker)** reviews and signs with **憑證放行**, plus biometric step-up. Show 每日轉出限額 and the approval chain (「授權層級：一層放行」). Label the AI in the UI as 「AI 經辦（非人員身分，最小權限）」 to echo the FSC agentic-AI paper (§5). |
| **New payee goes to officer review** | Payees are **約定轉入帳號**. A new one is 「新增約定帳號」, which in Taiwan normally needs counter or 憑證 setup and often a 生效等待期. In the demo it is routed to 「銀行端覆核（理專/客服經辦）」. Contrast it with 非約定轉帳, which carries low limits. **[the waiting-period detail varies by bank; present it as an illustration]** |
| **Watchlisted payee blocked** | Call it 「警示帳戶／疑似詐騙帳戶攔阻」 (警示帳戶 is the standard Taiwan term for police-flagged accounts **[general knowledge, not sourced here]**). Show the fictional bank's generic 「AI 識詐模型」 flag with a reason code and a 「協助報案（165）」 path. Do not call it 雷神. |
| **Financing consult referral** | Hand off to a human: 「預約企業金融專員」 for **週轉金貸款**, **信保基金保證貸款** or **應收帳款承購**. The AI explains the options and readies the documents but never approves credit. This matches the FSC's 以人為本/人類可控 principle (§5). |

Cross-cutting touches judges will recognise:
- Every AI action is logged with 「AI 產出，經 ○○ 放行」 (transparency principle).
- The agent's tool scopes are listed per 應用場景, following the FSC's 2026-10 agentic-AI consultation.
- No SMS OTP in the hero path.
