/** 공유 그림에 무엇을 적을지. 그리는 일은 card.ts가 한다. */
import { aiTag } from "../ai.ts";
import type { Card } from "./card-svg.ts";
import { everyWeek, weeksOf } from "../domain/repeat.ts";
import { judge, VERDICT } from "../domain/verdict.ts";
import type { Answers, Matrix } from "../genrank.ts";
import type { CategoryView, Front } from "../shelf.ts";
import { rate, span, times } from "./parts.ts";
import type { Checked } from "./result.ts";

const foot = (when: string): string => `출처: GenRank.com${when ? `, ${when}` : ""}`;
/** 그림의 북은 답의 3분의 1에 나오면 꽤 크게 */
const big = (r: number | null): number => Math.min(1, (r ?? 0) * 2);

export function resultCard(v: CategoryView, m: Matrix, c: Checked, mine: number | null, q: string | null): Card {
  const r = q && v.bundle.replay?.slug === q ? v.bundle.replay : null,
    id = mine === null ? undefined : m.surfaces[mine]!.id,
    ai = mine === null ? null : aiTag(m.surfaces[mine]!.name).short;
  return {
    over: `${v.item.name} 추천 답`,
    title: c.title,
    rows: c.rows.slice(0, 5).map((x) => {
      const w = weeksOf(r, id, x.ref);
      return {
        name: x.name,
        note: w && ai ? `${ai} ${w.of}주 중 ${w.said}주` : `${VERDICT[x.j.verdict].word}, AI ${x.j.others.ais}곳`,
        left: w ? w.said / w.of : big(rate(x.j.mine)),
        right: big(rate(x.j.others)),
      };
    }),
    foot: foot(span(m.from, m.to)),
  };
}
export function homeCard(f: Front): Card {
  const d = f.demo,
    id = d?.surfaces[d.surface]?.id,
    w = d && everyWeek(d.replay, id);
  return {
    over: d && w ? `${aiTag(d.ai).short}에게 ${w.of}주 동안 매주 물었더니` : "사기 전에 붙여 넣는 AI 추천 답",
    title: "AI가 골라 준 그 물건, 다음 주에도 추천할까?",
    rows: d
      ? d.rows.slice(0, 5).map((x) => {
          const k = weeksOf(d.replay, id, x.ref);
          return {
            name: x.name,
            note: k ? `${k.of}주 중 ${k.said}주` : "",
            left: k ? k.said / k.of : big(rate(x.j.mine)),
            right: big(rate(x.j.others)),
          };
        })
      : [],
    foot: d ? foot(`“${d.question}”`) : foot(""),
  };
}
export function categoryCard(name: string, m: Matrix): Card {
  return {
    over: "AI들이 자주 말하는 이름",
    title: name,
    rows: m.brands.slice(0, 5).map((b) => {
      const j = judge(b.said, m.asked, null);
      return { name: b.name, note: `AI ${j.others.aisAsked}곳 중 ${j.others.ais}곳`, left: null, right: null };
    }),
    foot: foot(span(m.from, m.to)),
  };
}
export function brandCard(topic: string, m: Matrix, ref: string): Card | null {
  const b = m.brands.find((x) => x.ref === ref);
  if (!b) return null;
  const top = m.surfaces
    .map((s, i) => ({ s, n: b.said[i] ?? 0, of: m.asked[i] ?? 0 }))
    .filter((x) => x.of > 0)
    .sort((x, y) => y.n - x.n);
  return {
    over: topic,
    title: `${b.name}, AI들은 얼마나 자주 말하나`,
    rows: top
      .slice(0, 5)
      .map((x) => ({ name: aiTag(x.s.name).short, note: `답 ${x.of}개 중 ${times(x.n, b.least, x.of)}`, left: null, right: null })),
    foot: foot(span(m.from, m.to)),
  };
}
export function questionCard(topic: string, question: string, a: Answers | null): Card {
  return {
    over: topic,
    title: question,
    rows: (a?.answers ?? []).slice(0, 5).map((x) => ({
      name: aiTag(x.ai).short,
      note:
        x.names
          .slice(0, 3)
          .map((n) => n.name)
          .join(", ") || "이름을 말하지 않음",
      left: null,
      right: null,
    })),
    foot: foot(a?.week ? span(a.week, a.week) : ""),
  };
}
