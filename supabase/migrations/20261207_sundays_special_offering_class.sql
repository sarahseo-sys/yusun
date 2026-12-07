-- 문서용 사본 (이미 적용됨): 특송·헌금은 선생님이 아니라 반으로 지정
alter table public.sundays
  add column if not exists special_class integer references public.classes(id) on delete set null,
  add column if not exists offering_class integer references public.classes(id) on delete set null;
