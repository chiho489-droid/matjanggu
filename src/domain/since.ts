/** 지난번에 본 뒤로 무엇이 달라졌나. 그때까지의 기록만으로 한 판정과 지금의 판정을 견주고, 그때 남겨 둔 이름이 또 나왔는지 센다. */
import type { Replay } from "../genrank.ts";
import { markOf, type Mark } from "./again.ts";

export interface Since {
  /** 견준 주와 지금의 주 */ then: string;
  now: string;
  /** 그때 늘 나오던 이름 가운데, 지금 주의 답에도 나온 것 */
  kept: { again: number; all: number };
  moved: { name: string; was: Mark; is: Mark }[];
}

/** week: 지난번에 본 기록의 주. 없거나 기록에 없으면 바로 앞 주와 견준다. */
export function since(
  r: Replay | null,
  ai: string | undefined,
  names: readonly { ref: string; name: string }[],
  week: string | null,
): Since | null {
  const one = r && ai ? r.by[ai] : undefined;
  const at = one ? one.asked.flatMap((x, i) => (x ? [i] : [])) : [];
  if (!r || !one || at.length < 4) return null;
  const last = at.length - 1,
    seen = week ? at.filter((w) => r.weeks[w]! <= week).length - 1 : last - 1,
    then = seen >= 2 && seen < last ? seen : last - 1;
  const mark = (ref: string, upto: number): Mark => {
    const said = at.slice(0, upto + 1).filter((w) => (one.order[ref]?.[w] ?? null) !== null).length;
    return markOf({ by: "weeks", said, of: upto + 1, hit: null });
  };
  const mine = names
    .filter((n) => r.names.some((x) => x.ref === n.ref))
    .map((n) => ({ ...n, was: mark(n.ref, then), is: mark(n.ref, last) }));
  if (!mine.length) return null;
  const kept = mine.filter((n) => n.was === "steady");
  return {
    then: r.weeks[at[then]!]!,
    now: r.weeks[at[last]!]!,
    kept: { all: kept.length, again: kept.filter((n) => (one.order[n.ref]?.[at[last]!] ?? null) !== null).length },
    moved: mine.filter((n) => n.was !== n.is).map(({ name, was, is }) => ({ name, was, is })),
  };
}
