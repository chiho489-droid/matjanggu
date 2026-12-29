import { aiTag } from "../ai.ts";
import { MARK } from "../domain/again.ts";
import { percent } from "../domain/proof.ts";
import { weeksOf } from "../domain/repeat.ts";
import { genrank } from "../links.ts";
import type { Front } from "../shelf.ts";
import { html, raw, type Raw } from "./html.ts";
import { flipper, from, md, painted, paintKey, proofBlock, span, WHY, type Track } from "./parts.ts";
import { aliases, extraNames } from "./result.ts";

/** 장구. 첫 화면의 답 종이 위에 얹는다. */
const bigDrum = raw(`<svg class="hero-drum" viewBox="0 0 560 380" aria-hidden="true" focusable="false">
<path fill="#d3341f" d="M286 172C200 168 122 92 70 26v328c52-66 130-142 216-146z"/><path fill="#a82413" d="M286 190c-86 4-164 66-216 130v34c52-66 130-142 216-146z"/>
<path fill="#1f4fbf" d="M286 172c86-4 164-80 216-146v328c-52-66-130-142-216-146z"/><path fill="#163c96" d="M286 190c86 4 164 66 216 130v34c-52-66-130-142-216-146z"/>
<g fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" opacity=".92"><path d="M70 40 502 118 70 196 502 262 70 340"/><path d="M502 40 70 118 502 196 70 262 502 340"/></g>
<ellipse cx="70" cy="190" rx="38" ry="164" fill="#fff"/><ellipse cx="70" cy="190" rx="38" ry="164" fill="none" stroke="#a82413" stroke-width="9"/><ellipse cx="502" cy="190" rx="38" ry="164" fill="#fff"/><ellipse cx="502" cy="190" rx="38" ry="164" fill="none" stroke="#163c96" stroke-width="9"/>
<rect x="272" y="166" width="28" height="48" rx="6" fill="#16130d"/></svg>`);

const demoHref = (d: NonNullable<Front["demo"]>): string =>
  `/r?c=${encodeURIComponent(d.key)}${d.surface < 0 ? "" : `&ai=${encodeURIComponent(aiTag(d.ai).tag)}`}&b=${d.rows.map((r) => encodeURIComponent(r.ref)).join(",")}&q=${encodeURIComponent(d.slug)}&e=1`;

export function homeBand(f: Front, mock: boolean): Raw {
  return html`<section class="hero"><div class="wrap hero-grid"><div class="hero-say"><p class="crumb">AI 추천 답 가려내기</p><h1>AI가 골라 준 그 물건,<br>다음 주에도 추천할까?</h1>
<p>사기 전에 AI의 추천 답을 붙여 넣으세요. <b>매주 다시 물어도 꾸준히 나오는 이름</b>과 어쩌다 나온 이름을 가려 드려요.</p><div class="last" id="history" data-edition="${f.status.edition ?? ""}" hidden><h2>지난번에 가려낸 이름</h2><ul class="past" id="past"></ul></div></div>
<form id="tool" class="tool" novalidate>
<div class="label-row"><label for="answer">AI가 추천해 준 답</label><button class="link" type="button" id="paste" hidden>붙여 넣기</button></div>
<textarea id="answer" name="answer" rows="7" maxlength="20000" placeholder="ChatGPT, Gemini 같은 AI에게 받은 답을 그대로 붙여 넣으세요."></textarea>
<div class="tool-row"><div><label for="ai">어느 AI의 답인가요?</label><select id="ai" name="ai"><option value="">잘 모르겠어요</option>${f.surfaces.map(
    (s) => {
      const a = aiTag(s.name);
      return html`<option value="${a.tag}">${a.short}</option>`;
    },
  )}</select></div>
<div><label for="topic">무엇에 대한 답인가요?</label><input id="topic" name="topic" list="topics" autocomplete="off" placeholder="비워 두면 알아서 찾아요"><datalist id="topics"></datalist></div></div>
<div class="two-go"><button class="go" type="submit">이름 가려내기</button>${f.demo ? html`<a class="go go-b" href="${demoHref(f.demo)}">예시 결과 보기</a>` : ""}</div>
<p class="tool-foot"><span>글은 이 기기 안에서만 읽어요.</span>${f.demo ? html`<button class="link" type="button" id="sample">예시 답을 칸에 넣기</button>` : ""}</p>
<p id="say" class="say" role="status" aria-live="polite"></p><div id="choices" class="choices" hidden></div><div id="read" class="read" hidden></div>
<noscript><p class="say">가려내려면 자바스크립트가 필요합니다. <a href="/c">분야별 기록</a>은 그대로 볼 수 있어요.</p></noscript>
</form>${f.demo ? demoBlock(f.demo, mock) : bigDrum}${proofCard(f)}</div></section>`;
}

/** 첫 장면: 한 AI가 실제로 한 답에 판정을 칠하고, 같은 질문을 물은 주를 한 주씩 넘긴다. */
function demoBlock(d: NonNullable<Front["demo"]>, mock: boolean): Raw {
  const ai = aiTag(d.ai).short,
    id = d.surfaces[d.surface]?.id,
    one = id ? d.replay?.by[id] : undefined,
    weeks = one ? d.replay!.weeks.filter((_, i) => one.asked[i]) : [],
    tracks: Track[] = d.rows.map((x) => ({
      name: x.name,
      mark: x.mark,
      names: aliases(x),
      hit: weeksOf(d.replay, id, x.ref)?.hit ?? null,
    }));
  return html`<div class="answer demo" id="demo">${bigDrum}<h2>${ai}의 ${mock ? "(지어낸) " : "실제 "}답을 칠해 봤어요</h2><p class="ask-line">“${d.question}”에 ${md(d.to)} 주에 한 답</p>${weeks.length >= 3 ? flipper(weeks, tracks, extraNames(d.replay, id, new Set(d.rows.map((x) => x.ref))), ai) : ""}${painted(d.text, tracks)}${paintKey}${from(genrank.question(d.slug), "이 질문 기록", weeks.length ? span(weeks[0]!, weeks.at(-1)!) : span(d.from, d.to))}<p class="after"><a class="go go-b" href="${demoHref(d)}">이 답의 결과 모두 보기</a></p></div>`;
}

/** 제목의 물음에 대한 답. 지난 기록으로 맞춰 본 숫자이고, 매주 다시 셈한다. */
function proofCard(f: Front): Raw {
  const p = f.proof;
  if (!p) return html``;
  return html`<div class="proof" id="proof"><h2>받은 답에 있던 이름, 다음 주에도 나왔나</h2><p>${p.lately.all ? html`<b>이번 주 성적: 꾸준하다고 본 이름 ${p.lately.all}개 중 ${p.lately.again}개(${percent(p.lately)}%)가 ${md(p.to)} 주에도 나왔어요.</b> ` : ""}질문 ${p.questions}개를 여러 주에 걸쳐 맞춰 본 값은 아래와 같아요.</p>${proofBlock(p)}<p class="note">셈은 맞장구가 했고 새 주마다 다시 해요. <a href="/about#proof">어떻게 셌나, 어느 질문인가</a></p>${from(f.demo ? genrank.question(f.demo.slug) : "https://www.genrank.com/ko-kr", "주별 기록(예: 칠한 답의 질문)", span(p.from, p.to))}</div>`;
}

/** 매주 달라지는 것: 이번 주에 판정이 바뀐 이름 */
function newsSection(f: Front): Raw {
  if (!f.news.length) return html``;
  return html`<section class="wrap" id="news"><h2>이번 주에 판정이 바뀐 이름</h2><p class="lead">${md(f.status.edition)} 주 측정이 더해지면서 달라졌어요. 다음 기록은 월요일에 나옵니다.</p><ul class="news-list">${f.news.map((x) => html`<li><span>${x.topic}, ${aiTag(x.ai).short}</span><span><a href="/c/${x.key}/b/${encodeURIComponent(x.ref)}">${x.name}</a> ‘${MARK[x.was].word}’ → ‘${MARK[x.is].word}’</span><a class="src-link" href="${genrank.question(x.slug)}" rel="noopener" target="_blank">GenRank 기록<span class="sr"> (${x.topic})</span></a></li>`)}</ul></section>`;
}

export function homeBody(f: Front): Raw {
  return html`${
    f.demo
      ? ""
      : html`<section class="wrap"><div class="notice">${f.status.paused ? html`<h2>${WHY[f.status.paused]!.title}</h2><p>${WHY[f.status.paused]!.body}</p>` : html`<h2>첫 자료를 받는 중이에요</h2><p>1분쯤 뒤에 다시 열면 채워져 있습니다.</p>`}</div></section>`
  }${newsSection(f)}
<section class="wrap find"><h2>붙여 넣을 답이 아직 없다면</h2><p class="lead">사려는 것을 찾아, 매주 물어도 자주 나온 이름을 먼저 보세요.${f.total ? ` GenRank가 매주 재는 ${f.total}개 분야가 있어요.` : ""}</p>
<form class="search" action="/c" method="get" role="search"><label class="sr" for="q">분야 이름</label><input id="q" name="q" type="search" placeholder="예: 정수기" minlength="2" maxlength="40" required><button type="submit">찾기</button></form>
${f.shelf.length ? html`<ul class="chips">${f.shelf.slice(0, 12).map((s) => html`<li><a href="/c/${s.key}">${s.name}</a></li>`)}</ul>` : ""}</section>`;
}
