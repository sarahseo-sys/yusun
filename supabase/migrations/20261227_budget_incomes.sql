-- v0.19.56 회계 월별 지출·수입 — 수입(incomes) 테이블 신설 [초안 · 아직 미실행]
--
-- (2026-12-27 작성, 사용자가 미리보기 화면을 보고 승인하면 Supabase SQL Editor에서 실행)
-- 기존 테이블(expense_claims, budget_items, children, teachers, sundays 등)과 데이터는 건드리지 않고
-- 새 테이블 incomes 하나만 만든다.
--
-- 2026-12-27 읽기 전용 확인 (Supabase Dashboard Database → Policies / Functions):
--   · expense_claims 정책
--       claims_read       : SELECT, authenticated, using ((claimer_id = auth.uid()) OR can_handle_claims())
--       claims_upd_handler: UPDATE, authenticated, using/with check (can_handle_claims())
--   · can_handle_claims() 정의
--       select exists (select 1 from public.teachers
--                       where id = auth.uid() and approved and (is_treasurer or role = 'admin'));
--   · public.incomes 테이블은 아직 없음
--   → incomes는 네 가지 동작(SELECT/INSERT/UPDATE/DELETE) 모두 can_handle_claims() 하나로 막는다.
--     (회계 담당자 is_treasurer 또는 관리자 role='admin' + 승인된 교사만. 일반 교사·미승인·anon은 불가)
--
-- 실행 후 확인용 읽기 전용 쿼리 (실행해도 데이터가 바뀌지 않음):
--   select policyname, cmd, roles, qual, with_check
--     from pg_policies where schemaname = 'public' and tablename = 'incomes' order by cmd;
--   select column_name, data_type, is_nullable, column_default
--     from information_schema.columns where table_schema = 'public' and table_name = 'incomes' order by ordinal_position;

begin;

-- 1) 수입 내역 테이블
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  received_on date not null,                                   -- 받은 날
  category text,                                               -- 분류 (예: 주일헌금, 감사헌금, 교회지원금, 이월금, 기타)
  title text not null,                                         -- 내용
  amount integer not null check (amount > 0 and amount <= 1000000000),
  memo text,
  created_by uuid references public.teachers(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.incomes is '유치부 교사방 수입 내역 (회계 담당자·관리자 전용)';

create index if not exists incomes_received_on_idx on public.incomes (received_on);

-- 2) 수정할 때 updated_at 자동 갱신
create or replace function public.incomes_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists incomes_before_update on public.incomes;
create trigger incomes_before_update
  before update on public.incomes
  for each row execute function public.incomes_set_updated_at();

-- 3) RLS — 회계 담당자·관리자만 (expense_claims와 같은 can_handle_claims() 사용)
alter table public.incomes enable row level security;

drop policy if exists "incomes_read" on public.incomes;
create policy "incomes_read" on public.incomes
  for select to authenticated
  using (can_handle_claims());

drop policy if exists "incomes_ins" on public.incomes;
create policy "incomes_ins" on public.incomes
  for insert to authenticated
  with check (can_handle_claims());

drop policy if exists "incomes_upd" on public.incomes;
create policy "incomes_upd" on public.incomes
  for update to authenticated
  using (can_handle_claims())
  with check (can_handle_claims());

drop policy if exists "incomes_del" on public.incomes;
create policy "incomes_del" on public.incomes
  for delete to authenticated
  using (can_handle_claims());

-- 4) Data API 권한 — anon에는 열지 않고 authenticated에만 (실제 접근은 위 RLS가 최종 차단)
revoke all on table public.incomes from anon;
grant select, insert, update, delete on table public.incomes to authenticated;
grant all on table public.incomes to service_role;

commit;
