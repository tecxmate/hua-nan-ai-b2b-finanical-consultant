// Readable Traditional Chinese names for actions, shared by the gateway (reasons) and runtime (summaries).

export const ACTION_ZH: Record<string, string> = {
  update_contact_preferences: "拒絕行銷設定變更", open_dispute: "爭議帳款申請", renew_deposit: "定存轉期設定",
  request_financing_consult: "週轉金諮詢", grant_consent: "開放銀行授權", revoke_consent: "取消開放銀行授權",
  pay_supplier: "供應商付款", transfer_funds: "轉帳", freeze_card: "信用卡停用", report_lost_debit_card: "金融卡掛失",
  pay_card_bill: "繳納信用卡帳款", terminate_deposit: "定存中途解約", start_securities_account_opening: "證券開戶申請",
  confirm_securities_application: "證券開戶電子簽署", submit_risk_profile: "投資屬性問卷", choose_settlement_account: "交割帳戶設定",
  draft_collection_reminder: "催收通知草稿", handoff_to_human: "轉接專人", securities_final_approval: "證券開戶最終核准",
  verify_identity: "身分驗證", confirm_otp: "簡訊驗證碼確認", get_fx_rates: "匯率查詢", search_faq: "常見問題查詢",
  get_securities_application: "證券開戶進度查詢",
  start_business_checkup: "免費企業財務健檢", business_health_report: "企業財務健檢報告", get_credit_factors: "融資條件影響因素", gather_external_profile: "外部公開資訊彙整", create_service_plan: "建立服務計畫", get_service_plan: "服務計畫查詢",
  prepare_fx_remittance: "外匯匯款（申報書預填）", precheck_sme_loan: "信保／週轉金預審", apply_sme_loan: "週轉金貸款申請電子簽署",
  start_corporate_account_opening: "線上法人開戶", request_rm: "轉介客戶經理", sme_credit_review: "授信審核 · 專員",
  corporate_kyc_review: "法人開戶 KYC 覆核 · 專員", get_card_statement: "信用卡帳單查詢", list_consents: "授權查詢",
};

export const actionZh = (name: string): string => ACTION_ZH[name] ?? name;
