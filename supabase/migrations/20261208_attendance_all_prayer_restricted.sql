-- #11 출석 체크는 승인된 모든 교사 / #13 기도제목 restricted(담임·보조·관리자만 읽기)
drop policy att_ins on public.attendance; drop policy att_upd on public.attendance; drop policy att_del on public.attendance;
create policy att_ins on public.attendance for insert with check (is_approved());
create policy att_upd on public.attendance for update using (is_approved()) with check (is_approved());
create policy att_del on public.attendance for delete using (is_approved());
alter table public.prayer_requests add column restricted boolean not null default false;
drop policy prayer_read on public.prayer_requests;
create policy prayer_read on public.prayer_requests for select using (is_approved() and (not restricted or can_edit_child(child_id)));
