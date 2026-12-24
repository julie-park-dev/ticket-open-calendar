// 의존성 없는 문법 검사: 모든 .js 파일을 node --check로, .json은 파싱으로 확인
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const root = new URL("..", import.meta.url);
const files = ["collector", "scripts", "test", "web"].flatMap((dir) => fs.readdirSync(new URL(`${dir}/`, root), { recursive: true }).map((f) => `${dir}/${String(f).replaceAll("\\", "/")}`));
let bad = 0;
for (const f of files.filter((f) => /\.(js|json)$/.test(f))) {
  const url = new URL(f, root);
  try { f.endsWith(".json") ? JSON.parse(fs.readFileSync(url, "utf8")) : execFileSync(process.execPath, ["--check", f], { cwd: root, stdio: "pipe" }); }
  catch (e) { bad++; console.error(`${f}\n${e.stderr || e.message}`); }
}
console.log(bad ? `문제 ${bad}개` : "문법 문제 없음");
process.exitCode = bad ? 1 : 0;
