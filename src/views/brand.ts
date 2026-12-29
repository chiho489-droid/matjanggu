import { aiTag } from "../ai.ts";
import { nameWords } from "../domain/detect.ts";
import { isGoods } from "../domain/group.ts";
import { eul, neun } from "../domain/josa.ts";
import { reasonFor } from "../domain/reasons.ts";
import { markOf, tallyOf, tallyText } from "../domain/again.ts";
import { weeksOf } from "../domain/repeat.ts";
import { judge, type Brand } from "../domain/verdict.ts";
import type { Matrix } from "../genrank.ts";
import { genrank, priceLink } from "../links.ts";
import type { CategoryView } from "../shelf.ts";
import { html, type Raw } from "./html.ts";
import { dots, from, markKey, markTag, proofLine, span, steady, times, voices } from "./parts.ts";

export const brandTitle = (name: string, topic: string): string => `${name}, AI들은 얼마나 자주 추천하나 (${topic})`;
export function brandLine(b: Brand, m: Matrix, topic: string): string {
  const { others } = judge(b.said, m.asked, null);
  return `‘${topic}’ 질문에 AI ${others.aisAsked}곳 중 ${others.ais}곳이 ${eul(b.name)} 말했고, 4주 동안 받은 답 ${others.asked}개 중 ${times(others.said, b.least, others.asked)}에 나왔습니다.`;
}

/** 이름 하나의 화면: 어느 AI가, 얼마나 자주, 몇 주나 거듭 말했나. 받아 둔 분야 자료만 쓰므로 새로 부르는 것이 없다. */
export function brandBody(v: CategoryView, m: Matrix, b: Brand): Raw {
  const key = v.item.key,
    topic = v.item.name,
    j = judge(b.said, m.asked, null),
    r = v.bundle.replay,
    a = v.bundle.answers,
    h = v.bundle.history,
    flow = v.bundle.flow?.by[b.ref],
    buy = priceLink(b.name, topic, isGoods(key)),
    members = b.members ?? [];
  const all = m.brands.flatMap((x) => (x.names ?? [x.name]).map((name) => ({ ref: x.ref, name }))),
    mine = (b.names ?? [b.name]).map((name) => ({ ref: b.ref, name }));
  const weeks = r
    ? m.surfaces.flatMap((s) => {
        const w = weeksOf(r, s.id, b.ref);
        return w ? [{ s, w }] : [];
      })
    : [];
  const pool = tallyOf(b.ref, { surfaces: m.surfaces, mine: null, replay: r, answers: a }),
    known = pool !== null && weeks.length > 0,
    short = r ? m.surfaces.filter((s) => !weeks.some((w) => w.s.id === s.id)).map((s) => aiTag(s.name).short) : [];
  const said = a
    ? a.answers.flatMap((x) => {
        const q = x.names.some((n) => n.ref === b.ref) ? reasonFor(x.text, mine, nameWords(topic), all) : null;
        return q ? [{ ai: aiTag(x.ai).short, q }] : [];
      })
    : [];
  return html`<section class="wrap head"><p class="crumb"><a href="/c/${key}">${topic}</a></p><h1>${b.name}, AI들은 얼마나 자주 추천하나</h1><p class="lead">${brandLine(b, m, topic)} 횟수일 뿐, 좋다는 평가가 아닙니다.</p>${from(genrank.brand(b.ref), `${b.name} 기록`, span(m.from, m.to))}
<p class="acts"><a class="go go-a" href="/?topic=${encodeURIComponent(topic)}#tool">이 이름이 든 답 붙여 넣기</a><a class="go go-b" href="${buy.href}" rel="noopener" target="_blank">${buy.text}</a></p></section>
${
  r && weeks.some((x) => x.w.said)
    ? html`<section class="wrap"><h2>다음 주에도 추천할까?</h2>${a ? html`<p class="lead">“${a.question}”를 AI마다 매주 물은 기록입니다. 까만 점은 그 주의 답에 이름이 나온 주예요. 이름이 하나도 뽑히지 않은 주는 뺐어요.${known ? html` 모두 합치면 <b>${tallyText(pool, null)}</b>에 나왔어요.${short.length ? ` ${neun(short.join(", "))} 기록이 모자라 뺐어요.` : ""}` : ""}${v.proof ? ` ${proofLine(v.proof)}` : ""}</p>` : ""}<ul class="again">${weeks.map(({ s, w }) => html`<li><b>${aiTag(s.name).short}</b>${dots(w)}<span>${w.of}주 중 ${w.said}주</span>${markTag(markOf({ by: "weeks", said: w.said, of: w.of, hit: null }))}</li>`)}</ul>${from(genrank.question(r.slug), "이 질문 기록", span(weeks[0]!.w.from, weeks[0]!.w.to))}</section>`
    : ""
}
<section class="wrap"><h2>AI마다 몇 번 말했나</h2><p class="lead">‘${topic}’의 질문 ${v.item.questions}가지를 모두 합친 횟수입니다.</p>${voices(m.surfaces, m.asked, b.said, j, null, b.least)}${markKey}${from(genrank.category(key), "이 분야 기록", span(m.from, m.to))}</section>
${said.length ? html`<section class="wrap"><h2>AI들이 이 이름을 두고 한 말</h2><p class="lead">고치지 않은 원문이고, 사실인지는 확인하지 않았습니다.</p><ul class="quotes">${said.map((x) => html`<li><span>${x.ai}</span><q>${x.q}</q></li>`)}</ul>${from(genrank.question(a!.slug), "이 질문의 답 원문", span(a!.week, a!.week))}</section>` : ""}
${h && h.ranks[b.ref] ? html`<section class="wrap"><h2>GenRank 순위</h2>${steady(h.ranks[b.ref], h, members.length > 1)}${from(genrank.brand(b.ref), `${b.name} 순위`, span(h.weeks[0] ?? null, h.weeks.at(-1) ?? null))}</section>` : ""}
${flow ? html`<section class="wrap"><h2>이 이름이 나온 답이 참고한 곳</h2><p>${flow.map((f, i) => html`${i ? ", " : ""}<b>${f.domain}</b> 답 ${f.answers}개`)}</p>${from(genrank.category(key), "이 분야 기록", span(m.from, m.to))}</section>` : ""}
${members.length > 1 ? html`<section class="wrap"><h2>한 브랜드로 묶은 이름</h2><p class="lead">GenRank에는 아래 이름이 따로 있습니다. 누르면 GenRank의 그 이름 화면이 열려요.</p><ul class="chips">${members.map((x) => html`<li><a href="${genrank.brand(x.ref)}" rel="noopener" target="_blank">${x.name}</a></li>`)}</ul></section>` : ""}`;
}
