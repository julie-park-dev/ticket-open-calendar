// 데모 모드: Supabase 설정이 예시 값이면 수집기가 만든 데모 데이터(web/demo/data.json)로 화면을 연다.
// 로그인, 관리, 방문자 수는 DB가 필요해서 데모에서는 꺼진다
window.Demo = (() => {
  const url = (window.APP_CONFIG || {}).SUPABASE_URL || "";
  const on = !url || url.includes("YOUR-PROJECT");
  const WEEK = 7 * 864e5;

  // 데이터가 옛날 날짜로 굳지 않게 주 단위로 옮긴다(요일이 그대로라 취소 마감 규칙도 맞다)
  function shift(raw, today) {
    const base = Date.parse(raw.base_date + "T00:00:00Z");
    const ms = Math.floor((Date.parse(today + "T00:00:00Z") - base) / WEEK) * WEEK;
    const move = (row) => ({ ...row, starts_at: new Date(Date.parse(row.starts_at) + ms).toISOString() });
    return {
      vendors: raw.vendors, rules: raw.rules, showHidden: false,
      shows: raw.shows.map((s) => ({ ...s, show_dates: s.show_dates.map(move), schedules: s.schedules.map(move) })),
    };
  }
  async function load(today) {
    const res = await fetch("demo/data.json");
    if (!res.ok) throw new Error("web/demo/data.json이 없습니다. npm run build를 실행해 주세요.");
    return shift(await res.json(), today);
  }
  return { on, load };
})();
