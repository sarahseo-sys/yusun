-- 주일 예배 정보(sundays): 승인된 모든 선생님이 입력·수정·삭제
drop policy if exists sundays_ins on public.sundays; drop policy if exists sundays_upd on public.sundays; drop policy if exists sundays_del on public.sundays;
create policy sundays_ins on public.sundays for insert with check (public.is_approved());
create policy sundays_upd on public.sundays for update using (public.is_approved()) with check (public.is_approved());
create policy sundays_del on public.sundays for delete using (public.is_approved());
