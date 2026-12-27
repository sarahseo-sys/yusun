-- v0.19.55 음력 생일 지원 — 적용 완료 (2026-12-27 KST, Supabase SQL Editor에서 실행)
--
-- 설계: 생일 '연도'는 받지 않으므로(birth_month, birth_day만 저장) 음력 생일은 해마다 양력 날짜가 달라진다.
--   그래서 birth_month/birth_day에는 입력한 그대로(음력이면 음력 월·일)를 두고, birth_lunar 칸으로 음력 여부를 표시한다.
--   화면(home.js·together.js·att.js)이 해마다 KASI 음력 표(js/lunar.js, 1950~2050)로 양력 날짜를 계산해 보여 준다.
--   (대안: 스키마 변경 없이 올해/내년 양력 날짜만 birth_month/birth_day에 저장 → 다음 해부터 생일이 11일쯤 어긋나므로 비권장)
--   윤달 생일은 별도 칸 없이 그 해의 같은 달(보통달)로 계산한다 (연도를 받지 않아 윤달 여부를 알 수 없기 때문).
--
-- 2026-12-27 읽기 전용 확인:
--   · teachers/children 모두 birth_month, birth_day(integer)만 있고 birth_lunar 없음
--   · 김미량 선생님(id 65f7da25-4449-4cf4-a55a-fa7cd8005c7c): birth_month=1, birth_day=12, birth_lunar(예정)=true
--     → 음력 1월 12일 기준 양력 2026-02-28, 2027-02-18 (KASI 표)
--   · update_my_birthday(m integer, d integer) SECURITY DEFINER, authenticated에 execute 권한

begin;

-- 1) 음력 여부 칸 추가
alter table public.teachers add column if not exists birth_lunar boolean not null default false;
alter table public.children add column if not exists birth_lunar boolean not null default false;

-- 2) 김미량 선생님 생일을 음력으로 표시 (월·일 값 1/12는 이미 음력 값으로 들어 있어 그대로 둔다)
update public.teachers
   set birth_lunar = true
 where id = '65f7da25-4449-4cf4-a55a-fa7cd8005c7c'
   and name = '김미량'
   and birth_month = 1 and birth_day = 12;

-- 3) 내 생일 저장 RPC: 기존 인자 이름(m, d)을 유지하고 lunar를 추가 (기본값 false)
--    기본값이 있는 새 함수를 겹쳐 만들면 RPC가 어느 쪽인지 못 고르므로 기존 함수를 지우고 다시 만든다.
drop function if exists public.update_my_birthday(integer, integer);
create or replace function public.update_my_birthday(m integer, d integer, lunar boolean default false)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (m is null) <> (d is null) then raise exception '월과 일을 함께 적어주세요'; end if;
  if m is not null then
    if m not between 1 and 12 or d < 1 or d > 31 then raise exception '날짜가 올바르지 않아요'; end if;
    if coalesce(lunar, false) and d > 30 then raise exception '음력은 29일 또는 30일까지예요'; end if;
    if not coalesce(lunar, false) and d > extract(day from (make_date(2024, m, 1) + interval '1 month - 1 day')) then
      raise exception '날짜가 올바르지 않아요';
    end if;
  end if;
  update public.teachers
     set birth_month = m, birth_day = d, birth_lunar = coalesce(lunar, false)
   where id = auth.uid();
end $$;
revoke all on function public.update_my_birthday(integer, integer, boolean) from public, anon;
grant execute on function public.update_my_birthday(integer, integer, boolean) to authenticated, service_role;

commit;

-- 실행 후 확인(읽기 전용):
-- select name, birth_month, birth_day, birth_lunar from public.teachers where name = '김미량';
-- select count(*) from public.children where birth_lunar;  -- 0 (아직 아이는 모두 양력)
--
-- 배포 순서 주의: 이 SQL을 먼저 적용한 뒤 v0.19.55 코드를 푸시해야 한다.
-- (웹 코드는 birth_lunar 칸이 없으면 예전 방식으로 자동으로 물러가게 해 두었지만, 칸이 있어야 음력이 저장된다.)
