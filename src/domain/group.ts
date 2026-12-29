/** 받아 둔 자료의 이름을 브랜드 묶음으로 바꾼다. 저장본은 GenRank가 준 그대로 두고, 화면에 내기 직전에만 바꾼다. */
import type { Answers, Flow, History, Matrix, Replay } from "../genrank.ts";
import { nameWords } from "./detect.ts";
import { brandName, families, finder, type Family } from "./family.ts";

/** 물건을 파는 분야의 키는 products로 시작한다. */
export const isGoods = (key: string): boolean => key.startsWith("products");
export interface Grouped extends Omit<Matrix, "brands"> {
  brands: Family[];
}
/** 순위에 든 브랜드면 그 묶음, 아니면 이름만 줄인 것 */
export type Find = (e: { ref: string; name: string }) => { ref: string; name: string; in: boolean };

export function groupMatrix(m: Matrix, key: string, topic: string): { matrix: Grouped; find: Find } {
  const goods = isGoods(key),
    words = nameWords(topic),
    brands = families(m.brands, words, goods),
    of = finder(brands, goods),
    odd = new Map<string, string>();
  const find: Find = (e) => {
    const f = of(e);
    if (f) return { ref: f.ref, name: f.name, in: true };
    // 순위 밖의 제품들도 같은 브랜드면 하나로 친다. 표시는 처음 나온 것을 쓴다.
    const name = brandName(e.name, words, goods),
      ref = odd.get(name) ?? e.ref;
    odd.set(name, ref);
    return { ref, name, in: false };
  };
  return { matrix: { ...m, brands }, find };
}

const best = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/** 주마다 묶음 안에서 가장 높은 순위 */
export function groupHistory(h: History, m: Grouped): History {
  const ranks: History["ranks"] = {};
  for (const f of m.brands) {
    const rows = f.members.flatMap((x) => (h.ranks[x.ref] ? [h.ranks[x.ref]!] : []));
    if (rows.length) ranks[f.ref] = h.weeks.map((_, i) => rows.reduce<number | null>((t, r) => best(t, r[i] ?? null), null));
  }
  return { ...h, ranks };
}

/** 한 답에 제품이 여럿이면 먼저 나온 차례를 쓴다. */
export function groupReplay(r: Replay, find: Find): Replay {
  const to = new Map(
    r.names.map((n) => {
      const f = find(n);
      return [n.ref, { ref: f.ref, name: f.name }] as const;
    }),
  );
  const by: Replay["by"] = {};
  for (const [ai, x] of Object.entries(r.by)) {
    const order: Record<string, (number | null)[]> = {};
    for (const [ref, o] of Object.entries(x.order)) {
      const t = to.get(ref)?.ref ?? ref,
        have = order[t];
      order[t] = have ? o.map((v, i) => best(v, have[i] ?? null)) : o;
    }
    // 자주 나온 이름이 하나도 없는 주는, 답에 이름이 있어도 뽑히지 않은 것일 수 있다. '안 나왔다'고 하지 않고 빼 둔다.
    const got = Object.values(order);
    by[ai] = { asked: x.asked.map((asked, w) => asked && got.some((o) => o[w] !== null && o[w] !== undefined)), order };
  }
  return { ...r, names: [...new Map([...to.values()].map((n) => [n.ref, n])).values()], by };
}

export function groupAnswers(a: Answers, find: Find): Answers {
  const said: Answers["said"] = {},
    called: Answers["called"] = {};
  for (const [ref, by] of Object.entries(a.said)) {
    const f = find({ ref, name: a.called[ref] ?? ref }),
      t = (said[f.ref] ??= {});
    called[f.ref] = f.name;
    // 여기서도 더하지 않고 가장 큰 횟수를 쓴다.
    for (const [ai, n] of Object.entries(by)) t[ai] = Math.max(t[ai] ?? 0, n);
  }
  return {
    ...a,
    said,
    called,
    answers: a.answers.map((x) => ({
      ...x,
      names: [
        ...new Map(
          x.names.map((n) => {
            const f = find(n);
            return [f.ref, { ref: f.ref, name: f.name }] as const;
          }),
        ).values(),
      ],
    })),
  };
}

/** 참고한 곳은 묶음에서 가장 앞선 이름의 것을 쓴다. 같은 답을 두 번 세지 않으려고 더하지 않는다. */
export function groupFlow(f: Flow, m: Grouped): Flow {
  const by: Flow["by"] = {};
  for (const b of m.brands) {
    const hit = b.members.map((x) => f.by[x.ref]).find(Boolean);
    if (hit) by[b.ref] = hit;
  }
  return { by };
}
