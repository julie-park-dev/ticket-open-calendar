-- 예매처별 취소 마감 + 시간 미정 회차를 채운 시각의 출처

-- 1) computed 행은 (공연, 예매처, 회차, 규칙)당 하나 → 합쳐진 공연도 회차마다 예매처별 취소 마감을 각각 둔다
drop index schedules_computed_uniq;
create unique index schedules_computed_uniq
  on schedules (show_id, coalesce(vendor_id, ''), coalesce(show_date_id, '00000000-0000-0000-0000-000000000000'::uuid), rule_key)
  where source = 'computed';

-- 2) 시간 미정 회차를 다른 예매처 시각으로 채웠을 때 그 출처. null = 공연을 만든 예매처 원본(또는 admin 입력)
alter table show_dates add column time_source text references vendors(id);
