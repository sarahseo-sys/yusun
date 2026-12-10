-- 달란트 사용(차감) 때 DB에서도 잔액을 검사 (적용 완료). 같은 아이의 동시 차감은 advisory lock으로 한 줄씩 처리.
create or replace function public.talent_spend_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare bal int;
begin
  if new.source = 'spend' and new.points < 0 then
    perform pg_advisory_xact_lock(hashtextextended(new.child_id::text, 0));
    select coalesce(sum(points), 0) into bal from public.talent_logs where child_id = new.child_id;
    if bal + new.points < 0 then raise exception '가진 달란트보다 많이 쓸 수 없어요'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.talent_spend_guard() from public, anon, authenticated;
drop trigger if exists talent_spend_guard on public.talent_logs;
create trigger talent_spend_guard before insert on public.talent_logs for each row execute function public.talent_spend_guard();
