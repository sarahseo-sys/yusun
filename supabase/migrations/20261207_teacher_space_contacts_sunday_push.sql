-- 적용 완료(2026-12-07). 기록용 사본. 예약 작업은 아래 cron.schedule로 등록됨.
create table public.teacher_prayers (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.teachers(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 300),
  answered boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.teacher_prayers enable row level security;
create policy tp_read on public.teacher_prayers for select using (is_approved());
create policy tp_ins on public.teacher_prayers for insert with check (is_approved() and teacher_id = auth.uid());
create policy tp_upd on public.teacher_prayers for update using (teacher_id = auth.uid() or is_admin()) with check (teacher_id = auth.uid() or is_admin());
create policy tp_del on public.teacher_prayers for delete using (teacher_id = auth.uid() or is_admin());

create table public.absence_contacts (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  memo text check (memo is null or char_length(memo) <= 200),
  created_by uuid not null default auth.uid() references public.teachers(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.absence_contacts enable row level security;
create policy ac_read on public.absence_contacts for select using (is_approved());
create policy ac_ins on public.absence_contacts for insert with check (is_approved() and created_by = auth.uid());
create policy ac_del on public.absence_contacts for delete using (created_by = auth.uid() or is_admin());

drop policy push_subs_insert on public.push_subs;
drop policy push_subs_select on public.push_subs;
drop policy push_subs_update on public.push_subs;
create policy push_subs_insert on public.push_subs for insert with check (user_id = auth.uid() and is_approved());
create policy push_subs_select on public.push_subs for select using (user_id = auth.uid());
create policy push_subs_update on public.push_subs for update using (user_id = auth.uid()) with check (user_id = auth.uid() and is_approved());

create table public.push_sunday_sent (sunday date primary key, sent_at timestamptz not null default now());
alter table public.push_sunday_sent enable row level security;
revoke all on public.push_sunday_sent from anon, authenticated;

alter table public.push_config add column if not exists cron_secret text;
update public.push_config set cron_secret = encode(gen_random_bytes(24), 'hex') where id = 1 and cron_secret is null;

-- 일요일 오전 7시 30분(한국) = 토요일 22:30 UTC
-- select cron.schedule('sunday-morning-push', '30 22 * * 6', $$ select net.http_post(url := 'https://aysoisbsawpiubjmlaux.supabase.co/functions/v1/notify-signup', body := '{"action":"sunday"}'::jsonb, headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select cron_secret from public.push_config where id = 1))); $$);
