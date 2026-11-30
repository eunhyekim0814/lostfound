// 분실물 제자리 설정 파일
// Supabase 대시보드 > Project Settings > API 에서 두 값을 복사해 넣으세요.
// anon(public) key는 브라우저에 공개되도록 만들어진 키입니다. service_role key는 절대 넣지 마세요.
window.LF_CONFIG = {
  SUPABASE_URL: 'https://pppppeuimaspxdgyotdp.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwcHBwZXVpbWFzcHhkZ3lvdGRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTAzNjAsImV4cCI6MjExMTU4NjM2MH0.l9upXi6EUwwHiMjzRhZXqy6864YvmbAx0IqSGas9Qhk',
  MODEL: 'clip',             // 비교 시험: CLIP 16/17, MobileNet 11/17 → CLIP
  CONFIDENCE_MIN: 0.6,       // 이보다 낮으면 "다시 찍어 주세요" + 직접 고르기 (F-01)
  OLD_DAYS: 14,              // 이 날짜보다 오래 남은 물건 표시 (F-06)
  VERSION: 'v1.1'
};
