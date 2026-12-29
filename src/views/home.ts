import { aiTag } from "../ai.ts";
import type { Front } from "../shelf.ts";
import { html, raw, type Raw } from "./html.ts";
import { tallyText } from "../domain/again.ts";
import { everyWeek } from "../domain/repeat.ts";
import { genrank } from "../links.ts";
import { dots, drum, from, leftRate, markTag, md, proofBlock, rate, replayBlock, span, WHY } from "./parts.ts";

/** 첫 화면의 큰 장구. 붙여 넣는 칸이 왼쪽 북면을 덮는다. */
const bigDrum = raw(`<svg class="hero-drum" viewBox="0 0 560 380" aria-hidden="true" focusable="false">
<path fill="#d3341f" d="M286 172C200 168 122 92 70 26v328c52-66 130-142 216-146z"/><path fill="#a82413" d="M286 190c-86 4-164 66-216 130v34c52-66 130-142 216-146z"/>
<path fill="#1f4fbf" d="M286 172c86-4 164-80 216-146v328c-52-66-130-142-216-146z"/><path fill="#163c96" d="M286 190c86 4 164 66 216 130v34c-52-66-130-142-216-146z"/>
<g fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" opacity=".92"><path d="M70 40 502 118 70 196 502 262 70 340"/><path d="M502 40 70 118 502 196 70 262 502 340"/></g>
<ellipse cx="70" cy="190" rx="38" ry="164" fill="#fff"/><ellipse cx="70" cy="190" rx="38" ry="164" fill="none" stroke="#a82413" stroke-width="9"/><ellipse cx="502" cy="190" rx="38" ry="164" fill="#fff"/><ellipse cx="502" cy="190" rx="38" ry="164" fill="none" stroke="#163c96" stroke-width="9"/>
<rect x="272" y="166" width="28" height="48" rx="6" fill="#16130d"/></svg>`);

const demoHref = (d: NonNullable<Front["demo"]>): string =>
  `/r?c=${encodeURIComponent(d.key)}${d.surface < 0 ? "" : `&ai=${encodeURIComponent(aiTag(d.ai).tag)}`}&b=${d.rows.map((r) => encodeURIComponent(r.ref)).join(",")}&q=${encodeURIComponent(d.slug)}`;

export function homeBand(f: Front): Raw {
  return html`<section class="hero"><div class="wrap hero-grid"><div class="hero-say"><h1>AI가 골라 준 그 물건,<br>다음 주에도 추천할까?</h1>
<p>사기 전에 AI의 추천 답을 붙여 넣으세요. <b>매주 다시 물어도 늘 나오는 이름</b>과 이번에만 나온 이름을 가려 드려요.</p></div>
<form id="tool" class="tool" novalidate>
<label for="answer">AI가 추천해 준 답</label>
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
</form>${factBlock(f)}</div></section>`;
}

/** 제목의 물음에 대한 답. 지난 기록으로 맞춰 본 숫자이고, 매주 다시 셈한다. */
function factBlock(f: Front): Raw {
  const p = f.proof;
  if (!p) return bigDrum;
  return html`<div class="proof">${bigDrum}<h2>지난 기록으로 맞춰 봤어요</h2><p>${md(p.until)} 주까지 나온 모습으로 나눠 두고, 다음 주인 ${md(p.week)} 주 답에도 나왔는지 셌습니다.</p>${proofBlock(p)}<p class="from">질문 ${p.questions}개를 AI마다 센 값. 셈: 맞장구, <a href="https://www.genrank.com/ko-kr" rel="noopener" target="_blank">자료: GenRank.com</a>. <a href="/about#proof">어떻게 셌나</a></p></div>`;
}

/** AI 답 하나를 가려 보인다. 붙여 넣기 전에 무엇을 얻는지 알 수 있게. */
function demoBlock(d: NonNullable<Front["demo"]>, mock: boolean): Raw {
  const ai = aiTag(d.ai),
    n = d.rows.length;
  const keep = d.rows.filter((r) => r.mark === "steady").length,
    w = everyWeek(d.replay, d.surfaces[d.surface]?.id);
  const title = keep === n ? `이 답에서는 ${n}개를 모두 남겨요` : `이 답에서는 ${keep}개를 남기고, ${n - keep}개를 다시 물어요`;
  return html`<section class="wrap"><h2>${title}</h2><p class="lead">${ai.short}에게 “${d.question}”라고 물어 받은 ${mock ? "(지어낸)" : "실제"} 답 하나를 가려낸 예입니다.</p>
<ul class="mini mini-wide">${d.rows.map((r) => html`<li>${drum(leftRate(r.t), rate(r.j.others))}<span><b>${r.name} ${markTag(r.mark)}</b><span>${r.t?.hit ? dots({ of: r.t.of, hit: r.t.hit }) : ""} ${tallyText(r.t, null)}</span></span></li>`)}</ul>${from(genrank.question(d.slug), "이 질문 기록", w ? span(w.from, w.to) : span(d.from, d.to))}
<p class="note">왼쪽 북은 ${ai.short}가 거듭 말한 만큼, 오른쪽 북은 다른 AI들이 말한 만큼 커집니다. AI가 말한 횟수일 뿐, 회사나 제품의 평가가 아닙니다.</p><p><a class="go go-a go-b" href="${demoHref(d)}">이 결과에서 이어 하기</a></p></section>`;
}

/**
 * 같은 질문에 한 AI가 주마다 실제로 한 답을 한 장씩 넘겨 본다. 누를 때마다 내내 남은 이름이 줄어든다.
 * 자바스크립트가 없으면 모든 주를 담은 표가 대신 보인다.
 */
function drawBlock(d: NonNullable<Front["demo"]>): Raw {
  const at = d.surface,
    r = d.replay,
    s = d.surfaces[at],
    one = s && r?.by[s.id];
  if (!r || !one) return html``;
  const weeks = one.asked.flatMap((x, i) => (x ? [i] : []));
  if (weeks.length < 3) return html``;
  const ai = aiTag(d.ai).short;
  const names = r.names.filter((n) => one.order[n.ref]);
  const turns = weeks.map((w) => ({
    week: md(r.weeks[w]!),
    names: names
      .flatMap((n) => {
        const k = one.order[n.ref]![w];
        return k === null || k === undefined ? [] : [{ i: names.indexOf(n), k }];
      })
      .sort((a, b) => a.k - b.k)
      .map((x) => x.i),
  }));
  return html`<section class="draw" id="draw" data-ai="${ai}" data-turns="${JSON.stringify(turns)}"><div class="wrap"><h2>${ai}에 같은 질문을 매주 한 번씩, ${weeks.length}주 동안 물었더니</h2><p class="lead">질문은 “${d.question}”입니다. <span class="lot-key">노란 이름</span>은 지금까지 한 번도 빠지지 않은 이름, 흐린 이름은 그 주 답에 없는 이름이에요.</p>
<ul class="lots" id="lots">${names.map((n) => html`<li>${n.name}</li>`)}</ul><p class="draw-say" id="draw-say" role="status" aria-live="polite">${names.length}개 이름이 ${weeks.length}주 동안 드나들었어요.</p><button type="button" class="go" id="draw-go" hidden>다음 주 답 보기</button></div></section>`;
}

export function homeBody(f: Front, mock: boolean): Raw {
  const d = f.demo;
  return html`<section class="wrap" id="history" data-edition="${f.status.edition ?? ""}" hidden><h2>지난번에 가려낸 이름</h2><ul class="past" id="past"></ul></section>
${
  d
    ? html`${drawBlock(d)}${demoBlock(d, mock)}<div class="wrap folds folds-in"><details><summary>주마다 나온 이름을 표로 모두 보기</summary>${replayBlock(d.replay, d, d.surface < 0 ? null : d.surface, d.replay ? [{ slug: d.replay.slug, text: d.question }] : [], new Set(d.rows.map((r) => r.ref)), () => "", "위의 답", true)}</details></div>`
    : html`<section class="wrap"><div class="notice">${f.status.paused ? html`<h2>${WHY[f.status.paused]!.title}</h2><p>${WHY[f.status.paused]!.body}</p>` : html`<h2>첫 자료를 받는 중이에요</h2><p>1분쯤 뒤에 다시 열면 채워져 있습니다.</p>`}</div></section>`
}
<section class="wrap find"><h2>붙여 넣을 답이 아직 없다면</h2><p class="lead">분야를 찾아 AI들이 누구를 말하는지 먼저 보세요.${f.total ? ` GenRank가 매주 재는 ${f.total}개 분야가 있어요.` : ""}</p>
<form class="search" action="/c" method="get" role="search"><label class="sr" for="q">분야 이름</label><input id="q" name="q" type="search" placeholder="예: 정수기" minlength="2" maxlength="40" required><button type="submit">찾기</button></form>
${f.shelf.length ? html`<ul class="chips">${f.shelf.slice(0, 12).map((s) => html`<li><a href="/c/${s.key}">${s.name}</a></li>`)}</ul>` : ""}</section>`;
}
