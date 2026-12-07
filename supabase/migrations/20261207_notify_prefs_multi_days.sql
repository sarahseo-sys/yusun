-- 문서용 사본: 알림 요일 여러 개 선택 (dows 배열) + 같은 주 안에서 날짜별 중복 발송 방지(sent_on)
alter table public.notify_prefs add column if not exists dows smallint[] not null default '{0}';
update public.notify_prefs set dows = array[dow]::smallint[];
alter table public.push_digest_sent add column if not exists sent_on date not null default ((now() at time zone 'Asia/Seoul')::date);
alter table public.push_digest_sent drop constraint if exists push_digest_sent_pkey;
alter table public.push_digest_sent add primary key (user_id, sunday, sent_on);
