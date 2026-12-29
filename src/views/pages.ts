import type { Answers, CatalogItem } from "../genrank.ts";
import { aiTag } from "../ai.ts";
import { MARK, type Mark } from "../domain/again.ts";
import type { Proof } from "../domain/proof.ts";
import { norm } from "../domain/names.ts";
import type { Status } from "../librarian.ts";
import { html, raw, esc, type Raw } from "./html.ts";
import { drum, from, markTag, md, proofBlock, span, WHY } from "./parts.ts";
import { genrank } from "../links.ts";

/** 답 원문. 굵은 글씨와 제목 표시만 풀고, 순위에 든 이름은 도드라지게 한다. 원문은 모두 글자로 다룬다. */
export function answerText(text: string, names: string[]): Raw {
  const words = [...new Set(names)]
    .filter((n) => n.length > 1)
    .sort((a, b) => b.length - a.length)
    .map((n) => esc(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = words.length ? new RegExp(`(${words.join("|")})`, "g") : null;
  const line = (l: string): string => {
    const t = esc(
      l
        .replace(/^#{1,6}\s+/, "")
        .replace(/^(\s*)[*-]\s+/, "$1• ")
        .replace(/^\s*-{3,}\s*$/, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/!?\[((?:[^[\]]|\[[^[\]]*\])+)\]\([^)\s]*\)/g, "$1"),
    );
    return re ? t.replace(re, "<mark>$1</mark>") : t;
  };
  return raw(
    text
      .trim()
      .split(/\n{2,}/)
      .map((p) => `<p>${p.split("\n").map(line).join("<br>")}</p>`)
      .join(""),
  );
}

export function answersBody(item: CatalogItem, a: Answers, old: boolean): Raw {
  return html`<section class="wrap head"><p class="crumb"><a href="/c/${item.key}">${item.name}</a></p><h1>${a.question}</h1><p class="lead">같은 질문에 AI ${a.answers.length}곳이 이렇게 답했습니다.${a.silent.length ? ` ${a.silent.map((x) => aiTag(x).short).join(", ")}에서는 답을 받지 못했습니다.` : ""}</p><p class="basis">${old ? html`<b>지난 자료입니다.</b> ` : ""}${md(a.week)} 주에 물은 답 원문입니다.</p>${from(genrank.question(a.slug), "이 질문의 답 원문", span(a.week, a.week))}<p><a class="go go-a" href="/?topic=${encodeURIComponent(item.name)}#tool">내가 받은 답으로 가려내기</a></p></section>
<section class="wrap"><ul class="answers">${a.answers.map(
    (x) =>
      html`<li><h2>${aiTag(x.ai).short}</h2><p class="order">${x.names.length ? html`말한 차례: ${x.names.slice(0, 8).map((n, i) => html`${i ? ", " : ""}<b>${n.name}</b>`)}` : "GenRank가 이 답에서 뽑은 이름이 없어요. 답 전체를 읽어 보세요."}</p><details><summary>답 전체 읽기</summary><div class="raw">${answerText(
        x.text,
        x.names.map((n) => n.name),
      )}</div></details>${x.cites.length ? html`<p class="cites">참고한 곳: ${x.cites.slice(0, 5).map((c, i) => html`${i ? ", " : ""}<a href="${c.url}" rel="noopener nofollow" target="_blank">${c.domain}</a>`)}</p>` : ""}</li>`,
  )}</ul></section>`;
}

/** 이름이나 윗분야의 이름에 그 말이 든 분야 */
export function findTopics(items: CatalogItem[], q: string): CatalogItem[] {
  const want = norm(q);
  return want
    ? items.filter(
        (c) => c.brands > 0 && (norm(c.name).includes(want) || norm(items.find((p) => p.key === c.parent)?.name ?? "").includes(want)),
      )
    : [];
}
/** asked: 이름에는 없지만 GenRank가 묻는 질문에 그 말이 나오는 분야 */
export function searchBody(items: CatalogItem[], q: string, asked: { key: string; name: string }[] = []): Raw {
  const want = norm(q);
  const measured = items.filter((c) => c.brands > 0);
  const named = findTopics(items, q),
    hits = named.length ? named : asked;
  const link = (c: { key: string; name: string }) => html`<li><a href="/c/${c.key}">${c.name}</a></li>`;
  // 사고 고르는 것부터 보인다. 인물 같은 분야는 맨 뒤로 보낸다.
  const rank = (k: string): number => (/^products/.test(k) ? 0 : /^services/.test(k) ? 1 : /^people/.test(k) ? 3 : 2),
    tops = items.filter((c) => c.parent === null).sort((a, b) => rank(a.key) - rank(b.key));
  return html`<section class="wrap head"><h1>분야 찾기</h1><form class="search" action="/c" method="get" role="search"><label class="sr" for="q">분야 이름</label><input id="q" name="q" type="search" value="${q}" placeholder="예: 정수기" minlength="2" maxlength="40" required><button type="submit">찾기</button></form></section>
${want ? html`<section class="wrap"><h2>${named.length ? `‘${q}’에 맞는 분야 ${named.length}개` : hits.length ? `‘${q}’ 질문이 들어 있는 분야 ${hits.length}개` : `‘${q}’에 맞는 분야가 없어요`}</h2>${hits.length ? html`<ul class="chips">${hits.slice(0, 60).map(link)}</ul>` : html`<p class="lead">더 넓은 말로 찾아보거나, 아래 묶음에서 골라 보세요.</p>`}</section>` : ""}
${
  want && hits.length
    ? ""
    : html`<section class="wrap">${tops.map((t) => {
        const kids = measured.filter((c) => c.parent === t.key);
        return html`<details class="group"><summary>${t.name}<span>${kids.length}개</span></summary><ul class="chips">${t.brands > 0 ? link(t) : ""}${kids.map(link)}</ul></details>`;
      })}</section>`
}`;
}

export function answersLine(a: Answers): string {
  const lead = a.answers.flatMap((x) => (x.names[0] ? [`${aiTag(x.ai).short}: ${x.names[0].name}`] : [])).slice(0, 4);
  return `“${a.question}”에 AI ${a.answers.length}곳이 한 답의 원문.${lead.length ? ` 맨 먼저 말한 이름은 ${lead.join(", ")}.` : ""} 출처: GenRank.com`;
}

/** 맞춰 본 질문 하나: 꾸준히 나오던 이름 가운데 다음 주에도 나온 것 */
export interface Tried {
  slug: string;
  text: string;
  again: number;
  all: number;
}
export function aboutBody(s: Status, proof: Proof | null, tried: Tried[]): Raw {
  const row = (k: Mark, l: number | null, r: number, rule: string) =>
    html`<li>${drum(l, r)}<div><h3>${markTag(k)}</h3><p>${MARK[k].means}입니다. ${rule}</p></div></li>`;
  return html`<section class="wrap head"><h1>어떻게 세나, 정말 맞나</h1><p class="lead">AI의 답은 물을 때마다 조금씩 달라집니다. 꾸준히 나오는 이름도 있고, 이번에 끼어든 이름도 있습니다. 맞장구는 그 답 하나를, 같은 질문을 매주 다시 물은 기록과 맞대어 봅니다.</p></section>
<section class="wrap"><h2>네 가지로 가려요</h2><p class="lead">내가 쓴 AI에 같은 질문을 매주 물은 기록에서, 그 이름이 나온 주를 셉니다.</p><ul class="rules">
${row("steady", 0.5, 0.4, "7주를 물었으면 6주 이상에 나온 이름이에요. 남겨 둘 이름으로 봅니다.")}
${row("comes", 0.24, 0.3, "7주를 물었으면 2주에서 5주에 나온 이름이에요. 이번 답에 나온 것이 우연일 수 있어서 한 번 더 묻습니다.")}
${row("once", 0.07, 0.1, "7주를 물었으면 1주에만 나온 이름이에요.")}
${row("first", 0, 0.05, "새로 나온 이름일 수도, 잘못 말한 이름일 수도 있어요.")}</ul>
<p class="after">왼쪽 북은 내 AI가 거듭 말한 만큼, 오른쪽 북은 다른 AI들이 말한 만큼 커집니다. 판정은 왼쪽 북으로만 하고, 오른쪽은 참고로 보여 드려요.</p></section>
<section class="wrap" id="proof"><h2>정말 다음 주에도 나왔나</h2>${
    proof
      ? html`<p class="lead">쓰는 사람의 처지와 비슷하게 셌습니다. 어느 주의 답을 ‘내가 받은 답’으로 보고, 거기 나온 이름을 그 앞 주까지의 기록으로 나눈 다음, 바로 다음 주의 답에도 나왔는지 봤어요. 물건과 서비스를 묻는 질문 ${proof.questions}개를 AI마다 따로, ${md(proof.from)} 주부터 ${md(proof.to)} 주까지 맞춰 보고 합쳤습니다.</p>${proofBlock(proof, true)}<p>GenRank.com의 주별 기록으로 <b>맞장구가 셈한 값</b>이고, GenRank의 측정 결과가 아닙니다. 새 주의 기록이 나올 때마다 다시 셉니다. 지나간 몇 주에 그랬다는 뜻이고, 앞으로도 꼭 그렇다는 뜻은 아닙니다.</p><p>실제보다 높게 나왔을 수 있는 까닭도 적어 둡니다. 주별 기록은 질문마다 자주 나온 이름 열 개까지만 있고, 그 열 개는 맞춰 본 주까지 보고 뽑힌 것입니다. 그래서 아래쪽 묶음일수록, 특히 ‘기록에 없던 이름’은 실제로는 이보다 덜 나올 것입니다. 이름이 하나도 뽑히지 않은 주는 뺐고, 사이에 빈 주가 끼면 세지 않았습니다. 여러 AI의 답을 합쳐 본 판정(어느 AI인지 고르지 않은 때, 분야 화면)은 이 셈에 들지 않습니다.</p>${tried.length ? html`<details class="tried"><summary>맞춰 본 질문 ${tried.length}개와 GenRank의 원본 기록</summary><ul>${tried.map((x) => html`<li><a href="${genrank.question(x.slug)}" rel="noopener" target="_blank">${x.text}</a> <span>${x.all ? `꾸준히 나오던 이름 ${x.all}개 중 ${x.again}개` : "꾸준히 나오던 이름이 없던 질문"}</span></li>`)}</ul></details>` : ""}${from(genrank.question(tried[0]?.slug ?? ""), "주별 기록(첫 질문)", span(proof.from, proof.to))}`
      : html`<p class="lead">맞춰 볼 기록을 모으는 중이에요. 잠시 뒤에 다시 열어 주세요.</p>`
  }</section>
<section class="wrap two"><div><h2>자료는 어디서 오나</h2><p>모든 횟수와 순위, 답 원문, 참고한 곳은 <a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a>이 매주 재서 공개한 것입니다. 이 숫자를 고치거나 순위를 다시 매기지 않습니다. 맞장구가 하는 일은 세 가지입니다. 제품 이름을 브랜드로 묶고, 몇 주나 거듭 나왔는지로 가리고, 그것이 다음 주에도 맞았는지 셈합니다.</p><p>GenRank의 이름 목록에는 ‘코웨이’와 ‘코웨이 아이콘 얼음정수기 미니’가 따로 있습니다. 제품 이름은 답마다 조금씩 달라서, 앞에 같은 브랜드가 적힌 이름을 하나로 묶습니다. 한 답에 같은 브랜드의 제품이 둘 나올 수 있으므로 횟수를 더하지 않고, 묶음에서 가장 큰 횟수를 ‘적어도’라고 적습니다. 병원과 학원처럼 물건이 아닌 분야는 거의 묶지 않습니다.</p><p>주별 기록은 그 질문에 자주 나온 이름 열 개까지만 있습니다. 거기 없는 이름은 최근 4주의 답에서 셉니다. 같은 브랜드의 다른 제품으로 나와 기록에서 빠진 주는, 4주의 답으로 확인되는 만큼만 채웁니다(위의 셈에는 채우지 않은 기록을 씁니다). 어느 AI인지 고르지 않으면 여러 AI의 답을 모두 합쳐 세고, 무엇을 물었는지 고르지 않으면 그 분야의 대표 질문으로 봅니다.</p><p>자주 나온 이름이 하나도 뽑히지 않은 주는 셈에서 뺍니다. 답에는 이름이 있는데 기록으로 뽑히지 않은 주가 있기 때문입니다. GenRank가 묻는 AI가 새 버전으로 바뀌었으면 바뀐 뒤의 주만 셉니다.</p><p>새 주의 측정이 끝나면 자료를 새로 받습니다. ${s.edition ? html`지금은 <b>${md(s.edition)} 주</b> 자료를 씁니다.` : "지금은 아직 받은 자료가 없습니다."} 순위를 주별로 이을 때는 재는 방법이 같은 주만 잇습니다.</p><p>네이버와 구글의 AI는 둘씩 들어 있어서, AI 여러 곳이 말했다고 여러 회사가 말했다는 뜻은 아닙니다. 어느 모델인지, 값과 조건은 보지 않습니다.</p><p>‘상위 이름에 없음’은 그 분야의 상위 50개 이름과 맞춰 본 결과입니다. 이름이 다르게 적히면 못 찾을 수 있어요. 가짜라는 뜻이 아닙니다.</p><p>이름이 잘못 묶였거나 고칠 것이 있으면 <a href="https://github.com/chiho489-droid/matjanggu/issues" rel="noopener">여기에 알려 주세요</a>. GenRank의 측정 자체에 대한 정정은 <a href="https://www.genrank.com/governance#corrections" rel="noopener">GenRank.com</a>이 받습니다.</p></div>
<div><h2>붙여 넣은 글은 어디로 가나</h2><p>붙여 넣은 글은 어디로도 보내지 않습니다. 이름 찾기는 이 기기의 브라우저 안에서 합니다. 결과를 만들려고 서버에 보내는 것은 분야, 어느 AI인지, 고른 질문, 기록에 이미 있는 브랜드의 이름표, 못 찾은 이름의 수입니다. 직접 적은 분야 이름이 목록에 없으면 그 말로 GenRank에서 분야를 찾아봅니다. 기록에 없는 이름은 주소의 # 뒤에만 남고, 이 부분은 서버로 전송되지 않습니다. 서버는 그 수만 압니다.</p><p>‘ChatGPT에 다시 묻기’ 같은 단추를 누르면, 되물을 말이 그 AI의 새 대화에 들어갑니다. ‘값 알아보기’를 누르면 그 이름이 네이버 검색으로 갑니다. 누르기 전에는 어디로도 가지 않습니다.</p><p>‘다르게 적힌 이름인지 찾아보기’를 누르면 그 이름 하나만 GenRank에 물어봅니다. 지난번에 가려낸 목록은 이 기기에만 저장되고 언제든 지울 수 있어요. 광고나 방문 추적은 없습니다. 한 사람이 호출을 몰아 쓰지 못하게, 접속 주소를 날마다 바뀌는 지문으로 바꾸어 횟수만 잠깐 셉니다.</p></div></section>
<section class="wrap"><h2>믿어도 되는 만큼만</h2><p>AI가 늘 말하는 이름은 널리 알려진 이름일 가능성이 큽니다. 품질, 가격, 나에게 맞는지는 따로 확인해야 합니다. 기록에 없는 이름이라고 나쁜 제품도 아닙니다. 작은 가게나 새 제품은 원래 덜 나옵니다. 병원, 금융, 법률처럼 되돌리기 어려운 선택은 전문가와 공식 자료로 확인하세요.</p></section>`;
}

export function failBody(why: string, front: { key: string; name: string }[]): Raw {
  const w = WHY[why] ?? WHY["down"]!;
  return html`<section class="wrap head"><h1>${w.title}</h1><p class="lead">${w.body}</p>${front.length ? html`<ul class="chips">${front.slice(0, 12).map((f) => html`<li><a href="/c/${f.key}">${f.name}</a></li>`)}</ul>` : ""}<p><a href="/c">분야 찾기</a></p></section>`;
}
