alter table public.absence_contacts add column method text check (method is null or method in ('전화','문자','방문','연락 안 됨'));
