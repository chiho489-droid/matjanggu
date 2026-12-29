/**
 * 검산: 이 판정이 정말 다음 주를 말해 주나. 마지막 주의 답을 가려 두고 그 전까지의 기록으로 이름을 나눈 다음,
 * 가려 둔 답에 그 이름이 나왔는지 센다. GenRank가 잰 기록으로 맞장구가 셈한 것이고, 새 주가 나올 때마다 다시 셈한다.
 */
import type { Replay } from "../genrank.ts";
import { markOf, type Mark } from "./again.ts";

export type Group = Exclude<Mark, "none">;
export interface Proof {
  /** 가려 둔 주 */ week: string;
  /** 그 앞 주. 여기까지의 기록으로 나눴다. */ until: string;
  questions: number;
  groups: Record<Group, { again: number; all: number }>;
}
/** 나누기 전에 적어도 이만큼은 물어본 것만 쓴다. */
const BEFORE = 4;

export function prove(replays: readonly Replay[], week: string): Proof | null {
  const groups: Proof["groups"] = {
    steady: { again: 0, all: 0 },
    comes: { again: 0, all: 0 },
    once: { again: 0, all: 0 },
    first: { again: 0, all: 0 },
  };
  let questions = 0,
    until = "";
  for (const r of replays) {
    const last = r.weeks.indexOf(week);
    if (last < 1) continue;
    let used = false;
    for (const one of Object.values(r.by)) {
      if (!one.asked[last]) continue;
      const before = one.asked.flatMap((x, i) => (x && i < last ? [i] : []));
      if (before.length < BEFORE) continue;
      used = true;
      if (r.weeks[last - 1]! > until) until = r.weeks[last - 1]!;
      for (const n of r.names) {
        const said = (w: number): boolean => (one.order[n.ref]?.[w] ?? null) !== null;
        const g = groups[markOf({ by: "weeks", said: before.filter(said).length, of: before.length, hit: null }) as Group];
        g.all++;
        if (said(last)) g.again++;
      }
    }
    if (used) questions++;
  }
  return groups.steady.all >= 20 && groups.comes.all >= 20 ? { week, until, questions, groups } : null;
}

/** 열 번이면 몇 번인가 */
export const ofTen = (g: { again: number; all: number }): number => (g.all ? Math.round((g.again / g.all) * 10) : 0);
