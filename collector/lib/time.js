// KST 날짜 계산. 날짜는 'YYYY-MM-DD' 문자열, 시각은 +09:00이 붙은 ISO 문자열로 다룬다
export const KST = "+09:00";
export const WD = ["일", "월", "화", "수", "목", "금", "토"];
export const pad = (n) => String(n).padStart(2, "0");
export const weekdayOf = (date) => new Date(date + "T00:00:00Z").getUTCDay(); // 0=일
export function addDays(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const kstDate = (iso) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
