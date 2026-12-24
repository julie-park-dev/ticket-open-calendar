import test from "node:test";
import assert from "node:assert/strict";
import { findDates, findTimes, parseShowDates, parseTimeLine } from "../collector/lib/dates.js";

const parse = (text) => { const warnings = []; return { at: parseShowDates(text, warnings).map((x) => (x.date_only ? x.date : x.starts_at.slice(0, 16))), warnings }; };

test("시각 표기를 24시간제로 바꾼다", () => {
  assert.deepEqual(findTimes("오후 7시"), ["19:00"]);
  assert.deepEqual(findTimes("19시 30분"), ["19:30"]);
  assert.deepEqual(findTimes("2PM / 6PM (KST)"), ["14:00", "18:00"]);
  assert.deepEqual(findTimes("오전 12시, 12PM"), ["00:00", "12:00"]);
});
test("오후는 뒤 시각에도 이어지고, '1시간'은 시각이 아니다", () => {
  assert.deepEqual(findTimes("오후 1시, 5시"), ["13:00", "17:00"]);
  assert.deepEqual(findTimes("오후 7시 (공연 2시간)"), ["19:00"]);
});
test("연도가 없는 날짜는 앞 날짜를 따르고 해를 넘기면 다음 해로 본다", () => {
  assert.deepEqual(findDates("2026년 12월 31일 ~ 1월 2일"), ["2026-12-31", "2027-01-02"]);
  assert.deepEqual(findDates("2027.01.22 ~ 2027.01.24"), ["2027-01-22", "2027-01-24"]);
});
test("요일별 시각", () => {
  assert.deepEqual(parseTimeLine("금 20시 / 토,일 18시"), { byWeekday: { 5: ["20:00"], 6: ["18:00"], 0: ["18:00"] }, all: [] });
  assert.deepEqual(parseTimeLine("평일 19시 30분 / 주말 15시, 19시").byWeekday[1], ["19:30"]);
  assert.deepEqual(parseTimeLine("일요일 오후 3시"), { byWeekday: { 0: ["15:00"] }, all: [] });
  assert.deepEqual(parseTimeLine("평일 오후 7시").byWeekday[0], undefined);
});
test("기간과 요일별 시각을 회차로 펼친다", () => {
  const { at, warnings } = parse("공연 기간: 2027년 1월 22일(금) ~ 1월 24일(일)\n공연 시간: 금 20시 / 토,일 18시");
  assert.deepEqual(at, ["2027-01-22T20:00", "2027-01-23T18:00", "2027-01-24T18:00"]);
  assert.deepEqual(warnings, []);
});
test("날짜마다 시각이 다르면 각 날짜의 시각만 쓴다", () => {
  assert.deepEqual(parse("공연 일시: 2027년 1월 16일(토) 오후 2시, 1월 17일(일) 오후 3시").at, ["2027-01-16T14:00", "2027-01-17T15:00"]);
});
test("19:00 ~ 22:00은 기간이 아니라 시작 시각이다", () => {
  assert.deepEqual(parse("공연 일시: 2027년 1월 16일(토) 19:00 ~ 22:00").at, ["2027-01-16T19:00"]);
});
test("오전/오후가 없으면 1~8시는 오후로, 9~11시는 확인 필요로 남긴다", () => {
  assert.deepEqual(parse("공연 일시: 2027년 1월 16일 5시"), { at: ["2027-01-16T17:00"], warnings: [] });
  assert.match(parse("공연 일시: 2027년 1월 16일 10시").warnings[0], /오전\/오후 불명확/);
});
test("시각이나 날짜를 모르면 추측하지 않고 사유를 남긴다", () => {
  const noTime = parse("공연 일시: 2027년 1월 9일(토)");
  assert.deepEqual(noTime.at, ["2027-01-09"]);
  assert.match(noTime.warnings[0], /시각 미정/);
  assert.deepEqual(parse("공연 안내").at, []);
});
test("너무 긴 기간은 31일에서 자른다", () => {
  const { at, warnings } = parse("공연 기간: 2027년 1월 1일 ~ 2027년 3월 31일\n공연 시간: 오후 7시");
  assert.equal(at.length, 31);
  assert.match(warnings[0], /31일 초과/);
});
