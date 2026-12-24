-- 티켓오픈 공지 조회수. 찜 수가 없는 예매처의 인기 기준으로 쓴다.
-- 화면 "찜·조회 1,000 이상" 필터: 찜 수와 조회수 중 하나라도 기준 이상이면 통과
alter table shows add column if not exists notice_views int;
