/**
 * GenRank API v2 읽기. 응답에서 화면에 쓰는 칸만 남겨 저장한다.
 * 문서: https://www.genrank.com/api/v2/docs.md
 */
import type { Brand, Surface } from "./domain/verdict.ts";

export const OFFICIAL = "https://www.genrank.com/api/v2";

export type Fail = "limit" | "key" | "missing" | "down" | "shape";
export class UpstreamError extends Error {
  readonly why: Fail;
  readonly retryAfter: number;
  constructor(why: Fail, message: string, retryAfter = 0) {
    super(message);
    this.why = why;
    this.retryAfter = retryAfter;
  }
}

/** 응답 머리글이 알려 주는 남은 횟수. 우리 짐작보다 이 값을 믿는다. */
export interface Meter {
  minute?: { limit: number; left: number; resetAt: number };
  day?: { limit: number; left: number };
  month?: { limit: number; left: number };
}
/** stale: GenRank가 제때 답하지 못해 전에 계산한 답을 대신 보낸 것 */
export interface Reply {
  json: unknown;
  meter: Meter;
  stale: boolean;
}
export type Fetcher = (path: string) => Promise<Reply>;

const num = (h: Headers, name: string): number | undefined => {
  const v = h.get(name);
  return v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined;
};
const pair = (h: Headers, limit: string, left: string) => {
  const a = num(h, limit),
    b = num(h, left);
  return a === undefined || b === undefined ? undefined : { limit: a, left: b };
};

export function readMeter(h: Headers): Meter {
  const m = pair(h, "X-RateLimit-Limit", "X-RateLimit-Remaining");
  const day = pair(h, "X-Quota-Limit", "X-Quota-Remaining");
  const month = pair(h, "X-Quota-Month-Limit", "X-Quota-Month-Remaining");
  return {
    ...(m && { minute: { ...m, resetAt: (num(h, "X-RateLimit-Reset") ?? 0) * 1000 } }),
    ...(day && { day }),
    ...(month && { month }),
  };
}

export function makeFetcher(base: string, key: string, onMeter: (m: Meter) => void, timeoutMs = 8000): Fetcher {
  return async (path) => {
    if (!key) throw new UpstreamError("key", "GENRANK_API_KEY가 없습니다");
    let res: Response;
    try {
      res = await fetch(base + path, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new UpstreamError("down", "GenRank에 닿지 못했습니다", 30);
    }
    const meter = readMeter(res.headers);
    onMeter(meter);
    if (!res.ok) {
      const wait = num(res.headers, "Retry-After") ?? 30;
      await res.body?.cancel();
      if (res.status === 429) throw new UpstreamError("limit", "호출 한도에 닿았습니다", wait);
      if (res.status === 401 || res.status === 403) throw new UpstreamError("key", `키가 거절됐습니다(${res.status})`, 300);
      if (res.status === 400 || res.status === 404 || res.status === 410) throw new UpstreamError("missing", "그런 자료가 없습니다");
      throw new UpstreamError("down", `GenRank 응답 ${res.status}`, wait);
    }
    try {
      return { json: await res.json(), meter, stale: res.headers.has("X-GenRank-Stale") };
    } catch {
      throw new UpstreamError("shape", "응답을 읽을 수 없습니다", 60);
    }
  };
}

/* ---------- 응답 → 저장할 꼴 ---------- */

type Obj = Record<string, unknown>;
const bad = (what: string): never => {
  throw new UpstreamError("shape", `응답 형식이 다릅니다: ${what}`, 60);
};
const obj = (v: unknown, what: string): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : bad(what));
const arr = (v: unknown, what: string): Obj[] => (Array.isArray(v) ? (v as Obj[]) : bad(what));
const str = (v: unknown, what: string): string => (typeof v === "string" ? v : bad(what));
const int = (v: unknown, what: string): number => (typeof v === "number" ? v : bad(what));
const maybe = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const refOf = (e: Obj): string => maybe(e["slug"]) ?? str(e["id"], "id");

export interface CatalogItem {
  key: string;
  name: string;
  level: number;
  parent: string | null;
  brands: number;
  questions: number;
  leaders: string[];
}
export interface Catalog {
  items: CatalogItem[];
}
export function toCatalog(json: unknown): Catalog {
  return {
    items: arr(obj(json, "categories")["categories"], "categories").map((c) => ({
      key: str(c["key"], "key"),
      name: maybe(c["name_ko"]) ?? str(c["name_en"], "name_en"),
      level: int(c["level"], "level"),
      parent: maybe(c["parent_key"]),
      brands: int(c["brands"], "brands"),
      questions: int(c["questions"], "questions"),
      leaders: arr(c["leaders"], "leaders").map((l) => str(l["name"], "leader.name")),
    })),
  };
}

/** 분야 이름에는 없지만 GenRank가 묻는 질문에 그 말이 나오는 분야. '선크림' → '선케어 및 자외선 차단제' */
export interface Topics {
  hits: { key: string; name: string }[];
}
export function toTopics(json: unknown): Topics {
  return {
    hits: arr(obj(json, "categories")["categories"], "categories")
      .filter((c) => int(c["brands"], "brands") > 0)
      .slice(0, 8)
      .map((c) => ({ key: str(c["key"], "key"), name: maybe(c["name_ko"]) ?? str(c["name_en"], "name_en") })),
  };
}

export interface Matrix {
  from: string | null;
  to: string | null;
  surfaces: Surface[];
  asked: number[];
  brands: Brand[];
}
export function toMatrix(json: unknown): Matrix {
  const m = obj(json, "matrix");
  // 순위에 쓰지 않고 지켜보기만 하는 AI(observed)는 세지 않는다.
  const surfaces = arr(m["surfaces"], "surfaces")
    .filter((s) => s["role"] !== "observed")
    .map((s) => ({ id: str(s["model_id"], "model_id"), name: str(s["name"], "surface.name") }));
  const asked = surfaces.map(() => 0);
  const brands = arr(m["rows"], "rows").map((r): Brand => {
    const said = surfaces.map(() => 0);
    for (const cell of arr(r["cells"], "cells")) {
      const i = surfaces.findIndex((s) => s.id === cell["model_id"]);
      if (i < 0) continue;
      said[i] = int(cell["mentions"], "mentions");
      asked[i] = Math.max(asked[i]!, int(cell["trials"], "trials"));
    }
    return { ref: refOf(r), name: str(r["name"], "row.name"), rank: typeof r["rank"] === "number" ? r["rank"] : null, said };
  });
  const w = m["window"] ? obj(m["window"], "window") : null;
  return { from: maybe(w?.["from_week"]), to: maybe(w?.["to_week"]), surfaces, asked, brands };
}

/**
 * 순위를 이어 볼 수 있는 측정 방법끼리 묶는다. 문서의 규칙: 큰 판(3.x와 4.x)이 다르면 비교할 수 없고,
 * 4.x, 5.x, 6.x는 7.x로 이어지며, 그 뒤의 큰 판은 다시 끊긴다(API 문서 2.9.4).
 */
export function methodFamily(version: string | null): string {
  const major = Number.parseInt(version ?? "", 10);
  return Number.isNaN(major) ? "?" : major >= 4 && major <= 7 ? "4-7" : String(major);
}

/** cut: 측정 방법이 바뀌어 앞쪽 주를 버렸는지 */
export interface History {
  weeks: string[];
  ranks: Record<string, (number | null)[]>;
  cut: boolean;
}
export function toHistory(json: unknown): History {
  const h = obj(json, "history");
  const all = arr(h["weeks"], "weeks").map((w) => ({
    week: str(w["week_start"], "week_start"),
    family: methodFamily(maybe(w["methodology_version"])),
  }));
  let start = all.length;
  while (start > 0 && all[start - 1]!.family === all.at(-1)!.family) start--;
  const weeks = all.slice(start).map((w) => w.week);
  const refs = new Map(arr(h["entities"], "entities").map((e) => [str(e["id"], "id"), refOf(e)]));
  const ranks: History["ranks"] = {};
  for (const p of arr(h["points"], "points")) {
    const ref = refs.get(str(p["entity_id"], "entity_id"));
    const w = weeks.indexOf(str(p["week_start"], "week_start"));
    if (!ref || w < 0) continue;
    (ranks[ref] ??= weeks.map(() => null))[w] = int(p["rank"], "rank");
  }
  return { weeks, ranks, cut: start > 0 };
}

/** 같은 질문을 매주 다시 물었을 때, AI마다 어떤 이름이 몇 번째로 나왔나. 0은 차례를 모르고 나온 것만 아는 때 */
export interface Replay {
  slug: string;
  weeks: string[];
  names: { ref: string; name: string }[];
  by: Record<string, { asked: boolean[]; order: Record<string, (number | null)[]> }>;
}
export function toReplay(json: unknown): Replay {
  const h = obj(json, "question history");
  const refs = new Map(arr(h["entities"], "entities").map((e) => [str(e["id"], "id"), { ref: refOf(e), name: str(e["name"], "name") }]));
  const points = arr(h["points"], "points");
  const weeks = [...new Set(points.map((p) => str(p["week_start"], "week_start")))].sort().slice(-8);
  const by: Replay["by"] = {};
  for (const p of points) {
    const model = maybe(p["model_id"]),
      e = refs.get(str(p["entity_id"], "entity_id")),
      w = weeks.indexOf(str(p["week_start"], "week_start"));
    if (!model || !e || w < 0) continue;
    const m = (by[model] ??= { asked: weeks.map(() => false), order: {} });
    m.asked[w] = true;
    if (p["mentioned"] === true) (m.order[e.ref] ??= weeks.map(() => null))[w] = typeof p["rank"] === "number" ? p["rank"] : 0;
  }
  // 자주 나온 이름이 하나도 없는 주는, 답에 이름이 있어도 뽑히지 않은 것일 수 있다. '안 나왔다'고 하지 않고 빼 둔다.
  for (const m of Object.values(by)) m.asked = m.asked.map((x, w) => x && Object.values(m.order).some((o) => o[w] !== null));
  return { slug: str(obj(h["question"], "question")["slug"], "slug"), weeks, names: [...refs.values()], by };
}

export interface Page {
  url: string;
  title: string;
  answers: number;
}
export interface Domain {
  domain: string;
  type: string;
  answers: number;
  pages: Page[];
}
export interface Sources {
  week: string | null;
  answers: number;
  cited: number;
  types: { type: string; answers: number }[];
  domains: Domain[];
}
/** http(s)가 아닌 주소는 링크로 만들지 않는다. */
export const safeUrl = (u: string): string | null => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : null;
  } catch {
    return null;
  }
};
export function toSources(json: unknown): Sources {
  const c = obj(json, "citations");
  const per = arr(c["answers"], "answers");
  const sum = (xs: Obj[], k: string) => xs.reduce((t, x) => t + int(x[k], k), 0);
  return {
    week: maybe(c["week_start"]),
    answers: sum(per, "answers"),
    cited: sum(per, "cited_answers"),
    types: arr(c["types"], "types")
      .map((t) => ({ type: str(t["type"], "type"), answers: sum(arr(t["by_model"], "by_model"), "responses") }))
      .filter((t) => t.answers > 0)
      .sort((a, b) => b.answers - a.answers),
    domains: arr(c["domains"], "domains")
      .slice(0, 12)
      .map((d) => ({
        domain: str(d["domain"], "domain"),
        type: str(d["type"], "type"),
        answers: int(d["responses"], "responses"),
        pages: arr(d["urls"], "urls").flatMap((u) => {
          const url = safeUrl(str(u["url"], "url"));
          return url ? [{ url, title: maybe(u["title"]) ?? url, answers: int(u["responses"], "responses") }] : [];
        }),
      })),
  };
}

/** 이름마다: 그 이름이 나온 답이 참고한 사이트 */
export interface Flow {
  by: Record<string, { domain: string; answers: number }[]>;
}
export function toFlow(json: unknown): Flow {
  const s = obj(obj(json, "graph")["sources"], "sources");
  const refs = new Map(arr(s["entities"], "entities").map((e) => [str(e["id"], "id"), refOf(e)]));
  const by: Flow["by"] = {};
  for (const l of arr(s["links"], "links")) {
    const ref = refs.get(str(l["entity_id"], "entity_id"));
    if (ref) (by[ref] ??= []).push({ domain: str(l["domain"], "domain"), answers: int(l["answers"], "answers") });
  }
  for (const list of Object.values(by)) list.sort((a, b) => b.answers - a.answers).splice(4);
  return { by };
}

export interface Question {
  slug: string;
  text: string;
}
export interface Questions {
  list: Question[];
}
export function toQuestions(json: unknown): Questions {
  return {
    list: arr(obj(json, "questions")["questions"], "questions")
      .filter((q) => q["status"] === "active")
      .map((q) => ({ slug: str(q["slug"], "slug"), text: str(q["text"], "text") }))
      .slice(0, 12),
  };
}

export interface Answer {
  id: string;
  ai: string;
  provider: string;
  at: string;
  text: string;
  names: { ref: string; name: string }[];
  cites: { url: string; title: string; domain: string }[];
}
export interface Answers {
  slug: string;
  question: string;
  categories: string[];
  week: string | null;
  answers: Answer[];
  silent: string[];
  /** 이 질문 하나를 4주 동안 물은 기록. asks: AI마다 받은 답의 수, said: 이름 → AI → 그 이름이 나온 답의 수 */ asks: Record<
    string,
    number
  >;
  said: Record<string, Record<string, number>>;
  called: Record<string, string>;
}
export function toAnswers(json: unknown): Answers {
  const r = obj(json, "results");
  const q = obj(r["question"], "question");
  const models = new Map(arr(r["models"], "models").map((m) => [str(m["model_id"], "model_id"), m]));
  const refs = new Map(
    arr(r["entities"] ?? [], "entities").map((e) => [str(e["id"], "id"), { ref: refOf(e), name: str(e["name"], "name") }]),
  );
  const asks: Answers["asks"] = {},
    said: Answers["said"] = {},
    called: Answers["called"] = {};
  for (const c of arr((r["cells_4w"] as Obj | null)?.["cells"] ?? [], "cells")) {
    const e = refs.get(str(c["entity_id"], "entity_id")),
      id = str(c["model_id"], "model_id"),
      n = int(c["mentions"], "mentions");
    asks[id] = Math.max(asks[id] ?? 0, int(c["trials"], "trials"));
    if (e && n > 0) {
      (said[e.ref] ??= {})[id] = n;
      called[e.ref] = e.name;
    }
  }
  return {
    asks,
    said,
    called,
    slug: str(q["slug"], "slug"),
    question: str(q["text"], "text"),
    categories: Array.isArray(q["categories"]) ? q["categories"].filter((x): x is string => typeof x === "string") : [],
    week: maybe(r["week_start"]),
    silent: arr(r["responses"], "responses")
      .filter((a) => a["status"] !== "ok" || !maybe(a["response_text"]))
      .map((a) => maybe(models.get(String(a["model_id"]))?.["name"]) ?? String(a["model_id"])),
    answers: arr(r["responses"], "responses")
      .filter((a) => a["status"] === "ok" && maybe(a["response_text"]))
      .map((a) => {
        const m = models.get(str(a["model_id"], "model_id"));
        return {
          id: str(a["model_id"], "model_id"),
          ai: maybe(m?.["name"]) ?? str(a["model_id"], "model_id"),
          provider: maybe(m?.["provider"]) ?? "",
          at: str(a["measured_at"], "measured_at"),
          text: str(a["response_text"], "response_text").slice(0, 6000),
          names: arr(a["entities"], "entities")
            .sort((x, y) => int(x["rank"], "rank") - int(y["rank"], "rank"))
            .map((e) => ({ ref: refOf(e), name: str(e["name"], "name") })),
          cites: arr(a["citations"], "citations")
            .flatMap((c) => {
              const url = safeUrl(str(c["url"], "url"));
              return url ? [{ url, title: maybe(c["title"]) ?? url, domain: maybe(c["domain"]) ?? new URL(url).hostname }] : [];
            })
            .slice(0, 8),
        };
      }),
  };
}

export interface Runs {
  week: string | null;
  at: string | null;
}
/** 측정이 끝난 가장 최근 주 */
export function toRuns(json: unknown): Runs {
  const done = arr(obj(json, "runs")["runs"], "runs")
    .filter((r) => r["status"] === "completed")
    .sort((a, b) => str(b["week_start"], "week_start").localeCompare(str(a["week_start"], "week_start")))[0];
  return { week: done ? str(done["week_start"], "week_start") : null, at: maybe(done?.["completed_at"]) };
}

export interface Lookup {
  hits: { ref: string; name: string; said: number; asked: number; categories: { key: string; name: string }[] }[];
}
/** 뜻이 비슷할 뿐인 결과(semantic)는 버린다. 다른 회사를 같은 이름이라고 말하지 않으려는 것이다. */
export function toLookup(json: unknown): Lookup {
  return {
    hits: arr(obj(json, "search")["entities"], "entities")
      .filter((e) => ["exact", "name", "alias", "sound"].includes(String((e["match"] as Obj | null)?.["kind"])))
      .slice(0, 3)
      .map((e) => {
        const s = (e["score_summary"] ?? {}) as Obj;
        return {
          ref: refOf(e),
          name: str(e["name"], "name"),
          said: typeof s["mentions_4w"] === "number" ? s["mentions_4w"] : 0,
          asked: typeof s["trials_4w"] === "number" ? s["trials_4w"] : 0,
          categories: arr(e["categories"], "categories")
            .slice(0, 3)
            .map((c) => ({ key: str(c["key"], "key"), name: maybe(c["name_ko"]) ?? str(c["name_en"], "name_en") })),
        };
      }),
  };
}

/* ---------- 무엇을 어떤 주소로 읽나 ---------- */

const seg = encodeURIComponent;
export interface Spec<T> {
  id: string;
  path: string;
  reduce: (json: unknown) => T;
}
export const SPEC = {
  runs: (): Spec<Runs> => ({ id: "runs", path: "/runs?language=ko&weeks=4", reduce: toRuns }),
  catalog: (): Spec<Catalog> => ({ id: "catalog", path: "/categories?language=ko", reduce: toCatalog }),
  topics: (q: string): Spec<Topics> => ({ id: `topics:${q}`, path: `/categories?language=ko&limit=12&q=${seg(q)}`, reduce: toTopics }),
  matrix: (k: string): Spec<Matrix> => ({ id: `matrix:${k}`, path: `/categories/${seg(k)}/matrix?language=ko&limit=50`, reduce: toMatrix }),
  history: (k: string): Spec<History> => ({
    id: `history:${k}`,
    path: `/categories/${seg(k)}/history?language=ko&weeks=12&top=50`,
    reduce: toHistory,
  }),
  sources: (k: string): Spec<Sources> => ({
    id: `sources:${k}`,
    path: `/categories/${seg(k)}/citations?language=ko&limit=12&urls=2`,
    reduce: toSources,
  }),
  flow: (k: string): Spec<Flow> => ({
    id: `flow:${k}`,
    path: `/categories/${seg(k)}/graph?language=ko&nodes=50&domains=30`,
    reduce: toFlow,
  }),
  questions: (k: string): Spec<Questions> => ({
    id: `questions:${k}`,
    path: `/categories/${seg(k)}/questions?language=ko&limit=20`,
    reduce: toQuestions,
  }),
  replay: (slug: string): Spec<Replay> => ({
    id: `replay:${slug}`,
    path: `/questions/${seg(slug)}/history?language=ko&weeks=8`,
    reduce: toReplay,
  }),
  answers: (slug: string): Spec<Answers> => ({
    id: `answers:${slug}`,
    path: `/questions/${seg(slug)}/results?language=ko`,
    reduce: toAnswers,
  }),
  lookup: (q: string): Spec<Lookup> => ({ id: `lookup:${q}`, path: `/entities/search?language=ko&limit=5&q=${seg(q)}`, reduce: toLookup }),
};
