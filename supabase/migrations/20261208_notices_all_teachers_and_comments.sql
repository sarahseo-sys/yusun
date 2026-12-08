-- 문서용 사본 (이미 적용됨). 공지: 승인된 모든 선생님이 쓰고 글쓴이/관리자만 수정·삭제, 댓글 + 댓글 알림 트리거
drop policy if exists notices_insert on public.notices;
drop policy if exists notices_update on public.notices;
drop policy if exists notices_delete on public.notices;
create policy notices_insert on public.notices for insert with check (is_approved() and created_by = auth.uid());
create policy notices_update on public.notices for update using (created_by = auth.uid() or is_admin()) with check (created_by = auth.uid() or is_admin());
create policy notices_delete on public.notices for delete using (created_by = auth.uid() or is_admin());

create table public.notice_comments (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.teachers(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notice_comments enable row level security;
create index notice_comments_notice_idx on public.notice_comments(notice_id, created_at);
create policy nc_read on public.notice_comments for select using (is_approved());
create policy nc_insert on public.notice_comments for insert with check (is_approved() and author_id = auth.uid());
create policy nc_delete on public.notice_comments for delete using (author_id = auth.uid() or is_admin());

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path to 'public','extensions' as $$
begin
  begin
    perform net.http_post(
      url := 'https://aysoisbsawpiubjmlaux.supabase.co/functions/v1/notify-signup',
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('comment_id', new.id)
    );
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.notify_comment() from public, anon, authenticated;
create trigger notice_comments_notify after insert on public.notice_comments for each row execute function public.notify_comment();
