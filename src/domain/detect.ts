/**
 * 붙여 넣은 글이 어느 분야 이야기인지 알아낸다. 글은 기기 밖으로 나가지 않는다.
 *
 * 분야마다 상위 이름이 필요하지만, 순위 자료를 통째로 내려 주면 GenRank 이용 조건
 * (지수를 다시 자료로 내놓지 않기)에 어긋난다. 그래서 이름 대신 되돌릴 수 없는
 * 짧은 지문만 보내고, 브라우저가 글에서 같은 지문이 나오는지 본다.
 */
import { mapped, norm, startsWord, endsWord, variants } from "./names.ts";

export interface IndexCategory {
  key: string;
  name: string;
  level: number;
  leaders: string[];
}
/** c: [키, 이름, 깊이][], h: 지문 → 분야 번호들, n: 지문을 뜬 이름들의 길이 */
export interface TopicIndex {
  week: string;
  c: [string, string, number][];
  h: Record<string, number[]>;
  n: number[];
}
export interface Guess {
  key: string;
  name: string;
  score: number;
}

const SEED = 0x811c9dc5;
const step = (h: number, code: number): number => Math.imul(h ^ code, 0x01000193) >>> 0;
export function print(word: string): string {
  let h = SEED;
  for (let i = 0; i < word.length; i++) h = step(h, word.charCodeAt(i));
  return h.toString(36);
}

export function buildIndex(week: string, cats: readonly IndexCategory[]): TopicIndex {
  const h: Record<string, number[]> = {};
  const n = new Set<number>();
  cats.forEach((cat, i) => {
    for (const v of new Set(cat.leaders.flatMap(variants))) {
      (h[print(v)] ??= []).push(i);
      n.add(v.length);
    }
  });
  return { week, c: cats.map((x) => [x.key, x.name, x.level]), h, n: [...n].sort((a, b) => a - b) };
}

/** 분야 이름을 낱말로 쪼갠다: "가전·렌탈" → 가전, 렌탈 */
export function nameWords(name: string): string[] {
  return name
    .split(/[\s·,/&()]+/)
    .map(norm)
    .filter((w) => w.length >= 2);
}

export function guessTopics(text: string, index: TopicIndex, limit = 4): Guess[] {
  const { src, flat, pos } = mapped(text);
  const scores = new Float64Array(index.c.length);
  const lens = new Set(index.n);
  const longest = index.n.at(-1) ?? 0;
  const seen = new Set<string>();
  for (let i = 0; i < flat.length; i++) {
    if (!startsWord(src, pos[i]!)) continue;
    let h = SEED;
    for (let len = 1; len <= longest && i + len <= flat.length; len++) {
      h = step(h, flat.charCodeAt(i + len - 1));
      if (!lens.has(len) || !endsWord(src, pos[i + len - 1]!)) continue;
      const id = h.toString(36);
      const where = index.h[id];
      if (!where || seen.has(id)) continue;
      seen.add(id);
      // 여러 분야에 두루 나오는 이름일수록 단서로서 약하다. 다만 큰 분야와 그 아래 분야에 함께 든 것은 겹쳐 세지 않는다.
      const deepest = Math.max(...where.map((c) => index.c[c]![2]));
      const spread = where.filter((c) => index.c[c]![2] === deepest).length;
      for (const c of where) scores[c] = scores[c]! + 1 / Math.sqrt(spread);
    }
  }
  index.c.forEach(([, name], i) => {
    const words = nameWords(name);
    const hit = words.filter((w) => flat.includes(w)).length;
    if (hit) scores[i] = scores[i]! + 1.6 * (hit / words.length);
  });
  return index.c
    .map(([key, name, level], i) => ({ key, name, score: scores[i]! ? scores[i]! + level * 0.05 : 0 }))
    .filter((g) => g.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
