/** 공유 그림에 무엇을 적을지. 그리는 일은 card.ts가 한다. */
import { aiTag } from "../ai.ts";
import type { Card } from "./card-svg.ts";
import { MARK, poolRows, tallyText, type Tally } from "../domain/again.ts";
import { everyWeek } from "../domain/repeat.ts";
import { ofTen, type Proof } from "../domain/proof.ts";
import { judge } from "../domain/verdict.ts";
import type { Answers, Matrix, Replay } from "../genrank.ts";
import type { CategoryView, Front } from "../shelf.ts";
import { rate, span, times } from "./parts.ts";
import type { Checked } from "./result.ts";

const foot = (when: string): string => `출처: GenRank.com${when ? `, ${when}` : ""}`;
/** 그림의 북은 답의 3분의 1에 나오면 꽤 크게 */
const big = (r: number | null): number => Math.min(1, (r ?? 0) * 2);
const share = (t: Tally | null): number | null => (t ? t.said / t.of : null);

export function resultCard(v: CategoryView, m: Matrix, c: Checked, mine: number | null): Card {
  const w = everyWeek(v.bundle.replay, mine === null ? undefined : m.surfaces[mine]!.id);
  return {
    over: `${v.item.name} 추천 답`,
    title: c.title,
    rows: c.rows
      .slice(0, 5)
      .map((x) => ({ name: x.name, note: `${MARK[x.mark].word} ${tallyText(x.t, null)}`, left: share(x.t), right: big(rate(x.j.others)) })),
    foot: foot(
      w
        ? span(w.from, w.to)
        : c.rows.some((x) => x.t?.by === "weeks" || x.t?.by === "pool") && v.bundle.replay
          ? span(v.bundle.replay.weeks[0] ?? null, v.bundle.replay.weeks.at(-1) ?? null)
          : span(m.from, m.to),
    ),
  };
}
export function homeCard(f: Front): Card {
  const p = f.proof,
    own = f.demo ? everyWeek(f.demo.replay, f.demo.surfaces[f.demo.surface]?.id) : null;
  return {
    over: p ? `꾸준히 나오던 이름은 다음 주에도 10개 중 ${ofTen(p.groups.steady)}개` : "사기 전에 붙여 넣는 AI 추천 답",
    title: "AI가 골라 준 그 물건, 다음 주에도 추천할까?",
    rows: (f.demo?.rows ?? []).slice(0, 5).map((x) => ({
      name: x.name,
      note: `${MARK[x.mark].word} ${tallyText(x.t, null)}`,
      left: share(x.t),
      right: big(rate(x.j.others)),
    })),
    foot: foot(
      own ? span(own.from, own.to) : f.demo?.replay ? span(f.demo.replay.weeks[0] ?? null, f.demo.replay.weeks.at(-1) ?? null) : "",
    ),
  };
}
/** '어떻게 세나'의 그림: 검산한 숫자 */
export function proofCard(p: Proof | null): Card {
  const row = (name: string, g: { again: number; all: number }) => ({
    name,
    note: `다음 주에 ${g.all}개 중 ${g.again}개`,
    left: null,
    right: null,
  });
  return {
    over: "맞장구가 세는 법",
    title: "꾸준히 나오던 이름은 다음 주에도 나올까?",
    rows: p
      ? [
          row("꾸준히 나오던 이름", p.groups.steady),
          row("오락가락하던 이름", p.groups.comes),
          row("어쩌다 나온 이름", p.groups.once),
          row("기록에 없던 이름", p.groups.first),
        ]
      : [],
    foot: foot(p ? span(p.from, p.to) : ""),
  };
}
export const findCard = (shelf: { name: string }[]): Card => ({
  over: "분야 찾기",
  title: "무엇을 사려고 AI에게 물었나요?",
  rows: shelf.slice(0, 5).map((s) => ({ name: s.name, note: "매주 다시 묻는 기록", left: null, right: null })),
  foot: foot(""),
});
export function categoryCard(name: string, m: Matrix, r: Replay | null): Card {
  const steady = poolRows(r, m).slice(0, 5);
  return {
    over: "여러 AI에게 매주 물었더니 자주 나온 이름",
    title: name,
    rows: steady.length
      ? steady.map((x) => ({ name: x.name, note: tallyText(x.t, null), left: null, right: null }))
      : m.brands.slice(0, 5).map((b) => {
          const j = judge(b.said, m.asked, null);
          return { name: b.name, note: `AI ${j.others.aisAsked}곳 중 ${j.others.ais}곳`, left: null, right: null };
        }),
    foot: foot(steady.length && r ? span(r.weeks[0] ?? null, r.weeks.at(-1) ?? null) : span(m.from, m.to)),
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
          .join(", ") || "뽑힌 이름 없음",
      left: null,
      right: null,
    })),
    foot: foot(a?.week ? span(a.week, a.week) : ""),
  };
}
