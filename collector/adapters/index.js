// 어댑터 목록과 인터페이스. 예매처마다 다른 것은 전부 어댑터 안에, 나머지는 lib/에 둔다.
//
// Adapter
//   id             refund_rules·vendors의 vendor_id와 같은 값
//   name           화면에 보일 이름
//   holidayPolicy  공휴일의 취소 마감 처리: "weekday" | "block" | "review" (lib/deadlines.js)
//   productUrl(productId)  → 상품 URL
//   matchUrl(url)          → 이 예매처의 상품 URL이면 상품 id, 아니면 null
//   listNotices()          → Promise<{ id, productId }[]>   공지 목록(가벼운 요청)
//   readNotice(ref)        → Promise<Notice>                공지 1건의 상세. 새 공지에만 부른다
//
// Notice
//   id, title, body(HTML 또는 글자), venue, productId, noticeUrl, postedAt("YYYY-MM-DD")
//   opens  [{ kind: "presale" | "general", at: "2027-01-05T20:00:00+09:00", label }]
//   stats  { pinned_count?, notice_views? }
import { HOLIDAY_POLICIES } from "../lib/deadlines.js";
import { mockAdapter } from "./mock.js";

export const adapters = ["vendor-a", "vendor-b", "vendor-c"].map(mockAdapter);

// 어댑터가 인터페이스를 지키는지 확인. 문제 목록을 돌려준다(비어 있으면 통과)
export async function checkAdapter(a) {
  const problems = [];
  for (const k of ["id", "name"]) if (typeof a[k] !== "string" || !a[k]) problems.push(`${k} 없음`);
  if (!HOLIDAY_POLICIES.includes(a.holidayPolicy)) problems.push(`holidayPolicy "${a.holidayPolicy}"`);
  const missing = ["productUrl", "matchUrl", "listNotices", "readNotice"].filter((k) => typeof a[k] !== "function");
  if (missing.length) return [...problems, ...missing.map((k) => `${k}() 없음`)];
  if (a.matchUrl(a.productUrl("1")) !== "1") problems.push("matchUrl이 productUrl을 알아보지 못함");
  for (const ref of await a.listNotices()) {
    const n = await a.readNotice(ref), at = `공지 ${ref.id}:`;
    for (const k of ["id", "title", "body", "noticeUrl"]) if (typeof n[k] !== "string") problems.push(`${at} ${k}`);
    if (n.productId !== ref.productId) problems.push(`${at} 목록과 상세의 productId가 다름`);
    if (!Array.isArray(n.opens)) { problems.push(`${at} opens`); continue; }
    for (const o of n.opens) if (!["presale", "general"].includes(o.kind) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/.test(o.at)) problems.push(`${at} opens ${JSON.stringify(o)}`);
  }
  return problems;
}
