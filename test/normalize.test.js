import test from "node:test";
import assert from "node:assert/strict";
import { cleanTitle, htmlToText, isGenericTitle, titleFromBody } from "../collector/lib/text.js";
import { cancelDeadline, holidayBlockOf } from "../collector/lib/deadlines.js";
import { dice, matchShow, normTitle } from "../collector/lib/match.js";

test("제목에서 말머리와 안내 문구를 뗀다", () => {
  assert.deepEqual(cleanTitle("[단독판매] 종이등대 콘서트 티켓오픈 안내"), { title: "종이등대 콘서트", badge: "단독판매" });
  assert.deepEqual(cleanTitle("[단독판매] 티켓오픈 안내"), { title: "", badge: "단독판매" });
});
test("제목에 공연명이 없으면 본문에서 찾는다", () => {
  assert.equal(titleFromBody("안녕하세요.\n구름세탁소 콘서트\n티켓오픈 안내입니다."), "구름세탁소 콘서트");
  assert.equal(titleFromBody("공연명: 구름세탁소 콘서트"), "구름세탁소 콘서트");
  assert.equal(titleFromBody("<구름세탁소> 티켓오픈 안내입니다"), "구름세탁소");
});
test("일반 단어 제목을 가려낸다", () => {
  for (const t of ["", "티켓오픈 안내", "[단독판매]", "콘서트"]) assert.ok(isGenericTitle(t), t);
  assert.ok(!isGenericTitle("종이등대 콘서트"));
});
test("HTML을 줄 단위 글자로 바꾼다", () => {
  assert.equal(htmlToText("<p>A&nbsp;&amp; B</p><p>C<br>D</p>"), "A & B\nC\nD");
  assert.equal(htmlToText("&amp;lt;"), "&lt;"); // 두 번 풀지 않는다
});

const rule = (o = {}) => ({ enabled: true, offset_days: -1, time_of_day: "17:00", show_weekday: null, ...o });
test("요일 규칙이 요일 무관 규칙보다 먼저다", () => {
  const rules = [rule(), rule({ show_weekday: 1, offset_days: -3, time_of_day: "12:00" })];
  assert.equal(cancelDeadline("2027-01-11", rules).at, "2027-01-08T12:00:00+09:00"); // 월
  assert.equal(cancelDeadline("2027-01-12", rules).at, "2027-01-11T17:00:00+09:00"); // 화
});
test("공휴일 처리 방식 세 가지", () => {
  const seollal = "2027-02-08"; // 2/6~2/9 연휴
  assert.deepEqual(holidayBlockOf(seollal), { start: "2027-02-06", end: "2027-02-09", days: 4 });
  assert.equal(holidayBlockOf("2027-01-16"), null); // 평범한 주말
  assert.equal(cancelDeadline(seollal, [rule()], "weekday").at, "2027-02-07T17:00:00+09:00");
  assert.equal(cancelDeadline(seollal, [rule()], "block").at, "2027-02-05T17:00:00+09:00");
  assert.equal(cancelDeadline("2027-02-10", [rule()], "block").at, "2027-02-05T17:00:00+09:00"); // 연휴 다음날
  assert.equal(cancelDeadline(seollal, [rule()], "review").at, null);
});
test("규칙이나 공휴일 목록이 없으면 비운다", () => {
  assert.match(cancelDeadline("2027-01-12", []).why, /규칙 없음/);
  assert.match(cancelDeadline("2035-01-12", [rule()], "block").why, /공휴일 목록 없음/);
});

const existing = (o = {}) => ({ id: "x", title: "유리온실밴드 겨울 콘서트 〈첫 서리〉", venue: "샘플아트홀 대극장", vendors: ["vendor-a"], first_date: "2027-01-22", first_at: Date.parse("2027-01-22T20:00:00+09:00"), ...o });
const rec = (title, venue, at) => ({ show: { title, venue }, first_date: at.slice(0, 10), first_at: at.length > 10 ? `${at}:00+09:00` : null });
const verdict = (r, e = existing()) => matchShow(r, [e], "vendor-b").verdict;
test("같은 공연은 표기가 달라도 합친다", () => {
  assert.equal(verdict(rec("유리온실밴드 콘서트 - 첫 서리", "샘플아트홀", "2027-01-22T20:00")), "merge");
  assert.equal(verdict(rec("유리온실밴드 겨울 콘서트 첫 서리", "다른 표기 공연장", "2027-01-22T20:00")), "merge"); // 일시와 제목
  assert.equal(verdict(rec("유리온실밴드 겨울 콘서트 첫 서리", null, "2027-01-22")), "merge"); // 한쪽이 시간 미정
});
test("애매하면 합치지 않고 후보로 둔다", () => {
  assert.equal(verdict(rec("전혀 다른 이름", "샘플아트홀 대극장", "2027-01-22T20:00")), "candidate");
  assert.equal(verdict(rec("유리온실밴드 겨울 콘서트 〈첫 서리〉", "샘플아트홀", "2027-03-01T20:00")), "candidate");
});
test("다른 공연과 같은 예매처의 공연은 건너뛴다", () => {
  assert.equal(verdict(rec("종이등대 콘서트", "예시소극장", "2027-01-30T18:00")), "new");
  assert.equal(verdict(rec("유리온실밴드 겨울 콘서트 〈첫 서리〉", "샘플아트홀", "2027-01-22T20:00"), existing({ vendors: ["vendor-b"] })), "new");
});
test("제목 유사도는 괄호와 따옴표를 무시한다", () => {
  assert.equal(dice(normTitle("〈첫 서리〉 콘서트"), normTitle("'첫 서리' 콘서트 (서울)")), 1);
});
