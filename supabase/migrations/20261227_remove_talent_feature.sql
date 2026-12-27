-- v0.19.55 달란트 기능 제거 — 방안 B (완전 삭제)
-- 사용자 최종 승인 (2026-12-27 20:15 KST): "1은 B"
--
-- 2026-12-27 읽기 전용 확인 결과:
--   · talent_logs 67건 (그중 2026-12-27 생성 3건), talent_totals 20행 모두 잔액 ≠ 0, 잔액 합계 283
--   · attendance 트리거 attendance_talent AFTER INSERT/DELETE/UPDATE → public.sync_attendance_talent()
--     (출석 체크 시 talent_logs에 +5 '출석' 적립, 해제 시 그 행 삭제)
--   · talent_logs 트리거 talent_spend_guard BEFORE INSERT → public.talent_spend_guard()
--   · cron.job 'talent_year_end_settle' (schedule '0 15 31 12 *', active) → select public.talent_year_end_settle()
--   · 테이블: talent_items(BASE TABLE), talent_logs(BASE TABLE) / 뷰: talent_totals, talent_item_usage
--
-- 방안 B (완전 삭제, 실행 본문): 과거 달란트 기록(talent_logs)을 통째로 지운다.
--   기록이 사라지므로 되돌릴 수 없다. (방안 A — 과거 기록 보존 + 연말 정산 차감 — 는 사용하지 않음)

begin;

-- 1) 출석 → 달란트 자동 적립/삭제 트리거 제거
drop trigger if exists attendance_talent on public.attendance;

-- 2) 연말 정산 크론 해제 (다음 실행 예정: 2026-12-31 15:00 UTC = 2027-01-01 00:00 KST)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'talent_year_end_settle') then
    perform cron.unschedule('talent_year_end_settle');
  end if;
end $$;

-- 3) 달란트 기록 완전 삭제 (잔액 뷰 talent_totals도 자동으로 0이 됨)
delete from public.talent_logs;

-- 4) 예전 화면(캐시된 구버전)에서 talent_logs/talent_items에 더 이상 쓰지 못하게 (읽기는 유지)
revoke insert, update, delete on public.talent_logs from anon, authenticated;
revoke insert, update, delete on public.talent_items from anon, authenticated;

commit;

-- 실행 후 확인(읽기 전용):
-- select count(*) as logs_cnt from public.talent_logs;
-- select count(*) filter (where total <> 0) as nonzero_kids, coalesce(sum(total), 0) as sum_balance from public.talent_totals;
-- select tgname from pg_trigger where tgrelid = 'public.attendance'::regclass and not tgisinternal;
-- select jobname from cron.job where jobname = 'talent_year_end_settle';
