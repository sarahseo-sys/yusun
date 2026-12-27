-- v0.19.55 4세반 + 5세반 → '4·5세반' 통합 — 적용 완료 (2026-12-27 KST, 김현애 선생님은 미배정)
--
-- 2026-12-27 읽기 전용 확인:
--   classes: 1 사랑반(sort 1, 아이 5), 2 4세반(sort 2, 아이 2: 김예온·지온유, 교사 없음),
--            3 5세반(sort 3, 아이 6: 김상윤·김하진·신이나·정푸름·조수아·허인범, 서유선 담임·김미야 보조),
--            4 6세반(sort 4, 아이 4, 오선영 담임), 5 7세반(sort 5, 아이 6(재적 4), 김미량 담임)
--   참조: teacher_classes.class_id (ON DELETE CASCADE), children.class_id (제한),
--         sundays.special_class / offering_class (ON DELETE SET NULL)
--   sundays에서 class 2를 쓰는 행 3개, class 3을 쓰는 행 7개 (모두 2027-01-03~06-27 구간)
--   교사 배정 teacher_classes 중 class 2 행은 0개
--
-- [어느 반 ID를 남길까 — 5세반(id 3)을 남기는 것을 권장]
--   · 남기는 쪽 id 3: 아이 6명·교사 2명·sundays 7행이 이미 붙어 있어 옮길 데이터가 적다. 아이 담임(서유선)·보조(김미야)의 반 배정이 그대로 유지된다.
--   · 반대로 4세반(id 2)을 남기면 아이 6명·교사 2명·sundays 7행을 옮겨야 하고, 담임·보조 배정 행을 다시 만들어야 하며, 이름은 같아도 반 번호가 2로 바뀌어 기존 기록과 섞인다.
--   · 2027-01-01 00:05(KST)에 돌 예정인 크론 'class-reassign-2027' → public.apply_2027_classes() 가
--     지금은 ('김현애',2,'담임')으로 class 2를 넣는다. class 2를 지우면 그 크론이 실패하므로 아래에서 함수도 함께 고친다.
--   · 사용자 결정(2026-12-27 20:15 KST, "2는 미배정"): 김현애 선생님은 2027년 반 배정에서 제외(줄 삭제).
--     → 정임진→1 사랑반 담임, 서유선→3 4·5세반 담임, 김미야→3 4·5세반 보조, 오선영→4 6세반 담임, 김미량→5 7세반 담임.

begin;

-- 1) 5세반(id 3)을 '4·5세반'으로 바꾸고 반 순서를 빈틈없이 정리
update public.classes set name = '4·5세반', sort = 2 where id = 3;
update public.classes set sort = 3 where id = 4;
update public.classes set sort = 4 where id = 5;

-- 2) 4세반(id 2)의 아이·교사·주일 담당을 통합 반(id 3)으로 옮김
update public.children set class_id = 3 where class_id = 2;

insert into public.teacher_classes (teacher_id, class_id, position)
select teacher_id, 3, position from public.teacher_classes where class_id = 2
on conflict (teacher_id, class_id) do nothing;
delete from public.teacher_classes where class_id = 2;

update public.sundays set special_class  = 3 where special_class  = 2;
update public.sundays set offering_class = 3 where offering_class = 2;

-- 3) 빈 4세반(id 2) 삭제
delete from public.classes where id = 2;

-- 4) 2027-01-01 반 배정 함수도 통합 반 기준으로 갱신 (크론 'class-reassign-2027'이 이 함수를 부른다)
create or replace function public.apply_2027_classes()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  delete from public.teacher_classes;
  insert into public.teacher_classes (teacher_id, class_id, position)
  select t.id, v.cid, v.pos from (values
    ('정임진', 1, '담임'),
    ('서유선', 3, '담임'),
    ('김미야', 3, '보조'),
    ('오선영', 4, '담임'),
    ('김미량', 5, '담임')
  ) v(nm, cid, pos) join public.teachers t on t.name = v.nm;
end $$;
revoke all on function public.apply_2027_classes() from public, anon, authenticated;

commit;

-- 실행 후 확인(읽기 전용):
-- select id, name, sort from public.classes order by sort;
-- select class_id, count(*) from public.children where active group by class_id order by class_id;
-- select c.name, t.name, tc.position from public.teacher_classes tc join public.classes c on c.id=tc.class_id join public.teachers t on t.id=tc.teacher_id order by c.sort, t.name;
-- select count(*) from public.sundays where special_class = 2 or offering_class = 2;   -- 0
-- select jobname, active, schedule from cron.job where jobname = 'class-reassign-2027';   -- 그대로 active (함수만 바뀜)
--
-- 코드 반영: js/core.js SIGNUP_CLASSES를 [[1,'사랑반'],[3,'4·5세반'],[4,'6세반'],[5,'7세반']]으로 바꿈 (v0.19.55).
-- 가입 함수 handle_new_user()는 classes 테이블에 있는 id인지 그때그때 확인하므로(2026-12-27 확인) 따로 고칠 것이 없다.
