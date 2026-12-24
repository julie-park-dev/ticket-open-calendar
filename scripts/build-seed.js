// collector/fixtures/seed.js → supabase/seed.sql. 메모리 DB와 실제 DB가 같은 예시 규칙을 쓰게 한다
import fs from "node:fs";
import { adapters } from "../collector/adapters/index.js";
import { exampleSeed } from "../collector/fixtures/seed.js";

const lit = (v) => (v == null ? "null" : typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v));
const { refund_rules } = exampleSeed();
const cols = ["vendor_id", "rule_key", "enabled", "base", "offset_days", "time_of_day", "date_only", "label", "sort_order", "show_weekday", "fee_flat", "fee_pct"];
const vendors = adapters.map((a) => { const base = a.productUrl("").replace("/products/", ""); return `  (${[a.id, a.name, base, `${base}/notices`].map(lit).join(", ")}, true)`; });

export const seedSql = `-- 예시 예매처와 취소 규칙. scripts/build-seed.js가 만든 파일이다
-- 값은 설명용이며 실제 예매처의 규정이 아니다. show_weekday: 0=일 … 6=토, null=요일 무관
insert into vendors (id, name, base_url, notice_list_url, active) values
${vendors.join(",\n")};

insert into refund_rules (${cols.join(", ")}) values
${refund_rules.map((r) => `  (${cols.map((c) => lit(r[c])).join(", ")})`).join(",\n")};
`;
if (process.argv[1]?.endsWith("build-seed.js")) fs.writeFileSync(new URL("../supabase/seed.sql", import.meta.url), seedSql);
