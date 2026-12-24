-- (적용 완료 2026-12-24) 회계 담당자(is_treasurer)도 본인이 올린 지출 청구를 직접 처리(지급 완료·반려·되돌리기)할 수 있도록 허용
alter policy "claims_upd_handler"
on "public"."expense_claims"
to authenticated
using (can_handle_claims())
with check (can_handle_claims());
