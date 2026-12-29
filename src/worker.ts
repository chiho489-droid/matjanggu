import { aiTag } from "./ai.ts";
import type { Matrix } from "./genrank.ts";
import { OFFICIAL } from "./genrank.ts";
import { Shelf, type Env, type Miss } from "./shelf.ts";
import { categoryBody } from "./views/category.ts";
import { homeBand, homeBody } from "./views/home.ts";
import type { Raw } from "./views/html.ts";
import { page } from "./views/layout.ts";
import { aboutBody, answersBody, failBody, findTopics, searchBody } from "./views/pages.ts";
import { WHY } from "./views/parts.ts";
import { compare, resultBody, settle } from "./views/result.ts";

export { Shelf };

const SAFE: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
};
const FRESH = "public, max-age=120, stale-while-revalidate=600";
const CODE: Record<Miss["why"], number> = { limit: 503, key: 503, down: 503, shape: 502, missing: 404 };

const json = (body: unknown, status = 200, cache = "no-store"): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...SAFE, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache },
  });

/** 주소를 그대로 두지 않고, 날마다 바뀌는 짧은 지문으로 바꿔 횟수만 센다. */
async function visitor(req: Request): Promise<string> {
  const src = `${req.headers.get("CF-Connecting-IP") ?? "local"}|${new Date().toISOString().slice(0, 10)}`;
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(src));
  return [...new Uint8Array(sum).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const surfaceOf = (m: Matrix, tag: string | null): number | null => {
  const i = tag ? m.surfaces.findIndex((s) => aiTag(s.name).tag === tag) : -1;
  return i < 0 ? null : i;
};

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    const { pathname: path, searchParams: ask } = url;
    if (req.method === "POST" && path === "/share") {
      // 공유 글은 서비스 워커가 기기 안에서 받는다. 여기까지 왔다면 아직 준비 전이므로, 글은 읽지 않고 버린다.
      return new Response(null, { status: 303, headers: { ...SAFE, Location: "/?shared=0#tool" } });
    }
    if (req.method !== "GET" && req.method !== "HEAD")
      return new Response("GET만 됩니다", { status: 405, headers: { ...SAFE, Allow: "GET, HEAD" } });

    const shelf = env.SHELF.get(env.SHELF.idFromName("ko"), { locationHint: "apac" });
    // GENRANK_REPLAY는 받아 둔 실제 응답을 되돌려 주는 중계로 개발할 때만 켠다. 그때는 지어낸 자료가 아니다.
    const mock = !!env.GENRANK_BASE_URL && env.GENRANK_BASE_URL !== OFFICIAL && !env.GENRANK_REPLAY;
    const show = (o: {
      title: string;
      description: string;
      band?: Raw;
      body: Raw;
      script?: string;
      status?: number;
      cache?: string;
      quiet?: boolean;
    }): Response =>
      new Response(page({ ...o, path: path + url.search, origin: url.origin, mock }), {
        status: o.status ?? 200,
        headers: {
          ...SAFE,
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": o.cache ?? FRESH,
          ...(o.quiet && { "X-Robots-Tag": "noindex" }),
        },
      });
    const fail = async (m: Miss): Promise<Response> => {
      const front = await shelf.front();
      const res = show({
        title: `${WHY[m.why]!.title} | 맞장구`,
        description: WHY[m.why]!.body,
        body: failBody(m.why, front.shelf),
        status: CODE[m.why],
        cache: "no-store",
        quiet: true,
      });
      if (m.retryAfter > 0 && m.why !== "missing") res.headers.set("Retry-After", String(m.retryAfter));
      return res;
    };

    try {
      if (path === "/") {
        const f = await shelf.front();
        return show({
          title: "맞장구: 내 AI의 추천을 다른 AI들과 대조하기",
          description: "AI가 추천해 준 답을 붙여 넣으면, 여러 AI가 지난 4주 동안 말한 기록과 이름마다 대조해 드려요. 출처: GenRank.com",
          band: homeBand(f),
          body: homeBody(f, mock),
          script: "home",
          cache: f.shelf.length ? FRESH : "no-store",
        });
      }
      if (path === "/r") {
        const key = ask.get("c") ?? "";
        const pick = (name: string) => [...new Set((ask.get(name) ?? "").split(",").filter(Boolean))].slice(0, 20);
        const tellAll = ask.get("t") === "1",
          unknown = Math.min(20, Math.max(0, Number.parseInt(ask.get("u") ?? "", 10) || 0));
        const got = await shelf.category(key, await visitor(req), ask.get("q"));
        if (!got.ok) return fail(got);
        const m = got.data.bundle.matrix;
        if (!m.ok) return fail(m);
        const mine = surfaceOf(m.data, ask.get("ai")),
          refs = settle(m.data, pick("b")),
          before = settle(m.data, pick("p"));
        const c = compare(
          m.data,
          refs,
          mine,
          unknown,
          before,
          tellAll,
          got.data.bundle.answers?.slug === ask.get("q") ? got.data.bundle.answers : null,
        );
        return show({
          title: `${got.data.item.name}: ${c.title}`,
          description: "내 AI가 추천한 이름을 다른 AI들의 4주 기록과 대조한 결과입니다. 출처: GenRank.com",
          body: resultBody(got.data, m.data, m.old, c, mine, refs, before, unknown, tellAll, ask.get("q")),
          script: "result",
          quiet: true,
        });
      }
      if (path === "/c") {
        const list = await shelf.list();
        if (!list.ok) return fail(list);
        const q = (ask.get("q") ?? "").trim().slice(0, 40);
        const more = q && !findTopics(list.data, q).length ? await shelf.topics(q, await visitor(req)) : null;
        return show({
          title: q ? `‘${q}’ 분야 찾기 | 맞장구` : "분야 찾기 | 맞장구",
          description: "AI들이 어떤 이름을 말하는지 분야별로 찾아보세요. 출처: GenRank.com",
          body: searchBody(list.data, q, more?.ok ? more.data.hits : []),
          quiet: !!q,
        });
      }
      const cat = /^\/c\/([\w-]{1,80})$/.exec(path);
      if (cat) {
        const got = await shelf.category(cat[1]!, await visitor(req), ask.get("q"));
        if (!got.ok) return fail(got);
        const m = got.data.bundle.matrix;
        if (!m.ok) return fail(m);
        const name = got.data.item.name;
        return show({
          title: `${name}, AI들은 어떤 이름을 말하나 | 맞장구`,
          description: `‘${name}’을 물었을 때 AI마다 어떤 이름을 몇 번 말했는지 4주 기록으로 비교합니다. 출처: GenRank.com`,
          body: categoryBody(got.data, m.data, m.old, surfaceOf(m.data, ask.get("ai"))),
        });
      }
      const qa = /^\/c\/([\w-]{1,80})\/q\/([^/]{1,200})$/.exec(path);
      if (qa) {
        let slug = "";
        try {
          slug = decodeURIComponent(qa[2]!);
        } catch {
          return fail({ ok: false, why: "missing", retryAfter: 0 });
        }
        const got = await shelf.answers(qa[1]!, slug, await visitor(req));
        if (!got.ok) return fail(got);
        const { item, answers, old } = got.data;
        return show({
          title: `${answers.question} | 맞장구`,
          description: `같은 질문에 AI마다 답한 원문을 나란히 봅니다. 출처: GenRank.com`,
          body: answersBody(item, answers, old),
        });
      }
      if (path === "/about")
        return show({
          title: "어떻게 세나 | 맞장구",
          description: "맞장구, 엇박, 혼잣말을 정하는 기준과 자료 출처, 개인정보를 다루는 방법입니다.",
          body: aboutBody(await shelf.status()),
        });

      if (path === "/api/index.json") {
        const got = await shelf.index();
        return got.ok ? json(got.data, 200, "public, max-age=3600") : json({ why: got.why }, CODE[got.why]);
      }
      const names = /^\/api\/c\/([\w-]{1,80})\.json$/.exec(path);
      if (names) {
        const got = await shelf.names(names[1]!, await visitor(req), ask.get("ask") === "1");
        return got.ok ? json(got.data, 200, FRESH) : json({ why: got.why }, CODE[got.why]);
      }
      if (path === "/api/sample.json") {
        const got = await shelf.sample();
        return got.ok ? json(got.data, 200, FRESH) : json({ why: got.why }, CODE[got.why]);
      }
      if (path === "/api/topic.json") {
        const got = await shelf.topics(ask.get("q") ?? "", await visitor(req));
        return got.ok ? json(got.data) : json({ why: got.why }, CODE[got.why]);
      }
      if (path === "/api/find.json") {
        const got = await shelf.lookup(ask.get("q") ?? "", await visitor(req));
        return got.ok ? json(got.data) : json({ why: got.why }, CODE[got.why]);
      }
      if (path === "/healthz") {
        const s = await shelf.status();
        return json({ ok: !!s.edition && !s.paused, edition: s.edition, categories: s.categories, paused: s.paused });
      }
      return fail({ ok: false, why: "missing", retryAfter: 0 });
    } catch (e) {
      console.error("요청 처리 실패", path, e instanceof Error ? e.message : e);
      return show({
        title: "잠시 문제가 생겼어요 | 맞장구",
        description: "",
        body: failBody("down", []),
        status: 500,
        cache: "no-store",
        quiet: true,
      });
    }
  },
  async scheduled(_event, env, ctx): Promise<void> {
    ctx.waitUntil(env.SHELF.get(env.SHELF.idFromName("ko"), { locationHint: "apac" }).tick());
  },
} satisfies ExportedHandler<Env>;
