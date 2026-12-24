// 중복 제거: 다른 예매처에 올라온 같은 공연 찾기
const QUOTES = /[〈〉<>《》「」『』‘’'"“”]/g;
export const normVenue = (s) => (s || "").toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/[\s\-_·.,'’"“”]/g, "");
export const normTitle = (s) => (s || "").toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(QUOTES, " ").replace(/[^0-9a-z가-힣]+/g, "");

// 두 글자씩 묶은 Dice 유사도 (0~1)
export function dice(a, b) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const grams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const A = grams(a), B = grams(b); let hit = 0;
  for (const [g, c] of A) hit += Math.min(c, B.get(g) || 0);
  return (2 * hit) / (a.length - 1 + b.length - 1);
}

// 판정: merge(확실) / candidate(애매 → 따로 저장하고 관리자에게 물음) / new
//  merge: 공연장·첫 공연일 일치 & 제목 유사도≥0.45
//         또는 첫 회차 날짜+시각 일치 & 유사도≥0.85 (공연장 표기가 달라도)
//         또는 한쪽 회차가 시간 미정이면 날짜 일치 & 유사도≥0.85
export function matchShow(rec, existing, vendorId) {
  const v = normVenue(rec.show.venue), t = normTitle(rec.show.title);
  let best = null;
  for (const e of existing) {
    if (e.vendors.includes(vendorId)) continue; // 이미 이 예매처 링크가 있는 공연은 product_url로 찾는다
    const ev = normVenue(e.venue);
    const venueMatch = !!(v && ev && (v.includes(ev) || ev.includes(v)));
    const dateMatch = !!(rec.first_date && rec.first_date === e.first_date);
    const timeMatch = !!(rec.first_at && e.first_at && new Date(rec.first_at).getTime() === e.first_at);
    const oneSideDateOnly = !rec.first_at || !e.first_at;
    const sim = dice(t, normTitle(e.title));
    let verdict = "new";
    if ((venueMatch && dateMatch && sim >= 0.45) || (timeMatch && sim >= 0.85) || (oneSideDateOnly && dateMatch && sim >= 0.85)) verdict = "merge";
    else if ((venueMatch && dateMatch) || (dateMatch && sim >= 0.6) || (venueMatch && sim >= 0.6)) verdict = "candidate";
    if (verdict === "new") continue;
    // 확실한 판정이 애매한 판정보다 먼저, 같은 판정끼리는 점수순
    const score = (verdict === "merge" ? 10 : 0) + (venueMatch ? 1 : 0) + (dateMatch ? 1 : 0) + (timeMatch ? 0.5 : 0) + sim;
    if (!best || score > best.score) best = { verdict, score, show: e, sim: +sim.toFixed(2) };
  }
  return best || { verdict: "new" };
}
