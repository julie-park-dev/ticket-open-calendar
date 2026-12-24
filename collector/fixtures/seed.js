// 예시 예매처와 취소 규칙. supabase/seed.sql과 같은 내용이다. 값은 설명용이며 실제 예매처의 규정이 아니다
import { adapters } from "../adapters/index.js";

const beforeShow = [[10, { fee_flat: 4000 }], [7, { fee_pct: 10 }], [3, { fee_pct: 20 }]];
const deadline = (show_weekday, offset_days, time_of_day) => ({ rule_key: "cancel_deadline", base: "show_date", offset_days, time_of_day, show_weekday, label: "취소 마감", sort_order: 60, fee_pct: 30 });
const DEADLINES = {
  "vendor-a": [0, 1, 2, 3, 4, 5, 6].map((w) => deadline(w, -1, w <= 1 ? "12:00" : "18:00")), // 마감일이 주말이면 12:00
  "vendor-b": [deadline(null, -1, "17:00")],
  "vendor-c": [0, 1, 2, 3, 4, 5, 6].map((w) => deadline(w, w === 1 ? -3 : -1, "17:00")), // 월요일 공연은 직전 금요일
};
const OPEN_RULES = {
  "vendor-a": [{ rule_key: "general_open_midnight", offset_days: 1, time_of_day: "00:00", label: "일반예매 당일 자정", sort_order: 40 }],
  "vendor-b": [{ rule_key: "general_open_plus_7d", offset_days: 7, label: "예매 후 7일 무료 취소 마감", sort_order: 50 }],
  "vendor-c": [{ rule_key: "general_open_plus_7d", offset_days: 7, label: "예매 후 7일 무료 취소 마감", sort_order: 50 }],
};

export function exampleSeed() {
  const rule = (vendor_id) => (r) => ({ vendor_id, show_id: null, enabled: true, time_of_day: null, date_only: false, show_weekday: null, fee_flat: null, fee_pct: null, ...r });
  return {
    vendors: adapters.map((a) => ({ id: a.id, name: a.name, active: true, last_collected_at: null })),
    refund_rules: adapters.flatMap((a) => [
      ...beforeShow.map(([n, fee], i) => ({ rule_key: `before_show_${n}d`, base: "show_date", offset_days: -n, label: `관람 ${n}일 전`, sort_order: (i + 1) * 10, ...fee })),
      ...OPEN_RULES[a.id].map((r) => ({ base: "general_open", ...r })),
      ...DEADLINES[a.id],
    ].map(rule(a.id))),
  };
}
