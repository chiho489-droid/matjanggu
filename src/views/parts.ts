import { aiTag } from "../ai.ts";
import { MARK, type Mark, type Tally } from "../domain/again.ts";
import { digest, plainText, spots, type Spot } from "../domain/paper.ts";
import { ofTen, type Group, type Proof } from "../domain/proof.ts";
import { OFTEN, type Judged, type Side, type Surface } from "../domain/verdict.ts";
import type { History, Matrix, Question, Replay } from "../genrank.ts";
import { genrank } from "../links.ts";
import { html, raw, type Raw } from "./html.ts";

const n1 = (x: number): string => (Math.round(x * 10) / 10).toString();

/**
 * 장구 한 개. 왼쪽 북면의 크기 = 내 AI가 이 이름을 말한 정도, 오른쪽 = 다른 AI들이 말한 정도.
 * null이면 모르는 것이라 점선으로, 0이면 북면 없이 채만 남긴다. 북면의 넓이가 횟수를 따르게 하고, 답 절반에 나오면 가장 크다.
 */
export function drum(left: number | null, right: number | null, size: "s" | "l" = "s"): Raw {
  const size01 = (r: number) => Math.sqrt(Math.min(1, r * 2)),
    half = (r: number) => 3 + size01(r) * 29;
  const cone = (r: number | null, x: number, cls: string): string => {
    if (r === null) return `<ellipse class="d-unknown" cx="${x}" cy="32" rx="6" ry="18"/>`;
    if (r <= 0) return `<path class="${cls} d-rod" d="M66 32H${x}"/><circle class="${cls} d-none" cx="${x}" cy="32" r="3.5"/>`;
    const h = half(r),
      y0 = n1(32 - h),
      y1 = n1(32 + h);
    return `<path class="${cls}" d="M66 29.5C${x < 66 ? 50 : 82} 29 ${x < 66 ? 38 : 94} ${n1(32 - h * 0.62)} ${x} ${y0}V${y1}C${x < 66 ? 38 : 94} ${n1(32 + h * 0.62)} ${x < 66 ? 50 : 82} 35 66 34.5Z"/><ellipse class="${cls} d-head" cx="${x}" cy="32" rx="${n1(1.5 + size01(r) * 7)}" ry="${n1(h)}"/>`;
  };
  return raw(
    `<svg class="drum drum-${size}" viewBox="0 0 132 64" aria-hidden="true" focusable="false">${cone(left, 16, "d-mine")}${cone(right, 116, "d-others")}<rect class="d-waist" x="63" y="27" width="6" height="10" rx="1.5"/></svg>`,
  );
}

export const rate = (s: Side | null): number | null => (s && s.asked > 0 ? s.said / s.asked : null);

/** "23개" 또는 "적어도 23개". 브랜드로 묶은 횟수는 겹칠 수 있어 정확히 말하지 않는다. */
export const times = (n: number, least?: boolean, of = Infinity): string => `${least && n > 0 && n < of ? "적어도 " : ""}${n}개`;

/** 왼쪽 북: 거듭 나온 만큼. 북은 절반에서 가장 크므로 반으로 줄여 넣는다. */
export const leftRate = (t: Tally | null): number | null => (t ? t.said / t.of / 2 : null);

export const markTag = (m: Mark): Raw => html`<span class="tag tag-${m}">${MARK[m].word}</span>`;

/** 검산을 한 문장으로 */
export const proofLine = (p: Proof): string =>
  `지난 기록으로 맞춰 보면, 받은 답에서 꾸준히 나오던 이름은 10개 중 ${ofTen(p.groups.steady)}개, 오락가락하던 이름은 ${ofTen(p.groups.comes)}개, 어쩌다 나온 이름은 ${ofTen(p.groups.once)}개가 다음 주에도 나왔어요.`;

const TEN: [Group, string][] = [
  ["steady", "꾸준히 나오던 이름"],
  ["comes", "오락가락하던 이름"],
  ["once", "어쩌다 나온 이름"],
  ["first", "기록에 없던 이름"],
];
/** 열 개면 몇 개가 다시 나왔나를 북 열 개로 보인다. */
export function proofBlock(p: Proof, full = false): Raw {
  return html`<ul class="tens">${TEN.map(([k, label]) => {
    const g = p.groups[k],
      n = ofTen(g);
    return g.all < 20
      ? ""
      : html`<li><b>${label}</b>${raw(
          `<svg viewBox="0 0 200 20" aria-hidden="true" focusable="false">${Array.from({ length: 10 }, (_, i) => `<circle class="${i < n ? "on" : "off"}" cx="${i * 20 + 10}" cy="10" r="7.6"/>`).join("")}</svg>`,
        )}<span>10개 중 ${n}개${full ? html` <small>${g.all}개 중 ${g.again}개</small>` : ""}</span></li>`;
  })}</ul>`;
}

const DOT: Record<string, string> = {
  often: '<circle cx="8" cy="8" r="6.5"/>',
  some: '<circle class="ring" cx="8" cy="8" r="5.75"/><path d="M8 2.25a5.75 5.75 0 0 1 0 11.5z"/>',
  none: '<circle class="ring" cx="8" cy="8" r="5.75"/>',
  unasked: '<path class="ring" d="M4 8h8"/>',
};
export const mark = (v: string): Raw =>
  raw(`<svg class="mark mark-${v}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${DOT[v] ?? ""}</svg>`);

/** AI마다 몇 번 물어 몇 번 말했나 */
export function voices(surfaces: Surface[], asked: number[], said: number[], j: Judged, mine: number | null, least = false): Raw {
  return html`<ul class="voices">${surfaces.map((s, i) => html`<li class="${i === mine ? "is-mine" : ""}">${mark(j.voices[i]!)}<span class="v-ai">${aiTag(s.name).short}</span><span class="v-n">${asked[i]! > 0 ? html`<span class="sr">답 ${asked[i]}개 중 ${times(said[i]!, least)}</span><span aria-hidden="true">${said[i]}/${asked[i]}</span>` : "답 없음"}</span></li>`)}</ul>`;
}

export const markKey = html`<p class="key"><span>${mark("often")} 답 ${Math.round(1 / OFTEN)}개 중 1개 이상에 나옴</span><span>${mark("some")} 가끔 나옴</span><span>${mark("none")} 안 나옴</span></p>`;

/** 판정 옆에 한 줄로: AI마다 자주, 가끔, 안 나옴 */
export const strip = (j: Judged): Raw => html`<span class="strip">${j.voices.map((v) => mark(v))}</span>`;

/** 주마다 한 칸. 10위 안에 든 주를 채운다. */
export function steady(ranks: (number | null)[] | undefined, h: Pick<History, "weeks" | "cut">, many = false, brief = false): Raw | null {
  if (!ranks?.length) return null;
  const w = 14,
    n = ranks.length;
  const inTop = ranks.filter((r) => r !== null && r <= 10).length;
  const last = ranks.at(-1);
  const boxes = ranks
    .map(
      (r, i) =>
        `<rect class="${r !== null && r <= 10 ? "on" : "off"}" x="${i * w}" y="1" width="11" height="14" rx="2"><title>${md(h.weeks[i] ?? "")} 주: ${r === null ? "순위 밖" : `${r}위`}</title></rect>`,
    )
    .join("");
  return html`<div class="steady"><svg viewBox="0 0 ${n * w} 16" width="${n * w}" height="16" role="img" aria-label="최근 ${n}주 가운데 ${inTop}주 10위 안">${raw(boxes)}</svg><span>${brief ? "" : "GenRank 순위"}${many && !brief ? "(묶은 이름 가운데 가장 높은 것)" : ""}${brief ? "" : ": "}최근 ${n}주 가운데 <b>${inTop}주</b> 10위 안${html`, ${md(h.weeks.at(-1) ?? null)} 주 ${last ? `${last}위` : "순위 밖"}`}${n > 1 ? html` (${n - 1}주 전에는 ${ranks[0] ? `${ranks[0]}위` : "순위 밖"})` : ""}</span>${h.cut && !brief ? html` <span class="note">그 앞 주는 재는 방법이 달라 잇지 않았어요.</span>` : ""}</div>`;
}

/** 같은 질문을 매주 다시 물었을 때 이름이 어떻게 드나드는지. 답 하나가 제비 한 번이라는 것을 눈으로 보인다. */
export function replayBlock(
  r: Replay | null,
  m: Pick<Matrix, "surfaces">,
  mine: number | null,
  questions: Question[],
  have: ReadonlySet<string>,
  link: (slug: string) => string,
  whose = "내 답",
  alone = false,
): Raw {
  if (!r) return html``;
  const at =
    mine ??
    Math.max(
      0,
      m.surfaces.findIndex((s) => /gpt/i.test(s.name)),
    );
  const s = m.surfaces[at],
    one = s && r.by[s.id];
  const weeks = one ? one.asked.flatMap((x, i) => (x ? [i] : [])) : [];
  if (!s || !one || weeks.length < 3) return html``;
  const ai = aiTag(s.name).short,
    text = questions.find((q) => q.slug === r.slug)?.text;
  const rows = r.names
    .flatMap((n) => {
      const o = one.order[n.ref];
      return o ? [{ ...n, o, times: weeks.filter((w) => o[w] !== null).length }] : [];
    })
    .sort((a, b) => b.times - a.times);
  const always = rows.filter((x) => x.times === weeks.length).length;
  if (!rows.length) return html``;
  return html`<section class="wrap" id="replay"><h2>${ai}에게 같은 질문을 매주 한 번씩 물었더니</h2><p class="lead">${text ? html`질문은 “${text}”입니다. ` : ""}이 질문에 자주 나오는 이름 ${rows.length}개 가운데 ${always ? html`<b>${weeks.length}주 내내 나온 이름은 ${always}개</b>${always < rows.length / 2 ? "뿐이에요" : "예요"}` : html`<b>한 주도 빠지지 않은 이름은 없어요</b>`}.${mine === null ? ` 답을 준 AI를 고르지 않아 ${ai}의 기록을 보여 드려요.` : ""}</p>${questions.length > 1 ? html`<details class="who"><summary>다른 질문으로 보기 (${Math.min(12, questions.length)}개)</summary><nav class="picker" aria-label="다른 질문으로 보기">${questions.slice(0, 12).map((q) => html`<a data-keep="replay" href="${link(q.slug)}#replay" ${q.slug === r.slug ? html`aria-current="true"` : ""}>${q.text}</a>`)}</nav></details>` : ""}
<div class="scroll" tabindex="0" role="region" aria-label="${ai}의 주별 답에 나온 이름 표"><table class="replay"><thead><tr><th scope="col">이름</th>${weeks.map((w) => html`<th scope="col">${mdShort(r.weeks[w]!)}</th>`)}</tr></thead><tbody>${rows.map(
    (x) =>
      html`<tr class="${have.has(x.ref) ? "mine" : ""}"><th scope="row">${x.name}${have.has(x.ref) ? html`<span class="sr"> (${whose}에 있음)</span>` : ""}</th>${weeks.map(
        (w) => {
          const k = x.o[w];
          return k === null || k === undefined
            ? html`<td><span class="sr">안 나옴</span></td>`
            : html`<td><span class="hit">${k > 0 ? k : "●"}</span></td>`;
        },
      )}</tr>`,
  )}</tbody></table></div>
${from(genrank.question(r.slug), "이 질문 기록", span(r.weeks[weeks[0]!]!, r.weeks[weeks.at(-1)!]!))}<p class="note">숫자는 그 주의 답에서 이름이 나온 차례입니다. 빈칸은 그 주의 답에서 뽑힌 이름에 없는 주예요. 답을 받지 못했거나 이름이 하나도 뽑히지 않은 주는 뺐어요.${have.size ? ` 붉은 줄은 ${whose}에 있는 이름입니다.` : ""}${alone ? "" : " 이 화면의 다른 횟수는 이 분야의 질문을 모두 합친 것이고, 이 표는 그중 질문 하나만 본 것입니다."} 그사이 검색 결과나 AI가 바뀐 영향도 들어 있어요. GenRank가 묻는 AI가 새 버전으로 바뀌었으면 바뀐 뒤의 주만 셉니다. GenRank가 매주 한 번씩 물은 기록이며, 이 질문에서 가장 자주 나온 이름 10개까지만 보고 제품 이름은 브랜드로 묶어서, 차례가 건너뛰기도 합니다.</p></section>`;
}

/** 이름만으로는 무엇인지 알기 어려운 AI들 */
export const aiHelp = html`<details class="help"><summary>네이버 브리핑, 구글 AI 개요는 무엇인가요?</summary><p>네이버 브리핑과 구글 AI 개요는 검색 결과 맨 위에 뜨는 AI의 요약 답이고, 네이버 AI탭은 네이버에서 AI와 대화하는 화면입니다. 네이버와 구글의 AI는 둘씩 들어 있으니, ‘여러 곳’이 모두 다른 회사라는 뜻은 아닙니다. AI가 답을 내지 않은 때는 세지 않아서, 받은 답의 수가 AI마다 다를 수 있어요.</p></details>`;

const TYPE: Record<string, string> = {
  portal: "포털",
  social: "블로그·SNS",
  community: "커뮤니티",
  directory: "리뷰·예약 서비스",
  shopping: "쇼핑몰",
  media: "언론",
  reference: "사전",
  public: "공공기관",
  other: "그 밖의 사이트",
};
export const typeName = (t: string): string => TYPE[t] ?? "그 밖의 사이트";

/** 2026-12-27 → 12월 27일 */
export const md = (d: string | null): string => {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(d ?? "");
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : "";
};

const mdShort = (d: string): string => {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(d);
  return m ? `${Number(m[1])}/${Number(m[2])}` : "";
};

/** "12월 6일~27일 주" */
export function span(from: string | null, to: string | null): string {
  if (!to) return "";
  if (!from || from === to) return `${md(to)} 주`;
  return from.slice(0, 7) === to.slice(0, 7) ? `${md(from)}~${Number(to.slice(8, 10))}일 주` : `${md(from)}~${md(to)} 주`;
}

/** 숫자가 온 GenRank 화면과 잰 주. 숫자가 나오는 곳마다 붙인다. */
export const from = (href: string, what: string, when: string): Raw =>
  html`<p class="from">출처: <a href="${href}" rel="noopener" target="_blank">GenRank.com의 ${what}</a>${when ? html`, ${when} 측정` : ""}</p>`;

/** 주마다 한 칸: 그 주의 답에 이름이 나왔으면 채운다. */
export function dots(w: { of: number; hit: boolean[] | null }): Raw {
  return raw(
    `<svg class="dots" viewBox="0 0 ${w.of * 11} 10" width="${w.of * 11}" height="10" aria-hidden="true" focusable="false">${(w.hit ?? []).map((x, i) => `<circle class="${x ? "on" : "off"}" cx="${i * 11 + 5}" cy="5" r="3.6"/>`).join("")}</svg>`,
  );
}

export function basis(o: { from: string | null; to: string | null; old: boolean; key: string }): Raw {
  return html`<p class="basis">${o.old ? html`<b>지난 자료입니다.</b> 새 주 자료를 받는 중이라 ` : ""}${o.from && o.to && o.from !== o.to ? html`${md(o.from)} 주부터 ${md(o.to)} 주까지` : html`${md(o.to)} 주에`} 받은 AI들의 답을 센 것입니다. 제품을 브랜드로 묶고 판정을 붙인 것은 맞장구입니다. <b>출처: GenRank.com</b> <a href="${genrank.category(o.key)}" rel="noopener">GenRank에서 이 분야 보기</a></p>`;
}

export const WHY: Record<string, { title: string; body: string }> = {
  limit: {
    title: "지금은 새 자료를 더 받을 수 없어요",
    body: "GenRank에 물을 수 있는 횟수를 잠시 다 썼습니다. 이미 받아 둔 분야는 바로 볼 수 있어요.",
  },
  key: { title: "GenRank 자료를 받지 못하고 있어요", body: "운영자가 고쳐야 하는 문제입니다. 이미 받아 둔 분야는 볼 수 있어요." },
  missing: { title: "찾는 자료가 없어요", body: "주소가 바뀌었거나, GenRank가 아직 재지 않은 분야입니다." },
  down: { title: "GenRank가 지금 답하지 않아요", body: "잠시 뒤에 다시 열어 주세요. 이미 받아 둔 분야는 바로 볼 수 있어요." },
  shape: {
    title: "받은 자료를 읽지 못했어요",
    body: "GenRank의 자료 형식이 바뀐 것 같습니다. 잘못된 숫자를 보여 드리지 않으려고 멈췄습니다.",
  },
};

/** 받은 답에서 이름이 든 줄만 뽑아 판정을 칠한다. 한 주씩 넘기면 이름이 켜지고 꺼진다(client/play.ts). */
export interface Track {
  name: string;
  mark: Mark;
  names: string[];
  hit: boolean[] | null;
}
const paint = (row: Spot[], tracks: Track[]): Raw =>
  html`${row.map((x) => (x.i === null ? x.text : html`<mark class="k k-${tracks[x.i]!.mark}" data-i="${x.i}">${x.text}</mark>`))}`;
export const paintKey = html`<p class="paper-key"><span class="k k-steady">꾸준히 나온 이름</span> <span class="k k-comes">오락가락한 이름</span> <span class="k k-once">어쩌다 나온 이름</span> <span class="k k-first">기록에 없는 이름</span></p>`;
export function painted(text: string, tracks: Track[]): Raw {
  const names = tracks.map((x) => x.names),
    short = digest(text, names);
  return html`<div class="paper-text" id="paper-text">${short.map((row) => html`<p>${paint(row, tracks)}</p>`)}</div><details class="paper-all"><summary>글 전체 보기</summary><div class="paper-full" id="paper-full">${paint(spots(plainText(text), names), tracks)}</div></details>`;
}
/** 넘겨 보기의 단추와 이름 조각. extra: 이 답에는 없지만 그 AI가 자주 말한 이름 */
export function flipper(weeks: string[], tracks: Track[], extra: { name: string; hit: boolean[] }[], ai: string): Raw {
  const bits = (h: boolean[] | null): string => (h ?? []).map(Number).join("");
  return html`<div class="flip" id="flip-box" data-ai="${ai}" data-weeks="${JSON.stringify(weeks.map((w) => md(w)))}" data-tracks="${JSON.stringify(tracks.map((x) => ({ name: x.name, hit: bits(x.hit) })))}" data-extra="${JSON.stringify(extra.map((x) => ({ name: x.name, hit: bits(x.hit) })))}"><p id="flip-say" class="flip-say" role="status" aria-live="polite">${ai}에게 같은 질문을 ${weeks.length}주 동안 물었을 때, 이 이름들이 나왔을까요?</p><ul class="chips-now" id="flip-names" aria-hidden="true">${tracks.filter((x) => x.hit).map((x) => html`<li>${x.name}</li>`)}${extra.map((x) => html`<li class="extra">${x.name}</li>`)}</ul>${
    tracks.some((x) => !x.hit)
      ? html`<p class="note">${tracks
          .filter((x) => !x.hit)
          .map((x) => x.name)
          .join(", ")}: 주별 기록이 없어 넘기지 못해요.</p>`
      : ""
  }<button type="button" class="go go-b" id="flip" hidden>${weeks.length}주를 한 주씩 넘겨 보기</button></div>`;
}
