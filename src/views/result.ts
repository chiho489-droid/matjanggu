import { aiTag, makers, withGa } from "../ai.ts";
import { nameWords } from "../domain/detect.ts";
import { againLine, headline } from "../domain/headline.ts";
import type { Named } from "../domain/names.ts";
import { reasonFor } from "../domain/reasons.ts";
import { reask } from "../domain/reask.ts";
import {
  AGREE_ANSWERS,
  brandOf,
  enough,
  judgeOn,
  missed,
  needed,
  OFTEN,
  type Brand,
  type JudgedBrand,
  type Verdict,
} from "../domain/verdict.ts";
import type { Weeks } from "../domain/repeat.ts";
import type { Answers, Matrix } from "../genrank.ts";
import type { CategoryView } from "../shelf.ts";
import { questionsBlock, sourcesBlock } from "./category.ts";
import { html, type Raw } from "./html.ts";
import { everyWeek, weeksOf } from "../domain/repeat.ts";
import { isGoods } from "../domain/group.ts";
import { CHATS, genrank, priceLink } from "../links.ts";
import {
  aiHelp,
  basis,
  dots,
  drum,
  from,
  leftRate,
  markKey,
  rate,
  repeatText,
  replayBlock,
  span,
  steady,
  times,
  verdictTag,
  voices,
} from "./parts.ts";

/** told: 되물을 때 우리가 알려 준 이름(알려 주기를 켰을 때만). AI가 그대로 받아 적었을 수 있으므로 제목의 수에서 뺀다. */
export interface Checked {
  rows: (JudgedBrand & { told: boolean })[];
  gaps: JudgedBrand[];
  count: number;
  agree: number;
  light: number;
  title: string;
  stay: number;
  gone: number;
}

/** 주소에 적힌 표시를 브랜드 묶음의 표시로 바꾼다. 같은 브랜드의 제품 둘은 하나가 된다. */
export const settle = (m: Matrix, refs: string[]): string[] => [...new Set(refs.map((r) => brandOf(m.brands, r)?.ref ?? r))];

/** unknown: 브라우저가 읽은 '상위 이름에 없는 이름'의 수. 이름은 서버로 오지 않고 수만 온다. before: 되묻기 전 답의 이름들 */
export function compare(
  m: Matrix,
  refs: string[],
  mine: number | null,
  unknown = 0,
  before: string[] = [],
  tellAll = false,
  q: Answers | null = null,
): Checked {
  const on = (b: Brand) => judgeOn(b, m.surfaces, m.asked, mine, q);
  const told = new Set(before.length && tellAll ? missed(m.brands, m.asked, mine, new Set(before), 4, on).map((b) => b.ref) : []);
  const rows = refs.flatMap((r) => {
    const b = m.brands.find((x) => x.ref === r);
    return b ? [{ ...b, ...on(b), told: told.has(b.ref) }] : [];
  });
  const own = rows.filter((r) => !r.told),
    agree = own.filter((r) => r.j.verdict === "agree").length,
    light = own.filter((r) => r.j.verdict === "light").length;
  const has = new Set(refs),
    stay = before.filter((r) => has.has(r)).length,
    gone = before.length - stay;
  return {
    rows,
    gaps: missed(m.brands, m.asked, mine, has, 4, on),
    count: own.length,
    agree,
    light,
    stay,
    gone,
    title: before.length ? againLine(stay, gone) : headline(own.length + unknown, agree, light),
  };
}

const says = (b: JudgedBrand, my: string | null, scope: string): string => {
  const { mine, others } = b.field ?? b.j;
  const them = my ? "다른 AI" : "AI";
  const o =
    others.ais === 0
      ? "다른 AI의 답에는 한 번도 없었어요."
      : `${them} ${others.aisAsked}곳 ${others.ais === others.aisAsked ? "모두" : `중 ${others.ais}곳이`} 말했고, 답 ${others.asked}개 중 ${times(others.said, b.least)}에 나왔어요.`;
  if (!my) return `${scope}에 받은 답을 셌어요. ${o}`;
  if (!mine || mine.asked === 0) return `이 분야에는 ${my}의 기록이 없어요. ${o}`;
  const m =
    mine.said === 0
      ? `${scope}에 ${withGa(my)} 낸 답 ${mine.asked}개에는 한 번도 없던 이름이에요.`
      : `${scope}에 ${withGa(my)} 낸 답 ${mine.asked}개 중 ${times(mine.said, b.least)}에 나왔어요.`;
  return `${m} ${o}`;
};
const bolds = (names: string[]): Raw => html`${names.map((n, i) => html`${i ? ", " : ""}<b>${n}</b>`)}`;

/** 되물은 뒤 달라진 점. 상위 이름에 없던 이름은 브라우저가 채운다. */
function againList(m: Matrix, now: Checked["rows"], before: string[]): Raw {
  const name = (r: string) => brandOf(m.brands, r)?.name;
  const had = new Set(before),
    has = new Set(now.map((r) => r.ref));
  const stay = now.filter((r) => had.has(r.ref)),
    come = now.filter((r) => !had.has(r.ref));
  const gone = before.filter((r) => !has.has(r)).flatMap((r) => name(r) ?? []);
  const told = come.filter((r) => r.told).map((r) => r.name),
    fresh = come.filter((r) => !r.told).map((r) => r.name);
  const row = (id: string, label: string, names: string[]) =>
    html`<div><dt>${label}</dt><dd id="${id}" data-names="${JSON.stringify(names)}">${names.length ? bolds(names) : "없음"}</dd></div>`;
  return html`<dl class="diff">${row(
    "d-stay",
    "그대로 남은 이름",
    stay.map((r) => r.name),
  )}${row("d-gone", "빠진 이름", gone)}${row("d-new", "스스로 새로 말한 이름", fresh)}${told.length ? row("d-told", "내가 알려 준 이름", told) : ""}</dl>`;
}

/** AI마다 그 이름을 두고 한 말. 원문을 자르기만 하고 고치지 않는다. */
function wordsOn(
  b: { ref: string; name: string; names?: string[] },
  a: Answers | null,
  tails: string[],
  all: Named[],
  mine: string | null,
): Raw[] {
  if (!a) return [];
  const called = (b.names ?? [b.name]).map((name) => ({ ref: b.ref, name }));
  // 다른 회사 AI의 말부터 보인다. 내 AI의 말은 이미 읽었을 테니 맨 뒤다.
  const own = a.answers.find((x) => x.id === mine)?.ai,
    far = (x: { id: string; ai: string }): number => (x.id === mine ? 2 : own && makers([own, x.ai]) === 1 ? 1 : 0);
  return [...a.answers]
    .sort((x, y) => far(x) - far(y))
    .flatMap((x) => {
      const r = x.names.some((n) => n.ref === b.ref) ? reasonFor(x.text, called, tails, all) : null;
      return r ? [html`<li><span>${aiTag(x.ai).short}</span><q>${r}</q></li>`] : [];
    });
}

/** 내 AI에 같은 질문을 매주 물었을 때 그 이름이 나온 주 */
const weekLine = (w: Weeks | null, my: string | null): Raw =>
  w && my
    ? html`<p class="weeks">${dots(w)} <span>${my}에게 ${w.of}주 물어 <b>${w.said}주</b> 나왔어요${w.said === w.of ? ". 매번 말하는 이름이에요" : w.said <= 1 && w.hit.at(-1) ? ". 이번에만 나온 이름이에요" : ""}.</span></p>`
    : html``;

/** 판정에 쓰지 않은 쪽의 기록을 한 줄로. 질문 하나로 판정했으면 분야 전체를, 분야 전체로 판정했으면 대표 질문을 적는다. */
function other(b: JudgedBrand, a: Answers, m: Matrix, mine: number | null, my: string | null, topic: string, kinds: number): Raw {
  if (b.field) {
    const o = b.field.others;
    return html`<p class="one">‘${topic}’의 다른 질문까지 ${kinds}가지를 합치면 ${my ? "다른 AI" : "AI"} ${o.aisAsked}곳 중 <b>${o.ais}곳</b>, 답 ${o.asked}개 중 ${times(o.said, b.least)}에 나왔어요.</p>`;
  }
  const by = a.said[b.ref] ?? {},
    rivals = m.surfaces.filter((s, i) => i !== mine && (a.asks[s.id] ?? 0) > 0),
    who = rivals.filter((s) => by[s.id]);
  if (rivals.length < 2) return html``;
  const asked = rivals.reduce((t, s) => t + a.asks[s.id]!, 0),
    n = who.reduce((t, s) => t + by[s.id]!, 0),
    them = my ? "다른 AI" : "AI";
  return html`<p class="one">이 질문 하나만 보면 ${who.length ? html`${them} ${rivals.length}곳 중 <b>${who.length}곳</b>, 답 ${asked}개 중 ${times(n, b.least, asked)}에 나왔어요.${b.j.verdict === "agree" && who.length < needed(rivals.length) ? " 분야 전체보다 덜 나오는 이름이에요." : ""}` : html`${them} ${rivals.length}곳의 답 ${asked}개에는 <b>한 번도 없던 이름</b>이에요.`}</p>`;
}

function gapsBlock(gaps: JudgedBrand[], my: string | null, src: Raw): Raw {
  if (!gaps.length) return html``;
  const usual = gaps.filter((g) => my && (rate(g.j.mine) ?? 0) >= OFTEN),
    rest = gaps.filter((g) => !usual.includes(g));
  const list = (xs: JudgedBrand[]) =>
    html`<ul class="mini mini-wide">${xs.map((g) => html`<li>${drum(rate(g.j.mine), rate(g.j.others))}<span><b>${g.name}</b><span>${my ? "다른 AI" : "AI"} 답 ${g.j.others.asked}개 중 ${times(g.j.others.said, g.least, g.j.others.asked)}${g.j.mine?.asked ? `, ${my} 답 ${g.j.mine.asked}개 중 ${times(g.j.mine.said, g.least, g.j.mine.asked)}` : ""}</span></span></li>`)}</ul>`;
  return html`<section class="wrap" id="gaps"><h2>이 답에 없는 이름</h2>${usual.length ? html`<h3>${my}도 자주 말하는데 이번 답에는 없어요</h3>${list(usual)}` : ""}${rest.length ? html`<h3>${my ? "다른 AI 여러 곳이 더 자주 말해요" : "AI 여러 곳이 말해요"}</h3>${list(rest)}` : ""}${src}</section>`;
}

export function resultBody(
  v: CategoryView,
  m: Matrix,
  old: boolean,
  c: Checked,
  mine: number | null,
  refs: string[],
  before: string[],
  unknown: number,
  tellAll: boolean,
  wanted: string | null,
): Raw {
  const my = mine === null ? null : aiTag(m.surfaces[mine]!.name).short;
  const key = v.item.key,
    topic = v.item.name;
  const names = (...vs: Verdict[]) => c.rows.filter((r) => !r.told && vs.includes(r.j.verdict)).map((r) => r.name);
  const h = v.bundle.history,
    flow = v.bundle.flow?.by ?? {};
  const picked = wanted && v.bundle.answers?.slug === wanted ? v.bundle.answers : null;
  const list = (xs: string[]) => xs.map(encodeURIComponent).join(",");
  const myTag = mine === null ? null : aiTag(m.surfaces[mine]!.name).tag;
  const to = (o: { ai?: string | null; refs?: string[]; q?: string } = {}) => {
    const ai = o.ai === undefined ? myTag : o.ai;
    return `/r?c=${encodeURIComponent(key)}${ai ? `&ai=${encodeURIComponent(ai)}` : ""}&b=${list(o.refs ?? refs)}${unknown ? `&u=${unknown}` : ""}${before.length ? `&p=${list(before)}${tellAll ? "&t=1" : ""}` : ""}${(o.q ?? picked?.slug) ? `&q=${encodeURIComponent((o.q ?? picked?.slug)!)}` : ""}`;
  };
  const scope = `‘${topic}’ 질문 ${v.item.questions > 1 ? `${v.item.questions}가지` : ""}`.trim();
  const rivals = m.surfaces.filter((_, i) => i !== mine && m.asked[i]! > 0).map((x) => x.name),
    firms = makers(rivals),
    tails = nameWords(topic),
    everyone = m.brands.flatMap((b) => (b.names ?? [b.name]).map((name) => ({ ref: b.ref, name }))),
    again = before.length > 0;
  // 다른 AI들이 자주 말한 차례로 세우고, 먼저 볼 셋만 앞에 둔다.
  const agreed = c.rows.filter((r) => !r.told && r.j.verdict === "agree").sort((a, b) => (rate(b.j.others) ?? 0) - (rate(a.j.others) ?? 0));
  const had = new Set(before),
    twice = agreed.filter((r) => had.has(r.ref)).map((r) => r.name),
    still = before.length
      ? before.flatMap((r) => {
          const b = refs.includes(r) ? undefined : brandOf(m.brands, r);
          return b && judgeOn(b, m.surfaces, m.asked, mine, picked).j.verdict === "agree" ? [b.name] : [];
        })
      : [];
  const one = picked !== null && enough(picked, m.surfaces, mine),
    makersOut = my ? makers(rivals.filter((n) => makers([n, m.surfaces[mine!]!.name]) === 2)) : firms;
  const kept = agreed.map((r) => r.name),
    split = names("light", "split"),
    light = names("light"),
    torn = names("split"),
    shaky = names("alone", "rare", "silent"),
    missing = c.gaps.map((g) => g.name),
    silent = c.gaps.filter((g) => !before.includes(g.ref)).map((g) => g.name);
  // 고른 질문이 있을 때만 주마다 나온 기록을 쓴다. 다른 질문의 기록을 내 답의 것처럼 말하지 않으려는 것이다.
  const rep = one ? v.bundle.replay : null,
    myId = mine === null ? undefined : m.surfaces[mine]!.id,
    every = everyWeek(rep, myId),
    goods = isGoods(key),
    chat = CHATS.find((x) => x.tag === myTag),
    here = to().slice("/r".length),
    where = one ? genrank.question(picked!.slug) : genrank.category(key),
    what = one ? "이 질문 기록" : "이 분야 기록",
    when = span(m.from, m.to);
  const always = every ? c.rows.filter((x) => every.names.some((n) => n.ref === x.ref)).map((x) => x.name) : [];
  const searchy = my !== null && /브리핑|개요/.test(my);
  return html`<section class="verdict"><div class="wrap verdict-grid"><div><p class="crumb">${topic} 추천 답</p><h1 id="title" data-rows="${c.count}" data-agree="${c.agree}" data-light="${c.light}" data-unknown="${unknown}" ${again ? html`data-stay="${c.stay}" data-gone="${c.gone}"` : ""}>${c.title}</h1>
${every ? html`<p class="fact"><b>${my}에게 같은 질문을 ${every.of}주 동안 매주 물었을 때, 매번 나온 이름은 ${always.length ? html`${always.join(", ")}${always.length < c.rows.length ? "뿐이에요" : "예요"}` : "이 가운데 하나도 없어요"}.</b> <a href="${genrank.question(rep!.slug)}" rel="noopener" target="_blank">GenRank 기록</a>, ${span(every.from, every.to)}</p>` : ""}
${again ? againList(m, c.rows, before) : ""}<ul class="todo">${
    again
      ? html`${twice.length ? html`<li><b>남겨 둘 이름</b> ${bolds(twice)}: 두 번 다 나왔고 다른 AI도 말해요.</li>` : ""}${still.length ? html`<li><b>아직 버리지 않을 이름</b> ${bolds(still)}: 이번에 빠졌지만 다른 AI는 여전히 말해요.</li>` : ""}`
      : kept.length
        ? html`<li><b>남겨 둘 이름</b> ${bolds(kept)}: 다른 AI 여러 곳도 말해요.</li>`
        : ""
  }<li id="check" data-names="${JSON.stringify([...light, ...torn, ...shaky])}" ${light.length || torn.length || shaky.length || unknown ? "" : html`hidden`}><b>한 번 더 물을 이름</b> <span>${bolds([...light, ...torn, ...shaky])}${unknown ? `${light.length || torn.length || shaky.length ? ", " : ""}기록에 없는 이름 ${unknown}개` : ""}</span></li>${silent.length ? html`<li><b>${again ? "여전히 말하지 않은 이름" : "이 답에 없는 이름"}</b> ${bolds(silent)}: 다른 AI 여러 곳이 말해요.</li>` : ""}</ul>
<div class="acts">${chat ? html`<a class="go" href="#ask" data-chat="${chat.tag}">${chat.fills ? `${chat.name}에서 이어 묻기` : `복사하고 ${chat.name} 열기`}</a>` : html`<a class="go" href="#ask">AI에게 다시 묻기</a>`}<a class="go go-b" href="/next.ics${here}">새 기록 나오는 날 일정에 넣기</a><button type="button" class="go go-b" id="share">함께 정할 사람에게 보내기</button></div><p class="say" id="say" role="status" aria-live="polite"></p>
<p class="small-print">브랜드로 묶어 가려요. AI가 말한 횟수일 뿐, 회사나 제품의 평가가 아닙니다.</p></div>
<figure class="line"><ul id="lineup" data-week="${v.edition}" data-v="${JSON.stringify(Object.fromEntries(c.rows.map((x) => [x.name, x.j.verdict])))}">${c.rows.map(
    (x) => {
      const w = weeksOf(rep, myId, x.ref),
        buy = priceLink(x.name, topic, goods);
      return html`<li>${drum(leftRate(w, rate(x.j.mine)), rate(x.j.others))}<b>${x.name}<small>${w ? html`${repeatText(w, my)}` : ""}${my ? "다른 " : ""}AI ${x.j.others.aisAsked}곳 중 ${x.j.others.ais}곳</small></b>${x.told ? html`<span class="tag tag-silent">알려 준 이름</span>` : verdictTag(x.j.verdict)}<span class="row-acts"><a href="${buy.href}" rel="noopener" target="_blank">${buy.text}<span class="sr"> (${x.name})</span></a><a href="${genrank.brand(x.ref)}" rel="noopener" target="_blank">GenRank 기록<span class="sr"> (${x.name})</span></a></span></li>`;
    },
  )}</ul><figcaption>${from(where, what, when)}<p>왼쪽 북은 ${my ? `${my}가 ${every ? "주마다" : ""} 말한 정도` : "내 AI(아래에서 고르세요)"}, 오른쪽 북은 ${my ? "다른 AI들" : "GenRank가 물은 AI들"}이 말한 정도예요.</p><p>${my ? "다른 " : ""}AI ${rivals.length}곳 가운데 ${needed(rivals.length)}곳 이상이 말하고, 그 답 ${Math.round(1 / AGREE_ANSWERS)}개 중 1개 이상에 나오면 맞장구예요.${makersOut < rivals.length ? ` 네이버와 구글은 AI가 둘씩이라, ${my ? "내 AI와 다른 회사로는" : "회사로는"} ${makersOut}곳입니다.` : ""} <a href="/about">판정 기준 모두 보기</a></p></figcaption></figure></div></section>
<nav class="bar" aria-label="이어 하기">${chat ? html`<a class="go" href="#ask" data-chat="${chat.tag}">${chat.fills ? `${chat.name}에서 이어 묻기` : `복사하고 ${chat.name} 열기`}</a>` : html`<a class="go" href="#ask">다시 묻기</a>`}<a class="go go-b" href="/next.ics${here}">일정에 넣기</a></nav>
<section class="wrap" id="names"><h2>이름마다 살펴보기</h2>
<nav class="picker" aria-label="답을 준 AI 고르기"><span>이 답을 준 AI</span>${m.surfaces.map((s, i) => {
    const a = aiTag(s.name);
    return html`<a data-keep href="${to({ ai: i === mine ? null : a.tag })}" ${i === mine ? html`aria-current="true"` : ""}>${a.short}</a>`;
  })}</nav>
${
  c.rows.length
    ? html`<p class="lead">${v.bundle.answers ? html`${picked ? "" : "GenRank가 묻는 대표 질문 "}“${v.bundle.answers.question}”에 AI들이 한 답에서 그 이름을 두고 한 말만 뽑았어요. 고치지 않은 원문이고, 사실인지는 확인하지 않았습니다. 이름 옆의 판정은 ${one ? "이 질문을 4주 동안 물어 받은 답만 센 것입니다" : `${scope}를 모두 합친 것입니다`}.` : ""}</p><ul class="names">${c.rows.map(
        (b) => {
          const q = wordsOn(b, v.bundle.answers, tails, everyone, mine === null ? null : m.surfaces[mine]!.id);
          return html`<li class="name"><h3><a href="/c/${key}/b/${encodeURIComponent(b.ref)}">${b.name}</a> ${verdictTag(b.j.verdict)}</h3>${weekLine(weeksOf(rep, myId, b.ref), my)}${picked ? other(b, picked, m, mine, my, topic, v.item.questions) : ""}${q.length ? html`<ul class="quotes">${q.slice(0, 2)}</ul>` : v.bundle.answers ? html`<p class="quiet">이 질문의 최근 답에서는 이 이름을 두고 한 말을 찾지 못했어요.</p>` : ""}<details><summary>${q.length > 2 ? `다른 AI의 말 ${q.length - 2}개와 횟수 보기` : "AI마다 횟수 보기"}</summary>${q.length > 2 ? html`<ul class="quotes">${q.slice(2)}</ul>` : ""}<p>${says(b, my, scope)}</p>${voices(m.surfaces, m.asked, b.said, b.field ?? b.j, mine, b.least)}${markKey}${
            (b.members?.length ?? 1) > 1
              ? html`<p class="flow">한 브랜드로 묶은 이름 ${b.members!.length}개(괄호는 말한 AI의 수): ${b
                  .members!.slice(0, 6)
                  .map((x) => `${x.name} (${x.said.filter((n) => n > 0).length}곳)`)
                  .join(", ")}${b.members!.length > 6 ? " 등" : ""}</p>`
              : ""
          }${h ? steady(h.ranks[b.ref], h, (b.members?.length ?? 1) > 1) : ""}${flow[b.ref] ? html`<p class="flow">이 이름이 나온 답이 참고한 곳: ${flow[b.ref]!.map((f, i) => html`${i ? ", " : ""}<b>${f.domain}</b> 답 ${f.answers}개`)}</p>` : ""}</details></li>`;
        },
      )}</ul>${v.bundle.answers ? html`${from(genrank.question(v.bundle.answers.slug), "이 질문의 답 원문", span(v.bundle.answers.week, v.bundle.answers.week))}<p class="note"><a href="/c/${key}/q/${encodeURIComponent(v.bundle.answers.slug)}">AI들의 답 전체를 나란히 읽기</a></p>` : ""}${aiHelp}`
    : html`<p class="lead">붙여 넣은 답의 이름이 ‘${topic}’ 상위 이름에 없습니다. 분야가 맞는지 먼저 봐 주세요.</p>`
}</section>
<section class="wrap" id="unknown" hidden><h2>상위 이름에 없는 이름</h2><p class="lead">AI ${m.surfaces.length}곳이 지난 4주 동안 말한 ‘${topic}’ 상위 이름에 없습니다. 새 이름이거나, 다르게 적혔거나, 없는 이름일 수 있어요.</p><ul class="unknown" id="unknown-list"></ul></section>
${gapsBlock(c.gaps, my, from(where, what, when))}
<section class="ask" id="ask"><div class="wrap ask-grid"><div><h2>한 번 더 물어보세요</h2><p class="lead">대조한 결과로 만든 질문입니다. 고쳐서 써도 돼요.${searchy ? ` ${my} 화면에서는 이어 묻기 어려우니, 쓰는 AI 대화창에 앞의 답과 함께 붙여 넣으세요.` : ""}</p><label class="sr" for="reask">되물을 말</label><textarea id="reask" rows="9" data-topic="${topic}" data-kept="${JSON.stringify(kept)}" data-split="${JSON.stringify(split)}" data-shaky="${JSON.stringify(shaky)}" data-missing="${JSON.stringify(missing)}">${reask({ topic, kept, split, shaky, missing, tell: false })}</textarea>${missing.length ? html`<label class="tick"><input type="checkbox" id="tell"> 이 답에 없는 이름도 알려 주고 묻기</label><p class="tick-note">알려 주면 AI가 그대로 받아 적기 쉬워서, 견줄 때 그 이름은 따로 셉니다.</p>` : ""}<div class="chats">${CHATS.map((x) => html`<a class="go${x.tag === myTag ? "" : " go-b"}" href="${x.open("")}" rel="noopener" target="_blank" data-chat="${x.tag}">${x.fills ? `${x.name}에서 묻기` : `복사하고 ${x.name} 열기`}</a>`)}<button type="button" class="go go-b" data-copy>복사하기</button></div><p class="tick-note">누르면 위의 글이 새 대화에 들어갑니다. 쓰던 대화에서 이어 묻는 편이 좋으면 복사해서 붙여 넣으세요.</p></div>
<form id="again" data-refs="${refs.join(",")}" data-key="${key}" data-ai="${myTag ?? ""}"><h2>새 답을 받았다면</h2><p class="lead">여기에 붙여 넣으면 무엇이 남고 무엇이 바뀌었는지 견줘 드려요.</p><label class="sr" for="next">되물어 받은 새 답</label><textarea id="next" rows="9" maxlength="20000" placeholder="되물어 받은 새 답을 붙여 넣으세요."></textarea><div id="again-read" class="read" hidden></div><button type="submit" class="go">앞뒤 견주기</button><p class="say" id="again-say" role="status" aria-live="polite"></p></form></div></section>
${replayBlock(v.bundle.replay, m, mine, v.bundle.questions?.list ?? [], new Set(refs), (slug) => to({ q: slug }), "내 답", one)}
<div class="wrap folds"><details><summary>AI들이 참고한 곳</summary>${sourcesBlock(v.bundle.sources, topic)}</details><details><summary>AI들이 실제로 한 말</summary>${questionsBlock(key, v.bundle.questions?.list)}</details>
<details><summary>‘${topic}’ 이야기가 아닌가요?</summary><p>분야를 다시 고르면 같은 답으로 새로 대조합니다.</p><form id="swap" class="search" data-refs="${refs.join(",")}"><label class="sr" for="swap-q">분야 이름</label><input id="swap-q" list="topics" autocomplete="off" placeholder="분야 이름" required><datalist id="topics"></datalist><button type="submit">바꾸기</button></form></details></div>
<section class="wrap">${basis({ from: m.from, to: m.to, old, key })}<p class="ends"><a href="/c/${key}">‘${topic}’ 전체 기록 보기</a><a href="/?again=1#tool">다른 답 대조하기</a></p></section>`;
}
