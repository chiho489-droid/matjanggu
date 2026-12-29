/** 지난번에 본 뒤로 무엇이 달라졌나. 그때까지의 기록만으로 한 판정과 지금의 판정을 견주고, 그때 남겨 둔 이름이 또 나왔는지 센다. */
import type { Replay } from "../genrank.ts";
import { markOf, type Mark } from "./again.ts";

export interface Since {
  /** 견준 주와 지금의 주 */ then: string;
  now: string;
  /** 지난번에 본 기록이 아직 가장 새것이면 true */ early: boolean;
  /** 그때 꾸준히 나오던 이름 가운데, 지금 주의 답에도 나온 것. 여러 AI를 합쳐 볼 때는 세지 않는다(all이 0). */
  kept: { again: number; all: number };
  moved: { ref: string; name: string; was: Mark; is: Mark }[];
}

/** ai: 내 AI. 모르면 undefined이고 여러 AI의 답을 합쳐 본다. week: 지난번에 본 기록의 주. 없으면 바로 앞 주와 견준다. */
export function since(
  r: Replay | null,
  ai: string | undefined,
  names: readonly { ref: string; name: string }[],
  week: string | null,
): Since | null {
  const all = r ? (ai === undefined ? Object.values(r.by) : r.by[ai] ? [r.by[ai]] : []) : [];
  const at = r ? r.weeks.flatMap((_, w) => (all.some((x) => x.asked[w]) ? [w] : [])) : [];
  if (!r || at.length < 4) return null;
  const last = at.at(-1)!,
    seen = week ? at.filter((w) => r.weeks[w]! <= week).at(-1) : undefined,
    early = seen === last,
    then = seen !== undefined && !early && at.indexOf(seen) >= 2 ? seen : at.at(-2)!;
  const said = (x: Replay["by"][string], ref: string, w: number): boolean => (x.order[ref]?.[w] ?? null) !== null;
  const mark = (ref: string, upto: number): Mark => {
    let n = 0,
      of = 0;
    for (const x of all)
      for (const w of at)
        if (w <= upto && x.asked[w]) {
          of++;
          if (said(x, ref, w)) n++;
        }
    return markOf({ by: "weeks", said: n, of, hit: null });
  };
  const mine = names
    .filter((n) => r.names.some((x) => x.ref === n.ref))
    .map((n) => ({ ...n, was: mark(n.ref, then), is: mark(n.ref, last) }));
  if (!mine.length) return null;
  const kept = ai === undefined ? [] : mine.filter((n) => n.was === "steady");
  return {
    then: r.weeks[then]!,
    now: r.weeks[last]!,
    early,
    kept: { all: kept.length, again: kept.filter((n) => said(all[0]!, n.ref, last)).length },
    moved: mine.filter((n) => n.was !== n.is).map(({ ref, name, was, is }) => ({ ref, name, was, is })),
  };
}
