-- 문서용 사본 (이미 적용됨): 사역 이름 정리 예배인도→예배팀, 준비팀→섬김팀 (SNS·사진은 섬김팀)
update public.teachers set duties = array_replace(array_replace(duties,'예배인도','예배팀'),'준비팀','섬김팀') where duties && array['예배인도','준비팀'];
update public.tasks set duty = case duty when '예배인도' then '예배팀' when '준비팀' then '섬김팀' else duty end where duty in ('예배인도','준비팀');
