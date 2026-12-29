/** 같은 질문을 매주 다시 물었을 때, 한 AI가 그 이름을 몇 주나 말했나. 이번에만 나온 이름인지 꾸준히 나오는 이름인지 가른다. */
import type { Replay } from "../genrank.ts";

export interface Weeks {
  /** 답을 받은 주마다, 그 이름이 나왔는지 */
  hit: boolean[];
  said: number;
  of: number;
  from: string;
  to: string;
}

export function weeksOf(r: Replay | null, ai: string | undefined, ref: string): Weeks | null {
  const one = r && ai ? r.by[ai] : undefined;
  // GenRank는 그 질문에 자주 나온 이름 열 개까지만 주별 기록을 준다. 거기 없는 이름은 0주가 아니라 모르는 것이다.
  if (!r || !one || !r.names.some((n) => n.ref === ref)) return null;
  const at = one.asked.flatMap((x, i) => (x ? [i] : []));
  if (at.length < 3) return null;
  const order = one.order[ref],
    hit = at.map((w) => order?.[w] !== null && order?.[w] !== undefined);
  return { hit, said: hit.filter(Boolean).length, of: at.length, from: r.weeks[at[0]!]!, to: r.weeks[at.at(-1)!]! };
}

/** 그 AI가 한 주도 빠짐없이 말한 이름과, 한 번이라도 말한 이름의 수 */
export function everyWeek(
  r: Replay | null,
  ai: string | undefined,
): { names: { ref: string; name: string }[]; seen: number; of: number; from: string; to: string } | null {
  if (!r || !ai) return null;
  const all = r.names.flatMap((n) => {
    const w = weeksOf(r, ai, n.ref);
    return w && w.said ? [{ n, w }] : [];
  });
  if (!all.length) return null;
  const { of, from, to } = all[0]!.w;
  return { names: all.filter((x) => x.w.said === of).map((x) => x.n), seen: all.length, of, from, to };
}
