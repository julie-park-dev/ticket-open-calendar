// 수집 한 바퀴: 어댑터 → 정규화 → 중복 제거 → 저장. 예매처와 무관하다
import { buildRecords } from "./records.js";
import { isGenericTitle } from "./text.js";
import { matchShow } from "./match.js";
import { cancelRulesFor, findShowByProductUrl, loadDecisions, loadExistingShows, saveNotice, showsMissingTime, writeRecords } from "./store.js";

const addReason = (notice, reason) => { notice.parse_status = "needs_review"; notice.parse_error = [notice.parse_error, reason].filter(Boolean).join("; "); };

// 공지 1건 처리 → { id, title, verdict, showId }
async function processNotice(d, adapter, ref, { existing, decided, now }) {
  const notice = await adapter.readNotice(ref);
  const knownShowId = notice.productId ? await findShowByProductUrl(d, adapter.id, adapter.productUrl(notice.productId)) : null;
  const rec = buildRecords(notice, adapter, await cancelRulesFor(d, adapter.id, knownShowId));
  const title = rec.show.title;

  // 공연명을 못 얻으면 공연을 만들지 않는다. 공지만 남겨 관리자가 보고 처리한다
  if (isGenericTitle(title)) { await saveNotice(d, rec.notice, null, now); return { id: notice.id, title, verdict: "held", showId: null }; }

  // 이미 아는 공연은 자동으로 합치지 않고 후보로만 올린다. 관리자가 "다른 공연"으로 답한 쌍은 다시 묻지 않는다
  let match = matchShow(rec, existing.filter((e) => e.id !== knownShowId && !decided.has(`${knownShowId}|${e.id}`)), adapter.id);
  if (knownShowId && match.verdict === "merge") match = { ...match, verdict: "candidate" };
  if (match.verdict === "candidate") addReason(rec.notice, `합치기 후보: ${match.show.title} (${match.show.id})`);
  const saved = await writeRecords(d, rec, match, now);
  return { id: notice.id, title, verdict: match.verdict, matched: match.show?.title ?? null, status: rec.notice.parse_status, ...saved };
}

// 시간 미정 회차 재확인: 같은 상품의 공지를 다시 읽어 시각이 생겼으면 채운다
async function recheckMissingTimes(d, adapter, refs, now) {
  let filled = 0;
  for (const show of await showsMissingTime(d, adapter.id, now)) {
    const link = show.show_links[0];
    const ref = refs.find((r) => r.productId && r.productId === link.vendor_product_id);
    if (ref) {
      const rec = buildRecords(await adapter.readNotice(ref), adapter, await cancelRulesFor(d, adapter.id, show.id));
      if (rec.show_dates.some((x) => !x.date_only)) { await writeRecords(d, rec, { verdict: "known" }, now); filled++; }
    }
    await d.update("shows", `id=eq.${show.id}`, { time_checked_at: now });
  }
  return filled;
}

export async function runAdapter(d, adapter, { limit = 100, now = new Date().toISOString() } = {}) {
  const [run] = await d.insert("collect_runs", { vendor_id: adapter.id, started_at: now, status: "running" });
  try {
    const refs = await adapter.listNotices();
    const known = new Set((await d.select("vendor_notices", `select=vendor_notice_id&vendor_id=eq.${adapter.id}`)).map((x) => x.vendor_notice_id));
    const fresh = refs.filter((r) => !known.has(String(r.id))).slice(0, limit); // 새 공지만 상세를 읽는다
    const decided = await loadDecisions(d);
    const results = [];
    for (const ref of fresh) results.push(await processNotice(d, adapter, ref, { existing: await loadExistingShows(d), decided, now }));
    const filled = await recheckMissingTimes(d, adapter, refs.filter((r) => known.has(String(r.id))), now);
    await d.update("collect_runs", `id=eq.${run.id}`, { finished_at: now, status: "ok", new_notices: results.length });
    await d.update("vendors", `id=eq.${adapter.id}`, { last_collected_at: now });
    return { listed: refs.length, results, filled };
  } catch (e) {
    await d.update("collect_runs", `id=eq.${run.id}`, { finished_at: now, status: "error", error: String(e.message).slice(0, 1000) }).catch(() => {});
    throw e;
  }
}

// 관리자가 화면에서 넣은 상품 URL(url_requests) 처리
export async function processUrlRequests(d, adapters, { now = new Date().toISOString() } = {}) {
  const pending = await d.select("url_requests", "select=id,url&status=eq.pending&order=created_at.asc&limit=20");
  const done = [];
  for (const r of pending) {
    let out;
    try { out = await processUrl(d, adapters, r.url, now); } catch (e) { out = { status: "failed", result: `처리 실패: ${String(e.message).slice(0, 300)}` }; }
    await d.update("url_requests", `id=eq.${r.id}`, { status: out.status, result: out.result, show_id: out.showId ?? null, processed_at: now });
    done.push({ url: r.url, ...out });
  }
  return done;
}
async function processUrl(d, adapters, url, now) {
  const adapter = adapters.find((a) => a.matchUrl(url));
  if (!adapter) return { status: "unsupported", result: "지원하지 않는 주소입니다" };
  const productId = adapter.matchUrl(url);
  const ref = (await adapter.listNotices()).find((n) => n.productId === productId);
  if (!ref) return { status: "failed", result: "공지 목록에 이 상품이 없습니다" };
  const r = await processNotice(d, adapter, ref, { existing: await loadExistingShows(d), decided: await loadDecisions(d), now });
  return r.showId ? { status: "done", showId: r.showId, result: `${r.title}: ${r.verdict}` } : { status: "failed", result: "공연명을 찾지 못했습니다" };
}
