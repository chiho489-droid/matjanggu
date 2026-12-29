import type { Answers, CatalogItem } from "../genrank.ts";
import { aiTag } from "../ai.ts";
import { AGREE_AIS, AGREE_ANSWERS, VERDICT, type Verdict } from "../domain/verdict.ts";
import { norm } from "../domain/names.ts";
import type { Status } from "../librarian.ts";
import { html, raw, esc, type Raw } from "./html.ts";
import { drum, md, verdictTag, WHY, from, span } from "./parts.ts";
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
      html`<li><h2>${aiTag(x.ai).short}</h2><p class="order">${x.names.length ? html`말한 차례: ${x.names.slice(0, 8).map((n, i) => html`${i ? ", " : ""}<b>${n.name}</b>`)}` : "브랜드 이름을 말하지 않았어요."}</p><details><summary>답 전체 읽기</summary><div class="raw">${answerText(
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
  const tops = items.filter((c) => c.parent === null);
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

export function aboutBody(s: Status): Raw {
  const row = (v: Verdict, l: number, r: number, rule: string) =>
    html`<li>${drum(l, r)}<div><h3>${verdictTag(v)}</h3><p>${VERDICT[v].means}. ${rule}</p></div></li>`;
  const part = Math.round(1 / AGREE_ANSWERS);
  return html`<section class="wrap head"><h1>어떻게 세나</h1><p class="lead">AI에게 한 번 물어 받은 답은 제비 한 번 뽑기와 비슷합니다. 다시 물으면 다른 이름이 나오기도 하고, 다른 AI는 전혀 다른 이름을 말하기도 합니다. 맞장구는 그 답 하나를, 여러 AI에 여러 번 물은 기록과 맞대어 봅니다.</p></section>
<section class="wrap"><h2>장구 그림 읽는 법</h2><p class="lead">왼쪽 북면은 내가 쓴 AI, 오른쪽은 다른 AI들입니다. 이름이 답에 자주 나올수록 북면이 커지고, 답의 절반에 나오면 가장 큽니다. 양쪽이 다 크면 온전한 장구가 됩니다.</p><ul class="rules">
${row("agree", 0.4, 0.3, `다른 AI의 ${AGREE_AIS === 2 / 3 ? "3곳 중 2곳" : "대부분"} 이상(5곳이면 4곳)이 말했고, 그 답을 모두 합쳐 ${part}개 중 1개 이상에 나왔을 때 붙입니다.`)}
${row("light", 0.2, 0.07, "다른 AI의 3곳 중 2곳 이상이 말했지만, 그 답을 모두 합치면 위 기준만큼 자주 나오지는 않을 때입니다.")}
${row("split", 0.3, 0.06, "다른 AI 두 곳 이상이 말했지만 3곳 중 2곳에는 못 미칠 때입니다. 말하는 AI와 말하지 않는 AI로 갈린 셈입니다.")}
${row("alone", 0.35, 0.01, "다른 AI 가운데 많아야 한 곳만 말했을 때입니다.")}
${row("rare", 0, 0.01, "내가 쓴 AI의 지난 답에는 없고, 다른 AI도 많아야 한 곳만 말했을 때입니다.")}
${row("silent", 0, 0, "GenRank 순위에는 있지만 이 기간 답에는 나오지 않았을 때입니다.")}</ul></section>
<section class="wrap two"><div><h2>자료는 어디서 오나</h2><p>모든 횟수와 순위, 답 원문, 참고한 곳은 <a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a>이 매주 재서 공개한 것입니다. 이 숫자를 고치거나 순위를 다시 매기지 않습니다. 맞장구가 하는 일은 두 가지입니다. 제품 이름을 브랜드로 묶고, 묶음마다 맞장구, 엇박, 혼잣말 같은 이름을 붙입니다.</p><p>GenRank의 이름 목록에는 ‘코웨이’와 ‘코웨이 아이콘 얼음정수기 미니’가 따로 있습니다. 제품 이름은 답마다 조금씩 달라서, 앞에 같은 브랜드가 적힌 이름을 하나로 묶어 대조합니다. 한 답에 같은 브랜드의 제품이 둘 나올 수 있으므로 횟수를 더하지 않고, 묶음에서 가장 큰 횟수를 ‘적어도’라고 적습니다. 병원과 학원처럼 물건이 아닌 분야는 거의 묶지 않습니다.</p><p>무엇을 물었는지 고르면 그 질문을 4주 동안 물어 받은 답만으로 판정합니다. 한 질문은 AI마다 답이 네 개뿐이라 우연히 빠질 수 있으므로, 분야 전체로는 다른 AI 두 곳 이상이 말하는 이름이면 ‘혼잣말’이라고 하지 않고 ‘엇박’으로 둡니다. 고르지 않으면 분야의 질문을 모두 합쳐 셉니다.</p><p>한 분야의 답에는 여러 질문이 섞여 있습니다. 가격을 묻는 질문과 성능을 묻는 질문의 답이 다르므로, 가장 자주 나오는 이름도 답 다섯 개 중 하나쯤에 나옵니다. 판정 기준은 이 점을 보고 정했습니다.</p><p>새 주의 측정이 끝나면 자료를 새로 받습니다. ${s.edition ? html`지금은 <b>${md(s.edition)} 주</b> 자료를 씁니다.` : "지금은 아직 받은 자료가 없습니다."}</p><p>순위를 주별로 이을 때는 재는 방법이 같은 주만 잇습니다. AI가 답을 내지 않은 때는 세지 않아서, 받은 답의 수는 AI마다 다를 수 있습니다.</p><p>판정은 AI가 말한 횟수일 뿐, 회사나 제품의 평가가 아닙니다. 네이버와 구글의 AI는 두세 가지씩 들어 있어서, AI 여러 곳이 말했다고 여러 회사가 말했다는 뜻은 아닙니다.</p><p>브랜드로 묶어 대조합니다. 어느 모델인지, 값과 조건은 보지 않습니다.</p><p>‘상위 이름에 없음’은 그 분야의 상위 50개 이름과 맞춰 본 결과입니다. 이름이 다르게 적히면 못 찾을 수 있어요. 가짜라는 뜻이 아닙니다.</p><p>이름이 잘못 묶였거나 고칠 것이 있으면 <a href="https://github.com/chiho489-droid/matjanggu/issues" rel="noopener">여기에 알려 주세요</a>. GenRank의 측정 자체에 대한 정정은 <a href="https://www.genrank.com/governance#corrections" rel="noopener">GenRank.com</a>이 받습니다.</p></div>
<div><h2>붙여 넣은 글은 어디로 가나</h2><p>붙여 넣은 글은 어디로도 보내지 않습니다. 이름 찾기는 이 기기의 브라우저 안에서 합니다. 결과를 만들려고 서버에 보내는 것은 분야와, 기록에 이미 있는 브랜드의 이름표뿐입니다. 직접 적은 분야 이름이 목록에 없으면 그 말로 GenRank에서 분야를 찾아봅니다. 기록에 없는 이름은 주소의 # 뒤에만 남고, 이 부분은 서버로 전송되지 않습니다. 서버는 그 수만 압니다.</p><p>‘ChatGPT에서 이어 묻기’ 같은 단추를 누르면, 되물을 말이 그 AI의 새 대화에 들어갑니다. ‘값 알아보기’를 누르면 그 이름이 네이버 검색으로 갑니다. 누르기 전에는 어디로도 가지 않습니다.</p><p>‘다르게 적힌 이름인지 찾아보기’를 누르면 그 이름 하나만 GenRank에 물어봅니다. 지난번에 대조한 목록은 이 기기에만 저장되고 언제든 지울 수 있어요. 광고나 방문 추적은 없습니다.</p></div></section>
<section class="wrap"><h2>믿어도 되는 만큼만</h2><p>AI가 자주 말하는 이름은 널리 알려진 이름일 가능성이 큽니다. 품질, 가격, 나에게 맞는지는 따로 확인해야 합니다. 혼잣말이라고 나쁜 제품도 아닙니다. 작은 가게나 새 제품은 원래 덜 나옵니다. 병원, 금융, 법률처럼 되돌리기 어려운 선택은 전문가와 공식 자료로 확인하세요.</p></section>`;
}

export function failBody(why: string, front: { key: string; name: string }[]): Raw {
  const w = WHY[why] ?? WHY["down"]!;
  return html`<section class="wrap head"><h1>${w.title}</h1><p class="lead">${w.body}</p>${front.length ? html`<ul class="chips">${front.slice(0, 12).map((f) => html`<li><a href="/c/${f.key}">${f.name}</a></li>`)}</ul>` : ""}<p><a href="/c">분야 찾기</a></p></section>`;
}
