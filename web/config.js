// 화면 설정. 아래는 예시 값이고, 이대로 두면 web/demo/data.json을 읽는 데모 모드로 열린다.
// 여기에는 공개 키(publishable)만 넣는다. service 키는 절대 넣지 않는다.
window.APP_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-PUBLISHABLE-KEY",
  // 배포한 사이트 주소. 로그인 메일 링크와 회차 링크에 쓴다. 비우면 지금 열린 주소를 쓴다
  SITE_URL: "",
};
