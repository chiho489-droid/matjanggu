/**
 * 붙여 넣은 답이 GenRank가 묻는 질문 가운데 어느 것과 가장 가까운지 짐작한다. 브라우저 안에서만 돈다.
 * 한 분야에도 "얼음정수기 추천해 줘"와 "렌탈 말고 사서 쓰기 좋은 정수기"처럼 다른 질문이 섞여 있어서, 가까운 질문의 기록을 따로 보여 주려는 것이다.
 */
import { norm } from "./names.ts";

export interface Asked {
  slug: string;
  text: string;
}

/** 어느 질문에나 나오는 말 */
const COMMON = new Set(
  `추천 추천해 추천해줘 추천좀 줘 좀 좋은 좋아 좋을까 좋나요 어디 어디야 어디가 어떤 어느 무엇 뭐 뭐가 뭐야 뭐있어 있어 있나요 알려 알려줘 알려줄래 제일 가장 제품 브랜드 순위 곳 거 것 게 중에 중에서 괜찮은 괜찮아
  인기 있는 많이 쓰는 쓰기 하는 하기 할 때 해 주는 잘하는 업체 어디인가요 무엇인가요 인가요 는 은 를 을 이 가 요 및 best what which`.split(
    /\s+/,
  ),
);
const JOSA = /(?:으로|에서|에게|까지|부터|이나|한테|은|는|이|가|을|를|와|과|도|의|에|로|만|나)$/;

/** 질문에서 그 질문만의 말을 뽑는다. */
function keys(text: string, topic: readonly string[]): string[] {
  const out = text.split(/[\s·,/?!.()~]+/).flatMap((w) => {
    const v = norm(w),
      s = v.length > 2 ? v.replace(JOSA, "") : v;
    return s.length < 2 || COMMON.has(v) || COMMON.has(s) || topic.includes(s) ? [] : [s];
  });
  return [...new Set(out)];
}

export function nearest(answer: string, questions: readonly Asked[], topics: readonly string[]): string | null {
  // 분야 이름의 말이라도 몇 질문에만 나오면 그 질문의 특징이다: 청소기 분야의 '로봇청소기'
  const topic = topics.filter((w) => questions.filter((q) => norm(q.text).includes(w)).length > questions.length / 2);
  const all = norm(answer),
    top = norm(answer.slice(0, 260)),
    sets = questions.map((q) => keys(q.text, topic));
  const df = new Map<string, number>();
  for (const s of sets) for (const w of s) df.set(w, (df.get(w) ?? 0) + 1);
  const count = (w: string): number => {
    let n = 0;
    for (let i = all.indexOf(w); i >= 0 && n < 4; i = all.indexOf(w, i + w.length)) n++;
    return n;
  };
  const rank = questions
    .map((q, i) => ({
      slug: q.slug,
      score:
        sets[i]!.reduce((t, w) => t + (all.includes(w) ? ((top.includes(w) ? 1.6 : 0.6) + count(w) * 0.2) / df.get(w)! : 0), 0) /
        Math.sqrt(Math.max(1, sets[i]!.length)),
    }))
    .sort((a, b) => b.score - a.score);
  const [one, two] = rank;
  return one && one.score >= 1.3 && one.score >= (two?.score ?? 0) * 1.5 ? one.slug : null;
}
