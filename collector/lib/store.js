// DB 읽기·쓰기. d는 supabase.js 또는 memory-db.js
import { kstDate, KST } from "./time.js";

const eq = encodeURIComponent;
const epoch = (iso) => new Date(iso).getTime();
const isEditable = (row) => !row.locked && ["collected", "computed"].includes(row.source); // 관리자가 고친 행은 덮어쓰지 않는다

// 합쳐지지 않은 기존 공연: 중복 판정에 쓰는 값만
export async function loadExistingShows(d) {
  const rows = await d.select("shows", "select=id,title,venue,show_dates(starts_at,date_only),show_links(vendor_id)&merged_into_id=is.null");
  return rows.map((s) => {
    const first = (s.show_dates || []).slice().sort((a, b) => epoch(a.starts_at) - epoch(b.starts_at))[0];
    return {
      id: s.id, title: s.title, venue: s.venue, vendors: (s.show_links || []).map((l) => l.vendor_id),
      first_date: first ? kstDate(first.starts_at) : null,
      first_at: first && !first.date_only ? epoch(first.starts_at) : null,
    };
  });
}

// 관리자가 "다른 공연"으로 답한 쌍: "a|b" 양방향
export async function loadDecisions(d) {
  const s = new Set();
  for (const r of await d.select("merge_decisions", "select=show_id,other_show_id")) { s.add(`${r.show_id}|${r.other_show_id}`); s.add(`${r.other_show_id}|${r.show_id}`); }
  return s;
}

// 취소 마감 규칙: 공연별 덮어쓰기(show_id)가 예매처 기본값(show_id null)보다 먼저
export async function cancelRulesFor(d, vendorId, showId = null) {
  const q = (cond) => d.select("refund_rules", `select=enabled,offset_days,time_of_day,show_weekday&vendor_id=eq.${vendorId}&rule_key=eq.cancel_deadline&${cond}`);
  const own = showId ? await q(`show_id=eq.${showId}`) : [];
  return own.length ? own : q("show_id=is.null");
}

export async function findShowByProductUrl(d, vendorId, productUrl) {
  const [row] = await d.select("show_links", `select=show_id,shows!inner(merged_into_id)&vendor_id=eq.${vendorId}&product_url=eq.${eq(productUrl)}`);
  return row ? row.shows.merged_into_id || row.show_id : null;
}

export const saveNotice = (d, notice, showId, now) =>
  d.upsert("vendor_notices", { ...notice, show_id: showId, detail_fetched_at: now }, "vendor_id,vendor_notice_id");

// 레코드 1건 저장
//  - 이미 아는 상품: 다시 수집한다. 이 예매처만 걸린 공연이면 own, 다른 예매처와 합쳐진 공연이면 merged
//  - merge 판정: 기존 공연에 링크와 일정만 추가한다. 제목·공연장은 그대로 두고 시간 미정 회차만 채운다
//  - 그 외: 공연을 새로 만든다
export async function writeRecords(d, rec, match, now) {
  const vendor = rec.link.vendor_id;
  let showId = await findShowByProductUrl(d, vendor, rec.link.product_url), mode;
  if (showId) {
    const links = await d.select("show_links", `select=vendor_id&show_id=eq.${showId}`);
    mode = links.every((l) => l.vendor_id === vendor) ? "own" : "merged";
  } else if (match.verdict === "merge") {
    showId = match.show.id; mode = "merged";
    await d.insert("show_links", { ...rec.link, show_id: showId });
  } else {
    const [s] = await d.insert("shows", rec.show);
    showId = s.id; mode = "own";
    await d.insert("show_links", { ...rec.link, show_id: showId });
  }
  await d.update("shows", `id=eq.${showId}`, { ...rec.stats, last_collected_at: now });

  const dateIdOf = await writeShowDates(d, rec, showId, mode, vendor);
  const counts = await writeSchedules(d, rec, showId, vendor, dateIdOf);
  await saveNotice(d, rec.notice, showId, now);
  return { showId, mode, ...counts };
}

async function writeShowDates(d, rec, showId, mode, vendor) {
  const ids = new Map(); // 시각(epoch) 또는 KST 날짜 → show_dates.id
  const remember = (r) => { ids.set(epoch(r.starts_at), r.id); if (!ids.has(kstDate(r.starts_at))) ids.set(kstDate(r.starts_at), r.id); };
  const current = await d.select("show_dates", `select=id,starts_at,date_only,locked&show_id=eq.${showId}`);
  current.forEach(remember);

  const add = [];
  for (const x of rec.show_dates) {
    const sameDay = current.filter((r) => kstDate(r.starts_at) === kstDate(x.starts_at));
    if (!sameDay.length) { add.push(mode === "own" ? x : { ...x, time_source: vendor }); continue; }
    if (x.date_only || sameDay.some((r) => r.locked) || sameDay.some((r) => !r.date_only && epoch(r.starts_at) === epoch(x.starts_at))) continue;
    const blank = sameDay.find((r) => r.date_only);
    if (blank) { // 시간 미정 회차를 채우고, 다른 예매처에서 온 시각이면 출처를 남긴다
      await d.update("show_dates", `id=eq.${blank.id}`, { starts_at: x.starts_at, date_only: false, time_source: mode === "own" ? null : vendor });
      Object.assign(blank, { starts_at: x.starts_at, date_only: false }); remember(blank);
    } else if (mode === "own") add.push(x);
  }
  if (add.length) (await d.upsert("show_dates", add.map((x) => ({ ...x, show_id: showId })), "show_id,starts_at")).forEach(remember);
  return (iso) => ids.get(epoch(iso)) ?? ids.get(kstDate(iso)) ?? null;
}

async function writeSchedules(d, rec, showId, vendor, dateIdOf) {
  const existing = await d.select("schedules", `select=id,kind,label,show_date_id,starts_at,source,locked,rule_key&show_id=eq.${showId}&vendor_id=eq.${vendor}`);
  const keyOf = (s) => [s.kind, s.kind === "cancel_deadline" ? "" : s.label ?? "", s.show_date_id ?? "", s.rule_key ?? ""].join("|");
  const byKey = new Map(existing.map((s) => [keyOf(s), s]));
  let inserted = 0, updated = 0, skipped = 0;
  for (const { for_show_date, ...s } of rec.schedules) {
    const row = { ...s, show_id: showId, vendor_id: vendor, rule_key: s.rule_key ?? null, show_date_id: for_show_date ? dateIdOf(for_show_date) : null };
    if (row.kind === "cancel_deadline" && !row.show_date_id) { skipped++; continue; }
    const ex = byKey.get(keyOf(row));
    if (!ex) { const [created] = await d.insert("schedules", row); byKey.set(keyOf(row), { ...created, locked: false }); inserted++; continue; }
    if (!isEditable(ex)) { skipped++; continue; }
    if (epoch(ex.starts_at) !== epoch(row.starts_at) || ex.label !== row.label) { await d.update("schedules", `id=eq.${ex.id}`, { starts_at: row.starts_at, label: row.label }); updated++; }
  }
  return { inserted, updated, skipped };
}

// 앞으로의 회차 중 시간 미정이 남은 공연(하루 1번만 다시 본다)
export async function showsMissingTime(d, vendorId, now, limit = 10) {
  const since = new Date(epoch(now) - 24 * 3600e3).toISOString();
  return d.select("shows", `select=id,title,time_checked_at,show_links!inner(vendor_id,product_url,vendor_product_id),show_dates!inner(id,starts_at,date_only,locked)&show_links.vendor_id=eq.${vendorId}&show_dates.date_only=eq.true&show_dates.starts_at=gte.${eq(`${kstDate(now)}T00:00:00${KST}`)}&merged_into_id=is.null&hidden=eq.false&or=(time_checked_at.is.null,time_checked_at.lt.${eq(since)})&order=time_checked_at.asc.nullsfirst&limit=${limit}`);
}
