/**
 * 사서: GenRank 호출은 모두 여기 한 곳을 지난다.
 *  - 한 번 받은 자료는 다음 판이 나올 때까지 저장본으로 답한다.
 *  - 같은 것을 동시에 찾으면 한 번만 받는다.
 *  - 한도가 얼마 안 남으면 미리 받기를 먼저 멈춰 방문자 몫을 남긴다.
 *  - 새 자료를 못 받으면 지난 자료를 주고, 지난 것이라고 알린다.
 * 저장소와 시계를 밖에서 받으므로 Workers 없이도 시험할 수 있다.
 */
import {
  UpstreamError,
  SPEC,
  type Catalog,
  type Fail,
  type Fetcher,
  type Flow,
  type History,
  type Matrix,
  type Meter,
  type Questions,
  type Replay,
  type Runs,
  type Sources,
  type Spec,
  type Answers,
} from "./genrank.ts";

export interface Doc {
  id: string;
  edition: string;
  at: number;
  body: string;
}
export interface Store {
  doc(id: string): Doc | null;
  put(doc: Doc): void;
  ids(prefix: string): string[];
  prune(before: number): number;
  get<T>(key: string): T | null;
  set(key: string, value: unknown): void;
}

export type Got<T> = { ok: true; data: T; edition: string; at: number; old: boolean } | { ok: false; why: Fail; retryAfter: number };

interface Ledger {
  day: string;
  month: string;
  dayLimit: number;
  dayLeft: number;
  monthLimit: number;
  monthLeft: number;
  perMinute: number;
}
interface Edition {
  week: string;
  checkedAt: number;
}

const HOUR = 3_600_000,
  DAY = 24 * HOUR;
/** 발급 직후 키의 한도. 첫 응답 머리글을 받으면 그 값으로 바뀐다. */
const START = { dayLimit: 100, monthLimit: 1000, perMinute: 10 };
/** 미리 받기는 하루치의 이만큼, 한 달치의 이만큼을 방문자 몫으로 남긴다. */
const KEEP_DAY = 0.4,
  KEEP_MONTH = 0.25,
  KEEP_MINUTE = 0.4;

/** 옛 답을 받은 자료의 판 앞에 붙이는 표시 */
const LATE = "~";

const kst = (t: number): string => new Date(t + 9 * HOUR).toISOString().slice(0, 10);

export class Librarian {
  private readonly store: Store;
  private readonly fetcher: Fetcher;
  private readonly now: () => number;
  private readonly later: (p: Promise<unknown>) => void;
  private readonly flying = new Map<string, Promise<Got<unknown>>>();
  private sent: number[] = [];
  private blockedUntil = 0;
  private blockedWhy: Fail = "down";
  /** 저장본을 요청마다 다시 풀지 않는다. */
  private readonly parsed = new Map<string, { at: number; data: unknown }>();

  constructor(o: { store: Store; fetcher: Fetcher; now?: () => number; later?: (p: Promise<unknown>) => void }) {
    this.store = o.store;
    this.fetcher = o.fetcher;
    this.now = o.now ?? Date.now;
    this.later = o.later ?? ((p) => void p.catch(() => {}));
  }

  /* ----- 한도 ----- */

  private ledger(): Ledger {
    const today = kst(this.now()),
      month = today.slice(0, 7);
    const l = this.store.get<Ledger>("ledger") ?? { day: today, month, ...START, dayLeft: START.dayLimit, monthLeft: START.monthLimit };
    if (l.day !== today) {
      l.day = today;
      l.dayLeft = l.dayLimit;
    }
    if (l.month !== month) {
      l.month = month;
      l.monthLeft = l.monthLimit;
    }
    return l;
  }

  /** 응답 머리글로 장부를 맞춘다. 먼저 떠난 요청의 응답이 늦게 오면 남은 횟수가 커 보이므로 작은 쪽을 쓴다. */
  meter(m: Meter): void {
    const l = this.ledger();
    if (m.minute) l.perMinute = m.minute.limit;
    if (m.day) {
      l.dayLeft = m.day.limit === l.dayLimit ? Math.min(l.dayLeft, m.day.left) : m.day.left;
      l.dayLimit = m.day.limit;
    }
    if (m.month) {
      l.monthLeft = m.month.limit === l.monthLimit ? Math.min(l.monthLeft, m.month.left) : m.month.left;
      l.monthLimit = m.month.limit;
    }
    this.store.set("ledger", l);
  }

  private room(warm: boolean): Fail | null {
    const t = this.now();
    if (t < this.blockedUntil) return this.blockedWhy;
    this.sent = this.sent.filter((x) => t - x < 60_000);
    const l = this.ledger();
    const minute = l.perMinute - this.sent.length;
    if (warm) {
      if (l.dayLeft <= l.dayLimit * KEEP_DAY || l.monthLeft <= l.monthLimit * KEEP_MONTH || minute <= l.perMinute * KEEP_MINUTE)
        return "limit";
    } else if (l.dayLeft <= 0 || l.monthLeft <= 0 || minute <= 0) return "limit";
    return null;
  }

  private spend(): void {
    const l = this.ledger();
    l.dayLeft--;
    l.monthLeft--;
    this.store.set("ledger", l);
    this.sent.push(this.now());
  }

  private waitSeconds(): number {
    const t = this.now();
    if (t < this.blockedUntil) return Math.ceil((this.blockedUntil - t) / 1000);
    const l = this.ledger();
    if (l.dayLeft <= 0) return Math.ceil((DAY - ((t + 9 * HOUR) % DAY)) / 1000);
    return this.sent.length ? Math.max(1, Math.ceil((60_000 - (t - this.sent[0]!)) / 1000)) : 60;
  }

  /* ----- 읽기 ----- */

  private pull<T>(spec: Spec<T>, edition: string, warm: boolean): Promise<Got<T>> {
    const flying = this.flying.get(spec.id);
    if (flying) return flying as Promise<Got<T>>;
    const full = this.room(warm);
    if (full) return Promise.resolve({ ok: false, why: full, retryAfter: this.waitSeconds() });
    this.spend();
    const p = (async (): Promise<Got<T>> => {
      try {
        const { json, stale } = await this.fetcher(spec.path);
        const data = spec.reduce(json);
        const at = this.now();
        // 대신 보낸 옛 답은 새 판으로 치지 않는다. 반 시간 뒤부터 다시 받아 본다.
        this.store.put({ id: spec.id, edition: stale ? LATE + edition : edition, at, body: JSON.stringify(data) });
        return { ok: true, data, edition, at, old: false };
      } catch (e) {
        const err = e instanceof UpstreamError ? e : new UpstreamError("down", String(e), 30);
        // 없는 자료나 형식 오류는 그 요청만의 문제다. 나머지는 잠시 모두 멈춘다.
        if (err.why !== "missing" && err.why !== "shape") {
          this.blockedUntil = this.now() + Math.max(5, err.retryAfter) * 1000;
          this.blockedWhy = err.why;
        }
        return { ok: false, why: err.why, retryAfter: err.retryAfter };
      } finally {
        this.flying.delete(spec.id);
      }
    })();
    this.flying.set(spec.id, p);
    return p;
  }

  peek<T>(spec: Spec<T>): Got<T> | null {
    const doc = this.store.doc(spec.id);
    if (!doc) return null;
    const edition = this.store.get<Edition>("edition")?.week ?? "";
    let p = this.parsed.get(spec.id);
    if (p?.at !== doc.at) {
      p = { at: doc.at, data: JSON.parse(doc.body) };
      this.parsed.set(spec.id, p);
      if (this.parsed.size > 120) this.parsed.delete(this.parsed.keys().next().value!);
    }
    return { ok: true, data: p.data as T, edition: doc.edition, at: doc.at, old: doc.edition !== edition };
  }

  async read<T>(spec: Spec<T>, warm = false): Promise<Got<T>> {
    const edition = await this.edition();
    const have = this.peek(spec);
    if (have?.ok && (!have.old || (have.edition === LATE + edition && this.now() - have.at < HOUR / 2))) return have;
    const pulled = this.pull(spec, edition, warm);
    if (!have) return pulled;
    if (warm) {
      const got = await pulled;
      return got.ok ? got : have;
    }
    this.later(pulled);
    return have;
  }

  /**
   * 지금 판. 판은 일요일에 시작하는 주마다 하나이고, 끝난 판은 바뀌지 않는다.
   * 그래서 다음 판이 나올 수 있는 날부터만, 세 시간에 한 번 묻는다.
   */
  async edition(): Promise<string> {
    const e = this.store.get<Edition>("edition");
    const t = this.now();
    if (e) {
      const nextStarts = Date.parse(`${e.week}T00:00:00+09:00`) + 7 * DAY;
      if (t < nextStarts || t - e.checkedAt < 3 * HOUR) return e.week;
      this.later(this.checkEdition());
      return e.week;
    }
    await this.checkEdition();
    return this.store.get<Edition>("edition")?.week ?? "";
  }

  async checkEdition(): Promise<boolean> {
    const before = this.store.get<Edition>("edition");
    const got = await this.pull<Runs>(SPEC.runs(), "", false);
    if (!got.ok) {
      if (before) this.store.set("edition", { ...before, checkedAt: this.now() });
      return false;
    }
    if (!got.data.week) return false;
    this.store.set("edition", { week: got.data.week, checkedAt: this.now() });
    return got.data.week !== before?.week;
  }

  /* ----- 화면에 쓰는 묶음 ----- */

  catalog(): Promise<Got<Catalog>> {
    return this.read(SPEC.catalog());
  }

  async category(key: string, warm = false): Promise<CategoryBundle> {
    const matrix = await this.read<Matrix>(SPEC.matrix(key), warm);
    if (!matrix.ok) return { matrix, history: null, sources: null, flow: null, questions: null, replay: null, answers: null };
    /** 접혀 있는 자료는 받아 둔 것이 있으면 쓰고, 없으면 방문자를 기다리게 하지 않고 뒤에서 받는다. */
    const spare = async <T>(spec: Spec<T>): Promise<T | null> => {
      if (!warm && !this.peek(spec)) {
        this.later(this.read(spec, true));
        return null;
      }
      const got = await this.read(spec, warm);
      return got.ok ? got.data : null;
    };
    const val = <T>(g: Got<T>): T | null => (g.ok ? g.data : null);
    const questions = val(await this.read<Questions>(SPEC.questions(key), warm));
    const first = questions?.list[0]?.slug;
    const [replay, answers] = first
      ? await Promise.all([this.read<Replay>(SPEC.replay(first), warm), this.read<Answers>(SPEC.answers(first), warm)])
      : [null, null];
    const [history, sources, flow] = await Promise.all([
      spare<History>(SPEC.history(key)),
      spare<Sources>(SPEC.sources(key)),
      spare<Flow>(SPEC.flow(key)),
    ]);
    return { matrix, questions, replay: replay && val(replay), answers: answers && val(answers), history, sources, flow };
  }

  answers(slug: string): Promise<Got<Answers>> {
    return this.read(SPEC.answers(slug));
  }

  /** 받아 둔 분야들의 키 */
  shelf(): string[] {
    return this.store.ids("matrix:").map((id) => id.slice("matrix:".length));
  }

  /** 미리 받기 한 걸음. 더 할 일이 있으면 true */
  async warm(keys: readonly string[]): Promise<boolean> {
    const edition = await this.edition();
    if (!edition) return false;
    /** 받았거나 받을 수 없는 것이면 true, 한도 때문에 멈춰야 하면 false */
    const take = async (spec: Spec<unknown>): Promise<boolean> => {
      const have = this.peek(spec);
      if ((have?.ok && (!have.old || have.edition === LATE + edition)) || this.store.get<string>(`skip:${spec.id}`) === edition)
        return true;
      const got = await this.pull(spec, edition, true);
      if (got.ok) return true;
      if (got.why !== "missing" && got.why !== "shape") return false;
      this.store.set(`skip:${spec.id}`, edition);
      return true;
    };
    for (const key of keys) {
      for (const spec of [SPEC.matrix(key), SPEC.questions(key), SPEC.history(key), SPEC.sources(key), SPEC.flow(key)] as Spec<unknown>[])
        if (!(await take(spec))) return true;
      const q = this.peek(SPEC.questions(key));
      const first = q?.ok ? q.data.list[0]?.slug : undefined;
      if (first) for (const spec of [SPEC.replay(first), SPEC.answers(first)] as Spec<unknown>[]) if (!(await take(spec))) return true;
    }
    // 첫 질문을 모두 받은 뒤에 나머지 질문도 받는다. 질문 화면이 바로 열리고, 검산에 쓰는 기록이 늘어난다.
    for (const key of keys) {
      const q = this.peek(SPEC.questions(key));
      for (const { slug } of q?.ok ? q.data.list.slice(1, 8) : [])
        for (const spec of [SPEC.replay(slug), SPEC.answers(slug)] as Spec<unknown>[]) if (!(await take(spec))) return true;
    }
    this.store.prune(this.now() - 35 * DAY);
    return false;
  }

  status(): Status {
    const l = this.ledger();
    return {
      edition: this.store.get<Edition>("edition")?.week ?? null,
      categories: this.store.ids("matrix:").length,
      dayLeft: l.dayLeft,
      dayLimit: l.dayLimit,
      monthLeft: l.monthLeft,
      monthLimit: l.monthLimit,
      paused: this.now() < this.blockedUntil ? this.blockedWhy : null,
    };
  }
}

export interface CategoryBundle {
  matrix: Got<Matrix>;
  history: History | null;
  sources: Sources | null;
  flow: Flow | null;
  questions: Questions | null;
  replay: Replay | null;
  /** 첫 질문에 AI들이 한 답 원문 */ answers: Answers | null;
}
export interface Status {
  edition: string | null;
  categories: number;
  dayLeft: number;
  dayLimit: number;
  monthLeft: number;
  monthLimit: number;
  paused: Fail | null;
}
