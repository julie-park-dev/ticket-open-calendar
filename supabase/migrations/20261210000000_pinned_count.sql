-- 예매처에 표시된 찜 수. 기존 GRANT가 테이블 단위라 추가 권한은 필요 없다.
alter table shows
  add column pinned_count integer,          -- 마지막으로 확인한 찜 수 (null = 아직 조회 안 함)
  add column pinned_count_at timestamptz;   -- 그 시각
