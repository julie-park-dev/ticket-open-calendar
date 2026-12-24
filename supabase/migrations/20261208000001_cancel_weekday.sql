-- 취소 마감 요일 규칙 + 회차 날짜만 표시

-- 회차 시각을 모를 때(상품 페이지에 회차 텍스트 없음) 날짜만 의미 있음
alter table show_dates add column date_only boolean not null default false;

-- 규칙을 회차 요일별로 둘 수 있게 함. 0=일 … 6=토, null=요일 무관
alter table refund_rules add column show_weekday smallint check (show_weekday between 0 and 6);
-- 상품 페이지의 취소 마감 문구가 이 값과 같을 때만 규칙 적용 (null이면 문구 무관)
alter table refund_rules add column page_hint text;

drop index refund_rules_uniq;
create unique index refund_rules_uniq
  on refund_rules (vendor_id, coalesce(show_id, '00000000-0000-0000-0000-000000000000'::uuid), rule_key, coalesce(show_weekday, -1));
