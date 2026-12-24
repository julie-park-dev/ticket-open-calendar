import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { adapters, checkAdapter } from "../collector/adapters/index.js";
import { exampleSeed } from "../collector/fixtures/seed.js";
import { memoryDb } from "../collector/lib/memory-db.js";
import { processUrlRequests, runAdapter } from "../collector/lib/pipeline.js";
import { buildDemo } from "../scripts/build-demo.js";
import { seedSql } from "../scripts/build-seed.js";

const NOW = "2026-12-21T09:00:00+09:00";
const [A, B, C] = adapters;
const setup = async (...list) => { const d = memoryDb(exampleSeed()); for (const a of list) await runAdapter(d, a, { now: NOW }); return d; };
const showOf = (d, name) => d.tables.shows.find((s) => s.title.includes(name));
const of = (d, table, show) => (d.tables[table] || []).filter((r) => r.show_id === show.id);

// 공지 하나짜리 어댑터
const single = (notice, over = {}) => ({
  ...A, ...over,
  listNotices: async () => [{ id: notice.id, productId: notice.productId }],
  readNotice: async () => ({ venue: "예시소극장", noticeUrl: "https://vendor-a.example.com/notices/1", postedAt: null, opens: [], ...notice }),
});

test("모든 어댑터가 인터페이스를 지킨다", async () => {
  for (const a of adapters) assert.deepEqual(await checkAdapter(a), [], a.id);
  assert.notDeepEqual(await checkAdapter({ id: "broken" }), []);
});

test("두 예매처의 같은 공연은 공연 하나에 링크 둘로 저장된다", async () => {
  const d = await setup(A, B), show = showOf(d, "유리온실밴드");
  assert.equal(d.tables.shows.filter((s) => s.title.includes("유리온실밴드")).length, 1);
  assert.deepEqual(of(d, "show_links", show).map((l) => l.vendor_id), ["vendor-a", "vendor-b"]);
  assert.equal(of(d, "show_dates", show).length, 3);
  assert.equal(of(d, "schedules", show).filter((s) => s.kind === "cancel_deadline").length, 6); // 회차 3 × 예매처 2
});

test("한쪽에 없는 공연 시각을 다른 예매처에서 채우고 출처를 남긴다", async () => {
  const d = await setup(A, B), [row] = of(d, "show_dates", showOf(d, "모래시계악단"));
  assert.equal(row.starts_at, "2027-01-09T19:30:00+09:00");
  assert.equal(row.date_only, false);
  assert.equal(row.time_source, "vendor-b");
});

test("애매한 공연은 따로 저장하고 관리자가 볼 후보로 남긴다", async () => {
  const d = await setup(A, B, C), notice = d.tables.vendor_notices.find((n) => n.vendor_notice_id === "c-302");
  assert.ok(showOf(d, "라디오클럽 심야"));
  assert.equal(notice.parse_status, "needs_review");
  assert.match(notice.parse_error, /합치기 후보: .*\([0-9a-f-]{36}\)/); // 관리 화면이 이 모양을 읽는다
});

test("공연명이 없는 공지로는 공연을 만들지 않는다", async () => {
  const d = await setup(C), notice = d.tables.vendor_notices.find((n) => n.vendor_notice_id === "c-304");
  assert.equal(notice.show_id, null);
  assert.equal(notice.parse_status, "needs_review");
});

test("다시 돌려도 중복이 생기지 않는다", async () => {
  const d = await setup(A, B, C), count = () => Object.fromEntries(["shows", "show_dates", "show_links", "schedules", "vendor_notices"].map((t) => [t, d.tables[t].length]));
  const before = count();
  for (const a of adapters) assert.equal((await runAdapter(d, a, { now: NOW })).results.length, 0);
  assert.deepEqual(count(), before);
});

test("추가 공지로 다시 수집해도 관리자가 고친 값은 그대로다", async () => {
  const body = (day) => `<p>공연 일시: 2027년 1월 ${day}일 오후 7시</p>`;
  const open = (at) => [{ kind: "general", label: null, at }];
  const d = memoryDb(exampleSeed());
  await runAdapter(d, single({ id: "1", productId: "77", title: "구름세탁소 콘서트", body: body(16), opens: open("2026-12-24T20:00:00+09:00") }), { now: NOW });
  const general = d.tables.schedules.find((s) => s.kind === "general"), deadline = d.tables.schedules.find((s) => s.kind === "cancel_deadline");
  Object.assign(general, { starts_at: "2026-12-25T10:00:00+09:00", locked: true });
  Object.assign(d.tables.show_dates[0], { starts_at: "2027-01-16T18:00:00+09:00", locked: true });
  d.tables.shows[0].title = "관리자가 고친 제목";

  await runAdapter(d, single({ id: "2", productId: "77", title: "구름세탁소 콘서트", body: "<p>공연 일시: 2027년 1월 16일 오후 7시, 1월 17일 오후 5시</p>", opens: open("2026-12-24T20:00:00+09:00") }), { now: NOW });
  assert.equal(general.starts_at, "2026-12-25T10:00:00+09:00");
  assert.equal(d.tables.shows.length, 1);
  assert.equal(d.tables.shows[0].title, "관리자가 고친 제목");
  assert.deepEqual(d.tables.show_dates.map((x) => x.starts_at), ["2027-01-16T18:00:00+09:00", "2027-01-17T17:00:00+09:00"]);
  assert.equal(d.tables.schedules.filter((s) => s.show_date_id === deadline.show_date_id).length, 1);
});

test("시간 미정이던 공지에 시각이 올라오면 채운다", async () => {
  const d = await setup(A), row = of(d, "show_dates", showOf(d, "모래시계악단"))[0];
  assert.equal(row.date_only, true);
  const updated = { ...A, readNotice: async (ref) => ({ ...(await A.readNotice(ref)), ...(ref.id === "a-104" && { body: "<p>공연 일시: 2027년 1월 9일(토) 오후 7시</p>" }) }) };
  assert.equal((await runAdapter(d, updated, { now: NOW })).filled, 0); // 하루에 한 번만 다시 본다
  assert.equal((await runAdapter(d, updated, { now: "2026-12-22T10:00:00+09:00" })).filled, 1);
  assert.equal(row.starts_at, "2027-01-09T19:00:00+09:00");
  assert.equal(row.date_only, false);
});

test("관리자가 '다른 공연'으로 답한 쌍은 다시 후보로 올리지 않는다", async () => {
  const run = async (decided) => {
    const d = await setup(B, C), mine = showOf(d, "라디오클럽 심야"), other = showOf(d, "새벽라디오클럽");
    if (decided) await d.insert("merge_decisions", { show_id: mine.id, other_show_id: other.id });
    const again = { ...C, listNotices: async () => [{ id: "c-399", productId: "5002" }], readNotice: async () => ({ ...(await C.readNotice({ id: "c-302" })), id: "c-399" }) };
    await runAdapter(d, again, { now: NOW });
    return d.tables.vendor_notices.find((n) => n.vendor_notice_id === "c-399").parse_status;
  };
  assert.equal(await run(false), "needs_review");
  assert.equal(await run(true), "ok");
});

test("관리자가 넣은 상품 URL을 처리한다", async () => {
  const d = memoryDb(exampleSeed());
  for (const url of [A.productUrl("9003"), A.productUrl("1"), "https://other.example.com/1"]) await d.insert("url_requests", { url, created_at: NOW });
  await processUrlRequests(d, adapters, { now: NOW });
  assert.deepEqual(d.tables.url_requests.map((r) => r.status), ["done", "failed", "unsupported"]);
  assert.equal(d.tables.url_requests[0].show_id, showOf(d, "종이등대").id);
});

test("실패한 수집은 실행 기록에 오류로 남는다", async () => {
  const d = memoryDb(exampleSeed());
  await assert.rejects(runAdapter(d, { ...A, listNotices: async () => { throw new Error("응답 없음"); } }, { now: NOW }), /응답 없음/);
  assert.equal(d.tables.collect_runs[0].status, "error");
});

test("커밋된 데모 데이터와 seed.sql이 코드와 같다 (다르면 npm run build)", async () => {
  const file = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.deepEqual(JSON.parse(file("../web/demo/data.json")), JSON.parse(JSON.stringify(await buildDemo())));
  assert.equal(file("../supabase/seed.sql"), seedSql);
});
