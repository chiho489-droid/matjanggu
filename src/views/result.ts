import { aiTag, makers } from "../ai.ts";
import { percent } from "../domain/proof.ts";
import { MARK, markOf, tallyOf, tallyText, type Mark, type Tally } from "../domain/again.ts";
import { nameWords } from "../domain/detect.ts";
import { isGoods } from "../domain/group.ts";
import { againLine, headline } from "../domain/headline.ts";
import type { Named } from "../domain/names.ts";
import { modelOf, reasonFor } from "../domain/reasons.ts";
import { reask } from "../domain/reask.ts";
import { everyWeek, weeksOf } from "../domain/repeat.ts";
import { since, type Since } from "../domain/since.ts";
import { brandOf, judgeOn, missed, type Brand, type JudgedBrand } from "../domain/verdict.ts";
import type { Answers, Matrix, Replay } from "../genrank.ts";
import { CHATS, genrank, priceLink } from "../links.ts";
import type { CategoryView } from "../shelf.ts";
import { questionsBlock, sourcesBlock } from "./category.ts";
import { html, type Raw } from "./html.ts";
import {
  aiHelp,
  basis,
  dots,
  drum,
  flipper,
  from,
  leftRate,
  markTag,
  md,
  paintKey,
  painted,
  proofLine,
  rate,
  replayBlock,
  span,
  type Track,
} from "./parts.ts";

/** told: 되물을 때 우리가 알려 준 이름(알려 주기를 켰을 때만). AI가 그대로 받아 적었을 수 있으므로 제목의 수에서 뺀다. */
export type Row = JudgedBrand & { t: Tally | null; mark: Mark; told: boolean };
export interface Gap {
  ref: string;
  name: string;
  t: Tally | null;
  mark: Mark;
  b: JudgedBrand | null;
}
export interface Checked {
  rows: Row[];
  /** 내 AI에 다시 물으면 꾸준히 나오는데 이 답에는 없는 이름 */ usual: Gap[];
  /** 다른 AI 여러 곳이 말하는데 이 답에는 없는 이름 */ others: Gap[];
  count: number;
  steady: number;
  /** 주소에는 있는데 지금 상위 이름에 없는 이름의 수 */ lost: number;
  title: string;
  stay: number;
  gone: number;
}

/** 주소에 적힌 표시를 브랜드 묶음의 표시로 바꾼다. 같은 브랜드의 제품 둘은 하나가 된다. */
export const settle = (m: Matrix, refs: string[]): string[] => [...new Set(refs.map((r) => brandOf(m.brands, r)?.ref ?? r))];

/** unknown: 브라우저가 읽은 '상위 이름에 없는 이름'의 수. 이름은 서버로 오지 않고 수만 온다. before: 되묻기 전 답의 이름들. picked: 고른 질문의 기록 */
export function compare(
  m: Matrix,
  refs: string[],
  mine: number | null,
  o: {
    unknown?: number;
    before?: string[];
    tellAll?: boolean;
    picked?: { replay: Replay | null; answers: Answers | null } | null;
  } = {},
): Checked {
  const { unknown = 0, before = [], tellAll = false, picked = null } = o;
  const src = { surfaces: m.surfaces, mine, replay: picked?.replay ?? null, answers: picked?.answers ?? null };
  const on = (b: Brand) => judgeOn(b, m.surfaces, m.asked, mine, picked?.answers ?? null);
  const gap = (ref: string, name: string): Gap => {
    const b = m.brands.find((x) => x.ref === ref),
      t = tallyOf(ref, src);
    return { ref, name: b?.name ?? name, t, mark: markOf(t), b: b ? { ...b, ...on(b) } : null };
  };
  const lacking = (have: ReadonlySet<string>): { usual: Gap[]; others: Gap[] } => {
    const usual = (picked?.replay?.names ?? [])
      .filter((n) => !have.has(n.ref))
      .map((n) => gap(n.ref, n.name))
      .filter((g) => g.mark === "steady")
      .slice(0, 3);
    const seen = new Set([...have, ...usual.map((g) => g.ref)]);
    return { usual, others: missed(m.brands, m.asked, mine, seen, 4 - usual.length, on).map((b) => gap(b.ref, b.name)) };
  };
  const first = before.length && tellAll ? lacking(new Set(before)) : null;
  const told = new Set(first ? [...first.usual, ...first.others].map((g) => g.ref) : []);
  const rows = refs.flatMap((r): Row[] => {
    // 상위 이름에서 빠졌어도 그 질문의 주별 기록에 있으면 그대로 가린다.
    const old = picked?.replay?.names.find((x) => x.ref === r),
      b = m.brands.find((x) => x.ref === r) ?? (old && { ...old, rank: null, said: m.surfaces.map(() => 0) });
    if (!b) return [];
    const t = tallyOf(r, src);
    return [{ ...b, ...on(b), t, mark: markOf(t), told: told.has(r) }];
  });
  const own = rows.filter((r) => !r.told),
    keep = own.filter((r) => r.mark === "steady").length,
    lost = refs.length - rows.length,
    has = new Set(refs),
    stay = before.filter((r) => has.has(r)).length,
    gone = before.length - stay;
  return {
    rows,
    ...lacking(has),
    count: own.length,
    steady: keep,
    lost,
    stay,
    gone,
    title: before.length ? againLine(stay, gone) : headline(own.length + unknown + lost, keep),
  };
}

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
  )}${row("d-gone", "빠진 이름", gone)}${row("d-new", "새로 나온 이름", fresh)}${told.length ? row("d-told", "내가 알려 준 이름", told) : ""}</dl>`;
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
      const model = r && modelOf(x.text, r, b.names ?? [b.name]);
      return r ? [html`<li><span>${aiTag(x.ai).short}${model ? html`<small>${model}</small>` : ""}</span><q>${r}</q></li>`] : [];
    });
}

/** 지난번에 본 뒤로 달라진 점. 처음 온 사람에게는 한 주 전과 견준 것을 보인다. */
function sinceLine(d: Since, came: boolean, sample: boolean): Raw {
  const { all, again } = d.kept,
    then = md(d.then),
    now = md(d.now),
    moved = d.moved.length
      ? html`${d.moved.map((x, i) => html`${i ? ", " : ""}<b>${x.name}</b> ‘${MARK[x.was].word}’ → ‘${MARK[x.is].word}’`)}`
      : null;
  if (came && d.early)
    return html`<b>아직 새 기록이 나오기 전이에요.</b> 다음 기록은 월요일에 나옵니다. 지금은 ${now} 주까지의 기록이에요.`;
  // 예시는 지금 주의 답에서 이름을 뽑은 것이라, 그 주에 또 나왔다고 말하면 당연한 말이 된다.
  const score =
    !all || (sample && !came)
      ? ""
      : `${came ? `${then} 주에 남겨 둔 이름 ${all}개` : `${then} 주까지 꾸준히 나오던 이름 ${all}개`}${again === all ? "가 모두" : again ? ` 가운데 ${again}개가` : "는"} ${now} 주 답에${again ? "도 나왔어요. " : " 나오지 않았어요. "}`;
  return html`${score ? html`<b>${score}</b>` : ""}${moved ? html`${then} 주와 견주어 판정이 바뀐 이름: ${moved}.` : `${then} 주와 견주어 판정이 바뀐 이름은 없어요.`}`;
}

/** 받은 답의 글에 판정을 바로 표시한다. 예시는 서버가, 붙여 넣은 글은 브라우저가 채운다. */
export const aliases = (b: Brand): string[] =>
  [...new Set([b.name, ...(b.names ?? []), ...(b.members ?? []).map((x) => x.name)])].slice(0, 12);
/** 이 답에는 없지만, 그 AI에게 같은 질문을 매주 물었을 때 절반 넘게 나온 이름. 다시 물었으면 받았을 이름이다. */
export function extraNames(r: Replay | null, ai: string | undefined, have: ReadonlySet<string>): { name: string; hit: boolean[] }[] {
  return (r?.names ?? [])
    .flatMap((n) => {
      const w = have.has(n.ref) ? null : weeksOf(r, ai, n.ref);
      return w && w.said * 2 > w.of ? [{ name: n.name, hit: w.hit, said: w.said }] : [];
    })
    .sort((a, b) => b.said - a.said)
    .slice(0, 2)
    .map(({ name, hit }) => ({ name, hit }));
}

/** 이름 하나를 누르면 그 자리에서 펼쳐지는 것 */
function inside(b: Row, o: { v: CategoryView; m: Matrix; mine: number | null; my: string | null; tails: string[]; all: Named[] }): Raw {
  const { v, m, mine, my } = o,
    a = v.bundle.answers,
    f = b.field ?? b.j,
    words = wordsOn(b, a, o.tails, o.all, mine === null ? null : m.surfaces[mine]!.id);
  return html`<details class="more"><summary>AI들이 한 말</summary>${
    words.length
      ? html`<p class="quiet">같은 브랜드의 다른 모델 이야기일 수 있어요. 추천받은 모델이 맞는지 보세요.</p><ul class="quotes">${words.slice(0, 3)}</ul>${from(genrank.question(a!.slug), "이 질문의 답 원문", span(a!.week, a!.week))}`
      : a
        ? html`<p class="quiet">“${a.question}”의 최근 답에서는 이 이름을 두고 한 말을 찾지 못했어요.</p>`
        : ""
  }<p class="sum">${b.field ? `이 질문에서는 ${my ? "다른 " : ""}AI ${b.j.others.aisAsked}곳 중 ${b.j.others.ais}곳이 말했어요. ` : ""}‘${v.item.name}’ 질문 ${v.item.questions > 1 ? `${v.item.questions}가지를` : "을"} 모두 합치면 ${f.others.aisAsked}곳 중 ${f.others.ais}곳입니다.</p><p class="row-acts"><a href="/c/${v.item.key}/b/${encodeURIComponent(b.ref)}">${b.name}의 횟수와 순위 보기</a><a href="${genrank.brand(b.ref)}" rel="noopener" target="_blank">GenRank의 ${b.name} 기록</a></p></details>`;
}

function gapsBlock(c: Checked, my: string | null, src: Raw): Raw {
  if (!c.usual.length && !c.others.length) return html``;
  const list = (xs: Gap[]) =>
    html`<ul class="mini mini-wide">${xs.map((g) => html`<li>${drum(leftRate(g.t), g.b ? rate(g.b.j.others) : null)}<span><b>${g.name} ${g.mark === "steady" ? markTag(g.mark) : ""}</b><span>${g.t ? (g.t.said ? tallyText(g.t, my) : `${my ?? "AI들"}의 기록에는 없음`) : ""}${g.b ? `${g.t ? ", " : ""}${my ? "다른 " : ""}AI ${g.b.j.others.aisAsked}곳 중 ${g.b.j.others.ais}곳` : ""}</span></span></li>`)}</ul>`;
  return html`<section class="wrap" id="gaps"><h2>이 답에 없는 이름</h2>${c.usual.length ? html`<h3>${my ? `${my}에 다시 물으면 꾸준히 나오는 이름이에요` : "다시 물으면 꾸준히 나오는 이름이에요"}</h3>${list(c.usual)}` : ""}${c.others.length ? html`<h3>${my ? "다른 AI 여러 곳이 말하는 이름이에요" : "AI 여러 곳이 말하는 이름이에요"}</h3>${list(c.others)}` : ""}${src}</section>`;
}

/** 살 날까지 매주 알려 줄 횟수 */
const UNTIL: [number, string][] = [
  [0, "며칠 안에"],
  [2, "2주 안에"],
  [4, "한 달 안에"],
  [8, "아직 몰라요"],
];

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
  picked: Answers | null,
  o: {
    /** 물은 말을 고르지 않아 대표 질문으로 본 것 */ assumed: boolean;
    /** 지난번에 본 기록의 주 */ week: string | null;
    /** 예시: 받은 답이 곧 GenRank가 받은 답 */ sample: boolean;
  },
): Raw {
  const my = mine === null ? null : aiTag(m.surfaces[mine]!.name).short;
  const key = v.item.key,
    topic = v.item.name;
  const names = (...ms: Mark[]) => c.rows.filter((r) => !r.told && ms.includes(r.mark)).map((r) => r.name);
  const list = (xs: string[]) => xs.map(encodeURIComponent).join(",");
  const myTag = mine === null ? null : aiTag(m.surfaces[mine]!.name).tag;
  const asked = o.assumed ? undefined : picked?.slug;
  const to = (x: { ai?: string | null; refs?: string[]; q?: string } = {}) => {
    const ai = x.ai === undefined ? myTag : x.ai;
    return `/r?c=${encodeURIComponent(key)}${ai ? `&ai=${encodeURIComponent(ai)}` : ""}&b=${list(x.refs ?? refs)}${unknown ? `&u=${unknown}` : ""}${before.length ? `&p=${list(before)}${tellAll ? "&t=1" : ""}` : ""}${(x.q ?? asked) ? `&q=${encodeURIComponent((x.q ?? asked)!)}` : ""}`;
  };
  const tails = nameWords(topic),
    everyone = m.brands.flatMap((b) => (b.names ?? [b.name]).map((name) => ({ ref: b.ref, name }))),
    again = before.length > 0,
    rep = picked ? v.bundle.replay : null,
    myId = mine === null ? undefined : m.surfaces[mine]!.id,
    every = everyWeek(rep, myId),
    news = since(
      rep,
      myId,
      c.rows.filter((x) => !x.told),
      o.week,
    ),
    edition = rep?.weeks.at(-1) ?? "",
    shown = o.sample && picked && myId ? picked.answers.find((x) => x.id === myId) : undefined,
    goods = isGoods(key),
    chat = CHATS.find((x) => x.tag === myTag),
    here = to().slice("/r".length);
  const kept = names("steady"),
    split = names("comes"),
    shaky = names("once", "first", "none"),
    best = c.rows
      .filter((x) => !x.told && x.t && x.t.said > 0)
      .sort((x, y) => y.t!.said / y.t!.of - x.t!.said / x.t!.of)
      .slice(0, 2)
      .map((x) => x.name),
    rates = my && v.proof ? v.proof.groups : null,
    ask = [...split, ...shaky].filter((n) => kept.length > 0 || !best.includes(n)),
    lack = [...c.usual, ...c.others],
    missing = lack.map((g) => g.name),
    silent = c.usual.filter((g) => !before.includes(g.ref)).map((g) => g.name),
    had = new Set(before),
    twice = c.rows.filter((r) => had.has(r.ref) && r.mark === "steady").map((r) => r.name),
    still = c.usual.filter((g) => had.has(g.ref)).map((g) => g.name);
  const src = picked
    ? from(
        genrank.question(picked.slug),
        "이 질문 기록",
        span(every?.from ?? rep?.weeks[0] ?? m.from, every?.to ?? rep?.weeks.at(-1) ?? m.to),
      )
    : from(genrank.category(key), "이 분야 기록", span(m.from, m.to));
  const askLabel = chat ? (chat.fills ? `${chat.name}에 다시 묻기` : `되물을 말 복사하고 ${chat.name} 열기`) : "AI에 다시 묻기",
    askLink = (label: string) => html`<a class="go" href="#ask" ${chat ? html`data-chat="${chat.tag}"` : ""}>${label}</a>`;
  const searchy = my !== null && /브리핑|개요/.test(my),
    flip = every !== null && every.of >= 3,
    tracks: Track[] = c.rows.map((x) => ({ name: x.name, mark: x.mark, names: aliases(x), hit: weeksOf(rep, myId, x.ref)?.hit ?? null }));
  const how = c.rows.some((x) => x.t?.by === "month") ? ` 이 질문에 자주 나온 이름 열 개에 들지 않는 이름은 최근 4주만 셉니다.` : "";
  return html`<section class="verdict"><div class="wrap verdict-grid"><div class="v-top"><p class="crumb">${topic} 추천 답</p><h1 id="title" data-rows="${c.count + c.lost}" data-steady="${c.steady}" data-unknown="${unknown}" ${again ? html`data-stay="${c.stay}" data-gone="${c.gone}"` : ""}>${c.title}</h1>
${o.week && news ? html`<p class="news">${sinceLine(news, true, o.sample)}</p>` : ""}${again ? againList(m, c.rows, before) : ""}<ul class="todo">${
    again
      ? html`${twice.length ? html`<li><b>남겨 둘 이름</b> ${bolds(twice)}: 두 번 다 나왔고, 기록에서도 꾸준히 나오는 이름이에요.</li>` : ""}${still.length ? html`<li><b>아직 버리지 않을 이름</b> ${bolds(still)}: 이번에 빠졌지만 꾸준히 나오던 이름이에요.</li>` : ""}`
      : kept.length
        ? html`<li><b>남겨 둘 이름</b> ${bolds(kept)}: ${rates ? html`이런 이름은 <b>${percent(rates.steady)}%</b>가 다음 주에도 나왔어요.` : "네 번 물으면 세 번 이상 나왔어요."}</li>`
        : best.length
          ? html`<li><b>그나마 자주 나온 이름</b> ${bolds(best)}: 하나를 골라야 한다면 여기부터 값을 보세요.</li>`
          : ""
  }<li id="check" data-names="${JSON.stringify(ask)}" ${ask.length || unknown ? "" : html`hidden`}><b>한 번 더 물을 이름</b> <span>${bolds(ask)}${unknown ? `${ask.length ? ", " : ""}기록에 없는 이름 ${unknown}개` : ""}</span>${rates && split.length ? html`: 오락가락한 이름은 <b>${percent(rates.comes)}%</b>였어요.` : ""}</li>${c.lost ? html`<li><b>지금은 볼 수 없는 이름</b> ${c.lost}개: 이번 주 상위 이름에서 빠졌어요.</li>` : ""}${silent.length ? html`<li><b>이번에 빠진 이름</b> ${bolds(silent)}: 다시 물으면 꾸준히 나오던 이름이에요.</li>` : ""}</ul>
<div class="acts">${askLink(askLabel)}<button type="button" class="go go-b" id="share">함께 정할 사람에게 보내기</button></div>
<p class="say toast" id="say" role="status" aria-live="polite"></p></div>
<div class="answer"><div class="line-top"><details class="who" ${my ? "" : html`open`}><summary>${my ? `${my}의 답` : "어느 AI의 답인지 고르면, 이름이 언제 나왔는지 한 주씩 넘겨 볼 수 있어요"}</summary><nav class="picker" aria-label="답을 준 AI 고르기">${m.surfaces.map(
    (s, i) => {
      const a = aiTag(s.name);
      return html`<a data-keep href="${to({ ai: i === mine ? null : a.tag })}" ${i === mine ? html`aria-current="true"` : ""}>${a.short}</a>`;
    },
  )}</nav></details>${picked ? html`<details class="who"><summary>${o.assumed ? "무엇을 물었는지 몰라 대표 질문으로 봤어요: " : ""}“${picked.question}”</summary><nav class="picker" aria-label="물은 말 고르기">${(v.bundle.questions?.list ?? []).slice(0, 12).map((q) => html`<a data-keep href="${to({ q: q.slug })}" ${q.slug === picked.slug ? html`aria-current="true"` : ""}>${q.text}</a>`)}</nav></details>` : ""}</div>
${
  flip
    ? flipper(
        rep!.weeks.filter((_, i) => rep!.by[myId!]!.asked[i]),
        tracks,
        extraNames(rep, myId, new Set([...refs, ...before])),
        my!,
      )
    : ""
}
<div class="paper" id="paper" ${shown ? "" : html`hidden`}><h2>${shown ? `${my}가 ${md(picked!.week)} 주에 실제로 한 답` : "내가 받은 답"}</h2>${painted(shown?.text ?? "", tracks)}${paintKey}<p class="note">제품이 아니라 브랜드로 셌어요.</p></div></div>
<figure class="line"><p class="drum-key">왼쪽 북은 ${my ?? "내 AI"}, 오른쪽 북은 다른 AI들</p><ul id="lineup" data-week="${v.edition}" data-v="${JSON.stringify(Object.fromEntries(c.rows.map((x) => [x.name, x.mark])))}">${c.rows.map(
    (x) => {
      const buy = priceLink(x.name, topic, goods);
      return html`<li data-ref="${x.ref}" data-mark="${x.mark}" data-names="${JSON.stringify(aliases(x))}" ${x.t?.by === "weeks" ? html`data-hit="${x.t.hit!.map(Number).join("")}"` : ""}>${drum(leftRate(x.t), rate(x.j.others))}<b>${x.name}</b>${x.told ? html`<span class="tag tag-none">알려 준 이름</span>` : markTag(x.mark)}<span class="row-n">${x.t?.hit ? dots({ of: x.t.of, hit: x.t.hit }) : ""} ${tallyText(x.t, null)}<span class="sr">, ${my ? "다른 " : ""}AI ${x.j.others.aisAsked}곳 중 ${x.j.others.ais}곳이 말함</span></span>${html`<a class="buy" href="${buy.href}" rel="noopener" target="_blank">${buy.text}<span class="sr"> (${x.name})</span></a>`}${inside(x, { v, m, mine, my, tails, all: everyone })}</li>`;
    },
  )}</ul>${c.rows.length ? "" : html`<p class="lead">붙여 넣은 답의 이름이 ‘${topic}’ 상위 이름에 없습니다. 분야가 맞는지 아래에서 봐 주세요.</p>`}<figcaption>${src}<details class="how"><summary>점과 북은 무슨 뜻인가요?</summary><p>${picked ? (my ? `까만 점은 ${my}에게 같은 질문을 물은 주마다 이름이 나왔는지를 뜻해요. 네 번에 세 번 이상 나오면 ‘꾸준히 나와요’입니다.${how}` : "여러 AI에 같은 질문을 매주 물어 받은 답을 모두 합쳐, 그 가운데 몇 개에 나왔는지 셌어요. 위에서 어느 AI의 답인지 고르면 그 AI의 기록으로 다시 가려요.") : "이 분야의 주별 기록을 아직 받지 못했어요. 잠시 뒤에 다시 열면 채워집니다."} 왼쪽 북은 ${my ?? "내 AI"}가 거듭 말한 만큼, 오른쪽 북은 다른 AI들이 말한 만큼 커집니다. <a href="/about">기준 모두 보기</a></p><p>브랜드로 묶어 세었고, AI가 말한 횟수일 뿐 제품의 평가가 아닙니다.</p></details></figcaption></figure>
<div class="v-more">${
    news || (v.proof && picked)
      ? html`<div class="fact">${news && !o.week ? html`<p>${sinceLine(news, false, o.sample)}</p>` : ""}${v.proof && my ? html`<p class="all">${proofLine(v.proof)} <a href="/about#proof">어떻게 맞춰 봤나</a></p>` : ""}${src}</div>`
      : ""
  }<div class="when"><label for="until">언제 살 생각이세요?</label><select id="until">${UNTIL.map(([n, text]) => html`<option value="${n}" ${n === 4 ? html`selected` : ""}>${text}</option>`)}</select><a class="go go-b" data-ics href="/next.ics${here}&w=${edition}&n=4">월요일마다 달력 알림 받기</a><p id="until-say">GenRank는 매주 새로 잽니다. 달력 파일을 열어 넣어 두면, 새 기록이 나온 월요일 아침마다 알려 줘요. 알림의 주소를 열면 그사이 바뀐 이름이 맨 위에 나옵니다.</p></div></div>
</div></section>
<nav class="bar" aria-label="이어 하기">${askLink(chat && !chat.fills ? `복사하고 ${chat.name} 열기` : askLabel)}<a class="go go-b" data-ics href="/next.ics${here}&w=${edition}&n=4">달력 알림</a></nav>
<section class="wrap" id="unknown" hidden><h2>상위 이름에 없는 이름</h2><p class="lead">AI ${m.surfaces.length}곳이 지난 4주 동안 말한 ‘${topic}’ 상위 이름에 없습니다. 새 이름이거나, 다르게 적혔거나, 없는 이름일 수 있어요.</p><ul class="unknown" id="unknown-list"></ul></section>
${gapsBlock(c, my, src)}
<section class="ask" id="ask"><div class="wrap ask-grid"><div><h2>한 번 더 물어보세요</h2><p class="lead">가려낸 결과로 만든 질문입니다. 고쳐서 써도 돼요.${searchy ? ` ${my} 화면에서는 이어 묻기 어려우니, 쓰는 AI 대화창에 앞의 답과 함께 붙여 넣으세요.` : ""}</p><label class="sr" for="reask">되물을 말</label><textarea id="reask" rows="9" data-topic="${topic}" data-kept="${JSON.stringify(kept)}" data-split="${JSON.stringify(split)}" data-shaky="${JSON.stringify(shaky)}" data-missing="${JSON.stringify(missing)}">${reask({ topic, kept, split, shaky, missing, tell: false })}</textarea>${missing.length ? html`<label class="tick"><input type="checkbox" id="tell"> 이 답에 없는 이름도 알려 주고 묻기</label><p class="tick-note">알려 주면 AI가 그대로 받아 적기 쉬워서, 견줄 때 그 이름은 따로 셉니다.</p>` : ""}<div class="chats">${CHATS.map((x) => html`<a class="go${x.tag === myTag ? "" : " go-b"}" href="${x.open("")}" rel="noopener" target="_blank" data-chat="${x.tag}">${x.fills ? `${x.name}에 묻기` : `복사하고 ${x.name} 열기`}</a>`)}<button type="button" class="go go-b" data-copy>복사하기</button></div><p class="tick-note">ChatGPT와 Claude는 새 대화가 열립니다. 새 대화에는 앞의 답이 없으므로, 첫 줄에 추천받은 이름을 적어 넣어요. 쓰던 대화에서 물으려면 복사해서 붙여 넣으세요.</p></div>
<form id="again" data-refs="${refs.join(",")}" data-key="${key}" data-ai="${myTag ?? ""}"><h2>새 답을 받았다면</h2><p class="lead">여기에 붙여 넣으면 무엇이 남고 무엇이 바뀌었는지 견줘 드려요.</p><label class="sr" for="next">되물어 받은 새 답</label><textarea id="next" rows="9" maxlength="20000" placeholder="되물어 받은 새 답을 붙여 넣으세요."></textarea><div id="again-read" class="read" hidden></div><button type="submit" class="go">지난 답과 견주기</button><p class="say" id="again-say" role="status" aria-live="polite"></p></form></div></section>
<div class="wrap folds"><details class="rest"><summary>기록 더 보기: 주별 표, 참고한 곳, AI들의 답 원문</summary>${rep ? html`<details><summary>주마다 몇 번째로 나왔는지 표로 보기</summary>${replayBlock(rep, m, mine, [], new Set(refs), () => "", "내 답", true)}</details>` : ""}<details><summary>AI들이 참고한 곳</summary>${sourcesBlock(v.bundle.sources, topic, key)}</details><details><summary>AI들이 실제로 한 말</summary>${questionsBlock(key, v.bundle.questions?.list)}</details>${aiHelp}</details><details><summary>‘${topic}’ 이야기가 아닌가요?</summary><p>분야를 다시 고르면 같은 답으로 새로 가려냅니다.</p><form id="swap" class="search" data-refs="${refs.join(",")}"><label class="sr" for="swap-q">분야 이름</label><input id="swap-q" list="topics" autocomplete="off" placeholder="분야 이름" required><datalist id="topics"></datalist><button type="submit">바꾸기</button></form></details></div>
<section class="wrap">${basis({ from: m.from, to: m.to, old, key })}<p class="ends"><a href="/c/${key}">‘${topic}’ 전체 기록 보기</a><a href="/?again=1#tool">다른 답 가려내기</a></p></section>`;
}
