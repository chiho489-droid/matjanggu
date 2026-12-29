import { aiTag } from "../ai.ts";
import { poolRows } from "../domain/again.ts";
import { judge, lostBy, needed, voice } from "../domain/verdict.ts";
import type { Matrix, Sources } from "../genrank.ts";
import type { CategoryView } from "../shelf.ts";
import { html, type Raw } from "./html.ts";
import { aiHelp, basis, drum, from, mark, markKey, markTag, md, rate, replayBlock, span, steady, times, typeName } from "./parts.ts";
import { genrank } from "../links.ts";

/** 제목이 없어 주소만 온 것은 어디인지 알 수 있게 적는다. */
function linkText(p: { url: string; title: string }): string {
  if (!/^https?:\/\//.test(p.title)) return p.title;
  const u = new URL(p.url),
    host = u.hostname.replace(/^(?:www|m)\./, "");
  return host === "youtube.com" || host === "youtu.be" ? "유튜브 영상" : host + (u.pathname.length > 1 ? "의 글" : "");
}

export function sourcesBlock(s: Sources | null, topic: string, key: string): Raw {
  if (!s)
    return html`<section class="wrap"><h2>AI들이 참고한 곳</h2><p class="lead">이 부분은 아직 받지 못했어요. 잠시 뒤 다시 열면 채워집니다.</p></section>`;
  if (!s.domains.length) return html``;
  const most = Math.max(...s.types.map((t) => t.answers), 1);
  return html`<section class="wrap"><h2>AI들이 참고한 곳</h2><p class="lead">${s.week ? `${md(s.week)} 주의` : "최근 한 주의"} ‘${topic}’ 답 ${s.answers}개 가운데 ${s.cited}개가 출처를 달았습니다. 자주 나온 곳부터 직접 읽어 보세요.</p>
<div class="src-grid"><ul class="src">${s.domains.slice(0, 6).map((d) => html`<li><p><b>${d.domain}</b><span>${typeName(d.type)}, 답 ${d.answers}개</span></p>${[...new Map(d.pages.map((p) => [linkText(p), p])).values()].map((p) => html`<a href="${p.url}" rel="noopener nofollow" target="_blank">${linkText(p)}</a>`)}</li>`)}</ul>
<div><h3>어떤 곳을 많이 봤나</h3><ul class="bars">${s.types.slice(0, 7).map((t) => html`<li><span>${typeName(t.type)}</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width="${Math.max(1, (t.answers / most) * 100)}" height="10"/></svg><b>${t.answers}개</b></li>`)}</ul></div></div>${from(genrank.category(key), "이 분야의 인용 기록", span(s.week, s.week))}</section>`;
}

export function questionsBlock(key: string, qs: { slug: string; text: string }[] | undefined): Raw {
  if (!qs?.length) return html``;
  return html`<section class="wrap"><h2>AI들이 실제로 한 말</h2><p class="lead">GenRank가 매주 묻는 질문입니다. 누르면 AI마다 뭐라고 답했는지 원문을 볼 수 있어요.</p><ul class="qs">${qs.slice(0, 6).map((q) => html`<li><a href="/c/${key}/q/${encodeURIComponent(q.slug)}">${q.text}</a></li>`)}</ul></section>`;
}

function aiPicker(m: Matrix, key: string, mine: number | null): Raw {
  return html`<nav class="picker" aria-label="내가 쓰는 AI 고르기"><span>내가 쓰는 AI</span>${m.surfaces.map((s, i) => {
    const a = aiTag(s.name);
    return html`<a href="/c/${key}${i === mine ? "" : `?ai=${encodeURIComponent(a.tag)}`}#mine" ${i === mine ? html`aria-current="true"` : ""}>${a.short}</a>`;
  })}</nav>`;
}

/** 내 AI만 쓰면 놓치는 이름, 내 AI만 말하는 이름 */
function mineBlock(m: Matrix, key: string, mine: number): Raw {
  const name = aiTag(m.surfaces[mine]!.name).short;
  const all = m.brands.map((b) => ({ ...b, j: judge(b.said, m.asked, mine) }));
  const own = (b: (typeof all)[number]) => rate(b.j.mine) ?? 0;
  const lost = lostBy(m.brands, m.asked, mine).slice(0, 5),
    rivals = m.asked.filter((n, i) => i !== mine && n > 0).length;
  const only = all
    .filter((b) => b.j.verdict === "alone" && (b.j.mine?.said ?? 0) > b.j.others.said)
    .sort((a, b) => own(b) - own(a))
    .slice(0, 5);
  const li = (b: (typeof all)[number]) =>
    html`<li>${drum(rate(b.j.mine), rate(b.j.others))}<span><b>${b.name}</b><span>${name} 답 ${b.j.mine!.asked}개 중 ${times(b.j.mine!.said, b.least)}, 다른 AI 답 ${b.j.others.asked}개 중 ${times(b.j.others.said, b.least)}</span></span></li>`;
  if (m.asked[mine]! <= 0) return html`<p class="lead">이 분야에서는 ${name}의 답을 재지 못했습니다.</p>`;
  return html`<div class="two"><div><h3>${name}만 쓰면 놓치는 이름</h3>${lost.length ? html`<ul class="mini">${lost.map(li)}</ul>` : html`<p>없어요. 다른 AI ${rivals}곳 중 ${needed(rivals)}곳 이상이 말하는 이름은 ${name}도 모두 말합니다.</p>`}</div>
<div><h3>거의 ${name}만 말하는 이름</h3>${only.length ? html`<ul class="mini">${only.map(li)}</ul>` : html`<p>없어요. ${name}의 추천은 다른 AI도 한 번씩은 말합니다.</p>`}</div></div>${from(genrank.category(key), "이 분야 기록", span(m.from, m.to))}`;
}

/** 물건과 서비스는 '추천', 인물이나 회사는 '말' */
export const categoryTitle = (v: CategoryView): string =>
  `${v.item.name}, 다음 주에도 AI가 ${/^(?:products|services)\b/.test(v.item.key) ? "추천할" : "말할"} 이름은?`;
/** 검색 결과에 나올 한 줄 */
export function categoryLine(v: CategoryView, m: Matrix): string {
  const top = poolRows(v.bundle.replay, m).slice(0, 4),
    text = v.bundle.questions?.list.find((q) => q.slug === v.bundle.replay?.slug)?.text;
  return `${text ? `“${text}”를 여러 AI에 매주 물었습니다. ` : ""}${top.length ? `자주 나온 이름: ${top.map((x) => x.name).join(", ")}. ` : ""}받은 답을 붙여 넣으면 꾸준히 나오는 이름만 가려 드려요. 출처: GenRank.com`;
}

/** 대표 질문 하나를 여러 AI에 매주 물은 답을 모두 합쳐, 자주 나온 이름부터 보인다. 한 AI의 판정과 헷갈리지 않게 여기에는 판정을 붙이지 않는다. */
function steadyFirst(v: CategoryView, m: Matrix): Raw {
  const r = v.bundle.replay,
    rows = poolRows(r, m).slice(0, 8),
    text = v.bundle.questions?.list.find((q) => q.slug === r?.slug)?.text;
  if (!r || !rows.length) return html``;
  const top = rows[0]!.t.said / rows[0]!.t.of;
  return html`<section class="wrap" id="steady"><h2>${text ? `“${text}”에 자주 나온 이름` : "여러 AI에게 매주 물었더니 자주 나온 이름"}</h2><p class="lead">AI ${m.surfaces.filter((s) => r.by[s.id]).length}곳에 매주 물어 받은 답 ${rows[0]!.t.of}개를 모두 합쳤어요.</p><ul class="pool">${rows.map((x) => html`<li><a href="${m.brands.some((b) => b.ref === x.ref) ? `/c/${v.item.key}/b/${encodeURIComponent(x.ref)}` : genrank.brand(x.ref)}">${x.name}</a><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width="${Math.max(1, (x.t.said / x.t.of / top) * 100)}" height="10"/></svg><span>답 ${x.t.said}개</span></li>`)}</ul>${from(genrank.question(r.slug), "이 질문 기록", span(r.weeks[0] ?? null, r.weeks.at(-1) ?? null))}</section>`;
}

export function categoryBody(v: CategoryView, m: Matrix, old: boolean, mine: number | null): Raw {
  const all = m.brands.map((b) => ({ ...b, j: judge(b.said, m.asked, null) }));
  const need = needed(m.asked.filter((n) => n > 0).length),
    bound = m.brands.some((b) => b.least),
    names = m.brands.reduce((t, b) => t + (b.members?.length ?? 1), 0),
    wide = all.filter((b) => b.j.others.ais >= need).length;
  const rows = all.slice(0, 15);
  const key = v.item.key,
    h = v.bundle.history;
  return html`<section class="wrap head">${v.parent ? html`<p class="crumb"><a href="/c?q=${encodeURIComponent(v.parent.name)}">${v.parent.name}</a></p>` : ""}<h1>${categoryTitle(v)}</h1>
${m.brands.length ? html`<p class="lead">AI들이 지난 4주에 말한 상위 이름 ${names}개${all.length < names ? `를 브랜드로 묶으면 ${all.length}개이고, 그` : ""} 가운데 <b>${wide === all.length ? "모두" : `${wide}개`}</b>${wide === all.length ? "를" : "는"} AI ${m.asked.filter((n) => n > 0).length}곳 중 ${need}곳 이상이 말했습니다.</p>` : html`<p class="lead"><b>이 묶음은 너무 넓어서 브랜드 순위가 없어요.</b> 아래에서 더 좁은 분야를 골라 주세요.</p>${v.siblings.length ? html`<ul class="chips">${v.siblings.map((x) => html`<li><a href="/c/${x.key}">${x.name}</a></li>`)}</ul>` : ""}`}${m.brands.length ? basis({ from: m.from, to: m.to, old, key: v.item.key }) : ""}
<p><a class="go go-a" href="/?topic=${encodeURIComponent(v.item.name)}#tool">내가 받은 답에서 가려내기</a></p></section>
${steadyFirst(v, m)}
${replayBlock(v.bundle.replay, m, mine, v.bundle.questions?.list ?? [], new Set(), (slug) => `/c/${key}?${mine === null ? "" : `ai=${encodeURIComponent(aiTag(m.surfaces[mine]!.name).tag)}&`}q=${encodeURIComponent(slug)}`)}

${
  rows.length
    ? html`<div class="wrap folds"><details><summary>이름마다, AI마다 횟수 보기</summary><section class="wrap"><h2>이름마다, AI마다</h2>${markKey}<div class="scroll" tabindex="0" role="region" aria-label="이름과 AI별 답변 횟수 표"><table class="grid"><thead><tr><th scope="col">이름</th>${m.surfaces.map((s, i) => html`<th scope="col" class="${i === mine ? "is-mine" : ""}">${aiTag(s.name).short}</th>`)}</tr></thead><tbody>${rows.map((b) => html`<tr><th scope="row"><a href="/c/${key}/b/${encodeURIComponent(b.ref)}">${b.name}</a><small>${b.j.others.aisAsked}곳 중 ${b.j.others.ais}곳${(b.members?.length ?? 1) > 1 ? `, 이름 ${b.members!.length}개` : ""}</small></th>${m.surfaces.map((_, i) => html`<td class="${i === mine ? "is-mine" : ""}">${mark(voice(b.said[i]!, m.asked[i]!))}<span class="v-n">${m.asked[i]! > 0 ? `${b.said[i]}/${m.asked[i]}` : "–"}</span></td>`)}</tr>`)}</tbody></table></div>
<p class="note">숫자는 ‘이름이 나온 답 / 받은 답’입니다. 차례는 GenRank.com 순위입니다. GenRank는 AI마다 비중을 달리 두므로 횟수를 더한 차례와 다를 수 있어요.${bound ? " 제품 이름을 브랜드로 묶은 줄은 가장 높은 순위와 가장 큰 횟수를 적었으니, ‘적어도 이만큼’으로 읽어 주세요." : ""} 표에는 앞의 ${rows.length}줄만 담았습니다.</p>${from(genrank.category(key), "이 분야 순위", span(m.from, m.to))}</section></details>
${
  h
    ? html`<details><summary>GenRank 순위에 꾸준히 든 이름 보기</summary><section class="wrap"><h2>꾸준한 이름인가</h2><p class="lead">GenRank 순위에서 10위 안에 든 주를 까맣게 칠했어요. 묶은 이름은 그 가운데 가장 높은 순위입니다.${h.cut ? " 그 앞 주는 재는 방법이 달라 잇지 않았어요." : ""}</p><ul class="steadies">${rows
        .slice(0, 8)
        .flatMap((b) => {
          const s = steady(h.ranks[b.ref], h, false, true);
          return s ? [html`<li><b>${b.name}</b>${s}</li>`] : [];
        })}</ul>${from(genrank.category(key), "이 분야 순위", span(h.weeks[0] ?? null, h.weeks.at(-1) ?? null))}</section></details>`
    : ""
}
<details ${mine === null ? "" : html`open`}><summary>한 AI에게만 물으면 놓치는 이름 보기</summary><section class="wrap" id="mine"><h2>한 AI에게만 물으면</h2>${aiPicker(m, key, mine)}${mine === null ? html`<p class="lead">쓰는 AI를 고르면, 그 AI만 썼을 때 놓치는 이름과 그 AI만 말하는 이름을 보여 드려요.</p>` : mineBlock(m, key, mine)}</section></details><details><summary>AI들이 참고한 곳 보기</summary>${sourcesBlock(v.bundle.sources, v.item.name, key)}</details>${aiHelp}</div>`
    : ""
}
${questionsBlock(key, v.bundle.questions?.list)}
${v.siblings.length ? html`<section class="wrap"><h2>가까운 분야</h2><ul class="chips">${v.siblings.map((s) => html`<li><a href="/c/${s.key}">${s.name}</a></li>`)}</ul></section>` : ""}`;
}
