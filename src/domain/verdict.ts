import { notBrand } from "./names.ts";
/** 판정 규칙. 화면의 '어떻게 세나'에 적힌 말과 이 파일이 같아야 한다. */

export interface Surface {
  id: string;
  name: string;
}
export interface Brand {
  ref: string;
  name: string;
  rank: number | null;
  /** surfaces 순서대로, 지난 4주에 받은 답 가운데 이 이름이 나온 답의 수 */
  said: number[];
  /** 브랜드로 묶었을 때(family.ts): 묶인 이름들, 글에서 찾을 이름들, 횟수가 '적어도'인지 */
  members?: { ref: string; name: string; said: number[] }[];
  names?: string[];
  least?: boolean;
}
export type Verdict = "agree" | "light" | "split" | "alone" | "rare" | "silent";
export type Voice = "often" | "some" | "none" | "unasked";
/** asked: 받은 답의 수, said: 그 가운데 이름이 나온 답의 수, ais: 한 번이라도 말한 AI의 수 */
export interface Side {
  said: number;
  asked: number;
  ais: number;
  aisAsked: number;
}
export interface Judged {
  verdict: Verdict;
  mine: Side | null;
  others: Side;
  voices: Voice[];
}

/** 다른 AI 가운데 이만큼이 말했고 */
export const AGREE_AIS = 2 / 3;
/**
 * 그 AI들의 답 가운데 이만큼에 나왔으면 맞장구. 한 분야의 답에는 서로 다른 질문 5~12가지가 섞여 있어서,
 * 가장 자주 나오는 이름도 답의 다섯 개 중 하나쯤에 나온다(2026-12-27 주 자료로 정함).
 */
export const AGREE_ANSWERS = 1 / 10;
/** 한 AI의 답 열 개 중 하나 이상에 나오면 '자주'. 맞장구의 기준과 같은 숫자를 쓴다. */
export const OFTEN = 1 / 10;

export const VERDICT: Record<Verdict, { word: string; means: string }> = {
  agree: { word: "맞장구", means: "다른 AI 여러 곳이 함께 말하는 이름" },
  light: { word: "추임새", means: "다른 AI 여러 곳이 말하지만 가끔만 말하는 이름" },
  split: { word: "엇박", means: "말하는 AI도 있고 아닌 AI도 있는 이름" },
  alone: { word: "혼잣말", means: "거의 한 AI만 말하는 이름" },
  rare: { word: "드문 이름", means: "내가 쓴 AI도 다른 AI도 거의 말하지 않는 이름" },
  silent: { word: "기록 없음", means: "지난 4주 답에 나오지 않은 이름" },
};

export function voice(said: number, asked: number): Voice {
  if (asked <= 0) return "unasked";
  if (said <= 0) return "none";
  return said / asked >= OFTEN ? "often" : "some";
}

function side(said: number[], asked: number[], pick: (i: number) => boolean): Side {
  const out: Side = { said: 0, asked: 0, ais: 0, aisAsked: 0 };
  asked.forEach((n, i) => {
    if (!pick(i) || n <= 0) return;
    const s = said[i] ?? 0;
    out.said += s;
    out.asked += n;
    out.aisAsked++;
    if (s > 0) out.ais++;
  });
  return out;
}

/** mine: 사용자가 답을 받은 AI의 번호. 모르면 null이고, 그때는 모든 AI를 '다른 AI'로 센다. */
export function judge(said: number[], asked: number[], mine: number | null): Judged {
  const others = side(said, asked, (i) => i !== mine);
  const own = mine === null ? null : side(said, asked, (i) => i === mine);
  const total = others.said + (own?.said ?? 0);
  let verdict: Verdict;
  if (total === 0) verdict = "silent";
  else if (others.ais <= 1) verdict = own && own.asked > 0 && own.said === 0 ? "rare" : "alone";
  // 몇 곳이 말했나와 얼마나 자주 말했나를 따로 본다. 여러 곳이 말했으면 드물어도 '말이 갈린' 것은 아니다.
  else if (others.ais >= needed(others.aisAsked)) verdict = others.said / others.asked >= AGREE_ANSWERS ? "agree" : "light";
  else verdict = "split";
  return { verdict, mine: own, others, voices: asked.map((n, i) => voice(said[i] ?? 0, n)) };
}

/** 묶인 이름 가운데 하나의 표시로도 그 브랜드를 찾는다. */
export const brandOf = <T extends Brand>(brands: readonly T[], ref: string): T | undefined =>
  brands.find((b) => b.ref === ref) ?? brands.find((b) => b.members?.some((m) => m.ref === ref));

/** field: 질문 하나로 판정했을 때, 분야의 질문을 모두 합쳐 본 것 */
export interface JudgedBrand extends Brand {
  j: Judged;
  field?: Judged;
}

/** 질문 하나를 4주 동안 물은 기록. asks: AI마다 받은 답의 수, said: 이름 → AI → 나온 답의 수 */
export interface OneQuestion {
  asks: Record<string, number>;
  said: Record<string, Record<string, number>>;
}

/** 다른 AI 두 곳 이상의 답이 있어야 그 질문만으로 판정한다. */
export const enough = (q: OneQuestion, surfaces: readonly Surface[], mine: number | null): boolean =>
  surfaces.filter((s, i) => i !== mine && (q.asks[s.id] ?? 0) > 0).length >= 2;

/**
 * 내가 물은 것과 같은 질문이 있으면 그 질문의 답만으로 판정한다. 한 질문은 AI마다 답이 네 개뿐이라 우연히 빠질 수 있다.
 * 그래서 이 질문에서 거의 안 나와도, 분야 전체로는 다른 AI 두 곳 이상이 말하는 이름이면 '혼잣말' 대신 '엇박'으로 둔다.
 */
export function judgeOn(
  b: Brand,
  surfaces: readonly Surface[],
  asked: number[],
  mine: number | null,
  q: OneQuestion | null,
): { j: Judged; field?: Judged } {
  const field = judge(b.said, asked, mine);
  if (!q || !enough(q, surfaces, mine)) return { j: field };
  const by = q.said[b.ref] ?? {},
    j = judge(
      surfaces.map((s) => by[s.id] ?? 0),
      surfaces.map((s) => q.asks[s.id] ?? 0),
      mine,
    );
  return { j: !["agree", "light", "split"].includes(j.verdict) && field.others.ais >= 2 ? { ...j, verdict: "split" } : j, field };
}

/** 다른 AI 여러 곳이 말하는데 이 답에는 없는 이름 */
export function missed(
  brands: readonly Brand[],
  asked: number[],
  mine: number | null,
  have: ReadonlySet<string>,
  limit = 4,
  on: (b: Brand) => { j: Judged; field?: Judged } = (b) => ({ j: judge(b.said, asked, mine) }),
): JudgedBrand[] {
  return brands
    .filter((b) => !have.has(b.ref) && !notBrand(b.name))
    .map((b) => ({ ...b, ...on(b) }))
    .filter((b) => b.j.verdict === "agree")
    .sort((a, b) => b.j.others.said / b.j.others.asked - a.j.others.said / a.j.others.asked)
    .slice(0, limit);
}

/**
 * 한 AI만 쓰면 놓치는 이름: 다른 AI 셋 중 둘 이상이 말하는데, 그 AI는 아예 말하지 않거나 다른 AI들의 3분의 1도 말하지 않는 이름.
 * 비어 있으면 "다른 AI 여러 곳이 말하는 이름은 이 AI도 모두 말한다"는 말이 언제나 참이다.
 */
export function lostBy(brands: readonly Brand[], asked: number[], mine: number): JudgedBrand[] {
  const share = (s: Side | null): number => (s && s.asked > 0 ? s.said / s.asked : 0);
  return brands
    .map((b) => ({ ...b, j: judge(b.said, asked, mine) }))
    .filter((b) => b.j.others.ais >= needed(b.j.others.aisAsked) && share(b.j.mine) * 3 < share(b.j.others))
    .sort((a, b) => share(b.j.others) - share(a.j.others));
}

/** 맞장구가 되려면 몇 곳이 말해야 하나 */
export const needed = (ais: number): number => Math.ceil(ais * AGREE_AIS - 1e-9);
