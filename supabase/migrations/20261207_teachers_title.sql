-- 문서용 사본 (이미 적용됨): 선생님별 직분(부장·총무 등) 표시용 칸
alter table public.teachers add column if not exists title text check (title is null or char_length(title) <= 10);
