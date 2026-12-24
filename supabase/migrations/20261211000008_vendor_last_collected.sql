-- 예매처별 마지막 수집 시각(화면의 "수집 지연" 표시용). 권한은 테이블 단위로 이미 있다.
alter table vendors add column if not exists last_collected_at timestamptz;
