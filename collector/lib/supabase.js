// Supabase REST(PostgREST) 클라이언트. service 키는 환경변수로만 받는다(GitHub Actions secrets 또는 로컬 .env)
export function supabaseDb({ url, serviceKey }) {
  if (!url || !serviceKey) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_KEY 환경변수 필요");
  const base = url.replace(/\/$/, "") + "/rest/v1/";
  async function call(method, table, { query = "", body, prefer } = {}) {
    const res = await fetch(base + table + (query ? "?" + query : ""), {
      method, headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json", prefer: prefer || "return=representation" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`DB ${method} ${table}: ${res.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }
  return {
    select: (t, q) => call("GET", t, { query: q }),
    insert: (t, body) => call("POST", t, { body }),
    upsert: (t, body, onConflict) => call("POST", t, { body, query: `on_conflict=${onConflict}`, prefer: "resolution=merge-duplicates,return=representation" }),
    update: (t, q, body) => call("PATCH", t, { query: q, body }),
  };
}
