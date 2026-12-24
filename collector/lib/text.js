// 공지 본문·제목 정리
export function htmlToText(html) {
  return (html || "")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\u200b/g, "")
    .split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}

export const clean = (s) => (s || "").replace(/<[^>]+>/g, "").replace(/\u200b/g, "").replace(/\s+/g, " ").trim();

// 공연명이 아닌 일반 단어 제목("단독판매", "티켓오픈 안내", 빈 값 등). 이런 제목이면 공연을 만들지 않고 공지만 needs_review로 남긴다
const GENERIC_TITLE = /^\s*[\[(<〈【]?\s*(공연\s*정보|단독\s*판매|티켓\s*오픈(\s*안내)?|오픈\s*안내|예매\s*안내|안내|공지(\s*사항)?|티켓|공연|콘서트|팬미팅|선예매|일반\s*예매|티켓팅|티켓\s*판매)?\s*[\])>〉】]?\s*$/i;
export const isGenericTitle = (t) => GENERIC_TITLE.test(t || "");

// "[단독판매] 공연명 티켓오픈 안내" → { title: "공연명", badge: "단독판매" }. 공연명이 없으면 title은 빈 문자열
export function cleanTitle(raw) {
  let t = clean(raw);
  const badge = (t.match(/^\[([^\]]+)\]/) || [])[1] || null;
  t = t.replace(/^\[[^\]]+\]\s*/, "").replace(/\s*(티켓\s*오픈\s*안내|티켓\s*오픈|예매\s*안내)\s*$/i, "").trim();
  return { title: t, badge };
}

// 공지 제목에 공연명이 없을 때 본문에서 찾는다: "공연명: X" → 같은 줄 "<X> 티켓오픈 안내입니다" → 그 윗줄
export function titleFromBody(text) {
  const labelled = (text.match(/공연명\s*[:：]\s*(.+)/) || [])[1];
  const sameLine = (text.match(/^[ \t]*(.+?)[ \t]*티켓\s*오픈\s*안내\s*입니다/m) || [])[1];
  const lineAbove = (text.match(/(?:^|\n)[ \t]*([^\n]*\S)[ \t]*\n[ \t]*티켓\s*오픈\s*안내\s*입니다/) || [])[1];
  const picked = labelled || (sameLine && sameLine.replace(/^[<〈《「]|[>〉》」]$/g, "")) || lineAbove || "";
  return picked.replace(/\s+/g, " ").trim();
}
