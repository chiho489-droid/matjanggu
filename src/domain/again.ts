/**
 * 판정 규칙: 같은 질문을 매주 다시 물었을 때, 내 AI가 그 이름을 몇 주나 거듭 말했나.
 * 화면의 '어떻게 세나'에 적힌 말과 이 파일이 같아야 한다.
 */
import type { Answers, History, Replay } from "../genrank.ts";
import { weeksOf, type Weeks } from "./repeat.ts";
import type { Surface } from "./verdict.ts";

export type Mark = "steady" | "comes" | "once" | "first" | "none";
/** 이만큼 이상에 나왔으면 늘 나오는 이름 */
export const STEADY = 3 / 4;
/** 이만큼 이하에만 나왔으면 어쩌다 나온 이름 */
export const SELDOM = 1 / 4;

export const MARK: Record<Mark, { word: string; means: string }> = {
  steady: { word: "늘 나와요", means: "네 번 물으면 세 번 이상 나온 이름" },
  comes: { word: "드나들어요", means: "나온 주도 있고 빠진 주도 있는 이름" },
  once: { word: "어쩌다 나와요", means: "네 번에 한 번 이하로 나온 이름" },
  first: { word: "처음 나왔어요", means: "지난 기록에는 한 번도 없던 이름" },
  none: { word: "기록 없음", means: "견줄 기록이 없는 이름" },
};

/**
 * 무엇을 셌나.
 * weeks: 내 AI에 이 질문을 매주 물은 기록(8주까지). month: 그 질문에 자주 나온 이름 열 개에 들지 않아 최근 4주의 답만 센 것.
 * pool: 내 AI를 몰라 여러 AI의 답을 모두 합친 것. rank: 고른 질문이 없어 분야 순위 10위 안에 든 주를 센 것.
 */
export interface Tally {
  by: "weeks" | "month" | "pool" | "rank";
  said: number;
  of: number;
  hit: boolean[] | null;
}

export function markOf(t: Tally | null): Mark {
  if (!t || t.of < 3) return "none";
  if (t.said <= 0) return "first";
  const r = t.said / t.of;
  return r >= STEADY ? "steady" : r <= SELDOM ? "once" : "comes";
}

const plain = (w: Weeks): Tally => ({ by: "weeks", said: w.said, of: w.of, hit: w.hit });

/** 여러 AI의 답을 모두 합쳐, 받은 답 가운데 몇 개에 나왔나 */
export function poolOf(r: Replay | null, surfaces: readonly Surface[], ref: string): Tally | null {
  const all = surfaces.flatMap((s) => weeksOf(r, s.id, ref) ?? []);
  if (!all.length) return null;
  return { by: "pool", said: all.reduce((n, w) => n + w.said, 0), of: all.reduce((n, w) => n + w.of, 0), hit: null };
}

export function tallyOf(
  ref: string,
  o: {
    surfaces: readonly Surface[];
    mine: number | null;
    /** 고른 질문의 주별 기록과 4주치 답. 고르지 않았으면 null */ replay: Replay | null;
    answers: Answers | null;
    history: History | null;
  },
): Tally | null {
  const { surfaces, mine, replay, answers: a, history } = o;
  if (a || replay) {
    const id = mine === null ? undefined : surfaces[mine]?.id,
      w = weeksOf(replay, id, ref);
    if (w) return plain(w);
    const asked = id === undefined ? 0 : (a?.asks[id] ?? 0);
    if (a && id !== undefined && asked >= 3) return { by: "month", said: a.said[ref]?.[id] ?? 0, of: asked, hit: null };
    const pool = poolOf(replay, surfaces, ref);
    if (pool) return pool;
    const of = surfaces.reduce((n, s) => n + (a?.asks[s.id] ?? 0), 0);
    return a && of ? { by: "pool", said: surfaces.reduce((n, s) => n + (a.said[ref]?.[s.id] ?? 0), 0), of, hit: null } : null;
  }
  const ranks = history?.ranks[ref];
  if (!ranks?.length) return null;
  const hit = ranks.map((r) => r !== null && r <= 10);
  return { by: "rank", said: hit.filter(Boolean).length, of: hit.length, hit };
}

/** "Gemini 7주 중 5주" */
export function tallyText(t: Tally | null, my: string | null): string {
  if (!t) return "";
  if (t.by === "pool") return `AI들의 답 ${t.of}개 중 ${t.said}개`;
  if (t.by === "rank") return `분야 10위 안 ${t.of}주 중 ${t.said}주`;
  return `${my ? `${my} ` : ""}${t.by === "month" ? "최근 " : ""}${t.of}주 중 ${t.said}주`;
}

/** 어느 AI인지 정하지 않았을 때: 질문 하나에 여러 AI가 여러 주에 걸쳐 한 답을 모두 합쳐, 자주 나온 차례로 */
export function poolRows(r: Replay | null, m: { surfaces: readonly Surface[] }): { ref: string; name: string; t: Tally; mark: Mark }[] {
  return (r?.names ?? [])
    .flatMap((n) => {
      const t = poolOf(r, m.surfaces, n.ref);
      return t && t.said ? [{ ref: n.ref, name: n.name, t, mark: markOf(t) }] : [];
    })
    .sort((a, b) => b.t.said / b.t.of - a.t.said / a.t.of);
}
