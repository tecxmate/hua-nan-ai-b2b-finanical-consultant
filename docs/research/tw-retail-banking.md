# Taiwan retail / e-banking customer service: real terms for the Hua Nan (華南銀行) demo

Researched 2026-12-04. Each bullet carries a source. **[UNVERIFIED]** means I could not confirm it from a primary source in the time available. "2nd-hand" means a secondary site summarising a rule, not the regulator or the bank.

Key primary URLs:
- 安控基準 (115/1/7 version, via 植根法律網 mirror): https://www.rootlaw.com.tw/LawArticle.aspx?LawID=A040390051065000-1150107
- 存款帳戶及其疑似不法或顯屬異常交易管理辦法: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0380199
- 詐欺犯罪危害防制條例: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0080226
- 個人資料保護法 §20: https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=I0050021&flno=20
- 華南 約定轉帳服務調整公告: https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c1/news-40

---

## 1. 金融機構辦理電子銀行業務安全控管作業基準 (銀行公會; current version dated 115/1/7 = 2026-01-07)

- **Risk tiers.** 高風險交易 is any electronic transfer or instruction with a 重大影響 on customer rights, *including any 非約定轉帳 above the low-risk cap*. 低風險交易 has 無重大影響 (Art. 7). Source: rootlaw mirror above. The 2000 FSC press release that created the tiers counted 同戶名轉帳, 約定轉帳 and small 非約定轉帳 as low risk: https://www.fsc.gov.tw/ch/home.jsp?id=96&parentpath=0%2C2&mcustomize=news_view.jsp&dataserno=32811&o=fsc%2Cc%3Dtw&toolsflag=Y&dtable=News
- **Controls by type (Art. 8).** The current text grades 身分確認 by 信賴等級 (assurance level):
  - 高風險: 最高信賴等級 (highest assurance) 之安全設計.
  - 約轉交易 (約定轉入帳戶轉帳): 低信賴等級以上, 知識詢問 or 固定密碼 (password) is enough.
  - 非約轉交易: each transaction needs 中信賴等級以上, e.g. **簡訊OTP or 軟體OTP**.
  
  Source: rootlaw mirror.
- **Named techniques** in the text: 憑證簽章, 非簡訊傳送之一次性密碼, 兩項以上技術, 雙通道 (for re-confirming a transaction), 設備指定 (device binding, as an added protection), 晶片金融卡 (required for ATM), and 生物特徵 (指紋/臉部/聲音…) listed as 身分核驗資訊. The text says TLS, not "SSL" (it bars 3DES in TLS). **FIDO is not named** in the text I read. Source: rootlaw mirror.
- **非約定轉帳 limits for internet and mobile, per account:** 每筆 ≤ NT$50,000, 每日 ≤ NT$100,000, 每月 ≤ NT$200,000 (Art. 8 II (VI) 1–2). Source: rootlaw mirror. The same figures appear in the 2000 FSC release.
  - With extra protections (and a kept technical-evaluation record), a bank may raise this to **當日累計 NT$3,000,000** per account.
  - With a 照會人員 (call-back contact) designated in person or by video, the limit is agreed between bank and customer.
  
  Source: rootlaw mirror.
- **ATM 非約定轉帳: NT$30,000 per day.** This comes from FSC letter 金管銀(二)字第0942000227號, cited 2nd-hand (https://www.aos888.com/articles/taiwan-bank-designated-transfer-t-plus-2-cooling-period-and-limits, pointing to https://law.banking.gov.tw/Chi/FLAW/FLAWDOC03.aspx?datatype=etype&cnt=4&sdate=20050401&edate=20050431&eadmin=1&recordNo=3). **[UNVERIFIED against the letter text]**
- **2024–2026 changes:**
  - The 115/1/7 version requires a 首次設定非同一統一編號 payee to be confirmed 臨櫃 or by 視訊 first. After that, online additions need 中信賴等級以上 per item.
  - Payees added by 電話語音 or 網路銀行 take effect **申辦日後次一日** at the earliest; same-ID accounts are exempt if assessed as low fraud risk.
  
  Source: rootlaw mirror. Banks go further than this; see #2. **[UNVERIFIED]** I could not pull a 2024–26 change log from ba.org.tw directly.

## 2. 約定轉入帳號 (registered payees)

- **Hua Nan's delay is T+2.** From **2023-06-29**, newly added 台幣/外幣 約定轉入帳號 take effect **申辦日後次二日** (T+2) instead of 次日. A same-name 本行DBU帳號 takes effect the same day. Source: https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c1/news-40 (seen in search snippet; a direct fetch timed out). The same wording appears in Hua Nan's 網路銀行業務服務申請暨約定書 D566A: https://www.hncb.com.tw/wps/wcm/connect/880fa3f0-ebe6-4f0c-bcb0-77563cfed6c8/%E7%B6%B2%E8%B7%AF%E9%8A%80%E8%A1%8C%E6%A5%AD%E5%8B%99%E6%9C%8D%E5%8B%99%E7%94%B3%E8%AB%8B%E6%9A%A8%E7%B4%84%E5%AE%9A%E6%9B%B8D566A(%E7%84%A1%E6%B5%B7%E5%A4%96%E5%88%86%E8%A1%8C%E5%B8%B3%E6%88%B6).pdf?MOD=AJPERES&CONVERT_TO=url&CACHEID=ROOTWORKSPACE-880fa3f0-ebe6-4f0c-bcb0-77563cfed6c8-mwdF1ha
- **Adding a payee, branch vs online at Hua Nan.**
  - Your own 台幣/外幣 accounts can be added in 網路銀行.
  - A non-self or other-bank account needs a branch visit first (臨櫃申請同意開放線上約定). After that, online adding is open for 台幣 accounts only.
  - Hua Nan's online 線上約定 page: https://netbank.hncb.com.tw/netbank/servlet/TrxDispatcher?trx=com.lb.wibc.trx.eCounter_PreDesgntAcct&state=webatmlogin&process=begin&lang=CH
  
  Source: search snippets of the hncb pages. **[partly UNVERIFIED: not read in full]**
- **Cap of 60 payees.** From 113/1/18 (2024-01-18), a 自然人 may hold at most **60 組** 約定轉入帳號, counting online and branch together. Source: https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c1/news-38 (snippet).
- **Crypto deposit accounts suspended.** From 115/4/23 (2026-04-23), Hua Nan stopped accepting new 約定 to 「虛擬通貨平台之入金帳號」; existing ones still work. Source: https://www.hncb.com.tw/wps/portal/HNCB/msg/co-management/pb-latest-news/c1/VASP-Announcement (snippet).
- **T+2 is industry-wide.** It followed the FSC's push under the Executive Yuan 打詐綱領 1.5 (2023). 台新 applied T+2 from 2023-05-29, and 富邦 applies T+6 for high-risk payees. 財金公司 runs a 約定轉入帳號灰名單 (grey-list) check. Source, 2nd-hand: https://www.aos888.com/articles/taiwan-bank-designated-transfer-t-plus-2-cooling-period-and-limits, which cites the FSC release https://www.fsc.gov.tw/ch/home.jsp?id=2&parentpath=0&mcustomize=news_view.jsp&dataserno=202306240001&dtable=News

## 3. 數位存款帳戶 第一/二/三類

- The three classes follow the 銀行公會 數位存款開戶作業範本, graded by how strongly identity is verified. **[UNVERIFIED]** I did not read the ba.org.tw template text itself. Source, 2nd-hand: https://www.money101.com.tw/blog/%e6%95%b8%e4%bd%8d%e5%b8%b3%e6%88%b6%e6%98%af%e4%bb%80%e9%ba%bc-%e7%ac%ac%e4%b8%80%e7%ac%ac%e4%ba%8c%e7%ac%ac%e4%b8%89%e9%a1%9e%e5%b7%ae%e7%95%b0%e6%98%af%e4%bb%80%e9%ba%bc
- **第一類**
  - Verification: 自然人憑證, sometimes with 視訊.
  - 非約定轉帳: 單筆 5萬 / 單日 10萬 / 單月 20萬 (the same as the 安控基準 internet caps).
  
  Source, bank terms (三信商銀): https://www.cotabank.com.tw/web/wp-content/uploads/files/public/news_1130507.pdf
- **第二類**
  - Verification: an existing customer of the same bank, using that bank's 晶片金融卡 or 網路銀行.
  - Limits: 2nd-hand sources give the same 5/10/20萬 caps, and they contradict each other. **[UNVERIFIED]**
- **第三類**
  - Verification: linked to the customer's account at another bank that was opened in person (他行臨櫃開立之存款帳戶).
  - 非約定轉帳: 單筆 1萬 / 單日 3萬 / 單月 5萬. Source: the 三信 PDF above and the 富邦 page https://www.fubon.com/banking/personal/deposit/digital_saving/digital_saving.htm
- **2025 ATM withdrawal cuts.** Banks cut ATM withdrawal limits on digital accounts. For example, 玉山 set 第三類 to 單筆/每日 3萬 from 114/11/1. The FSC said the rules set no ATM withdrawal limit and banks should 兼顧比例原則. Source: https://www.cna.com.tw/news/afe/202507230286.aspx

## 4. 警示帳戶, 衍生管制帳戶 and the 詐欺犯罪危害防制條例

- **警示帳戶.** A deposit account that a court, 檢察署 or 司法警察機關 notifies the bank to flag for a criminal case. Notice is by official document; in urgent cases it can come by phone or fax first (存款帳戶及其疑似不法或顯屬異常交易管理辦法 Art. 3).
- **衍生管制帳戶.** The *other* accounts held by the owner of a 警示帳戶 (Art. 3).
- **What the bank must do (Art. 5).**
  - 警示: 暫停該帳戶全部交易功能, and return incoming funds to the sender's bank (退匯).
  - 衍生管制: suspend 提款卡, 語音轉帳 and 網路轉帳. At the counter, the bank may ask for a reasonable explanation and refuse if none is given.
- **Duration (Art. 9).** A 警示 lapses automatically after 2 years. The notifying agency can extend it once, by 1 year.
- **Monitoring duty (Art. 16).** Banks set early-warning indicators for 疑似不法或顯屬異常交易, review them at least daily and keep records 5 years.

Source for these five bullets: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0380199 (amended 115/8/31).

- **詐欺犯罪危害防制條例** (enacted 113/7/31 and amended 115/1/21). Source: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0080226
  - §7: banks must take 合理措施 against account misuse. Police may share suspected victims' data so banks can 關懷 (check in on) the customer.
  - §8: banks owe 善良管理人注意義務. On a 疑似涉詐異常帳戶 they must strengthen identity checks and may **暫停存入或提領、匯出款項**; the FSC sets the abnormal-account criteria.
  - §9: keep records 5 years. Police can order a 警示 with 暫停全部交易功能.
  - §10: on police notice, banks 圈存 (earmark) the reported funds and monitor them.
  - §11: remaining victim funds are returned on police notice.
- **No elderly rule in the statute.** It has no specific elderly provision and does not use "關懷提問".
  - In practice, the 臨櫃關懷提問 (counter "care questions" on large or unusual withdrawals, often for elderly customers) is described as based on §7 ¶2. Source: news https://money.udn.com/money/story/5613/8829861 (2nd-hand).
  - Some banks add a **指定聯絡人** (designated contact) whom staff call when the customer seems to be a victim. Source: 玉山 example reported at https://wantrich.chinatimes.com/news/20250813900700-420501 (2nd-hand).
  - The 疑似不法 rules flag transactions 顯不相當 with the customer's age or background as a suspicious pattern (G0380199 Art. 4).
- **165 flow.**
  1. The victim calls **165 反詐騙諮詢專線** (or 110).
  2. 165 faxes the bank a 「165專線協請金融機構暫行圈存疑似詐欺款項通報單」, and the bank 暫時圈存 the victim's funds within 24h.
  3. Once the local police confirm the fraud, they send a 「受理詐騙帳戶通報警示簡便格式表」 plus the 受理報案三聯單, and the bank sets the 警示.
  
  Source: Control Yuan document https://cybsbox.cy.gov.tw/CYBSBoxSSL/edoc/download/42486 (via search snippet).
  - 38 banks plus 郵局 now report electronically, which cuts report-to-freeze to about 10–30 min. Source: https://www.cna.com.tw/news/afe/202411280406.aspx (snippet).
  - Public warning: **a caller who tells you to dial 165 without hanging up is a scammer.** Hang up, then call 165 yourself. Source: https://www.moi.gov.tw/News_Content.aspx?n=2&s=323333

## 5. Credit card 掛失, 盜刷, 爭議帳款

- **Liability rule.** These are 信用卡定型化契約應記載及不得記載事項 第9點, all 2nd-hand: https://www.legis-pedia.com/article/consumers-loan-contract/747. **[UNVERIFIED against FSC text]**
  - Report a lost card by phone or other means as soon as possible.
  - 掛失手續費 ≤ NT$200.
  - 掛失前被冒用之**自負額 ≤ NT$3,000** (each issuer fixes the amount in its contract).
  - **Misuse within 24 hours before the 掛失 costs the cardholder nothing** (免負擔自負額).
- **Exceptions** (2nd-hand, same source):
  - An unsigned card, or a cardholder who knew of the loss and did not report it, may lose this protection.
  - Signature mismatches visible to a merchant exercising due care shift the loss.
  - Unauthorised charges found on the statement without a prior 掛失 must be reported within **20 days**. **[UNVERIFIED]**
- **Disclosure duty.** 信用卡業務機構管理辦法 §40 requires issuers to disclose loss/theft handling, rights and duties when a card is used without authority, and the 信用卡交易帳款疑義之處理程序 (disputes). §52 requires a complaint hotline printed on the card back. Source: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0380055
- **Dispute (爭議帳款) process** at a large issuer:
  1. Contact the merchant first.
  2. File with the issuer within the deadline set by the card network (卡組織).
  3. The issuer submits a chargeback (剔退) through the network. If the acquirer rejects it, the issuer can add documents.
  4. If it is rejected again, the case goes to 仲裁 (arbitration). The loser bears the amount and the arbitration fee.
  
  The issuer cannot simply 止付 an authorised transaction. Source: 台新 https://www.taishinbank.com.tw/TSB/personal/credit/-00001/card-spending-dispute/process/
  - 台新's Q&A says qualifying cases may 暫緩繳交爭議帳款 while being processed. Exact day counts are **[UNVERIFIED]**; they are set by network rules, not Taiwanese law.
- **Card templates.** The 信用卡定型化契約範本 (103/9/12 version) is listed as current at https://www.rootlaw.com.tw/LetterContent.aspx?LCode=33&SOID=168144. I did not read its clauses. **[UNVERIFIED]**

## 6. Phone identity verification (客服身分確認)

- **Hua Nan's 24h line is (02) 2181-0101.** Hua Nan offers a **「客服通關碼」** (customer-service passcode): an individual applies for it online with a 晶片金融卡 + 讀卡機 and uses it as *one of* the ways the 24h agent confirms identity. Source: https://netbank.hncb.com.tw/netbank/servlet/TrxDispatcher?trx=com.lb.wibc.trx.eCounter_CallCenterPWD&state=webatmlogin (snippet).
- **Hua Nan's IVR** has options to 更改使用密碼 and 暫停語音服務 (the 電話語音 password). Source: hncb search snippet. **[UNVERIFIED: no exact page]**
- **Typical pattern elsewhere:** 身分證字號 + a 6-digit 電話理財密碼. Source: 渣打 https://www.sc.com/tw/ways-to-bank/phone-banking.html
- **Not verified as Hua Nan practice:** "身分證字號 + 生日" as the agent's script is common industry lore, but I could not cite it. **[UNVERIFIED]**
- **Change of mobile number.** Hua Nan's 線上申請 has a 變更手機號碼 flow (eCounter_ChgCPhone) that needs a 晶片金融卡 login. This matters because the OTP goes to the number on file. Source: https://netbank.hncb.com.tw/netbank/servlet/TrxDispatcher?trx=com.lb.wibc.trx.eCounter_ChgCPhone&state=webatmlogin&lang=CH
- **Device-based alternatives:**
  - **華南金融Fast-ID**: one 晶片金融卡 check plus device binding, then 生物辨識. Source: https://www.ithome.com.tw/news/134845 (snippet).
  - 行動認證 device binding for 非約定轉帳. Source, 2nd-hand: https://uptogo.com.tw/科技/華南app綁定？/
  - Hua Nan's online 非約定轉帳 on/off switch: https://netbank.hncb.com.tw/netbank/servlet/TrxDispatcher?trx=com.lb.wibc.trx.eCounter_IBNonTrsfSwitch&state=webatmlogin

## 7. Interbank basics

- **Bank code 008 = 華南商業銀行.** A branch code is 4 digits after it (e.g. 0081658). Source: https://www.cbc.gov.tw/public/data/8839533471.pdf and https://dbs.com.tw/iwov-resources/IB/html/bankcodelistCN.htm
- **Account number: 12 digits.** Source: bank-code tables (2nd-hand), https://uptogo.com.tw/?p=1802781. **[UNVERIFIED on hncb.com.tw]**
- **跨行手續費.** Common schedule (2026 reporting):
  - ≤ NT$500: free once per account per day.
  - NT$501–1,000: NT$10.
  - > NT$1,000: NT$15.
  
  Applies to ATM, online and mobile. The FSC said in Jan 2026 it would 研議 (study) a cut; none is confirmed. Source: https://www.businesstoday.com.tw/article/category/183017/post/202601080008/ (2nd-hand news).
- **24/7.**
  - **跨行轉帳** via the 財金 network is real-time and runs outside business hours. FISC still has maintenance windows, e.g. a 50-minute stop from 02:00 for a 2026 drill. Source: https://www.ctee.com.tw/news/20260325701650-430301 (snippet).
  - 跨行**匯款** (remittance) is different: 財金跨行匯款 final settlement is at **16:50** on the CBC system, so remittances follow business days. Source: https://www.laws.taipei.gov.tw/lawatt/Law/A040220021012400-20150702-1000-001.pdf
  - Transfers after 15:30 are booked to the next 營業日 although the funds show at once. Source, 2nd-hand: https://uptogo.com.tw/財經/轉帳會馬上收到嗎？/
- **牌告匯率.** Banks post 即期 (spot, account-to-account) and 現金 (cash notes) rates, each with 本行買入 / 本行賣出. Cash rates are wider: lower to buy, higher to sell.
  - Format reference: 臺灣銀行 https://rate.bot.com.tw/xrt/quote/2026-10-28/HKD/spot
  - Hua Nan updates its posted rates through the day. Source: https://uptogo.com.tw/財經/華南美金匯率/ (2nd-hand).
  - I did not obtain current HNCB figures. **Do not show real numbers as "today's"**; label demo rates as samples.
- **Time deposits.** 定期存款 runs 1 month–3 years; 定期儲蓄存款 is ≥1 year at a higher rate. Each has 機動利率 (floats with the CBC rate) or 固定利率 (locked at opening). Source, 2nd-hand: https://uptogo.com.tw/財經/華南銀行一年定存利率？/
  - Hua Nan's 自動轉期 options (本金/本息轉期) are **[UNVERIFIED]**: commonly offered industry-wide, but not confirmed on hncb.
  - Early 解約 forfeits promo rates (華南 e鍵享利 外幣定存). Source: same 2nd-hand page.
- **Business hours** 09:00–15:30 Mon–Fri. **[UNVERIFIED]**: standard for Taiwanese bank branches, but not confirmed on an hncb page.

## 8. Personal data: marketing consent and opt-out

- **個人資料保護法 §20 ¶2:** when the data subject 表示拒絕接受行銷, a non-government body must **應即停止** using their data for marketing.
- **§20 ¶3:** at the **首次行銷**, it must provide a way to refuse marketing and **pay the cost** of that refusal (so the opt-out must be free to the customer).

Source for both: https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=I0050021&flno=20

- **金融控股公司法 §43.**
  - Cross-selling between subsidiaries (共同行銷) needs prior FSC approval and must not harm customers.
  - Apart from 姓名及地址, sharing other customer data follows the 個資法.
  - The details of 資訊交互運用 are in the **金融控股公司子公司間共同行銷管理辦法**.
  
  Source: Presidential Gazette text https://www.president.gov.tw/PORTALS/0/BULLETINS/PAPER/PDF/7143-30.PDF (snippet). Regulation: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0380112 (not read in full).
- **Practice:** a 金控 subsidiary's account contract carries a field where the customer picks whether to **同意** their data being used for 共同行銷 揭露/轉介/交互運用, and can later revoke it. Source, law firm: https://www.leeandli.com/TW/Newsletters/4223.htm. The exact 辦法 §10–13 wording on revocation is **[UNVERIFIED]**.
- **Hua Nan applies.** 華南銀行 is a subsidiary of 華南金控, so the 共同行銷 consent covers sharing with sister firms such as 華南永昌證券 and 華南產物保險. **[UNVERIFIED: group membership is general knowledge, not fetched]**

---

## Map to the demo

| Demo element | Use these findings |
|---|---|
| **Identity check (phone + birthday + SMS OTP)** | #6. Call the factors 身分證字號 + 出生年月日, then an **簡訊OTP** to the 留存手機號碼 (registered mobile). Mention Hua Nan's real 「客服通關碼」 as an alternative factor. A mobile-number change should itself need a 晶片金融卡 or branch visit (#6 eCounter_ChgCPhone), because OTP is only as strong as the number on file. |
| **Payee list, new payee blocked <24h** | #1 and #2. **Change to T+2:** Hua Nan's rule since 2023-06-29 is **申辦日後次二日生效**; the 安控基準 floor is 次一日; same-name 本行DBU accounts take effect the same day. Show it as a business-day "生效日" date, not an hour counter. Also show the **60-組 cap**, the **首次非同一統編需臨櫃/視訊** rule, and the 虛擬通貨平台 block. Label payees 約定 vs 非約定. |
| **Watchlist** | #4. Use **警示帳戶 / 衍生管制帳戶** for the bank-side list and **疑似不法或顯屬異常交易** for monitoring flags. Use 財金 **約定轉入帳號灰名單** for payee screening. Actions: 暫停交易功能, 圈存, 退匯, 通報. Never call a customer-facing list "警示" unless a court or police notified it. |
| **Step-up code bound to amount + payee** | #1. This is exactly the 安控基準 requirement for **非約轉交易: 每筆 中信賴等級以上 (簡訊OTP/軟體OTP)**, with message integrity (交易內容不被竄改). Call it **交易驗證碼 / OTP**, and offer 行動認證 (device binding) or Fast-ID 生物辨識 as an alternative. Apply the **5萬 / 10萬 / 20萬** 非約定 caps (每筆/每日/每月) and **ATM 3萬/日**. 約定轉帳 needs only a password. |
| **Review above NT$500k** | #4. Call it **臨櫃關懷提問 / 異常交易人工審核** under 詐欺犯罪危害防制條例 §7–8, with an optional **指定聯絡人** call-back. NT$500k is not a regulatory threshold I could find; present it as the bank's own internal threshold. Note that online 非約定 can't reach 500k anyway without the 300萬 enhanced tier, so the review applies to 約定轉帳 or counter-style flows. |
| **Card freeze + dispute** | #5. Separate **掛失** (permanent; fee ≤ NT$200; liability ≤ NT$3,000 自負額; **0 for misuse in the 24h before 掛失**) from a temporary **暫停/凍結** (a bank-app feature, not in the rules). Dispute flow: 聯繫商店 → 向發卡行提出爭議帳款 → 卡組織 **剔退 (chargeback)** → 仲裁. Mention 暫緩繳交爭議款 while the case is open. |
| **Marketing opt-out, 5 channels** | #8. Label it **「拒絕行銷」/「行銷退出」 (個資法 §20)**: stop at once, offer it at the first contact, free to the customer. Add a separate **金控共同行銷 (交互運用) 同意** toggle for sharing with 華南金控 sister firms. This is the item judges from a 金控 bank will look for. |
| **FX rates** | #7. Show **即期 vs 現金** with **本行買入 / 本行賣出**, plus an 掛牌時間 (rate timestamp), and label the figures as samples. |
| **Time deposits** | #7. 定期存款 vs 定期儲蓄存款, **機動 vs 固定利率**, 存期 1月–3年, 到期 **自動轉期 (本金/本息)** **[UNVERIFIED wording]**, and 中途解約 loses the promo rate. |
| **General / footer** | Bank code **008**, 12-digit account number **[UNVERIFIED]**, 客服 **(02) 2181-0101**, 跨行手續費 (≤500 free once/day; 10; 15), and a 165 reminder: 「接到要求不掛斷直撥165的電話即為詐騙」. |
