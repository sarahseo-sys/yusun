-- 문서용 사본 (이미 Supabase에 적용됨): 개인별 알림 요일·시간 + 10분마다 확인하는 주일 안내
create table if not exists public.notify_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dow smallint not null default 0 check (dow between 0 and 6),
  at_time time not null default '07:30',
  updated_at timestamptz not null default now()
);
alter table public.notify_prefs enable row level security;
create policy np_select on public.notify_prefs for select to authenticated using (user_id = auth.uid());
create policy np_insert on public.notify_prefs for insert to authenticated with check (user_id = auth.uid());
create policy np_update on public.notify_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy np_delete on public.notify_prefs for delete to authenticated using (user_id = auth.uid());
create table if not exists public.push_digest_sent (user_id uuid not null, sunday date not null, primary key (user_id, sunday));
alter table public.push_digest_sent enable row level security;
revoke all on public.push_digest_sent from anon, authenticated;
-- 예약: 'weekly-digest-push' */10 * * * * -> notify-signup action 'digest' (x-cron-secret은 push_config에서 읽음)
