-- 가입 코드: 코드가 맞으면 자동 승인(교사), 아니면 기존처럼 승인 대기.
-- 적용된 SQL의 기록용 사본입니다. (app_settings·signup_log 모두 RLS 켬)
create table if not exists public.app_settings (key text primary key, value text not null default '', updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
create policy app_settings_admin_all on public.app_settings for all using (public.is_admin()) with check (public.is_admin());
create table if not exists public.signup_log (id bigserial primary key, at timestamptz not null default now(), ok boolean not null);
alter table public.signup_log enable row level security;
-- handle_new_user(): 가입 메타데이터의 code·classes·duties를 서버에서 검사. 1시간 내 틀린 코드 10회 이상이면 코드 무시.
