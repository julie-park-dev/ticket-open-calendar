// supabase.js와 같은 모양의 메모리 DB. 키 없이 저장 단계까지 그대로 돌려 보고 테스트하기 위한 것이다.
// PostgREST 문법은 이 프로젝트가 쓰는 만큼만 지원하고, 모르는 연산자는 조용히 넘기지 않고 오류를 낸다.
const RELATIONS = {
  shows: { show_dates: ["id", "show_id"], show_links: ["id", "show_id"], schedules: ["id", "show_id"] },
  show_links: { shows: ["show_id", "id"] },
};
const TO_ONE = new Set(["show_links.shows"]);
const DEFAULTS = {
  shows: { is_favorite: false, hidden: false, merged_into_id: null, last_collected_at: null, time_checked_at: null, pinned_count: null, notice_views: null },
  show_dates: { date_only: false, label: null, locked: false, time_source: null },
  schedules: { date_only: false, label: null, locked: false, show_date_id: null, rule_key: null },
  refund_rules: { show_id: null, show_weekday: null, enabled: true },
  url_requests: { status: "pending", result: null, show_id: null },
};

const split = (s) => { // 괄호 밖의 쉼표로 나누기
  const out = []; let depth = 0, cur = "";
  for (const ch of s) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && !depth) { out.push(cur); cur = ""; } else cur += ch; }
  return cur ? [...out, cur] : out;
};
const compare = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return Number.isNaN(x) || Number.isNaN(y) ? (a < b ? -1 : a > b ? 1 : 0) : x - y; };
function test(value, expr) {
  const [, op, arg] = expr.match(/^(\w+)\.(.*)$/s) || [];
  if (op === "eq") return value != null && String(value) === arg;
  if (op === "is" && arg === "null") return value == null;
  if (op === "gte") return value != null && compare(value, arg) >= 0;
  if (op === "lt") return value != null && compare(value, arg) < 0;
  throw new Error(`memory-db: 지원하지 않는 조건 "${expr}"`);
}

export function memoryDb(seed = {}) {
  const tables = {};
  let seq = 0;
  const rowsOf = (t) => (tables[t] ??= []);
  const newId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

  function add(table, row) {
    const full = { ...(row.id ? {} : { id: newId() }), ...DEFAULTS[table], ...row };
    rowsOf(table).push(full);
    return full;
  }
  for (const [t, rows] of Object.entries(seed)) for (const r of rows) add(t, r);

  function parse(query) {
    const q = { select: "*", where: [], nested: {}, or: null, order: null, limit: Infinity };
    for (const [k, v] of new URLSearchParams(query)) {
      if (k === "select") q.select = v;
      else if (k === "order") q.order = v;
      else if (k === "limit") q.limit = Number(v);
      else if (k === "or") q.or = split(v.slice(1, -1)).map((x) => [x.slice(0, x.indexOf(".")), x.slice(x.indexOf(".") + 1)]);
      else if (k.includes(".")) { const [rel, col] = k.split("."); (q.nested[rel] ??= []).push([col, v]); }
      else q.where.push([k, v]);
    }
    return q;
  }
  function project(table, row, select, nested) {
    if (select === "*") return { ...row };
    const out = {};
    for (const part of split(select)) {
      const m = part.match(/^(\w+)(!inner)?\((.*)\)$/s);
      if (!m) { out[part] = row[part] ?? null; continue; }
      const [, rel, inner, cols] = m, [mine, theirs] = RELATIONS[table][rel];
      const found = rowsOf(rel).filter((r) => r[theirs] === row[mine] && (nested[rel] || []).every(([c, e]) => test(r[c], e))).map((r) => project(rel, r, cols, {}));
      if (inner && !found.length) return null;
      out[rel] = TO_ONE.has(`${table}.${rel}`) ? found[0] ?? null : found;
    }
    return out;
  }
  const matches = (q) => (r) => q.where.every(([c, e]) => test(r[c], e)) && (!q.or || q.or.some(([c, e]) => test(r[c], e)));

  return {
    tables,
    async select(table, query = "") {
      const q = parse(query);
      const rows = rowsOf(table).filter(matches(q));
      if (q.order) { const [col, dir] = q.order.split("."); rows.sort((a, b) => (a[col] == null ? -1 : b[col] == null ? 1 : compare(a[col], b[col])) * (dir === "desc" ? -1 : 1)); }
      return rows.map((r) => project(table, r, q.select, q.nested)).filter(Boolean).slice(0, q.limit);
    },
    async insert(table, body) { return [].concat(body).map((r) => ({ ...add(table, r) })); },
    async upsert(table, body, onConflict) {
      const cols = onConflict.split(",");
      return [].concat(body).map((r) => {
        const ex = rowsOf(table).find((x) => cols.every((c) => x[c] === r[c]));
        return { ...(ex ? Object.assign(ex, r) : add(table, r)) };
      });
    },
    async update(table, query, body) { return rowsOf(table).filter(matches(parse(query))).map((r) => ({ ...Object.assign(r, body) })); },
  };
}
