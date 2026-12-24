// 회차별 취소 마감 계산. 규칙(refund_rules의 cancel_deadline 행)은 예매처마다 다르고, 공휴일을 다루는 방식은 어댑터의 holidayPolicy로 고른다
//  - "weekday": 공휴일이어도 그 요일의 시각을 쓴다
//  - "block"  : 공연일이 연휴(공휴일을 포함해 이어진 휴일) 안이거나 그 다음날이면 연휴 시작 전날로 당긴다
//  - "review" : 공휴일에 걸리면 비우고 needs_review
import { HOLIDAYS, HOLIDAY_YEARS } from "./holidays.js";
import { KST, WD, weekdayOf, addDays } from "./time.js";

export const HOLIDAY_POLICIES = ["weekday", "block", "review"];
const MAX_BLOCK_DAYS = 5;

const isOffDay = (d) => HOLIDAYS.has(d) || weekdayOf(d) === 0 || weekdayOf(d) === 6;
// 평범한 주말은 공휴일이 없으니 연휴가 아니다 → null
export function holidayBlockOf(d) {
  if (!isOffDay(d)) return null;
  let start = d, end = d;
  while (isOffDay(addDays(start, -1))) start = addDays(start, -1);
  while (isOffDay(addDays(end, 1))) end = addDays(end, 1);
  let has = false, days = 0;
  for (let x = start; x <= end; x = addDays(x, 1)) { days++; if (HOLIDAYS.has(x)) has = true; }
  return has ? { start, end, days } : null;
}

// → { at, label } 또는 { at: null, why }. 확실하지 않으면 추측하지 않고 비운다
export function cancelDeadline(date, rules, holidayPolicy = "review") {
  const wd = weekdayOf(date);
  const rule = rules.find((r) => r.show_weekday === wd) || rules.find((r) => r.show_weekday == null);
  if (!rule || !rule.enabled || !rule.time_of_day) return { at: null, why: `${WD[wd]}요일 공연 취소 마감 규칙 없음` };

  let deadline = addDays(date, rule.offset_days), note = "";
  if (holidayPolicy !== "weekday") {
    const unknown = [date, deadline].find((d) => !HOLIDAY_YEARS.has(d.slice(0, 4)));
    if (unknown) return { at: null, why: `${unknown.slice(0, 4)}년 공휴일 목록 없음` };
  }
  if (holidayPolicy === "review" && (HOLIDAYS.has(date) || HOLIDAYS.has(deadline))) return { at: null, why: `공휴일에 걸림 (공연 ${date}, 마감 ${deadline})` };
  if (holidayPolicy === "block") {
    const block = holidayBlockOf(date) || holidayBlockOf(addDays(date, -1));
    if (block && block.days > MAX_BLOCK_DAYS) return { at: null, why: `연휴 ${block.start}~${block.end} (${block.days}일) 판단 애매` };
    if (block) { deadline = addDays(block.start, rule.offset_days); note = ", 연휴 전"; }
  }
  const time = rule.time_of_day.slice(0, 5);
  return { at: `${deadline}T${time}:00${KST}`, label: `취소 마감 (${WD[weekdayOf(deadline)]} ${time}${note})` };
}
