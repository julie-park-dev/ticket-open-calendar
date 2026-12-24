// 공지 본문의 한국어 날짜·시각 문장 → 회차 목록
import { KST, WD, pad, weekdayOf, addDays } from "./time.js";

const DATE_RE = () => /(?:(\d{4})\s*[년.]\s*)?(\d{1,2})\s*[월.]\s*(\d{1,2})\s*일?/g;
const RANGE = /[~∼〜-]/;
const MAX_DAYS = 31;

// 날짜와 그 위치. 연도가 없으면 앞 날짜의 연도를 쓰고, 앞 날짜보다 이르면 해를 넘긴 것으로 본다("2026년 12월 31일 ~ 1월 2일")
function scanDates(s) {
  const out = [];
  let year = null, prev = null;
  for (const m of s.matchAll(DATE_RE())) {
    const mo = +m[2], da = +m[3];
    if (mo < 1 || mo > 12 || da < 1 || da > 31) continue;
    if (m[1]) year = +m[1];
    if (!year) continue;
    let date = `${year}-${pad(mo)}-${pad(da)}`;
    if (!m[1] && prev && date < prev) { year++; date = `${year}-${pad(mo)}-${pad(da)}`; }
    prev = date;
    out.push({ date, start: m.index, end: m.index + m[0].length });
  }
  return out;
}
export const findDates = (s) => scanDates(s).map((x) => x.date);

// "17시" / "오후 5시" / "17:00" / "19시 30분" / "6PM" / "2PM / 6PM (KST)" / "오후 1시, 5시"(오후가 뒤 시각에도 이어짐) → "HH:MM" 목록. "1시간"은 시각 아님
export function findTimes(s) {
  const out = [];
  const re = /(오전|오후|낮|저녁|밤)?\s*(\d{1,2})(?:\s*:\s*(\d{2})(?:\s*([AP]M)\b)?|\s*([AP]M)\b|\s*시(?!간)(?:\s*(\d{1,2})\s*분)?)/gi;
  let m, carry = null; // 같은 문장 안에서 앞의 오전/오후를 뒤의 맨 숫자 시각에 이어 적용
  while ((m = re.exec(s))) {
    let hh = +m[2]; const mm = +(m[3] ?? m[6] ?? 0);
    const ap = (m[4] || m[5] || "").toUpperCase();
    if (hh > 23 || mm > 59) continue;
    const pre = m[1] || (ap ? null : carry);
    if (m[1]) carry = m[1]; else if (ap) carry = null;
    if (ap === "PM" && hh < 12) hh += 12;
    if (ap === "AM" && hh === 12) hh = 0;
    if ((pre === "오후" || pre === "저녁" || pre === "밤") && hh < 12) hh += 12;
    if (pre === "오전" && hh === 12) hh = 0;
    out.push(`${pad(hh)}:${pad(mm)}`);
  }
  return out;
}

// 오전/오후 표시가 없는 1~8시는 오후로 본다(새벽 공연은 없다). 9~11시는 알 수 없어 사유를 남긴다
const HAS_MERIDIEM = /오전|오후|낮|저녁|밤|AM|PM/i;
function resolveTimes(src, warnings) {
  const times = findTimes(src);
  if (HAS_MERIDIEM.test(src)) return times;
  if (times.some((t) => +t.slice(0, 2) >= 9 && +t.slice(0, 2) <= 11)) warnings.push(`공연 시각 오전/오후 불명확: "${src.trim()}"`);
  return times.map((t) => (+t.slice(0, 2) >= 1 && +t.slice(0, 2) <= 8 ? `${+t.slice(0, 2) + 12}${t.slice(2)}` : t));
}

// "토 17시 / 일 15시", "금 20시 / 토,일 18시", "평일 19시 30분 / 주말 15시, 19시", "오후 7시" → { byWeekday: { 요일: [시각] }, all: [시각] }
export function parseTimeLine(line, warnings = []) {
  const byWeekday = {}; let all = [];
  for (const seg of line.split(/\s*[\/|]\s*/)) {
    const times = resolveTimes(seg, warnings);
    if (!times.length) continue;
    const head = seg.split(/\d/)[0]; // 시각 앞부분에서 요일만
    const wds = new Set();
    if (/평일/.test(head)) [1, 2, 3, 4, 5].forEach((w) => wds.add(w));
    if (/주말/.test(head)) [0, 6].forEach((w) => wds.add(w));
    for (const ch of head.replace(/평일|주말|요일|오전|오후/g, "")) { const i = WD.indexOf(ch); if (i >= 0) wds.add(i); }
    if (!wds.size) all = all.concat(times);
    else for (const w of wds) byWeekday[w] = (byWeekday[w] || []).concat(times);
  }
  return { byWeekday, all };
}

const WEEKDAY_NOTE = /\(\s*[월화수목금토일](?:요일)?\s*\)/g;
const timed = (date, t) => ({ date, starts_at: `${date}T${t}:00${KST}`, date_only: false });
const dateOnly = (date) => ({ date, starts_at: `${date}T00:00:00${KST}`, date_only: true });

// 본문 → 회차 [{ date, starts_at, date_only }]. 해석이 안 되면 날짜만 넣고 warnings에 사유를 남긴다
export function parseShowDates(text, warnings) {
  const lines = text.split("\n");
  const periodLine = lines.find((l) => /^공연\s*(기간|일시|일자|날짜)\s*[:：]/.test(l)) || lines.find((l) => /공연\s*(기간|일시|일자)/.test(l));
  const timeLine = lines.find((l) => /^공연\s*시간\s*[:：]/.test(l)) || lines.find((l) => /공연\s*시간\s*[:：]/.test(l));
  if (!periodLine) { warnings.push("본문에 공연 기간 없음"); return []; }
  const body = periodLine.replace(/^.*?[:：]\s*/, "");
  const found = scanDates(body);
  if (!found.length) { warnings.push(`공연 기간 해석 실패: "${body}"`); return []; }

  const first = found[0], last = found[found.length - 1];
  const isRange = found.length >= 2 && RANGE.test(body.slice(first.end, found[1].start));

  // 날짜마다 시각이 따로 적힌 줄: "1월 23일(토) 오후 5시, 1월 24일(일) 오후 3시". 시각이 없는 날짜는 같은 줄의 다른 시각을 쓴다
  if (!isRange && !timeLine) {
    const segs = found.map((f, i) => {
      const src = body.slice(f.end, found[i + 1]?.start).replace(WEEKDAY_NOTE, "").split(/[~∼〜]/)[0]; // "19:00 ~ 22:00"은 시작 시각만
      return { date: f.date, times: resolveTimes(src, warnings) };
    });
    const shared = segs.flatMap((s) => s.times);
    if (!shared.length) { warnings.push("본문에 공연 시간 없음 → 시각 미정"); return [...new Set(segs.map((s) => s.date))].map(dateOnly); }
    const out = new Map();
    for (const s of segs) for (const t of s.times.length ? s.times : shared) out.set(`${s.date} ${t}`, timed(s.date, t));
    return [...out.values()];
  }

  let days;
  if (isRange) {
    days = [];
    for (let d = first.date; d <= last.date && days.length <= MAX_DAYS; d = addDays(d, 1)) days.push(d);
    if (days.length > MAX_DAYS) { warnings.push(`공연 기간 ${MAX_DAYS}일 초과 (${first.date}~${last.date}) → 앞 ${MAX_DAYS}일만`); days = days.slice(0, MAX_DAYS); }
  } else days = [...new Set(found.map((f) => f.date))];

  const inline = timeLine ? null : body.replace(DATE_RE(), " ").replace(WEEKDAY_NOTE, "");
  const tl = timeLine ? parseTimeLine(timeLine.replace(/^.*?[:：]\s*/, ""), warnings) : { byWeekday: {}, all: resolveTimes(inline, warnings) };
  const hasAny = tl.all.length || Object.keys(tl.byWeekday).length;
  if (!hasAny) warnings.push(timeLine ? `공연 시간 해석 실패: "${timeLine}"` : "본문에 공연 시간 없음 → 시각 미정");

  const out = [];
  for (const date of days) {
    const times = tl.byWeekday[weekdayOf(date)] || tl.all;
    if (times.length) for (const t of new Set(times)) out.push(timed(date, t));
    else {
      if (hasAny) warnings.push(`${date}(${WD[weekdayOf(date)]}) 공연 시각 없음`);
      out.push(dateOnly(date));
    }
  }
  return out;
}
