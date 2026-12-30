# Ticket Open Calendar

[![CI](https://github.com/julie-park-dev/ticket-open-calendar/actions/workflows/ci.yml/badge.svg)](https://github.com/julie-park-dev/ticket-open-calendar/actions/workflows/ci.yml)

Collects concert ticket announcements from several ticketing sites and shows every sale date and cancellation deadline in one calendar.

**Demo (sample data, Korean): https://encore-planner.pages.dev/** | [한국어 요약](#한국어-요약)

![Monthly calendar with ticket sale dates and cancellation deadlines, filled with sample data](docs/screenshot-calendar.png)

The live version collects from three Korean ticketing sites. Site-specific collectors are not published, out of respect for each site's terms of use.

## About this repository

This is a public copy of the production code, restructured for publishing and released without its earlier commit history.

- **Same rules, new layout.** The live collectors are one script per site with shared functions. Here the shared logic lives in `collector/lib`, behind an adapter interface.
- **One mock adapter** replaces the real collectors. It reads sample JSON for three made-up sites: A, B, and C.
- **All data is fictional.** Shows, venues, sites, and cancellation rules are examples. The Supabase values are placeholders.

## How it works

```mermaid
flowchart LR
  A["GitHub Actions<br/>schedule"] --> B["Site adapters"]
  B --> C["Normalize<br/>and deduplicate"]
  C --> D[("Supabase<br/>Postgres + RLS")]
  D --> E["Web calendar<br/>static HTML and JS"]
```

| Step | What it does | Code |
| --- | --- | --- |
| Adapter | Turns one site's announcements into a common `Notice` object | [`collector/adapters`](collector/adapters) |
| Normalize | Reads titles, show dates, and times from Korean text | [`text.js`](collector/lib/text.js), [`dates.js`](collector/lib/dates.js) |
| Deadlines | Calculates the cancellation deadline for each show date, including public holidays | [`deadlines.js`](collector/lib/deadlines.js) |
| Deduplicate | Finds the same show on another site by venue, date, and title similarity | [`match.js`](collector/lib/match.js) |
| Store | Writes to Supabase without overwriting rows an admin has edited | [`store.js`](collector/lib/store.js) |
| Web | Calendar, list, show details, and calendar export | [`web`](web) |

When the collector is not sure, it does not guess. Clear matches are merged. Unclear ones are saved separately and flagged for an admin to decide. A deadline that cannot be calculated stays empty.

## Run locally

Requires Node.js 20 or later. There is nothing to install and no keys are needed.

```bash
npm run demo      # open http://127.0.0.1:8787/
npm run collect   # run the full pipeline with the mock adapter, in memory
npm test
```

`npm run build` runs the mock pipeline and saves the result as `web/demo/data.json`. The web page loads that file while `web/config.js` holds placeholder values. Login, admin tools, and the visitor counter need a database, so they are off in the demo.

![Show details with a cancellation deadline for each date and site, filled with sample data](docs/screenshot-detail.png)

## Add a ticketing site

1. Create `collector/adapters/my-site.js` that returns the object below. [`mock.js`](collector/adapters/mock.js) is a working example.
2. Add it to the list in [`collector/adapters/index.js`](collector/adapters/index.js).
3. Add the site to `vendors` and its cancellation rules to `refund_rules`. For local runs, edit [`collector/fixtures/seed.js`](collector/fixtures/seed.js), then run `npm run build` to update `supabase/seed.sql`.
4. Add its short name in `web/js/data.js`, its color in `web/style.css`, and its URL pattern in `web/js/admin.js`.
5. Run `npm test`. It checks that every adapter follows the interface.

```js
{
  id: "my-site",
  name: "My Site",
  holidayPolicy: "review",      // "weekday" | "block" | "review"
  productUrl(productId) {},     // product page URL
  matchUrl(url) {},             // product id, or null if the URL is from another site
  async listNotices() {},       // [{ id, productId }]
  async readNotice(ref) {},     // Notice, called only for new announcements
}
```

The `Notice` fields are described in [`collector/adapters/index.js`](collector/adapters/index.js). Before you connect a real site, check its terms of use and limit your request rate.

## Security

- **The service key never reaches the browser or the repository.** Scheduled runs read it from GitHub Actions secrets. Local runs with `--write` read it from environment variables.
- **The browser gets the public key only.** Row Level Security lets visitors read the calendar tables and write to none of them.
- **Admin writes are checked in the database.** Policies call `tk_is_admin()`, so hiding a button is not the protection.
- **Raw announcements and run logs** are readable by the admin only.
- **Visitor counts** are daily totals with no personal data. Visitors can add to them only through a database function.

The schema and policies are in [`supabase/migrations`](supabase/migrations).

## GitHub Actions

- **CI** runs the syntax check, unit tests, and demo build on every pull request and push to `main`.
- **Collect (mock)** is manual only in this copy. It reads sample data and writes nothing. The live version runs four times a day, and one site failing does not stop the others.

## Use your own Supabase project

1. Run the files in `supabase/migrations` in order, then `supabase/seed.sql`.
2. Put your project URL and publishable key in `web/config.js`.
3. Create a user in Supabase Auth, put its email in `supabase/admin_user.sql`, and run that file.
4. Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` as environment variables, then run `npm run collect -- --write`.
5. Host the `web` folder on any static host.

## Working with AI

This project was built with Claude Code.

| Julie | Claude Code |
| --- | --- |
| Decides what to collect and how each screen should work | Investigates the code and data, then suggests options |
| Confirms cancellation rules against each site's official notice | Writes the parsers, matching rules, and SQL |
| Runs database changes and checks the results | Reports unclear cases instead of guessing |
| Decides what can be public and approves each release | Restructured this copy, added tests, and scanned it for private values |

## 한국어 요약

여러 예매처의 콘서트 티켓오픈 공지를 모아 예매 일정과 취소 마감을 한 캘린더로 보여 주는 서비스입니다.

**데모(가상 데이터): https://encore-planner.pages.dev/**

- **저장소**: 운영 코드를 공개용으로 재구성한 사본이고, 이전 커밋 이력은 없습니다. 공통 로직을 `collector/lib`로 모으고 어댑터 인터페이스를 붙였습니다.
- **공개 범위**: 운영 사이트는 국내 예매처 세 곳에서 수집합니다. 실제 예매처 수집기는 각 사이트 약관을 고려해 공개하지 않습니다. 대신 샘플 JSON을 읽는 예시 어댑터가 들어 있습니다. 공연, 공연장, 예매처, 취소 규칙은 모두 지어낸 예시입니다.
- **흐름**: GitHub Actions 예약 실행 → 수집 어댑터 → 정규화와 중복 제거 → Supabase → 화면
- **중복 제거**: 공연장, 날짜, 제목 유사도로 같은 공연을 찾습니다. 확실하면 합치고, 애매하면 따로 저장해 관리자가 정합니다.
- **예매처 추가**: `collector/adapters`에 같은 인터페이스의 파일을 만들고 목록과 취소 규칙에 추가합니다. 전체 순서는 [Add a ticketing site](#add-a-ticketing-site)에 있습니다.
- **보안**: 서비스 키는 저장소와 화면에 넣지 않습니다. 예약 실행은 GitHub Actions 비밀값에서 읽습니다. 화면은 공개 키만 쓰고, RLS로 방문자는 읽기만 할 수 있습니다.
- **로컬 실행**: Node.js 20 이상에서 `npm run demo`를 실행합니다. 설치할 패키지도 키도 없습니다.
- **AI 활용**: 수집 범위, 화면 방식, 취소 규칙 확인, 공개 승인은 Julie가 맡고, 조사와 구현은 Claude Code가 맡았습니다.

## License

© 2026 Julie Park. All rights reserved. The code and content are public for viewing only. Do not copy, modify, or redistribute them without permission.

© 2026 Julie Park. 모든 권리 보유. 코드와 콘텐츠는 열람용으로만 공개합니다. 허락 없이 복사, 수정, 재배포할 수 없습니다.
