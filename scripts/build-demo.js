// 어댑터 → 정규화 → 중복 제거 → 저장을 메모리 DB로 돌리고, 결과를 화면용 데모 데이터로 내보낸다.
// 기준 날짜와 id가 고정이라 몇 번을 돌려도 같은 파일이 나온다(CI에서 비교)
import fs from "node:fs";
import { adapters } from "../collector/adapters/index.js";
import { exampleSeed } from "../collector/fixtures/seed.js";
import { memoryDb } from "../collector/lib/memory-db.js";
import { runAdapter } from "../collector/lib/pipeline.js";
import { seedSql } from "./build-seed.js";

const BASE_DATE = "2026-12-21"; // 월요일. 화면은 여기서 주 단위로 날짜를 옮긴다
const FAVORITES = /유리온실밴드|달빛우체국/; // 관심 공연은 원래 관리자가 고른다

export async function buildDemo() {
  const d = memoryDb(exampleSeed());
  for (const a of adapters) await runAdapter(d, a, { now: `${BASE_DATE}T09:00:00+09:00` });
  for (const s of d.tables.shows) if (FAVORITES.test(s.title)) await d.update("shows", `id=eq.${s.id}`, { is_favorite: true });
  return {
    base_date: BASE_DATE,
    vendors: await d.select("vendors", "select=id,name,active"),
    rules: await d.select("refund_rules", "select=vendor_id,show_id,rule_key,enabled,base,offset_days,time_of_day,date_only,label,sort_order,fee_flat,fee_pct"),
    shows: await d.select("shows", "select=id,title,venue,genre,is_favorite,hidden,merged_into_id,pinned_count,notice_views,show_dates(id,starts_at,date_only,label),schedules(id,kind,starts_at,date_only,label,source,vendor_id,show_date_id),show_links(vendor_id,product_url,notice_url)&merged_into_id=is.null"),
  };
}

if (process.argv[1]?.endsWith("build-demo.js")) {
  const demo = await buildDemo();
  fs.mkdirSync(new URL("../web/demo/", import.meta.url), { recursive: true });
  fs.writeFileSync(new URL("../web/demo/data.json", import.meta.url), JSON.stringify(demo, null, 1) + "\n");
  fs.writeFileSync(new URL("../supabase/seed.sql", import.meta.url), seedSql);
  console.log(`web/demo/data.json: 공연 ${demo.shows.length}개, supabase/seed.sql: 규칙 ${demo.rules.length}개`);
}
