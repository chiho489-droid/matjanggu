/** Durable Object: 사서(Librarian)를 하나만 띄워 저장본과 호출 장부를 한곳에서 맡긴다. */
import { DurableObject } from "cloudflare:workers";
import { png } from "./card.ts";
import { LOOK, type Card } from "./views/card-svg.ts";
import { brandCard, categoryCard, homeCard, findCard, proofCard, questionCard } from "./views/cards.ts";
import { COLD_PER_HOUR, LOOKUP_PER_HOUR, WARM_WORDS } from "./config.ts";
import { buildIndex, type TopicIndex } from "./domain/detect.ts";
import { groupAnswers, groupFlow, groupHistory, groupMatrix, groupReplay, mend, type Find, type Grouped } from "./domain/group.ts";
import { norm } from "./domain/names.ts";
import { markOf, tallyOf, type Mark, type Tally } from "./domain/again.ts";
import { count, prove, type Proof } from "./domain/proof.ts";
import { since } from "./domain/since.ts";
import type { Tried } from "./views/pages.ts";
import { judgeOn, type JudgedBrand, type Surface } from "./domain/verdict.ts";
import {
  makeFetcher,
  OFFICIAL,
  SPEC,
  type Answers,
  type Catalog,
  type CatalogItem,
  type Lookup,
  type Matrix,
  type Questions,
  type Replay,
  type Topics,
} from "./genrank.ts";
import { Librarian, type CategoryBundle, type Doc, type Got, type Status, type Store } from "./librarian.ts";

export interface Env {
  SHELF: DurableObjectNamespace<Shelf>;
  ASSETS: Fetcher;
  GENRANK_API_KEY?: string;
  GENRANK_BASE_URL?: string;
  GENRANK_REPLAY?: string;
}

export interface Demo {
  key: string;
  slug: string;
  topic: string;
  ai: string;
  surface: number;
  asked: number[];
  question: string;
  /** 답 원문 */ text: string;
  rows: (JudgedBrand & { t: Tally | null; mark: Mark })[];
  from: string | null;
  to: string | null;
  surfaces: Surface[];
  replay: Replay | null;
}
export interface Front {
  demo: Demo | null;
  status: Status;
  shelf: { key: string; name: string }[];
  surfaces: Surface[];
  total: number;
  proof: Proof | null;
  news: News[];
}
/** 이번 주에 판정이 바뀐 이름 */
export interface News {
  key: string;
  topic: string;
  slug: string;
  ai: string;
  ref: string;
  name: string;
  was: Mark;
  is: Mark;
}
export interface CategoryView {
  item: CatalogItem;
  parent: CatalogItem | null;
  siblings: CatalogItem[];
  bundle: CategoryBundle;
  edition: string;
  proof: Proof | null;
}
export interface Sample {
  text: string;
  ai: string;
  question: string;
  week: string | null;
  key: string;
  topic: string;
}
export type Miss = { ok: false; why: "limit" | "key" | "missing" | "down" | "shape"; retryAfter: number };
export type Reply<T> = { ok: true; data: T } | Miss;

/** 검산하는 규칙을 고치면 올린다. */
const LOOK_AT_PROOF = 6;
/** 사고 고르는 분야. 인물, 회사 같은 분야는 검산과 사이트맵에 넣지 않는다. */
const buyable = (key: string): boolean => /^(?:products|services)\b/.test(key);
const no = (why: Miss["why"], retryAfter = 0): Miss => ({ ok: false, why, retryAfter });

export class Shelf extends DurableObject<Env> {
  private readonly lib: Librarian;
  private readonly kv: Pick<Store, "get" | "set">;
  private readonly visits = new Map<string, number[]>();
  private nudged = 0;
  /** 브랜드로 묶은 표. 저장본이 바뀔 때만 다시 묶는다. */
  private readonly groups = new Map<string, { at: number; matrix: Grouped; find: Find }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, edition TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, want TEXT NOT NULL, png BLOB NOT NULL, at INTEGER NOT NULL)");
    const store: Store = {
      doc: (id) => (sql.exec("SELECT id, edition, at, body FROM docs WHERE id = ?", id).toArray()[0] as Doc | undefined) ?? null,
      put: (d) => void sql.exec("INSERT OR REPLACE INTO docs (id, edition, at, body) VALUES (?, ?, ?, ?)", d.id, d.edition, d.at, d.body),
      ids: (p) =>
        sql
          .exec("SELECT id FROM docs WHERE id >= ? AND id < ? ORDER BY id", p, `${p}\uffff`)
          .toArray()
          .map((r) => String(r["id"])),
      prune: (t) => sql.exec("DELETE FROM docs WHERE at < ?", t).rowsWritten,
      get: (k) => {
        const r = sql.exec("SELECT value FROM kv WHERE key = ?", k).toArray()[0];
        return r ? JSON.parse(String(r["value"])) : null;
      },
      set: (k, v) => void sql.exec("INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)", k, JSON.stringify(v)),
    };
    this.kv = store;
    this.lib = new Librarian({
      store,
      fetcher: makeFetcher(env.GENRANK_BASE_URL || OFFICIAL, env.GENRANK_API_KEY ?? "", (m) => this.lib.meter(m)),
      later: (p) => ctx.waitUntil(p.catch(() => {})),
    });
  }

  /** 한 사람이 새 호출을 몰아 쓰지 못하게 한다. who는 주소를 그대로 담지 않은 지문이고 메모리에만 있다. */
  private allowed(who: string, kind: string, max: number): boolean {
    const t = Date.now(),
      id = `${kind}:${who}`;
    const recent = (this.visits.get(id) ?? []).filter((x) => t - x < 3_600_000);
    if (recent.length >= max) return false;
    recent.push(t);
    this.visits.set(id, recent);
    if (this.visits.size > 5000) this.visits.delete(this.visits.keys().next().value!);
    return true;
  }

  private async items(): Promise<Got<Catalog>> {
    return this.lib.catalog();
  }

  private group(item: { key: string; name: string }, m: Got<Matrix>): { matrix: Grouped; find: Find } | null {
    if (!m.ok) return null;
    const have = this.groups.get(item.key);
    if (have?.at === m.at) return have;
    const g = { at: m.at, ...groupMatrix(m.data, item.key, item.name) };
    this.groups.set(item.key, g);
    if (this.groups.size > 60) this.groups.delete(this.groups.keys().next().value!);
    return g;
  }
  private peekGroup(item: { key: string; name: string }): { matrix: Grouped; find: Find } | null {
    const m = this.lib.peek<Matrix>(SPEC.matrix(item.key));
    return m && this.group(item, m);
  }

  private warmKeys(items: CatalogItem[]): string[] {
    const keys = WARM_WORDS.flatMap((w) => {
      const want = norm(w);
      const hit = items
        .filter((c) => c.brands > 0 && norm(c.name).includes(want))
        .sort((a, b) => b.level - a.level || a.name.length - b.name.length)[0];
      return hit ? [hit.key] : [];
    });
    return [...new Set(keys)];
  }

  /** 예약 실행이 부른다. 할 일이 남으면 스스로 다시 깨어난다. */
  async tick(): Promise<Status> {
    const cat = await this.items();
    if (cat.ok) {
      const keys = this.warmKeys(cat.data.items);
      const more = await this.lib.warm(keys);
      await this.pickDemo(
        keys.flatMap((k) => cat.data.items.find((c) => c.key === k) ?? []),
        !more,
      );
      this.checkProof(cat.data.items);
      if (more) await this.ctx.storage.setAlarm(Date.now() + 45_000);
    }
    return this.lib.status();
  }
  override async alarm(): Promise<void> {
    await this.tick();
  }

  /**
   * 받아 둔 질문의 주별 기록으로 판정을 검산하고, 이번 주에 판정이 바뀐 이름을 모은다.
   * 물건과 서비스 분야만 쓴다. 받아 둔 질문이 늘었거나 새 주가 되었을 때만 다시 셈하고, 총계와 질문별 값을 함께 저장한다.
   */
  private checkProof(items: CatalogItem[]): void {
    const week = this.lib.status().edition;
    if (!week) return;
    // 방문자가 어느 분야를 열었는지에 따라 숫자가 움직이지 않게, 미리 받아 두는 분야와 질문만 쓴다.
    const all = this.warmKeys(items)
      .filter(buyable)
      .flatMap((key) => {
        const item = items.find((c) => c.key === key),
          qs = this.lib.peek<Questions>(SPEC.questions(key));
        return item && qs?.ok ? qs.data.list.slice(0, 8).map((q, i) => ({ item, slug: q.slug, text: q.text, lead: i === 0 })) : [];
      });
    const have = [...new Map(all.map((x) => [x.slug, x])).values()].filter((x) => {
      const r = this.lib.peek<Replay>(SPEC.replay(x.slug));
      return r?.ok && !r.old;
    });
    const mark = `${LOOK_AT_PROOF}:${week}:${have.length}`;
    if (this.kv.get<{ mark: string }>("proof")?.mark === mark) return;
    const raw = have.flatMap((x) => {
      const r = this.lib.peek<Replay>(SPEC.replay(x.slug)),
        g = this.peekGroup(x.item);
      return r?.ok && g ? [{ ...x, r: groupReplay(r.data, g.find) }] : [];
    });
    const proof = prove(
      raw.map((x) => x.r),
      week,
    );
    // 새 주의 기록이 모자라면 지난주에 한 검산을 그대로 둔다. 어느 주를 맞춰 봤는지는 화면에 함께 적는다.
    if (!proof) return;
    const tried: Tried[] = raw.flatMap((x) => {
      const got = count([x.r]);
      return got.questions ? [{ slug: x.slug, text: x.text, ...got.groups.steady }] : [];
    });
    const news: News[] = raw
      .filter((x) => x.lead)
      .flatMap((x) => {
        const r = this.again(x.slug, this.peekGroup(x.item)),
          m = this.peekGroup(x.item)?.matrix;
        return (m?.surfaces ?? [])
          .filter((y) => /gpt|gemini|claude/i.test(y.name))
          .flatMap((y) =>
            (since(r, y.id, r?.names ?? [], null)?.moved ?? [])
              .filter((z) => z.was === "steady" || z.is === "steady")
              .slice(0, 1)
              .map((z) => ({ key: x.item.key, topic: x.item.name, slug: x.slug, ai: y.name, ...z })),
          )
          .slice(0, 1);
      });
    // 꾸준해진 이름과 꾸준하지 않게 된 이름을 번갈아 싣는다.
    const up = news.filter((x) => x.is === "steady"),
      down = news.filter((x) => x.was === "steady"),
      both = up.flatMap((x, k) => (down[k] ? [x, down[k]] : [x])).concat(down.slice(up.length));
    this.kv.set("proof", { mark, proof, tried, news: both.slice(0, 6) });
  }
  private proved(): { proof: Proof; tried: Tried[]; news: News[] } | null {
    const have = this.kv.get<{ mark: string; proof: Proof; tried: Tried[]; news: News[] }>("proof");
    return have?.mark.startsWith(`${LOOK_AT_PROOF}:`) ? have : null;
  }
  private proof(): Proof | null {
    return this.proved()?.proof ?? null;
  }
  /** 검산에 쓴 질문들. 어느 자료로 셌는지 하나씩 되짚어 볼 수 있게 한다. */
  async tried(): Promise<Tried[]> {
    return this.proved()?.tried ?? [];
  }
  /** 받아 둔 주별 기록을 브랜드로 묶고, 같은 질문의 4주치 답으로 빠진 주를 채운 것 */
  private again(slug: string, g: { find: Find } | null): Replay | null {
    const r = this.lib.peek<Replay>(SPEC.replay(slug)),
      a = this.lib.peek<Answers>(SPEC.answers(slug));
    return r?.ok && g ? mend(groupReplay(r.data, g.find), a?.ok ? groupAnswers(a.data, g.find) : null) : null;
  }

  /**
   * 첫 화면에서 가려 보일 답 하나를 정한다. 받아 둔 분야를 모두 견주어 고르고, 다 받고 나면 판이 바뀔 때까지 같은 답을 쓴다.
   * 꾸준히 나오는 이름과 드나드는 이름이 함께 있는 답을 고른다. 거의 말하지 않는 이름이 든 답은 뒤로 미룬다.
   * 첫 화면에서 어느 회사를 깎아내리는 것처럼 보이지 않게 하려는 것이다.
   */
  private async pickDemo(items: CatalogItem[], done: boolean): Promise<void> {
    const edition = await this.lib.edition(),
      now = this.kv.get<{ edition: string; done?: boolean }>("demo");
    if (now?.edition === edition && now.done) return;
    let best: { score: number; key: string; slug: string; id: string } | null = null;
    for (const item of items) {
      const qs = this.lib.peek<Questions>(SPEC.questions(item.key)),
        g = this.peekGroup(item),
        first = qs?.ok ? qs.data.list[0] : undefined;
      const got = first && this.lib.peek<Answers>(SPEC.answers(first.slug));
      if (!g || !got?.ok) continue;
      const m = g.matrix,
        replay = this.again(got.data.slug, g);
      const asked = groupAnswers(got.data, g.find);
      for (const x of asked.answers) {
        // 되물을 수 있는 대화형 AI의 답만 쓴다.
        const mine = m.surfaces.findIndex((s) => s.id === x.id);
        if (mine < 0 || !/gpt|gemini|claude/i.test(x.ai)) continue;
        const vs = x.names.flatMap((n) => {
          const b = m.brands.find((y) => y.ref === n.ref);
          return b ? [markOf(tallyOf(b.ref, { surfaces: m.surfaces, mine, replay, answers: asked }))] : [];
        });
        if (vs.length < 4) continue;
        const agree = vs.filter((v) => v === "steady").length,
          few = vs.filter((v) => v !== "steady" && v !== "comes").length;
        const one = replay?.by[x.id],
          weeks = one ? one.asked.flatMap((y, i) => (y ? [i] : [])) : [],
          seen = one ? Object.values(one.order).filter((o) => o.some((v) => v !== null)) : [];
        const kept = seen.filter((o) => weeks.every((w) => o[w] !== null)).length,
          start = seen.filter((o) => weeks.length && o[weeks[0]!] !== null).length;
        const score =
          Math.min(agree, 5) * 2 -
          few * 5 +
          (agree && agree < vs.length ? 5 : 0) +
          (weeks.length >= 3 ? Math.min(seen.length, 8) + Math.min(start - kept, 3) * 2 + (kept ? 1 : 0) : 0);
        if (!best || score > best.score) best = { score, key: item.key, slug: got.data.slug, id: x.id };
      }
    }
    if (best) this.kv.set("demo", { edition, done, key: best.key, slug: best.slug, id: best.id });
  }

  private demo(
    items: CatalogItem[],
  ): { answers: Answers; answer: Answers["answers"][number]; matrix: Grouped; item: CatalogItem; replay: Replay | null } | null {
    const d = this.kv.get<{ key: string; slug: string; id: string }>("demo"),
      item = d && items.find((c) => c.key === d.key);
    const got = d && this.lib.peek<Answers>(SPEC.answers(d.slug)),
      g = item && this.peekGroup(item);
    if (!d || !item || !got?.ok || !g) return null;
    const answers = groupAnswers(got.data, g.find),
      answer = answers.answers.find((a) => a.id === d.id);
    return answer ? { answers, answer, matrix: g.matrix, item, replay: this.again(d.slug, g) } : null;
  }

  async status(): Promise<Status & { proof: Proof | null }> {
    return { ...this.lib.status(), proof: this.proof() };
  }

  async front(): Promise<Front> {
    const cat = await this.items();
    const names = new Map(cat.ok ? cat.data.items.map((c) => [c.key, c.name]) : []);
    const have = new Set(this.lib.shelf());
    const order = cat.ok ? [...this.warmKeys(cat.data.items), ...have] : [];
    const shelf = [...new Set(order)].flatMap((key) => (have.has(key) && names.has(key) ? [{ key, name: names.get(key)! }] : []));
    const first = shelf[0] ? this.lib.peek<Matrix>(SPEC.matrix(shelf[0].key)) : null;
    const d = cat.ok ? this.demo(cat.data.items) : null;
    // 배포 직후처럼 첫 화면이 비어 있으면 예약 실행을 기다리지 않는다. 1분에 한 번만.
    if (cat.ok && (!shelf.length || !d || !this.proof()) && Date.now() - this.nudged > 60_000) {
      this.nudged = Date.now();
      this.ctx.waitUntil(
        this.tick().then(
          () => {},
          () => {},
        ),
      );
    }
    let demo: Demo | null = null;
    if (d) {
      const at = d.matrix.surfaces.findIndex((s) => s.id === d.answer.id);
      const rows = d.answer.names
        .flatMap((n) => {
          const b = d.matrix.brands.find((x) => x.ref === n.ref);
          if (!b) return [];
          const mine = at < 0 ? null : at,
            t = tallyOf(b.ref, { surfaces: d.matrix.surfaces, mine, replay: d.replay, answers: d.answers });
          return [{ ...b, ...judgeOn(b, d.matrix.surfaces, d.matrix.asked, mine, d.answers), t, mark: markOf(t) }];
        })
        .slice(0, 6);
      demo = {
        key: d.item.key,
        slug: d.answers.slug,
        from: d.matrix.from,
        to: d.matrix.to,
        topic: d.item.name,
        ai: d.answer.ai,
        surface: at,
        asked: d.matrix.asked,
        question: d.answers.question,
        text: d.answer.text,
        rows,
        surfaces: d.matrix.surfaces,
        replay: d.replay,
      };
    }
    return {
      demo,
      status: this.lib.status(),
      shelf,
      surfaces: first?.ok ? first.data.surfaces : [],
      total: cat.ok ? cat.data.items.filter((c) => c.brands > 0).length : 0,
      proof: this.proof(),
      news: this.proved()?.news ?? [],
    };
  }

  async list(): Promise<Reply<CatalogItem[]>> {
    const cat = await this.items();
    return cat.ok ? { ok: true, data: cat.data.items } : cat;
  }

  async index(): Promise<Reply<TopicIndex>> {
    const cat = await this.items();
    if (!cat.ok) return cat;
    // 분야 목록에는 상위 세 이름만 있다. 이미 받아 둔 분야는 그 분야의 이름을 모두 지문에 넣어 더 잘 알아내게 한다.
    const items = cat.data.items
      .filter((c) => c.brands > 0)
      .map((c) => {
        const g = this.peekGroup(c);
        return g ? { ...c, leaders: [...new Set([...c.leaders, ...g.matrix.brands.flatMap((b) => b.names)])] } : c;
      });
    return { ok: true, data: buildIndex(cat.edition, items) };
  }

  async category(key: string, who: string, question: string | null = null): Promise<Reply<CategoryView>> {
    const cat = await this.items();
    if (!cat.ok) return cat;
    const item = cat.data.items.find((c) => c.key === key);
    if (!item) return no("missing");
    if (!this.lib.peek(SPEC.matrix(key)) && !this.allowed(who, "cold", COLD_PER_HOUR)) return no("limit", 600);
    let bundle = await this.lib.category(key);
    if (question && question !== bundle.replay?.slug && bundle.questions?.list.some((q) => q.slug === question)) {
      // 고른 질문이 있으면 그 질문의 주별 기록과 답 원문으로 바꾼다.
      const [replay, answers] = [await this.replay(question, who), await this.asked(question, who)];
      bundle = { ...bundle, replay, answers: answers ?? bundle.answers };
    }
    const g = this.group(item, bundle.matrix);
    const said = g && bundle.answers ? groupAnswers(bundle.answers, g.find) : bundle.answers;
    if (g && bundle.matrix.ok)
      bundle = {
        ...bundle,
        matrix: { ...bundle.matrix, data: g.matrix },
        history: bundle.history && groupHistory(bundle.history, g.matrix),
        flow: bundle.flow && groupFlow(bundle.flow, g.matrix),
        replay: bundle.replay && mend(groupReplay(bundle.replay, g.find), said),
        answers: said,
      };
    const find = (k: string | null) => cat.data.items.find((c) => c.key === k) ?? null;
    // 아래 분야가 있으면 그것을 모두, 없으면 같은 윗분야의 이웃을 보인다.
    const measured = cat.data.items.filter((c) => c.brands > 0 && c.key !== key),
      kids = measured.filter((c) => c.parent === key),
      siblings = kids.length ? kids.slice(0, 40) : measured.filter((c) => item.parent !== null && c.parent === item.parent).slice(0, 12);
    return {
      ok: true,
      data: {
        item,
        parent: find(item.parent),
        siblings,
        bundle,
        edition: bundle.matrix.ok ? bundle.matrix.edition : cat.edition,
        proof: this.proof(),
      },
    };
  }

  /** 붙여 넣은 글과 맞춰 볼 이름표. matrix 한 번만 부르고, 질문 목록은 받아 둔 것이 있거나 ask일 때만 붙인다. 차례에서 순위가 드러나지 않게 가나다순으로 주고, 같은 브랜드의 첫 이름이 화면에 쓰는 이름이다. */
  async names(
    key: string,
    who: string,
    ask = false,
  ): Promise<Reply<{ key: string; name: string; brands: [string, string][]; questions: { slug: string; text: string }[] }>> {
    const cat = await this.items();
    if (!cat.ok) return cat;
    const item = cat.data.items.find((c) => c.key === key);
    if (!item) return no("missing");
    if (!this.lib.peek(SPEC.matrix(key)) && !this.allowed(who, "cold", COLD_PER_HOUR)) return no("limit", 600);
    const m = await this.lib.read(SPEC.matrix(key));
    if (!m.ok) return m;
    const brands = [...this.group(item, m)!.matrix.brands].sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const qs = ask ? await this.lib.read(SPEC.questions(key)) : this.lib.peek<Questions>(SPEC.questions(key));
    return {
      ok: true,
      data: {
        key,
        name: item.name,
        questions: qs?.ok ? qs.data.list : [],
        brands: brands.flatMap((b) => b.names.map((n): [string, string] => [b.ref, n])),
      },
    };
  }

  private async asked(slug: string, who: string): Promise<Answers | null> {
    if (!this.lib.peek(SPEC.answers(slug)) && !this.allowed(who, "cold", COLD_PER_HOUR)) return null;
    const got = await this.lib.answers(slug);
    return got.ok ? got.data : null;
  }
  /** 고른 질문의 주별 기록. 분야 묶음에는 첫 질문 것만 들어 있다. */
  private async replay(slug: string, who: string): Promise<Replay | null> {
    if (!this.lib.peek(SPEC.replay(slug)) && !this.allowed(who, "cold", COLD_PER_HOUR)) return null;
    const got = await this.lib.read(SPEC.replay(slug));
    return got.ok ? got.data : null;
  }

  /** 그 분야의 질문 목록에 있는 질문만 연다. 아무 주소로나 호출 횟수를 쓰게 하지 않으려는 것이다. */
  async answers(
    key: string,
    slug: string,
    who: string,
  ): Promise<Reply<{ item: CatalogItem; answers: Answers; old: boolean; matrix: Matrix | null }>> {
    const view = await this.category(key, who);
    if (!view.ok) return view;
    if (!view.data.bundle.questions?.list.some((q) => q.slug === slug)) return no("missing");
    if (!this.lib.peek(SPEC.answers(slug)) && !this.allowed(who, "cold", COLD_PER_HOUR)) return no("limit", 600);
    const got = await this.lib.answers(slug);
    if (!got.ok) return got;
    const m = view.data.bundle.matrix,
      g = this.peekGroup(view.data.item);
    return {
      ok: true,
      data: { item: view.data.item, answers: g ? groupAnswers(got.data, g.find) : got.data, old: got.old, matrix: m.ok ? m.data : null },
    };
  }

  /** 붙여 넣을 답이 없는 사람을 위한 보기. GenRank가 실제로 받아 둔 AI 답 하나를 쓴다. */
  async sample(): Promise<Reply<Sample>> {
    const cat = await this.items(),
      d = cat.ok ? this.demo(cat.data.items) : null;
    if (!d) return no("missing");
    return {
      ok: true,
      data: {
        text: d.answer.text,
        ai: d.answer.ai,
        question: d.answers.question,
        week: d.answers.week,
        key: d.item.key,
        topic: d.item.name,
      },
    };
  }

  /** 공유 그림. 그리는 데 시간이 걸려 여기서 그리고, 같은 내용이면 저장해 둔 것을 준다. */
  async draw(id: string, card: Card, who: string): Promise<Uint8Array | null> {
    const sql = this.ctx.storage.sql,
      want = `${LOOK}${JSON.stringify(card)}`;
    const have = sql.exec("SELECT want, png FROM cards WHERE id = ?", id).toArray()[0];
    if (have?.["want"] === want) return new Uint8Array(have["png"] as ArrayBuffer);
    if (!this.allowed(who, "draw", 80)) return null;
    const out = await png(card, this.env.ASSETS);
    sql.exec("INSERT OR REPLACE INTO cards (id, want, png, at) VALUES (?, ?, ?, ?)", id, want, out, Date.now());
    sql.exec("DELETE FROM cards WHERE id NOT IN (SELECT id FROM cards ORDER BY at DESC LIMIT 1500)");
    return out;
  }

  /** 화면마다 그림에 적을 것. 받아 둔 자료가 없으면 이름만 적는다. */
  async cardFor(kind: string, key: string, ref: string): Promise<Card | null> {
    if (kind === "home") return homeCard(await this.front());
    if (kind === "about") return proofCard(this.proof());
    if (kind === "find") return findCard((await this.front()).shelf);
    const cat = await this.items(),
      item = cat.ok ? cat.data.items.find((c) => c.key === key) : undefined;
    if (!item) return null;
    const g = this.peekGroup(item);
    const first = this.lib.peek<Questions>(SPEC.questions(key)),
      lead = first?.ok ? first.data.list[0] : undefined;
    if (kind === "c")
      return g
        ? categoryCard(item.name, g.matrix, lead ? this.again(lead.slug, g) : null)
        : questionCard("AI들은 어떤 이름을 말하나", item.name, null);
    if (kind === "b") return g ? brandCard(item.name, g.matrix, ref) : null;
    const qs = this.lib.peek<Questions>(SPEC.questions(key)),
      q = qs?.ok ? qs.data.list.find((x) => x.slug === ref) : undefined,
      a = this.lib.peek<Answers>(SPEC.answers(ref));
    return q ? questionCard(item.name, q.text, a?.ok && g ? groupAnswers(a.data, g.find) : null) : null;
  }

  /** 검색 엔진에 알려 줄 주소: 받아 둔 분야와 그 질문, 브랜드. 로봇이 받지 않은 분야를 훑느라 호출 횟수를 다 쓰지 않게 한다. */
  async pages(): Promise<{ week: string | null; paths: string[] }> {
    const cat = await this.items(),
      paths = ["/", "/c", "/about"];
    if (cat.ok) {
      const have = new Set(this.lib.shelf());
      for (const c of cat.data.items.filter((x) => x.brands > 0)) {
        if (!have.has(c.key) || !buyable(c.key)) continue;
        paths.push(`/c/${c.key}`);
        const qs = this.lib.peek<Questions>(SPEC.questions(c.key)),
          g = this.peekGroup(c);
        // 답을 받아 둔 질문만 싣는다. 로봇이 와서 호출 한도에 걸린 화면을 보고 가지 않게 한다.
        if (qs?.ok)
          paths.push(
            ...qs.data.list.filter((q) => this.lib.peek(SPEC.answers(q.slug))).map((q) => `/c/${c.key}/q/${encodeURIComponent(q.slug)}`),
          );
        if (g) paths.push(...g.matrix.brands.slice(0, 20).map((b) => `/c/${c.key}/b/${encodeURIComponent(b.ref)}`));
      }
    }
    return { week: this.lib.status().edition, paths };
  }

  /** 분야 이름에 없는 말로 분야를 찾는다. 같은 말은 한 주에 한 번만 GenRank에 묻는다. */
  async topics(q: string, who: string): Promise<Reply<Topics>> {
    const word = q.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    if (word.length < 2 || word.length > 40) return no("missing");
    // 받아 둔 질문에 그 말이 있으면 부르지 않는다. 띄어쓰기가 달라도('무선이어폰') 찾는다.
    const cat = await this.items(),
      want = norm(word);
    const near = cat.ok
      ? this.lib
          .shelf()
          .flatMap((key) => {
            const item = cat.data.items.find((c) => c.key === key),
              qs = this.lib.peek<Questions>(SPEC.questions(key));
            const n = item && qs?.ok ? qs.data.list.filter((x) => norm(x.text).includes(want)).length : 0;
            return n ? [{ key, name: item!.name, n }] : [];
          })
          .sort((a, b) => b.n - a.n)
      : [];
    if (near.length) return { ok: true, data: { hits: near.slice(0, 8).map(({ key, name }) => ({ key, name })) } };
    const spec = SPEC.topics(word);
    if (!this.lib.peek(spec) && !this.allowed(who, "lookup", LOOKUP_PER_HOUR)) return no("limit", 600);
    const got = await this.lib.read(spec);
    return got.ok ? { ok: true, data: got.data } : got;
  }

  async lookup(q: string, who: string): Promise<Reply<Lookup>> {
    const word = q.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    if (word.length < 2 || word.length > 30) return no("missing");
    const spec = SPEC.lookup(word);
    if (!this.lib.peek(spec) && !this.allowed(who, "lookup", LOOKUP_PER_HOUR)) return no("limit", 600);
    const got = await this.lib.read(spec);
    return got.ok ? { ok: true, data: got.data } : got;
  }
}
