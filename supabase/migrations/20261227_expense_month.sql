-- (적용 완료 2026-12-27) v0.19.57: 지출을 어느 달로 집계할지 따로 저장하는 컬럼
-- 사용한 날(used_on)과 집행일(handled_at) 원본은 그대로 두고, 처리할 때 고른 '지출 월'만 여기에 남긴다.
-- 값이 없으면(null) 기존 규칙: 지급 완료 = 집행일(handled_at)의 한국 날짜 기준, 접수·반려 = 사용한 날(used_on) 기준
alter table "public"."expense_claims"
  add column if not exists expense_month text
  constraint expense_claims_expense_month_check check (expense_month ~ '^\d{4}-(0[1-9]|1[0-2])$');

comment on column "public"."expense_claims"."expense_month" is 'Expense month (YYYY-MM) chosen when paid; null = handled_at (KST) date';
