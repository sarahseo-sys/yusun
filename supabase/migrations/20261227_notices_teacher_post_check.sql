-- v0.19.55 공지 작성 권한 확인 (정임진 선생님) — 확인 완료 (2026-12-27 KST, 변경 SQL 없음)
--
-- 2026-12-27 읽기 전용 확인 결과:
--   · 정임진 선생님: role='teacher', approved=true, duties={운영팀}, 사랑반 담임 → is_approved() = true
--   · notices RLS 정책:
--       notices_insert : INSERT, with check (is_approved() AND created_by = auth.uid())
--       notices_update : UPDATE, using/with check (created_by = auth.uid() OR is_admin())
--       notices_delete : DELETE, using (created_by = auth.uid() OR is_admin())
--   · authenticated 역할에 notices INSERT 권한 있음, insert를 막는 트리거 없음
--   → 서버 쪽에는 정임진 선생님(및 승인된 모든 교사)이 이미 공지를 쓸 수 있고,
--     앱에서도 '홈 → 📢 공지·나눔 → + 쓰기'로 누구나 쓸 수 있다 (js/notice.js).
--     이번 v0.19.55에서는 더 찾기 쉽게 '교사 공간' 바로가기에 '📢 공지 쓰기' 버튼을 추가했다.
--
-- 아래는 정책 상태를 확인만 하는 읽기 전용 쿼리 (실행해도 데이터가 바뀌지 않음):
select policyname, cmd, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename = 'notices'
 order by cmd, policyname;

-- 현재 DB에 위 정책이 그대로 있다면 이 파일을 실행할 필요는 없다 (새로 적용할 SQL 없음).
