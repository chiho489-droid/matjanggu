/**
 * 검산: 이 판정이 정말 다음 주를 말해 주나.
 * 쓰는 사람의 처지와 비슷하게 센다. 어느 주의 답을 '내가 받은 답'으로 보고, 거기 나온 이름을 그 앞 주까지의 기록으로 나눈 다음,
 * 그다음 주의 답에도 나왔는지 본다. 되는 주마다 해 보고 모두 합친다.
 * 사이에 빈 주가 있으면 '다음 주'가 아니므로 쓰지 않고, 빠진 주를 채운 기록이 아니라 GenRank가 준 그대로의 기록으로 센다.
 * GenRank가 잰 기록으로 맞장구가 셈한 것이고, 새 주가 나올 때마다 다시 셈한다.
 */
import type { Replay } from "../genrank.ts";
import { markOf, type Mark } from "./again.ts";

export type Group = Exclude<Mark, "none">;
export interface Proof {
  /** 맞춰 본 답의 첫 주와 마지막 주 */ from: string;
  to: string;
  questions: number;
  groups: Record<Group, { again: number; all: number }>;
  /** 꾸준하다고 본 이름의, 가장 새 주 성적만 따로 */ lately: { again: number; all: number };
}
/** 나누기 전에 적어도 이만큼은 물어본 것만 쓴다. */
const BEFORE = 4;

export function count(replays: readonly Replay[]): Proof {
  const groups: Proof["groups"] = {
    steady: { again: 0, all: 0 },
    comes: { again: 0, all: 0 },
    once: { again: 0, all: 0 },
    first: { again: 0, all: 0 },
  };
  const latest =
      replays
        .map((r) => r.weeks.at(-1) ?? "")
        .sort()
        .at(-1) ?? "",
    lately = { again: 0, all: 0 };
  let questions = 0,
    from = "9",
    to = "";
  for (const r of replays) {
    let used = false;
    for (const one of Object.values(r.by)) {
      const at = one.asked.flatMap((x, i) => (x ? [i] : []));
      // i: 내가 받은 답으로 보는 주, i + 1: 맞춰 볼 다음 주
      for (let i = BEFORE; i < at.length - 1; i++) {
        if (at[i + 1] !== at[i]! + 1) continue;
        const next = r.weeks[at[i + 1]!]!;
        for (const n of r.names) {
          const said = (k: number): boolean => (one.order[n.ref]?.[at[k]!] ?? null) !== null;
          if (!said(i)) continue;
          let before = 0;
          for (let k = 0; k < i; k++) if (said(k)) before++;
          const g = groups[markOf({ by: "weeks", said: before, of: i, hit: null }) as Group];
          g.all++;
          if (said(i + 1)) g.again++;
          if (g === groups.steady && next === latest) {
            lately.all++;
            if (said(i + 1)) lately.again++;
          }
          used = true;
          if (next < from) from = next;
          if (next > to) to = next;
        }
      }
    }
    if (used) questions++;
  }
  return { from, to, questions, groups, lately };
}

/** 새 주의 기록이 아직 모자라면 말하지 않는다. 몇 개 안 되는 것으로 비율을 말하지도 않는다. */
export function prove(replays: readonly Replay[], week: string): Proof | null {
  const p = count(replays);
  return p.to === week && p.groups.steady.all >= 20 && p.groups.comes.all >= 20 ? p : null;
}

/** 몇 퍼센트가 다시 나왔나 */
export const percent = (g: { again: number; all: number }): number => (g.all ? Math.round((g.again / g.all) * 100) : 0);
/** 열 개면 몇 개인가 */
export const ofTen = (g: { again: number; all: number }): number => (g.all ? Math.round((g.again / g.all) * 10) : 0);
