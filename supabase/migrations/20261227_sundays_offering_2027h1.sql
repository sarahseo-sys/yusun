-- v0.19.55 2027년 상반기(2027-01-03 ~ 2027-06-27) 주일 '특송·헌금' 반 변경 — 적용 완료 (2026-12-27 KST)
--
-- 사용자 제공 '킹덤스토리 1학기 진행표'의 헌금기도(헌금특송) 열:
--   7세반 → 6세반 → 4·5세반 → 사랑반  (4주 반복, 26주)
-- 앱에서는 한 주일의 '특송·헌금'을 sundays.offering_class 한 칸으로 쓰고 저장할 때 special_class에도 같은 값을 넣는다.
--   (js/home.js: const ROLES = [['prayer_by','기도'], ['offering_class','특송·헌금']]; 저장 시 special_class=offering_class, special_by/offering_by=null)
--
-- 2026-12-27 읽기 전용 확인:
--   · sundays 2027-01-03~06-27 행은 26개 모두 있음. 현재는 5개 반이 7→6→5→4→사랑 순환(예: 01-03 7세반, 01-10 6세반, 01-17 5세반, 01-24 4세반, 01-31 사랑반)
--   · 26개 행 모두 special_class = offering_class 이고, special_by·offering_by는 모두 NULL
--   · 반 id (통합 후): 사랑반 1, 4·5세반 3, 6세반 4, 7세반 5
--     ※ 20261227_merge_class_4_5.sql 을 먼저 실행해야 한다 (4세반 id 2는 사라지고 5세반 id 3이 '4·5세반'이 됨).
--
-- 이 SQL은 offering_class·special_class만 바꾼다. 대표기도(prayer_by)·공과활동(activity/activity_by)은 건드리지 않는다.
-- (표와 다른 부분은 보고서의 '표 vs DB 차이' 참고 — 01-10 공과활동 '신학기 모임', 03-28 '부활절'은 DB activity_by가 비어 있음)

begin;

update public.sundays s
   set special_class = v.cid, offering_class = v.cid, special_by = null, offering_by = null
  from (values
    ('2027-01-03'::date, 5),  -- 7세반
    ('2027-01-10'::date, 4),  -- 6세반
    ('2027-01-17'::date, 3),  -- 4·5세반
    ('2027-01-24'::date, 1),  -- 사랑반
    ('2027-01-31'::date, 5),
    ('2027-02-07'::date, 4),
    ('2027-02-14'::date, 3),
    ('2027-02-21'::date, 1),
    ('2027-02-28'::date, 5),
    ('2027-03-07'::date, 4),
    ('2027-03-14'::date, 3),
    ('2027-03-21'::date, 1),
    ('2027-03-28'::date, 5),
    ('2027-04-04'::date, 4),
    ('2027-04-11'::date, 3),
    ('2027-04-18'::date, 1),
    ('2027-04-25'::date, 5),
    ('2027-05-02'::date, 4),
    ('2027-05-09'::date, 3),
    ('2027-05-16'::date, 1),
    ('2027-05-23'::date, 5),
    ('2027-05-30'::date, 4),
    ('2027-06-06'::date, 3),
    ('2027-06-13'::date, 1),
    ('2027-06-20'::date, 5),
    ('2027-06-27'::date, 4)
  ) v(sunday, cid)
 where s.sunday = v.sunday;

commit;

-- 실행 후 확인(읽기 전용):
-- select s.sunday, c.name as offering_class, s.special_class, s.offering_class
--   from public.sundays s left join public.classes c on c.id = s.offering_class
--  where s.sunday between '2027-01-03' and '2027-06-27' order by s.sunday;
-- (기대: 7세반, 6세반, 4·5세반, 사랑반 순서가 4주마다 반복, special_class = offering_class)
