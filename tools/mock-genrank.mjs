// 개발과 시험에만 쓰는 모의 GenRank API. 공식 OpenAPI 문서의 형식을 따르고, 이름은 모두 지어낸 것이다.
// 실행: node tools/mock-genrank.mjs [포트]   고장 흉내: /__set?fail=503|429|shape|slow|off
import { createServer } from "node:http";
import { createHash } from "node:crypto";

const WEEK = process.env.MOCK_WEEK ?? "2026-12-27";
const SURFACES = [
  ["mock/naver-briefing", "Naver AI Briefing", "Naver", 0.24, "serp"],
  ["mock/chatgpt", "GPT-6 Luna", "OpenAI", 0.22, "api"],
  ["mock/google-overview", "Google AI Overviews", "Google", 0.18, "serp"],
  ["mock/gemini", "Gemini 3.5 Flash-Lite", "Google", 0.14, "api"],
  ["mock/naver-tab", "Naver AI Tab", "Naver", 0.12, "serp"],
  ["mock/claude", "Claude Haiku 5.5", "Anthropic", 0.1, "api"],
];
const TREE = [
  ["home", "생활·가전", null, []],
  [
    "products-home-water",
    "정수기",
    "home",
    [
      "달토끼정수",
      "물마루(Mulmaru)",
      "가온샘",
      "누리워터",
      "첫샘",
      "BlueDrop",
      "새벽물",
      "맑은고래",
      "또르르",
      "온샘정수",
      "수달정수기",
      "Aqualoo",
    ],
  ],
  [
    "products-home-air",
    "공기청정기",
    "home",
    ["숨고래", "Airmoa", "바람결", "맑은고래", "하늘채움", "솔숨", "PuffPuff", "새벽공기", "청명이", "Breezo"],
  ],
  [
    "products-home-vacuum",
    "청소기 및 로봇청소기",
    "home",
    ["먼지여우", "Robidu", "쓱쓱이", "또르르", "방방로봇", "Moppy", "구석이", "말끔상회", "Dustin9", "빙그르"],
  ],
  ["beauty", "뷰티", null, []],
  [
    "products-beauty-sun",
    "선케어 및 자외선 차단제",
    "beauty",
    ["해그늘", "양산연구소", "Sunnie", "볕가림", "하얀모래", "그늘나무", "Umbra K", "한낮", "모래톱", "보송결"],
  ],
  ["food", "식음료", null, []],
  [
    "products-food-coffee",
    "커피 프랜차이즈",
    "food",
    ["콩콩커피", "Bean Alley", "새벽커피", "두모금", "커피정류장", "Mug&Moon", "골목로스터", "하품커피", "까만콩", "라떼공방"],
  ],
  ["edu", "교육", null, []],
  [
    "services-edu-english",
    "영어학원",
    "edu",
    ["말문이", "Talkbori", "소리나무", "입트임", "Hello부엉", "첫마디", "Parrotti", "하루한말", "수다영어", "링고고"],
  ],
];
const uuid = (s) => {
  const h = createHash("sha1").update(s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const rnd = (s) => parseInt(createHash("sha1").update(s).digest("hex").slice(0, 8), 16) / 2 ** 32;
const slug = (n) =>
  n
    .toLowerCase()
    .replace(/[()&\s]+/g, "-")
    .replace(/-$/, "");
const weeksBack = (n) => new Date(Date.parse(WEEK) - n * 7 * 864e5).toISOString().slice(0, 10);
const cat = (c) => ({ key: c[0], name_ko: c[1], name_en: c[0], name_ja: null, level: c[2] ? 2 : 1, geo_mode: null });
const kids = (k) => TREE.filter((c) => c[2] === k);
const names = (c) => (c[3].length ? c[3] : kids(c[0]).flatMap((x) => x[3].slice(0, 4)));
/** 분야의 정식 이름과 사람들이 묻는 말은 다르다. */
const CALL = { "products-beauty-sun": "선크림", "products-home-vacuum": "로봇청소기", "services-edu-english": "토익 학원" };
const call = (c) => CALL[c[0]] ?? c[1];
const QUESTIONS = (c) =>
  c[3].length
    ? [
        ["best", `${call(c)} 추천해 줘. 어디가 좋아?`],
        ["cheap", `가성비 좋은 ${call(c)} 알려 줘`],
        ["compare", `${call(c)} 많이 쓰는 브랜드끼리 비교해 줘`],
      ]
    : [];
const TRIALS = (c, i) => Math.max(1, QUESTIONS(c).length || 9) * 4 - (SURFACES[i][4] === "serp" ? 3 : 0);

function mentions(c, n, i) {
  const at = names(c).indexOf(n),
    t = TRIALS(c, i);
  const taste = rnd(`${c[0]}|${n}|${i}`),
    base = Math.max(0, 1.02 - at * 0.1);
  if (at >= names(c).length - 2) return i === at % 6 ? Math.round(t * 0.2) : 0;
  if (at >= 6 && taste < 0.6) return 0;
  // 실제 자료처럼 가장 자주 나오는 이름도 답의 3분의 1쯤에 나온다. 서로 다른 질문이 섞여 있기 때문이다.
  return Math.max(0, Math.min(t, Math.round(t * (base * 0.65 + taste * 0.45 - 0.1) * 0.4)));
}
/** 실제 순위처럼 브랜드와 그 브랜드의 제품이 따로 실린다. 앞의 네 이름에만 하나씩 붙인다. */
const goods = (c, n) =>
  c[0].startsWith("products") && c[3].indexOf(n) >= 0 && c[3].indexOf(n) < 4 ? `${n.replace(/\(.*/, "")} 산들 3` : null;
const board = (c) =>
  names(c)
    .map((n) => ({ n, total: SURFACES.reduce((s, x, i) => s + mentions(c, n, i) * x[3], 0) }))
    .sort((a, b) => b.total - a.total);
const ent = (n) => ({ id: uuid(n), slug: slug(n), name: n });
const meta = () => ({
  api_version: "v2",
  language: "ko",
  scope: "national",
  region_id: null,
  methodology_version: "7.1",
  week_start: WEEK,
  measured_at: `${WEEK}T03:00:00.000Z`,
  generated_at: new Date().toISOString(),
});
const full = (c) => ({
  ...cat(c),
  parent_key: c[2],
  questions: QUESTIONS(c).length || 9,
  regional_questions: 0,
  brands: names(c).length,
  leaders: board(c)
    .slice(0, 3)
    .map((b) => ({ ...ent(b.n), score: +b.total.toFixed(2) })),
  match: null,
});
const SITES = [
  ["review.example", "community"],
  ["shop.example", "shopping"],
  ["blog.example", "social"],
  ["news.example", "media"],
  ["official.example", "other"],
  ["wiki.example", "reference"],
];

function answerText(c, i, q) {
  const all = board(c)
    .map((b) => b.n)
    .filter((n) => mentions(c, n, i) / TRIALS(c, i) > 0.12);
  const picks = [...all.slice(0, 3), ...all.slice(3).reverse()].slice(0, 5).map((n, k) => (k === 0 && i % 2 ? (goods(c, n) ?? n) : n));
  const body = picks
    .map((n, k) =>
      i % 2
        ? `${k + 1}. **${n}**: 쓰기 편하고 고장 문의가 적은 편입니다.`
        : `### ${k + 1}. ${n}\n- 특징: 처음 쓰는 사람에게 무난합니다.\n- 가격: 매장마다 다릅니다.`,
    )
    .join("\n");
  return {
    picks,
    text: `${c[1]}를 고를 때는 관리 방법과 비용을 먼저 보세요. 질문 '${q}'에 맞춰 골랐습니다.\n\n${body}\n\n자세한 조건은 공식 페이지에서 확인하세요.`,
  };
}

const routes = [
  [
    /^\/runs$/,
    () => ({
      meta: meta(),
      runs: [0, 1, 2, 3].map((n) => ({
        id: uuid(`run${n}`),
        week_start: weeksBack(n),
        scope: "national",
        language: "ko",
        trigger_type: "schedule",
        status: "completed",
        questions_total: 20,
        questions_completed: 20,
        started_at: `${weeksBack(n)}T00:10:00.000Z`,
        completed_at: `${weeksBack(n)}T06:10:00.000Z`,
        routes: { batch: 0, direct: 20, openrouter: 0 },
      })),
    }),
  ],
  [/^\/categories$/, () => ({ meta: meta(), total: TREE.length, categories: TREE.map(full) })],
  [
    /^\/categories\/([^/]+)\/matrix$/,
    (c) => ({
      meta: meta(),
      category: cat(c),
      window: { from_week: weeksBack(3), to_week: WEEK },
      surfaces: SURFACES.map((s) => ({ model_id: s[0], name: s[1], role: "scored", weight: s[3] })),
      rows: [...board(c), ...board(c).flatMap((b) => (goods(c, b.n) ? [{ n: goods(c, b.n), of: b.n }] : []))].map((b, r) => {
        const cells = SURFACES.map((s, i) => ({
          model_id: s[0],
          trials: TRIALS(c, i),
          mentions: b.of ? Math.floor(mentions(c, b.of, i) / 2) : mentions(c, b.n, i),
        }));
        return {
          ...ent(b.n),
          rank: r + 1,
          pinned: false,
          cells,
          total: { trials: cells.reduce((t, x) => t + x.trials, 0), mentions: cells.reduce((t, x) => t + x.mentions, 0) },
        };
      }),
    }),
  ],
  [
    /^\/categories\/([^/]+)\/history$/,
    (c) => {
      const b = board(c);
      return {
        meta: meta(),
        category: cat(c),
        weeks: Array.from({ length: 12 }, (_, i) => ({ week_start: weeksBack(11 - i), methodology_version: i < 9 ? "4.3" : "7.0" })),
        entities: b.map((x, r) => ({ ...ent(x.n), current_rank: r + 1 })),
        points: b.flatMap((x, r) =>
          Array.from({ length: 12 }, (_, i) => ({
            week_start: weeksBack(11 - i),
            entity_id: uuid(x.n),
            rank: Math.max(1, r + 1 + Math.round((rnd(`${x.n}${i}`) - 0.5) * 4)),
            score: x.total,
          })).filter((_, i) => r < 6 || i > 8),
        ),
      };
    },
  ],
  [
    /^\/categories\/([^/]+)\/graph$/,
    (c) => {
      const b = board(c);
      return {
        meta: meta(),
        category: cat(c),
        window: { from_week: weeksBack(3), to_week: WEEK, weeks: 4 },
        nodes: b.map((x, r) => ({ ...ent(x.n), rank: r + 1, answers: 10 })),
        edges: [],
        sources: {
          domains: SITES.map(([domain, type], i) => ({ domain, type, answers: 30 - i * 4 })),
          entities: b.slice(0, 8).map((x, r) => ({ ...ent(x.n), rank: r + 1 })),
          links: b
            .slice(0, 8)
            .flatMap((x) => SITES.slice(0, 3).map(([domain], i) => ({ domain, entity_id: uuid(x.n), answers: 9 - i * 2 }))),
        },
      };
    },
  ],
  [
    /^\/categories\/([^/]+)\/questions$/,
    (c) => {
      const qs = QUESTIONS(c);
      return {
        meta: meta(),
        category: { ...cat(c), priority: "A", t: "x" },
        total: qs.length,
        questions: qs.map(([k, text]) => ({
          id: uuid(c[0] + k),
          slug: `${c[0]}-${k}`,
          text,
          intent: k === "compare" ? "compare" : "best",
          topic: null,
          region_id: null,
          status: "active",
          retired_at: null,
          replaced_by: null,
          rank: { score: 1, search_component: 0.5, estimate_component: 0.5, basis: "combined", computed_at: `${WEEK}T00:00:00.000Z` },
          signals: null,
          estimates: [],
          first_measured_week: weeksBack(11),
          weeks_measured: 12,
          gate: null,
        })),
      };
    },
  ],
  [
    /^\/categories\/([^/]+)\/citations$/,
    (c) => {
      const per = (f) => SURFACES.map((s, i) => ({ model_id: s[0], responses: f(i), questions: Math.min(3, f(i)), answers: 3 }));
      return {
        meta: meta(),
        category: cat(c),
        week_start: WEEK,
        weeks: [WEEK],
        answers: SURFACES.map((s) => ({ model_id: s[0], asked: 3, answers: 3, cited_answers: 2 })),
        types: ["portal", "social", "community", "directory", "shopping", "media", "reference", "public", "other"].map((type, k) => ({
          type,
          by_model: per((i) => (k < 7 ? Math.max(0, 3 - ((k + i) % 4)) : 0)),
        })),
        domains: SITES.map(([domain, type], k) => ({
          domain,
          type,
          responses: 14 - k * 2,
          questions: 3,
          models: 6 - k,
          by_model: per((i) => Math.max(0, 3 - ((k + i) % 4))),
          urls: [1, 2].map((n) => ({ url: `https://${domain}/${c[0]}/${n}`, title: `${c[1]} 고르는 법 ${n}편`, responses: 5 - n })),
        })),
      };
    },
  ],
  [/^\/questions\/([^/]+)\/history$/, null],
  [/^\/questions\/([^/]+)\/results$/, null],
  [/^\/entities\/search$/, null],
];

let fail = "off",
  hits = [],
  left = Number(process.env.MOCK_DAY ?? 1000);
export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__set") {
    fail = url.searchParams.get("fail") ?? fail;
    if (url.searchParams.has("left")) left = +url.searchParams.get("left");
    return res.end(fail);
  }
  if (url.pathname === "/__hits") {
    const h = hits;
    if (url.searchParams.has("reset")) hits = [];
    return res.end(JSON.stringify(h));
  }
  const send = (code, body, more = {}) => {
    res.writeHead(code, {
      "content-type": "application/json",
      "x-ratelimit-limit": process.env.MOCK_MINUTE ?? "30",
      "x-ratelimit-remaining": "29",
      "x-ratelimit-reset": String(Math.ceil(Date.now() / 6e4) * 60),
      "x-quota-limit": "1000",
      "x-quota-remaining": String(Math.max(0, left)),
      "x-quota-month-limit": "10000",
      "x-quota-month-remaining": "9000",
      ...more,
    });
    res.end(JSON.stringify(body));
  };
  const path = url.pathname.replace(/^\/api\/v2/, "");
  hits.push(path + url.search);
  if (!/^Bearer grk_/.test(req.headers.authorization ?? "")) return send(401, { error: "no key", code: "UNAUTHORIZED" });
  if (fail === "503") return send(503, { error: "down", code: "UNAVAILABLE" }, { "retry-after": "1" });
  if (fail === "429" || left <= 0) return send(429, { error: "quota", code: "QUOTA_EXCEEDED" }, { "retry-after": "5" });
  if (fail === "shape") return send(200, { hello: 1 });
  if (fail === "slow") await new Promise((r) => setTimeout(r, 1200));
  left--;
  if (path === "/categories" && url.searchParams.get("q")) {
    const q = url.searchParams.get("q"),
      hit = TREE.filter((c) => c[1].includes(q) || QUESTIONS(c).some(([, t]) => t.includes(q)));
    return send(200, {
      meta: meta(),
      total: hit.length,
      categories: hit.map((c) => ({
        ...full(c),
        match: { kind: c[1] === q ? "exact" : c[1].includes(q) ? "name" : "question", score: 0.5 },
      })),
    });
  }
  for (const [re, make] of routes) {
    const m = re.exec(path);
    if (!m) continue;
    if (make) {
      const c = m[1] ? TREE.find((x) => x[0] === decodeURIComponent(m[1])) : null;
      if (m[1] && !c) return send(404, { error: "no category", code: "NOT_FOUND" });
      return send(200, make(c));
    }
    if (path.startsWith("/questions/")) {
      const s = decodeURIComponent(m[1]),
        c = TREE.find((x) => QUESTIONS(x).some(([k]) => `${x[0]}-${k}` === s));
      if (!c) return send(404, { error: "no question", code: "NOT_FOUND" });
      const q = QUESTIONS(c).find(([k]) => `${c[0]}-${k}` === s)[1];
      if (path.endsWith("/history")) {
        const top = board(c)
          .slice(0, 10)
          .map((b) => b.n);
        const points = Array.from({ length: 8 }, (_, w) => w).flatMap((w) =>
          SURFACES.flatMap((x, i) => {
            const said = top
              .map((n) => [n, (mentions(c, n, i) / TRIALS(c, i)) * 2.4 - rnd(`${s}${n}${i}${w}`)])
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([n]) => n);
            return top.map((n) => ({
              week_start: weeksBack(7 - w),
              entity_id: uuid(n),
              model_id: x[0],
              mentioned: said.includes(n),
              rank: said.includes(n) ? said.indexOf(n) + 1 : null,
            }));
          }),
        );
        return send(200, { meta: meta(), question: { slug: s, status: "active" }, entities: top.map(ent), points });
      }
      const responses = SURFACES.map((x, i) => {
        const a = answerText(c, i, q);
        return {
          model_id: x[0],
          measured_at: `${WEEK}T01:0${i}:00.000Z`,
          week_start: WEEK,
          route: "direct",
          search_location: null,
          response_text: i === 4 ? "" : a.text,
          entities: i === 4 ? [] : a.picks.map((n, r) => ({ ...ent(n), rank: r + 1, role: "answer" })),
          citations:
            i === 4
              ? []
              : SITES.slice(0, 3).map(([domain, type], k) => ({
                  url: `https://${domain}/${c[0]}/${k}`,
                  domain,
                  title: `${c[1]} 고르는 법`,
                  type,
                })),
          status: i === 4 ? "empty" : "ok",
        };
      });
      return send(200, {
        question: {
          id: uuid(s),
          slug: s,
          text: q,
          status: "active",
          replaced_by: null,
          region_id: null,
          intent: "best",
          topic: null,
          categories: [c[0]],
        },
        week_start: WEEK,
        methodology_version: "7.1",
        models: SURFACES.map((x) => ({ model_id: x[0], name: x[1], provider: x[2], weight: x[3], web_search: true, collection: x[4] })),
        responses,
        cells_4w: {
          from_week: weeksBack(3),
          to_week: WEEK,
          cells: names(c).flatMap((n) =>
            SURFACES.map((x, i) => {
              const k = Math.min(4, Math.round((mentions(c, n, i) / TRIALS(c, i)) * 10));
              return { entity_id: uuid(n), model_id: x[0], trials: 4, mentions: k, mean_rank: k ? 2 : null, cited: null };
            }),
          ),
        },
        entities: names(c).map(ent),
        meta: meta(),
      });
    }
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const found = [...new Set(TREE.flatMap((c) => c[3]))].filter((n) => n.toLowerCase().includes(q)).slice(0, 5);
    return send(200, {
      meta: meta(),
      entities: found.map((n) => ({
        ...ent(n),
        type: "brand",
        aliases: [],
        website: null,
        region_id: null,
        parent_entity_id: null,
        categories: TREE.filter((c) => c[3].includes(n)).map(cat),
        score_summary: { inclusion_rate_4w: 0.4, trials_4w: 72, mentions_4w: 29, questions: 3 },
        match: { kind: "name", score: 0.9 },
      })),
    });
  }
  send(404, { error: "no route", code: "NOT_FOUND" });
});
if (process.argv[1]?.endsWith("mock-genrank.mjs")) {
  const port = +(process.argv[2] ?? 8799);
  server.listen(port, "127.0.0.1", () => console.log(`mock genrank on ${port}`));
}
