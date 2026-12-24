// 예시 어댑터: 네트워크 대신 직접 만든 샘플 JSON(fixtures/)을 읽는다. 실제 예매처 수집기는 공개하지 않는다.
// 샘플의 필드 이름은 일부러 Notice와 다르게 지었다. 예매처의 모양을 Notice로 바꾸는 일이 어댑터의 역할이다.
import fs from "node:fs";

const read = (id) => JSON.parse(fs.readFileSync(new URL(`../fixtures/${id}.json`, import.meta.url), "utf8"));

export function mockAdapter(id) {
  const site = read(id);
  const productUrl = (productId) => `${site.baseUrl}/products/${productId}`;
  return {
    id, name: site.name, holidayPolicy: site.holidayPolicy, productUrl,
    matchUrl: (url) => (url.startsWith(productUrl("")) ? url.slice(productUrl("").length).match(/^\d+/)?.[0] ?? null : null),
    async listNotices() { return site.notices.map((n) => ({ id: n.noticeNo, productId: n.goodsNo })); },
    async readNotice(ref) {
      const n = site.notices.find((x) => x.noticeNo === ref.id);
      return {
        id: n.noticeNo, title: n.subject, body: n.bodyHtml, venue: n.place, productId: n.goodsNo,
        noticeUrl: `${site.baseUrl}/notices/${n.noticeNo}`, postedAt: n.registeredOn,
        opens: n.sales.map((s) => ({ kind: s.type === "일반예매" ? "general" : "presale", label: s.type === "일반예매" ? null : s.type, at: `${s.opensAt.replace(" ", "T")}:00+09:00` })),
        stats: { ...(n.likes != null && { pinned_count: n.likes }), ...(n.views != null && { notice_views: n.views }) },
      };
    },
  };
}
