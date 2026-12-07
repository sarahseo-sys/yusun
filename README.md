# 좋은교회 유치부 교사방

유치부 선생님들이 함께 쓰는 출석·달란트·기도제목·공지·일정 앱입니다. (Vercel + Supabase)

- 화면: 설치 없이 바로 열리는 정적 페이지 (`index.html`, `js/`)
- 서버: Supabase (모든 표에 RLS 켜짐). 코드에는 공개해도 되는 publishable 키만 있습니다.
- 알림: `sw.js`(서비스워커) + Supabase 기능 `notify-signup`
- 매일 `api/keepalive.js`가 Supabase를 한 번 깨워 무료 플랜 일시정지를 막습니다.
- 환경 변수(Vercel): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`

비밀 키(secret, service_role)는 이 저장소에 절대 넣지 않습니다.

자동 배포 연결 확인용 줄 (2026-12-07)
