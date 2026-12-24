-- 예시 예매처와 취소 규칙. scripts/build-seed.js가 만든 파일이다
-- 값은 설명용이며 실제 예매처의 규정이 아니다. show_weekday: 0=일 … 6=토, null=요일 무관
insert into vendors (id, name, base_url, notice_list_url, active) values
  ('vendor-a', '예매처 A', 'https://vendor-a.example.com', 'https://vendor-a.example.com/notices', true),
  ('vendor-b', '예매처 B', 'https://vendor-b.example.com', 'https://vendor-b.example.com/notices', true),
  ('vendor-c', '예매처 C', 'https://vendor-c.example.com', 'https://vendor-c.example.com/notices', true);

insert into refund_rules (vendor_id, rule_key, enabled, base, offset_days, time_of_day, date_only, label, sort_order, show_weekday, fee_flat, fee_pct) values
  ('vendor-a', 'before_show_10d', true, 'show_date', -10, null, false, '관람 10일 전', 10, null, 4000, null),
  ('vendor-a', 'before_show_7d', true, 'show_date', -7, null, false, '관람 7일 전', 20, null, null, 10),
  ('vendor-a', 'before_show_3d', true, 'show_date', -3, null, false, '관람 3일 전', 30, null, null, 20),
  ('vendor-a', 'general_open_midnight', true, 'general_open', 1, '00:00', false, '일반예매 당일 자정', 40, null, null, null),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '12:00', false, '취소 마감', 60, 0, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '12:00', false, '취소 마감', 60, 1, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '18:00', false, '취소 마감', 60, 2, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '18:00', false, '취소 마감', 60, 3, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '18:00', false, '취소 마감', 60, 4, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '18:00', false, '취소 마감', 60, 5, null, 30),
  ('vendor-a', 'cancel_deadline', true, 'show_date', -1, '18:00', false, '취소 마감', 60, 6, null, 30),
  ('vendor-b', 'before_show_10d', true, 'show_date', -10, null, false, '관람 10일 전', 10, null, 4000, null),
  ('vendor-b', 'before_show_7d', true, 'show_date', -7, null, false, '관람 7일 전', 20, null, null, 10),
  ('vendor-b', 'before_show_3d', true, 'show_date', -3, null, false, '관람 3일 전', 30, null, null, 20),
  ('vendor-b', 'general_open_plus_7d', true, 'general_open', 7, null, false, '예매 후 7일 무료 취소 마감', 50, null, null, null),
  ('vendor-b', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, null, null, 30),
  ('vendor-c', 'before_show_10d', true, 'show_date', -10, null, false, '관람 10일 전', 10, null, 4000, null),
  ('vendor-c', 'before_show_7d', true, 'show_date', -7, null, false, '관람 7일 전', 20, null, null, 10),
  ('vendor-c', 'before_show_3d', true, 'show_date', -3, null, false, '관람 3일 전', 30, null, null, 20),
  ('vendor-c', 'general_open_plus_7d', true, 'general_open', 7, null, false, '예매 후 7일 무료 취소 마감', 50, null, null, null),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 0, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -3, '17:00', false, '취소 마감', 60, 1, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 2, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 3, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 4, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 5, null, 30),
  ('vendor-c', 'cancel_deadline', true, 'show_date', -1, '17:00', false, '취소 마감', 60, 6, null, 30);
