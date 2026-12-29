import { guessTopics, nameWords, type Guess, type TopicIndex } from "../src/domain/detect.ts";
import { norm, type Named } from "../src/domain/names.ts";
import { nearest, type Asked } from "../src/domain/question.ts";
import { readAnswer, type Read } from "../src/domain/read.ts";

export const $ = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;
let hush = 0;
export const say = (text: string): void => {
  const el = $("say");
  if (!el) return;
  el.textContent = text;
  // 결과 화면에서는 어디를 누르든 보이게 화면 아래에 띄우고, 읽을 만큼 두었다가 거둔다.
  clearTimeout(hush);
  if (text && el.classList.contains("toast")) hush = window.setTimeout(() => (el.textContent = ""), 9000);
};

export class Told extends Error {}
/** 짐작한 분야에서 아는 이름을 하나도 못 찾았다. 사용자가 고르게 한다. */
export class Pick extends Told {
  readonly guesses: Guess[];
  constructor(guesses: Guess[]) {
    super("이 글에서 아는 이름을 찾지 못했어요. 무엇에 대한 답인지 골라 주시거나 위 칸에 적어 주세요.");
    this.guesses = guesses;
  }
}
const WHY: Record<string, string> = {
  limit: "지금은 새 자료를 더 받을 수 없어요. 몇 분 뒤에 다시 해 주세요.",
  missing: "GenRank가 아직 재지 않은 분야예요. 다른 분야를 골라 주세요.",
};
export async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Told(
      navigator.onLine ? "자료를 받지 못했어요. 잠시 뒤 다시 해 주세요." : "인터넷에 연결돼 있지 않아요. 연결한 뒤 다시 해 주세요.",
    );
  }
  const body = (await res.json().catch(() => null)) as (T & { why?: string }) | null;
  if (!res.ok || !body) throw new Told(WHY[body?.why ?? ""] ?? "GenRank 자료를 지금 받을 수 없어요. 잠시 뒤 다시 해 주세요.");
  return body;
}

let index: Promise<TopicIndex> | undefined;
export const topics = (): Promise<TopicIndex> =>
  (index ??= getJson<TopicIndex>("/api/index.json").catch((e) => {
    index = undefined;
    throw e;
  }));
export async function fillTopics(): Promise<void> {
  const list = $("topics");
  if (!list || list.childElementCount) return;
  const idx = await topics();
  list.append(
    ...idx.c.map(([, name]) => {
      const o = document.createElement("option");
      o.value = name;
      return o;
    }),
  );
}

interface Names {
  key: string;
  name: string;
  brands: [string, string][];
  questions: Asked[];
}
export interface Job {
  text: string;
  ai: string;
  topic: string;
  key?: string;
  refs?: string;
  /** 글에 적힌 그대로의 이름. 결과에서 글에 표시할 때 쓴다. */
  labels?: [string, string][];
}
const KEEP = "matjanggu:last";
export const keepJob = (j: Job): void => {
  try {
    sessionStorage.setItem(KEEP, JSON.stringify(j));
  } catch {
    /* 저장 못 해도 대조는 된다 */
  }
};
export const lastJob = (): Job | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEEP) ?? "null") as Job | null;
  } catch {
    return null;
  }
};

/** 사용자가 적은 분야 이름을 목록에서 찾는다. 같은 이름, 그 말이 든 이름, "정수기 추천"처럼 분야 이름이 든 말의 차례로 */
/** 목록에 없는 말이면 GenRank가 묻는 질문에서 찾는다. 분야 이름 칸에 적은 말만 보내고, 붙여 넣은 글은 보내지 않는다. */
export async function topicOf(idx: TopicIndex, typed: string): Promise<string | null> {
  const want = typed.trim().replace(/\s*(?:추천|순위|비교)$/, "");
  return (
    byName(idx, typed) ??
    (want.length < 2
      ? null
      : ((await getJson<{ hits: { key: string }[] }>(`/api/topic.json?q=${encodeURIComponent(want.slice(0, 40))}`).catch(() => null))
          ?.hits[0]?.key ?? null))
  );
}
function byName(idx: TopicIndex, typed: string): string | null {
  const want = norm(typed);
  if (!want) return null;
  const all = idx.c.map(([key, name, level]) => ({ key, level, n: norm(name) }));
  const deep = (a: { level: number; n: string }, b: { level: number; n: string }) => b.level - a.level || a.n.length - b.n.length;
  return (
    (
      all.find((c) => c.n === want) ??
      all.filter((c) => c.n.includes(want)).sort(deep)[0] ??
      all.filter((c) => c.n.length > 1 && want.includes(c.n)).sort((a, b) => b.n.length - a.n.length || b.level - a.level)[0]
    )?.key ?? null
  );
}

const named = (n: Names): Named[] => n.brands.map(([ref, name]) => ({ ref, name }));
export interface Analysis {
  key: string;
  name: string;
  brands: Named[];
  tails: string[];
  reads: Read[];
  others: Guess[];
  questions: Asked[];
  /** 가장 가까워 보이는 질문. 모르면 null */ near: string | null;
}

/** 글을 읽어 분야와 이름을 알아낸다. 글은 이 기기 밖으로 나가지 않는다. */
export async function analyze(job: Job): Promise<Analysis> {
  const text = job.text.trim();
  if (text.length < 2) throw new Told("AI에게 받은 답을 먼저 붙여 넣어 주세요.");
  const idx = await topics();
  let keys: string[],
    guesses: Guess[] = [];
  if (job.key) keys = [job.key];
  else if (job.topic.trim()) {
    const key = await topicOf(idx, job.topic);
    if (!key) throw new Told(`‘${job.topic.trim()}’ 분야를 찾지 못했어요. 더 짧은 말로 적어 보세요.`);
    keys = [key];
  } else {
    guesses = guessTopics(text, idx, 4);
    keys = guesses.slice(0, 3).map((g) => g.key);
    if (!keys.length) throw new Told("무엇에 대한 답인지 알아내지 못했어요. ‘무엇에 대한 답인가요?’ 칸에 정수기처럼 적어 주세요.");
  }
  // 짐작한 분야를 모두 대조해 이름이 가장 많이 맞는 것을 고른다. 글에 '정수기'라고 적혀 있으면 비데보다 정수기를 먼저 믿는다. 도중에 한도에 걸리면 받은 것까지로 정한다.
  let best: Analysis | null = null,
    most = -1;
  for (const key of keys) {
    let n: Names;
    try {
      n = await getJson<Names>(`/api/c/${key}.json`);
    } catch (e) {
      if (best) break;
      throw e;
    }
    const brands = named(n),
      tails = nameWords(n.name),
      reads = readAnswer(text, brands, tails).map((r) => ({ ...r, name: (r.ref && brands.find((b) => b.ref === r.ref)?.name) || r.name }));
    const said = tails.some((t) => !["브랜드", "제품", "용품", "서비스", "업체", "가전", "기타"].includes(t) && norm(text).includes(t));
    const hits = reads.filter((r) => r.ref && r.on).length + (said ? 1.5 : 0);
    if (hits > most) {
      most = hits;
      best = {
        key: n.key,
        name: n.name,
        brands,
        tails,
        reads,
        others: [],
        questions: n.questions,
        near: nearest(text, n.questions, tails),
      };
    }
  }
  const got = best!;
  // 무엇을 물은 답인지 고르게 할 질문들. 분야가 정해진 뒤에 그 분야 것만 받는다.
  if (!got.questions.length) {
    got.questions = (await getJson<Names>(`/api/c/${got.key}.json?ask=1`).catch(() => null))?.questions ?? [];
    got.near = nearest(text, got.questions, got.tails);
  }
  got.others = guesses.filter((g) => g.key !== got.key).slice(0, 3);
  if (!got.reads.some((r) => r.ref) && guesses.length) throw new Pick(guesses);
  if (!got.reads.length) throw new Told(`이 글에서 ‘${got.name}’ 이름을 찾지 못했어요. 답 전체를 붙여 넣었는지 봐 주세요.`);
  return got;
}

/** # 뒤에만 두는 이름들. x: 이 답의 상위 이름에 없는 이름, y: 되묻기 전 답의 그런 이름 */
export const hashOf = (odd: string[], before: string[] = []): string => {
  const p = [
    odd.length ? `x=${odd.map(encodeURIComponent).join(",")}` : "",
    before.length ? `y=${before.map(encodeURIComponent).join(",")}` : "",
  ]
    .filter(Boolean)
    .join("&");
  return p ? `#${p}` : "";
};
export const fromHash = (k: "x" | "y"): string[] => {
  const m = new RegExp(`[#&]${k}=([^&]+)`).exec(location.hash);
  return m
    ? m[1]!
        .split(",")
        .flatMap((s) => {
          try {
            const t = decodeURIComponent(s).trim();
            return t ? [t.slice(0, 30)] : [];
          } catch {
            return [];
          }
        })
        .slice(0, 10)
    : [];
};

/** 결과 주소. 글 자체는 주소에도 요청에도 넣지 않는다. 상위 이름에 없는 이름은 수만 서버가 보는 자리에 둔다. */
export function resultUrl(o: {
  key: string;
  ai: string;
  refs: string[];
  odd: string[];
  before?: string[];
  beforeOdd?: string[];
  told?: boolean;
  q?: string;
}): string {
  const list = (xs: string[]) => xs.slice(0, 20).map(encodeURIComponent).join(",");
  return `/r?c=${encodeURIComponent(o.key)}${o.ai ? `&ai=${encodeURIComponent(o.ai)}` : ""}&b=${list(o.refs)}${o.odd.length ? `&u=${o.odd.length}` : ""}${o.before?.length ? `&p=${list(o.before)}${o.told ? "&t=1" : ""}` : ""}${o.q ? `&q=${encodeURIComponent(o.q)}` : ""}${hashOf(o.odd, o.beforeOdd)}`;
}

export interface Past {
  url: string;
  title: string;
  at: number;
  /** 그때 본 기록의 주와, 이름마다의 판정. 새 기록이 나오면 달라진 이름을 알려 준다. */
  week?: string;
  v?: Record<string, string>;
}
const PAST = "matjanggu:past";
export const past = (): Past[] => {
  try {
    const v = JSON.parse(localStorage.getItem(PAST) ?? "[]") as unknown;
    return Array.isArray(v)
      ? (v as Past[]).filter((p) => typeof p?.url === "string" && p.url.startsWith("/r?") && typeof p.title === "string")
      : [];
  } catch {
    return [];
  }
};
export const savePast = (list: Past[]): void => {
  try {
    localStorage.setItem(PAST, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* 비공개 창 */
  }
};

/** 처음 여는 분야는 GenRank에서 받아 오느라 몇 초 걸린다. 누른 뒤 0.6초가 지나도 안 열리면 기다리라고 알린다. */
export function patience(): void {
  let timer = 0;
  const wait = (): void => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const p = document.createElement("p");
      p.className = "waiting";
      p.setAttribute("role", "status");
      p.textContent = "GenRank에서 기록을 받고 있어요. 처음 여는 분야는 몇 초 걸려요.";
      document.body.append(p);
    }, 600);
  };
  document.addEventListener("click", (ev) => {
    const a = (ev.target as Element).closest?.<HTMLAnchorElement>('a[href^="/c/"], a[href^="/r?"]');
    if (a && !a.target && !ev.defaultPrevented && !(ev as MouseEvent).ctrlKey && !(ev as MouseEvent).metaKey) wait();
  });
  for (const f of document.querySelectorAll('form[action="/c"]')) f.addEventListener("submit", wait);
  addEventListener("pageshow", () => {
    clearTimeout(timer);
    document.querySelector(".waiting")?.remove();
  });
}

export function serviceWorker(): void {
  if ("serviceWorker" in navigator) addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
