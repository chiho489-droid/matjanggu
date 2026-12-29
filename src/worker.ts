import { aiTag } from "./ai.ts";
import type { Matrix } from "./genrank.ts";
import { OFFICIAL } from "./genrank.ts";
import { Shelf, type Env, type Miss } from "./shelf.ts";
import { categoryBody, categoryLine, categoryTitle } from "./views/category.ts";
import { homeBand, homeBody } from "./views/home.ts";
import type { Raw } from "./views/html.ts";
import { page } from "./views/layout.ts";
import { aboutBody, answersBody, failBody, findTopics, searchBody, answersLine } from "./views/pages.ts";
import { WHY } from "./views/parts.ts";
import { compare, resultBody, settle } from "./views/result.ts";
import { brandBody, brandLine, brandTitle } from "./views/brand.ts";
import { resultCard } from "./views/cards.ts";
import { brandOf } from "./domain/verdict.ts";
import { ics } from "./ics.ts";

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

/** 그림을 못 그리면 늘 있는 그림으로 돌린다. */
const picture = (png: Uint8Array | null): Response =>
  png
    ? new Response(png, { headers: { ...SAFE, "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } })
    : new Response(null, { status: 302, headers: { ...SAFE, Location: "/og.png", "Cache-Control": "public, max-age=300" } });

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
      image?: string;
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
          image: "/og/home.png",
          title: "맞장구: AI가 골라 준 그 물건, 다음 주에도 추천할까?",
          description:
            "사기 전에 AI의 추천 답을 붙여 넣으면, 매주 다시 물어도 꾸준히 나오는 이름과 어쩌다 나온 이름을 가려 드려요. 값 알아보기와 다시 묻기까지 이어집니다. 출처: GenRank.com",
          band: homeBand(f, mock),
          body: homeBody(f),
          script: "home",
          cache: f.shelf.length ? FRESH : "no-store",
        });
      }
      if (path === "/r" || path === "/next.ics" || path === "/api/r.json" || path === "/og/r.png") {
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
        // 물은 말을 고르지 않았으면 대표 질문의 기록으로 보고, 그랬다고 화면에 적는다.
        const b = got.data.bundle,
          assumed = !ask.get("q") || b.answers?.slug !== ask.get("q"),
          picked = b.answers,
          replay = picked && b.replay?.slug === picked.slug ? b.replay : null;
        const c = compare(m.data, refs, mine, { unknown, before, tellAll, picked: picked && { answers: picked, replay } });
        const name = got.data.item.name,
          kept = c.rows.filter((x) => x.mark === "steady").map((x) => x.name),
          back = `${url.origin}/r${url.search}`;
        if (path === "/next.ics") {
          const edition = (await shelf.status()).edition;
          return new Response(
            ics({
              topic: name,
              names: kept.length ? kept : c.rows.map((x) => x.name),
              url: back.replace(/&n=\d+/, ""),
              edition,
              now: Date.now(),
              weeks: Math.min(12, Math.max(1, Number.parseInt(ask.get("n") ?? "", 10) || 1)),
            }),
            {
              headers: {
                ...SAFE,
                "Content-Type": "text/calendar; charset=utf-8",
                "Content-Disposition": 'attachment; filename="matjanggu.ics"',
                "Cache-Control": "no-store",
              },
            },
          );
        }
        if (path === "/api/r.json")
          return json({ week: got.data.edition, v: Object.fromEntries(c.rows.map((x) => [x.name, x.mark])) }, 200, FRESH);
        if (path === "/og/r.png")
          return picture(await shelf.draw(`r?${url.search}`, resultCard(got.data, m.data, c, mine), await visitor(req)));
        return show({
          image: `/og/r.png${url.search}`,
          title: `${name}: ${c.title}`,
          description: kept.length
            ? `같은 질문을 매주 물어도 꾸준히 나온 이름: ${kept.join(", ")}. 출처: GenRank.com`
            : "AI가 추천한 이름을, 같은 질문을 매주 다시 물은 기록으로 가렸습니다. 출처: GenRank.com",
          body: resultBody(got.data, m.data, m.old, c, mine, refs, before, unknown, tellAll, picked, {
            assumed,
            week: /^\d{4}-\d{2}-\d{2}$/.test(ask.get("w") ?? "") ? ask.get("w") : null,
            sample: ask.get("e") === "1",
          }),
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
          image: "/og/find.png",
          description: "무엇을 사려는지 찾아, 매주 다시 물어도 AI들이 늘 말하는 이름을 먼저 보세요. 출처: GenRank.com",
          body: searchBody(list.data, q, more?.ok ? more.data.hits : []),
          quiet: !!q,
        });
      }
      // 공유 그림: 받아 둔 자료로만 그린다. 그림 때문에 GenRank를 부르지 않는다.
      const og = /^\/og\/(home|about|find|c|b|q)(?:\/([\w-]{1,80}))?(?:\/([^/]{1,900}))?\.png$/.exec(path);
      if (og) {
        const card = await shelf.cardFor(og[1]!, og[2] ?? "", decodeURIComponent(og[3] ?? ""));
        return card ? picture(await shelf.draw(path, card, await visitor(req))) : picture(null);
      }
      const brand = /^\/c\/([\w-]{1,80})\/b\/([^/]{1,900})$/.exec(path);
      if (brand) {
        let ref = "";
        try {
          ref = decodeURIComponent(brand[2]!);
        } catch {
          return fail({ ok: false, why: "missing", retryAfter: 0 });
        }
        const got = await shelf.category(brand[1]!, await visitor(req));
        if (!got.ok) return fail(got);
        const m = got.data.bundle.matrix;
        if (!m.ok) return fail(m);
        const b = brandOf(m.data.brands, ref);
        if (!b) return fail({ ok: false, why: "missing", retryAfter: 0 });
        return show({
          title: `${brandTitle(b.name, got.data.item.name)} | 맞장구`,
          description: `${brandLine(b, m.data, got.data.item.name)} 출처: GenRank.com`,
          image: `/og/b/${brand[1]}/${encodeURIComponent(b.ref)}.png`,
          body: brandBody(got.data, m.data, b),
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
          image: `/og/c/${cat[1]}.png`,
          title: `${categoryTitle(got.data)} | 맞장구`,
          description: categoryLine(got.data, m.data),
          body: categoryBody(got.data, m.data, m.old, surfaceOf(m.data, ask.get("ai"))),
        });
      }
      const qa = /^\/c\/([\w-]{1,80})\/q\/([^/]{1,900})$/.exec(path);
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
          image: `/og/q/${qa[1]}/${encodeURIComponent(slug)}.png`,
          title: `${answers.question} | 맞장구`,
          description: answersLine(answers),
          body: answersBody(item, answers, old),
        });
      }
      if (path === "/about")
        return show({
          image: "/og/about.png",
          title: "어떻게 세나, 정말 맞나 | 맞장구",
          description:
            "꾸준히 나오는 이름과 오락가락하는 이름을 가르는 기준, 지난 기록으로 맞춰 본 결과, 자료 출처와 개인정보를 적었습니다.",
          body: aboutBody(...(await Promise.all([shelf.status(), shelf.tried()]).then(([x, t]) => [x, x.proof, t] as const))),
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
      if (path === "/sitemap.xml") {
        const { week, paths } = await shelf.pages();
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((x) => `<url><loc>${url.origin}${x}</loc>${week ? `<lastmod>${week}</lastmod>` : ""}</url>`).join("")}</urlset>`,
          { headers: { ...SAFE, "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } },
        );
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
