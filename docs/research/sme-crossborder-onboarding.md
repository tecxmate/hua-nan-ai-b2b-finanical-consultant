# SME cross-border and onboarding: research brief for the Hua Nan Bank pitch

Researched 2026-12-04. Every fact has a URL. **[UNCONFIRMED]** marks anything I could not check against a primary source. **[VERIFIED LIVE]** marks a fact I checked by calling the endpoint during this session.

---

## 1. Corporate overseas remittance (匯出匯款)

### 1.1 Governing rule: 外匯收支或交易申報辦法 (CBC; last amended 2022-12-26 / 民國111年12月26日)
Source: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0450009

| Threshold | Rule | Article |
|---|---|---|
| **NT$500,000 equivalent** or more | Every FX receipt, payment or transaction must be declared on the **外匯收支或交易申報書**. | Art. 2 |
| Company or 行號: cumulative **≤ US$50 million per year** | Can settle directly once the 申報書 is filled in (逕行結匯), with no approval and no supporting documents. | Art. 4(1)(3) |
| Company or 行號: **single settlement ≥ US$1 million** | Must attach the contract, approval letter or other evidence. The bank checks it matches the 申報書 before settling. | Art. 5(1) |
| Company or 行號: cumulative **> US$50 million per year** of necessary remittances | Needs **CBC approval**, applied for through the bank, before settling. | Art. 6(1) |
| 團體 or individuals | Annual cap of US$5 million. Supporting documents needed for a single transaction ≥ US$500,000. | Arts. 4–6 |
| Online declaration | A declaration can be filed electronically through a bank that the CBC has approved for e-FX. | Art. 11 |
| Adjustment | The CBC can change the amounts above. | Art. 7 |

**Correction to the brief:** Taiwan has **no "US$500k annual cap for companies without 核准"**. The corporate annual cap is **US$50 million**. The **US$500k** figure is the *per-transaction documentation* threshold for **individuals and groups**. For companies the documentation threshold is **US$1 million per transaction** (sources above). These caps apply to **NT$-to-FX settlement (結匯)**. A remittance paid out of an existing FX deposit involves no NT$ settlement, so it does not count toward them.

### 1.2 What the bank must collect (銀行業辦理外匯業務作業規範, as summarised in CBC documents)
- The bank acts on documents the customer completes, after checking identity or basic registration data. For a company that means checking the registration data on the MOEA 商工行政服務入口網. A remittance settled from NT$ that is ≥ NT$500k equivalent must also follow the 申報辦法.
- The SWIFT message must carry the required, accurate **originator information** and the required **beneficiary information**.
- A remittance settled from NT$ gets a **賣匯水單**. Other remittances get a different transaction voucher.
- Source: https://www.cbc.gov.tw/public/Attachment/831710561171.pdf (CBC attachment, 銀行業辦理外匯業務作業規範 excerpt). Amendment tables: https://www.cbc.gov.tw/tw/public/Attachment/811131622271.docx

### 1.3 Purpose codes (匯款性質 / 分類編號)
The current CBC list is 「匯出匯款之分類及說明」, bilingual, 16 pp: https://www.cbc.gov.tw/tw/dl-193403-67273aaad4a449f09de3653ad07364a1.html. Codes most relevant to SMEs:

| Code | Meaning (from the CBC list) |
|---|---|
| **70A** | Payment for imported goods where **the payer handled customs clearance** (formerly 700) |
| **701** | **Prepayment** for goods that will clear customs in Taiwan |
| 706 / 720 | Imported goods where the payee provides proof / goods ordered offshore and **delivered onshore** |
| **801 / 802** | Same nature as 706 / 720, but **the payer cannot provide proof documents** |
| **710** | 委外加工: materials bought abroad and processed abroad, **with no Taiwan customs clearance** |
| **711** | 商仲貿易 (merchanting / triangular trade) payments |
| 111 | Freight (shipping) |
| 192 | Trade-related commissions and agency fees |
| **195** | Intellectual-property licensing fees (royalties, software licences) |
| 19P | Outsourced R&D and purchase of R&D assets (patents, copyrights) |
| 19A / 19C / 19J / 19K | Postal and courier / operating leases / telecoms / repair and maintenance |
| 19G | Other services |
| 210 | Outward direct investment (share capital) |
| 250 | Residents' funds deposited overseas |
| 340 / 440 / 444 | Repayment of overseas loans / interest on foreign financing / import-finance interest |
| 692–695 | Bank-internal FX deposit and conversion codes. These are used by the bank, not chosen by the customer. |

- How the codes group: the CBC Q&A puts 710/711 (委外加工 and 商仲) in class D, and 70A–706 and 720 in class I. Source: https://www.cbc.gov.tw/tw/dl-31350-cb717696ef1948c494ad9fd1fe6869e1.html and https://www.cbc.gov.tw/tw/dl-192754-588bea376a524cd886c8193360d56b91.html (銀行業辦理外匯收支或交易資料申報問答集, 111年9月).
- The sub-codes for 692/693/695 changed on 2022-01-01. Source: CBC circular via https://www.cbc.gov.tw/tw/cp-379-134818-b0def-1.html **[UNCONFIRMED: detail page not fetched]**.

### 1.4 Hua Nan fees (primary, hncb.com.tw)
DBU outward remittance, 「國外匯兌業務收費標準一覽表」, effective **2024-06-20 (113.06.20)**:
- **Handling fee: 0.05% of the amount.** Counter T/T is min NT$150 and max NT$800. Bank draft is min NT$200 and max NT$800. **Digital channels (網銀, 行銀) are min NT$100 and max NT$800.**
- **Cable charge: NT$300 per T/T.** A draft costs NT$200.
- Charges levied by foreign banks are collected on top, at actual cost.
- Source: https://www.hncb.com.tw/wps/wcm/connect/9c0f1ef2-1c10-44ca-b01b-1e59bc853983/%E5%9C%8B%E5%A4%96%E5%8C%AF%E5%85%91%E6%A5%AD%E5%8B%99%E6%89%8B%E7%BA%8C%E8%B2%BB%E8%AA%AA%E6%98%8E.pdf?MOD=AJPERES. The figures come from a search-engine extract. The direct fetch timed out, so I count them as **cross-checked against the OBU sheet below** rather than read from the original.

OBU version (I read this PDF myself), effective 113.06.20:
- 0.05%. Counter T/T is US$10–40. Digital T/T is **US$10–30**. Cable charge is US$15.
- Remittances between OBU accounts are free. Remittances to a Taiwan parent company that banks with Hua Nan are free.
- Amendment, cancellation or enquiry costs US$10 plus cable. Foreign bank charges are added at actual cost.
- Source: https://www.hncb.com.tw/wps/wcm/connect/41431caa-e078-483c-a4e6-be74819e61ad/OBU%E5%8C%AF%E5%85%8C%E6%A5%AD%E5%8B%99%E6%94%B6%E8%B2%BB%E6%A8%99%E6%BA%96107.11.01.pdf?MOD=AJPERES

Charge options: **OUR** means the full amount reaches the beneficiary bank. **SHA/BEN** mean deductions are possible. This is standard SWIFT practice; I saw it on a secondary source, not on an HNCB page.

A typical all-in example for a US$30k T/T through Hua Nan e-banking: about NT$800 handling (0.05% ≈ NT$480, so the floor and cap matter) plus NT$300 cable, plus intermediary or OUR charges (often US$15–35). Uses the numbers above. Intermediary charges vary by corridor. **[UNCONFIRMED]**

### 1.5 Cut-off times
- Hua Nan's 「網路銀行交易類服務時間一覽表」 gives **DBU 09:00–15:30 and OBU 09:00–15:30** business hours. **FX transactions only work on business days, after FX rates are posted.** Source: https://www.hncb.com.tw/wps/wcm/connect/c0256d78-e42b-4a9a-ba55-fb733c705499/%E7%B6%B2%E8%B7%AF%E9%8A%80%E8%A1%8C%E4%BA%A4%E6%98%93%E6%99%82%E9%96%93%E4%B8%80%E8%A6%BD%E8%A1%A8.pdf?MOD=AJPERES (title and header seen in search; the full table timed out, so **the cut-off for "國外匯出匯款申請" specifically is [UNCONFIRMED]**).
- Hua Nan's domestic FX settlement platform (國內外幣結算平台): **enterprise users must release by 15:30**. After that the payment goes by SWIFT instead. Source: https://ibank.hncb.com.tw/netbank/pages/jsp/html/type3_msg.jsp
- Counter remittance hours are Monday to Friday, 09:00–15:30. Funds usually reach the beneficiary bank in **1–3 business days**. Source: https://www.hncb.com.tw/wps/portal/HNCB/per_finance/deposit/deposit/money_transfer

### 1.6 Hua Nan online corporate FX
- The 網路銀行「外匯專區」 offers outward remittance, inward remittance, cross-strait transfers and remittances, FX buy and sell, and **online L/C issuance for corporate accounts**. Only corporate accounts get the import and export functions. Source: https://event.hncb.com.tw/ibankqa/ebanking_fore_q3.shtml
- The corporate e-banking product 「全球財務通」 adds online import L/C, online export FX and bulk FX transfers. Source: https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/finance/digi_platform/online_banking (also https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/digital/global)
- The online outward-remittance application has its own rules page: https://ibank.hncb.com.tw/netbank/pages/jsp/GFFceRemitAply/html/GFFceRemitAply_rule.jsp?unit=OBU&page=-1. **Contents [UNCONFIRMED]; the fetch timed out.**
- Paper forms are available as downloads: 匯出匯款申請書 and per-currency 匯款指示單. Source: https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/eform
- The 華銀企業行動+ app listing names **"陸續新增外匯匯出匯款覆核／放行功能"** as future work, so maker-checker on mobile was not yet live in that listing. Source: https://apps.apple.com/tm/app/%E8%8F%AF%E9%8A%80%E4%BC%81%E6%A5%AD%E8%A1%8C%E5%8B%95/id1622178582. **[UNCONFIRMED whether it has since shipped]**
- Old TLS connections are being shut off from 2025-08-15. Source: hncb announcements via search, https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/eform **[secondary extract]**

### 1.7 What an AI could pre-fill for a remittance
- **Purpose code:** from the invoice and its Incoterms, plus whether goods clear Taiwan customs.
  - Goods cleared in Taiwan → 70A. Prepayment → 701.
  - Goods shipped from a third country to a third country → 711. Processing abroad → 710.
  - SaaS or licence → 195. Freight → 111. Commission → 192.
  - Flag **801/802** whenever no proof document exists. Those codes need different handling.
- **Amount checks:** the NT$500k declaration trigger, the US$1M per-transaction documentation trigger, and a running annual total against the US$50M cap.
- **Beneficiary block:** name, address, account or IBAN, SWIFT/BIC, and bank address, taken from the invoice. Validate the IBAN checksum and the BIC format.
- **Remitter block:** from the company registry (see §4).
- **Charge option:** OUR, SHA or BEN.
- **Attachments:** an invoice, PO or contract pack for ≥ US$1M.

---

## 2. Online corporate account opening (法人開戶)

### 2.1 Yes, it is possible online today, for all companies
The bankers' association template is 「銀行受理客戶以網路方式開立數位存款帳戶作業範本」. Latest version: passed by the association on **2025-08-28**, FSC 備查 on **2025-11-04 (金管銀法字第1140231450號)**. An earlier FSC 備查 was 2024-08-22. I read the PDF myself: https://law.banking.gov.tw/Chi/GetLawFile.ashx?FileID=0000407507

- **Who can apply.** 「非個人戶係指非屬自然人之公司、組織或團體，其負責人／實質受益人皆限成年自然人」 (Art. 2): non-natural-person companies, organisations or groups whose responsible person and beneficial owners are all adult natural persons. So **every company** now qualifies. The earlier phases were:
  - 2019: sole proprietorships (https://finance.technews.tw/2019/11/29/digital-depositors-loosening/).
  - Later: companies with ≤ 3 shareholders (https://www.bnext.com.tw/article/66214/digital-bank-account).
  - 2024: all companies (https://tw.news.yahoo.com/%E9%87%91%E7%AE%A1%E6%9C%83%E9%AC%86%E7%B6%81%E6%95%B8%E5%AD%98%E5%B8%B3%E6%88%B6%E7%B7%9A%E4%B8%8A%E9%96%8B%E6%88%B6-%E5%85%A8%E9%AB%94%E5%85%AC%E5%8F%B8-%E5%A4%96%E5%95%86%E5%8F%AF%E7%94%B3%E8%AB%8B-112043665.html).
- **Account class.** A corporate account may **only** be verified by the **Class 1** methods, and the weaker Class-1 sub-method (Art. 4 ¶1(3)) is excluded (Art. 4 ¶6). That leaves two options:
  - (a) upload the documents online, then verify the 負責人's original ID at a branch; or
  - (b) a highest-assurance certificate under the 電子簽章法 (key held on third-party-certified hardware) **plus a video session** that captures the customer's image and confirms a live, non-pre-recorded environment.
- **Data to capture** (Art. 3):
  - The company: name, official ID number (統編), date of incorporation, date of last change approval, contact details.
  - The 負責人's identity.
  - Each **beneficial owner**: name, date of birth, ID number, nationality.
  - **Senior managers**: name, date of birth, nationality.
- **Verification sources** (Art. 3):
  - Company documents must be checked against the MOEA 商業發展署 **全國商工行政服務入口網**.
  - The 負責人's ID is checked against **JCIC Z21** (ID reissue data) and **Z22** (fraud-report flags), plus a check of guardianship status (受監護/輔助宣告).
  - **Beneficial owners may be self-declared**, but some items must be checked against registry documents or annual reports.
  - Documents that cannot be verified online need extra steps, such as a branch visit or the original document.
- **Red flags the bank must screen for** (Art. 3 ¶5): an English name unrelated to the business, a shared PO box or shared address, the same 負責人 across unrelated businesses, cash flow inconsistent with the stated business, and adverse news.
- **Transfer limit (secondary):** when corporate accounts were added, the news reported a **non-designated transfer limit of NT$3 million per day** and allowed e-banking and a chip card to be applied for at the same time. Source: https://www.merit-times.com/news/59291 and https://today.line.me/tw/v3/article/LXwaqNV. **[UNCONFIRMED in the 2025 template text]**
- **Which banks offer it:** **[UNCONFIRMED]**. I found no primary list. Online banks (純網銀) were reported as the early adopters (merit-times link above). Whether **Hua Nan** offers online corporate opening is **[UNCONFIRMED]**. Ask the judges, or check https://www.hncb.com.tw/wps/portal/HNCB/cor_finance/area2/eform.

### 2.2 AML / KYC law
- **金融機構防制洗錢辦法** (FSC; law.moj lists it as 110.12.14). Source: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0380252
  - **Art. 3 ¶5:** for a legal person, obtain at least its name, legal form, **proof of existence**, registered office and principal place of business, and understand its business.
  - **Art. 3 ¶7(1):** beneficial owner = a natural person who controls the entity. **Control means directly or indirectly holding more than 25%** of the shares or capital (「直接、間接持有該法人股份或資本超過百分之二十五者」). Where nobody meets that, look for control by other means. Failing that, identify the **senior managers**.
  - **Art. 3 ¶7(3):** look-through is exempt for government bodies, state-owned enterprises, listed companies and their subsidiaries, regulated financial institutions and similar. The exemption is lost if bearer shares exist.
  - Indirect holdings are added together when computing the 25%. Bank practice per Cathay's AML Q&A: https://www.cathaybk.com.tw/cathaybk/-/media/dcf0b6161c74497abbcb66a45e5078b0.pdf?sc_lang=en
- **銀行防制洗錢及打擊資恐注意事項範本** (bankers' association, FSC 備查). This is the bank-level template that puts the 辦法 into practice. **I did not retrieve the current text or its 備查 date [UNCONFIRMED].** Search on law.banking.gov.tw. CBC documents refer to it by a longer name, 「銀行業防制洗錢及打擊資助恐怖主義注意事項」 (https://www.cbc.gov.tw/Public/Attachment/8141623671.docx).

---

## 3. 電子簽章法 (Electronic Signatures Act), as amended in 2024
Source: https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=J0080037. Last amended **2024-05-15 (民國113年05月15日)**. Effective from promulgation under Art. 22. Third reading was late April 2024; sources disagree between 04-26 and 04-30 (https://www.leeandli.com/TW/Newsletters/7256.htm, https://www.ithome.com.tw/news/161552).

- **Art. 4: functional equivalence.** A conforming e-document or e-signature is equal to paper and **cannot be denied effect solely for being electronic**.
- **Art. 5 ¶4: counterparty consent.** If the counterparty has not agreed in advance, it must be given a reasonable chance to object. **If it does not object, consent is presumed.**
- **Art. 6: presumption for digital signatures.** A **digital signature** backed by a licensed CA's certificate, within its validity and scope, is **presumed to be the person's own signature or seal**. This is the key change in the amendment.
- **Art. 11: exclusions.** Other laws can exclude the Act. Exclusions for judicial procedure must be announced by the Judicial Yuan or the MOJ (Lee and Li, above).
- **Art. 15: foreign CAs.** A foreign CA can be given equal effect if it is approved and meets reciprocity or interoperability conditions.

What this means for banks:
- The online-account template (§2.1) already ties corporate onboarding to "符合電子簽章法之安控基準最高信賴等級" (the highest assurance level under the e-banking security baseline).
- A TWSE e-signature briefing (Dec 2024) says the banking sector is revising the 《電子銀行業務安全控管作業基準》. Source: https://dsp.twse.com.tw/public/static/downloads/computerPlanningOperationsDepartment/01%E3%80%90%E5%B0%88%E9%A1%8C%E5%A0%B1%E5%91%8A%E3%80%91%E9%9B%BB%E5%AD%90%E7%B0%BD%E7%AB%A0%E5%89%B5%E6%96%B0%E6%9C%8D%E5%8B%99%E7%94%9F%E6%85%8B%E5%9C%88%E5%AF%A6%E5%8B%99%E5%88%86%E4%BA%AB_20241205094354.pdf **[outcome UNCONFIRMED]**.
- **Online corporate lending:** in 2021 the FSC opened online loans and online loan signing (對保) to new corporate customers, starting with domestic companies that have ≤ 3 adult shareholders. Source: https://www.cna.com.tw/news/afe/202106100398.aspx and https://www.bnext.com.tw/article/66214/digital-bank-account. **Whether the shareholder limit has since been lifted for loans is [UNCONFIRMED].**
- **Remittances:** e-banking FX is already done digitally (§1.6), and the CBC 申報辦法 Art. 11 allows electronic declaration.

### 工商憑證 (MOEACA), the company's digital certificate
- It provides three functions: **identity authentication, digital signature and encryption.** The MOEA warns that a login without a signing step may not carry legal intent. Source: https://www.ithome.com.tw/news/179617
- Who can get one: companies, branches, limited partnerships and registered businesses in Taiwan. Not available to entities that are dissolved, bankrupt or deregistered. Valid for **5 years**; renew within 60 days of expiry. Source: https://moeaca.nat.gov.tw/content/MOEACA_OSL.pdf
- **Mobile 工商憑證** has launched. It handles organisational identity and digital signatures on a phone, with no chip card or reader, and claims compliance with the 電子簽章法 and non-repudiation. It supports **delegation by department and purpose** (for example tendering only, tax only, or company registration only). Sources: https://www.ithome.com.tw/news/179617, https://technews.tw/?p=1557956, https://wantrich.chinatimes.com/news/20260518900564-420101
- The bank template accepts 工商憑證 for company verification. Source: https://finance.technews.tw/2019/11/29/digital-depositors-loosening/ (2019 opening for sole proprietorships names 自然人憑證, 工商憑證 and video).
- **Whether Hua Nan accepts mobile 工商憑證 is [UNCONFIRMED].** That makes it a good pitch question.

---

## 4. Open data that can pre-fill SME applications

| Source | What you get | Access | Licence |
|---|---|---|---|
| **MOEA 商工登記 (GCIS OAS API)** | 統編, company name, status, authorised and paid-in capital, **負責人 name**, address, incorporation date, last change date, registering authority. Other endpoints cover **directors and supervisors with shareholdings** (董監事資料), business items, a 統編-to-type lookup (company, branch or 商業), and name keyword search. | REST, JSON or XML, no key. Swagger: http://data.gcis.nat.gov.tw/resources/swagger/index.html. **[VERIFIED LIVE]** `data.gcis.nat.gov.tw/od/data/api/5F64D864-61CB-4D0D-8AD9-492047CC1EA6?$format=json&$filter=Business_Accounting_NO eq <統編>` returned name, capital, Responsible_Name, address and dates. | 政府資料開放授權條款 v1, free. https://data.gov.tw/dataset/22197, /13861, /22198, /108349 |
| **財政部 全國營業(稅籍)登記** | Address, 統編, head-office 統編, name, capital, setup date (ROC calendar), organisation type (獨資, 公司 and so on), **whether it issues 統一發票**, and up to 4 **industry codes** with names. **No 負責人 field** (the MOJ raised privacy concerns: https://laws.gov.taipei/law/Interpretation/ContentExport/FE292384?type=5). Covers active businesses only. | Bulk CSV or ZIP, updated **daily**: https://eip.fia.gov.tw/data/BGMOPEN1.csv. **[VERIFIED LIVE]** I read the header and the first rows. An OAS doc is referenced at https://eip.fia.gov.tw/OAI/v2/api-docs [unverified]. | 政府資料開放授權條款 v1, free. https://data.gov.tw/en/datasets/9400 |
| **電子發票 (MOF e-invoice platform)** | The developer API needs an **AppID and APIKey** from the MOF Fiscal Information Agency. **Where the buyer is a business or institution, the API returns only the invoice number and date, not the line items.** The current spec is v2.0 (2024-05-31). | Apply to the FIA. Rules: https://law-out.mof.gov.tw/LawContent.aspx?id=GL010122. Business-buyer limit: https://law-out.mof.gov.tw/EngLawContent.aspx?id=20695&lan=C. Spec: https://einvoice.nat.gov.tw/static/ptl/ein_upload/download/5160.pdf | Governed by the MOF's own API terms, **not** the open-data licence. Whether a bank or third party can pull an SME's sales and purchase invoices on its behalf with consent is **[UNCONFIRMED]**. The realistic path is for the SME to export from the platform's business portal, or for the bank to integrate through the SME's 加值服務中心 (value-added service provider). |

A licence note for the pitch: the **Open Government Data License v1** allows commercial reuse with attribution (data.gov.tw pages above). Even so, 負責人 names are personal data. Under the 個資法 they should be used for the KYC purpose only.

---

## What an AI agent could pre-fill or automate, and what stays with the bank

**The AI agent can pre-fill or automate:**
1. **Company KYC pack.** From the 統編, call the GCIS API for name, status, capital, 負責人, address and dates, and the directors and supervisors with shareholdings. Pull the industry codes and 統一發票 status from the FIA CSV. That fills the template's Art. 3 "非個人戶" fields almost completely.
2. **Draft beneficial-owner declaration.** Compute the 25% look-through from the 董監事 shareholding data and corporate shareholders, then follow the 25% → other control → senior management fallback chain. The template lets the customer **self-declare, as long as part of it is verified**.
3. **Red-flag pre-screen.** Run the template's anomaly list: English name unrelated to the business, shared address, same 負責人 across unrelated firms, industry code vs stated purpose. Flag the hits; the bank makes the decision.
4. **Remittance form.** Fill the beneficiary block (name, address, IBAN, BIC) from the invoice, with checksum validation. Draft the purpose code (70A, 701, 710, 711, 195, 111 and so on) from the invoice, Incoterms and customs route. Pick the charge option.
5. **Threshold logic.** Warn on the NT$500k declaration, US$1M per transaction (attach the contract or invoice) and the US$50M annual running total. Suggest paying from an existing FX deposit where that avoids settlement.
6. **Fee and timing estimate.** Use the published HNCB schedule (0.05% with NT$100–800 digital limits, NT$300 cable). Warn when an instruction would miss the 15:30 cut-off.
7. **Document assembly and e-signature.** Bundle everything for a signature with the **mobile 工商憑證** under the 電子簽章法 Art. 6 presumption.
8. **Working-capital context.** With consent, read the SME's own exported e-invoice data. Note that the API only exposes invoice number and date for B2B buyers.

**What stays with the bank:**
- **Identity verification of record.** Class-1 corporate opening requires either branch verification of the 負責人's original ID **or** a highest-assurance certificate **plus a live video** session (template Art. 4 ¶6). The JCIC Z21 and Z22 checks are bank-only.
- **Beneficial-owner verification and the CDD/EDD risk rating**, sanctions and PEP screening, and the decision to accept or refuse the customer (金融機構防制洗錢辦法 Art. 3).
- **Confirming that documents match the 申報書** for ≥ US$1M, and routing any CBC approval request above US$50M (申報辦法 Arts. 5–6). Final confirmation of the purpose code and the 賣匯水單.
- **Credit decisions**, collateral and guarantees, and loan 對保 under the bank's e-banking security rules.
- **Release of payment.** Maker-checker approval in corporate e-banking, and the SWIFT message content rules for originator and beneficiary data.
- **The relationship.** The 客戶經理 owns the case. The AI's output is a draft the specialist reviews, never a decision.

### Questions to put to the judges
- Does Hua Nan offer **online corporate account opening** today?
- Does it accept **mobile 工商憑證**?
- What is the exact cut-off for **網銀 outward remittance**?
- Has the 企業行動+ remittance **approval and release** feature shipped?
