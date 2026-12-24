// 정규화: 어댑터가 돌려준 공지(Notice) 1건 → DB에 넣을 레코드. 예매처와 무관한 규칙만 둔다
import { clean, cleanTitle, htmlToText, isGenericTitle, titleFromBody } from "./text.js";
import { parseShowDates } from "./dates.js";
import { cancelDeadline } from "./deadlines.js";

const FANMEETING = /팬\s*미팅|팬\s*파티|팬콘|FAN\s?MEETING|FAN\s?PARTY|FANCON/i;

export function buildRecords(notice, adapter, cancelRules) {
  const warnings = [];
  const text = htmlToText(notice.body);
  const { title: fromTitle, badge } = cleanTitle(notice.title);
  const title = fromTitle || titleFromBody(text) || badge || clean(notice.title);
  if (isGenericTitle(title)) warnings.push(`제목이 일반 단어("${title}") → 공연 저장 안 함`);

  const venue = clean(notice.venue) || (text.match(/공연\s*장소\s*[:：]\s*(.+)/) || [])[1]?.trim() || null;
  if (!venue) warnings.push("공연장 없음");
  const show = { title, venue, genre: FANMEETING.test(title) ? "fanmeeting" : "concert" };

  if (!notice.productId) warnings.push("상품 id 없음 → 상품 URL 대신 공지 URL");
  const link = {
    vendor_id: adapter.id, vendor_product_id: notice.productId || null,
    product_url: notice.productId ? adapter.productUrl(notice.productId) : notice.noticeUrl, notice_url: notice.noticeUrl,
  };

  const schedules = notice.opens.map((o) => ({ kind: o.kind, starts_at: o.at, label: o.label ?? null, source: "collected" }));
  const general = schedules.find((s) => s.kind === "general");
  if (!general) warnings.push("일반예매 일시 없음");

  const showDates = parseShowDates(text, warnings);
  for (const d of showDates) {
    const c = cancelDeadline(d.date, cancelRules, adapter.holidayPolicy);
    if (c.at) schedules.push({ kind: "cancel_deadline", starts_at: c.at, label: c.label, source: "computed", rule_key: "cancel_deadline", for_show_date: d.starts_at });
    else warnings.push(`회차 ${d.date} 취소 마감 비움: ${c.why}`);
  }

  const first = showDates.slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  return {
    notice: {
      vendor_id: adapter.id, vendor_notice_id: String(notice.id), title: clean(notice.title), notice_url: notice.noticeUrl,
      badge, posted_at: notice.postedAt ?? null, open_at: general?.starts_at ?? null,
      parse_status: warnings.length ? "needs_review" : "ok", parse_error: warnings.join("; ") || null,
      raw: { body_text: text },
    },
    show, link, schedules,
    stats: notice.stats || {},
    show_dates: showDates.map(({ date, ...x }) => x),
    first_date: first?.date ?? null,
    first_at: first && !first.date_only ? first.starts_at : null,
  };
}
