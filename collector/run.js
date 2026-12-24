// 수집 실행
//   node collector/run.js                    메모리 DB로 끝까지 돌려 본다. 키도 네트워크도 필요 없다
//   node collector/run.js --adapter vendor-a 어댑터 하나만
//   node collector/run.js --write            Supabase에 저장 (SUPABASE_URL, SUPABASE_SERVICE_KEY 필요)
import { adapters } from "./adapters/index.js";
import { memoryDb } from "./lib/memory-db.js";
import { supabaseDb } from "./lib/supabase.js";
import { processUrlRequests, runAdapter } from "./lib/pipeline.js";
import { exampleSeed } from "./fixtures/seed.js";

const args = process.argv.slice(2);
const write = args.includes("--write");
const only = args.includes("--adapter") ? args[args.indexOf("--adapter") + 1] : null;
const targets = adapters.filter((a) => !only || a.id === only);
if (!targets.length) { console.error(`어댑터 없음: ${only} (있는 것: ${adapters.map((a) => a.id).join(", ")})`); process.exit(1); }

const d = write ? supabaseDb({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY }) : memoryDb(exampleSeed());
console.log(write ? "Supabase에 저장합니다" : "메모리 DB로 실행합니다 (저장하지 않음)");

let failed = 0;
for (const r of await processUrlRequests(d, targets)) console.log(`[URL 요청] ${r.status} ${r.url}: ${r.result}`);
for (const a of targets) {
  try { // 한 예매처가 실패해도 나머지는 계속한다
    const { listed, results, filled } = await runAdapter(d, a);
    console.log(`\n[${a.name}] 공지 ${listed}건, 신규 ${results.length}건, 시각 채움 ${filled}건`);
    for (const r of results) console.log(`  ${r.verdict.padEnd(9)} ${r.title}${r.matched ? ` → ${r.matched}` : ""}${r.status === "needs_review" ? " (확인 필요)" : ""}`);
  } catch (e) { failed++; console.error(`[${a.name}] 실패: ${e.message}`); }
}
process.exitCode = failed ? 1 : 0;
