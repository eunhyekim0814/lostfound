# 분실물 제자리 (Lost & Found in Its Place) v1.0

물건 사진을 찍으면 AI가 종류를 고르고 놓을 칸을 알려 주는 학교 분실물 보관실 웹 서비스.

## 기능
| 번호 | 기능 | 파일 |
|---|---|---|
| F-01 [AI] | 사진 → 종류·칸 표시, 확률 60% 미만이면 다시 찍기 + 직접 고르기 | classifier.js, app.js |
| F-02 | 이름을 적어 등록 (사진·종류·칸·시각 저장) | app.js |
| F-03 | 보관 목록 (회수 안 된 물건만, 종류별 보기) | app.js |
| F-04 | '가져갔음'으로 회수 기록 | app.js, supabase/setup.sql (pick_up) |
| F-05 | 선생님 기록 화면 (이름·통계·CSV) | app.js |
| F-06 | 14일 넘게 남은 물건 표시 | app.js |
| F-07 [AI] | 보관실 이용 예상 (문 열림 모델) | model/door_model.json, app.js |

## 폴더
- `index.html`, `style.css`, `app.js`, `classifier.js` — 화면과 동작
- `config.js` — Supabase 주소·anon key, 모델 선택(`mobilenet`/`clip`), 버전
- `model/lostfound_mobilenet_map.json` — MobileNet 1,000가지 이름 → 6종류 변환표
- `model/door_model.json` — 문 열림 모델 (평일·주말 시간당 평균)
- `supabase/setup.sql` — 테이블·권한·사진 저장소를 한 번에 만드는 SQL

## 처음 설정 (한 번만)
1. **Supabase**: supabase.com에서 새 프로젝트 → SQL Editor에 `supabase/setup.sql` 전체를 붙여 넣고 Run.
2. **선생님 계정**: Authentication → Users → Add user로 담당 선생님 이메일·비밀번호를 만든다 (기록 화면 F-05용).
3. **config.js**: Project Settings → API의 Project URL과 anon public key를 넣는다. (service_role key는 절대 넣지 않는다)
4. **GitHub**: 이 폴더를 새 저장소에 올린다.
5. **Vercel**: vercel.com → Add New Project → 그 저장소 선택 → Framework는 Other, 빌드 설정 없이 Deploy.
6. 배포 주소를 진로진학실 앞 컴퓨터에서 열고 카메라 권한을 허용한다.

## 칸 이름 바꾸기
보관실 칸이 정해지면 Supabase Table Editor → `shelves`에서 `shelf_name`, `place`를 고친다. 코드는 바꾸지 않아도 된다.

## 모델 바꾸기
모델 비교 시험 결과 CLIP이 낫다면 `config.js`의 `MODEL`을 `'clip'`으로 바꾸고 다시 올린다.

## 버전 기록
- v1.0 — 첫 배포
- v1.0.1 — 로그인 칸이 안 사라지는 버그 수정, 등록 권한(permission denied) SQL 보강
- v1.1 — 사용자 테스트 5명 피드백 반영: 이름 칸 Enter로 등록·회수, 화면 위 3단계 안내, 큰 찍기 버튼·카메라 화면 눌러 찍기·찍을 자리 네모, 가져가기 전 확인 창
