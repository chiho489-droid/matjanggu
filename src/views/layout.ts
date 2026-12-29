import { html, raw, type Raw } from "./html.ts";

export interface Shell {
  title: string;
  description: string;
  path: string;
  origin: string;
  mock: boolean;
  script?: string;
  /** 공유 그림의 주소와 설명 */
  image?: string;
  band?: Raw;
  body: Raw;
}

const logo = raw(
  '<svg viewBox="0 0 40 28" width="40" height="28" aria-hidden="true" focusable="false"><path fill="#d3341f" d="M20 12C13 12 8 5 4 2v24c4-3 9-10 16-10z"/><path fill="#1f4fbf" d="M20 12c7 0 12-7 16-10v24c-4-3-9-10-16-10z"/><ellipse cx="4" cy="14" rx="3" ry="12" fill="#a82413"/><ellipse cx="36" cy="14" rx="3" ry="12" fill="#163c96"/></svg>',
);

export function page(s: Shell): string {
  const url = s.origin + s.path;
  return (
    "<!doctype html>" +
    html`<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${s.title}</title><meta name="description" content="${s.description}">
<link rel="stylesheet" href="/style.css"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-180.png"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#ffcf33">
<meta property="og:type" content="website"><meta property="og:site_name" content="맞장구"><meta property="og:title" content="${s.title}"><meta property="og:description" content="${s.description}"><meta property="og:url" content="${url}"><meta property="og:image" content="${s.origin}${s.image ?? "/og.png"}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${s.title}"><link rel="canonical" href="${s.origin + s.path.replace(/\?.*/, "")}"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
<script type="module" src="/${s.script ?? "base"}.js"></script></head><body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
${s.mock ? html`<aside class="mock" aria-label="예시 자료 안내"><b>예시 자료</b> 이름과 숫자는 모두 지어낸 것이며 GenRank.com의 실제 자료가 아닙니다.</aside>` : ""}
<header class="top"><a class="logo" href="/">${logo}<span>맞장구</span></a><nav aria-label="주요 메뉴"><a href="/c">분야 찾기</a><a href="/about">어떻게 세나</a></nav></header>
<main id="main">${s.band ?? ""}${s.body}</main>
<footer><p><b>출처: <a href="https://www.genrank.com/ko-kr" rel="noopener">GenRank.com</a></b> 순위와 답변 횟수는 GenRank.com이 재고, ‘꾸준히 나와요, 오락가락해요’ 같은 판정과 다음 주에 맞았는지의 셈은 맞장구가 한 것입니다.</p>
<p>AI가 자주 말한다는 뜻이지, 좋은 제품이라는 보증이 아닙니다. 붙여 넣은 글은 서버로 보내지 않습니다. <a href="/about">세는 법과 개인정보</a></p></footer>
${raw("<!-- 본문 글꼴 목록은 첫 그림을 막지 않게 맨 뒤에서 받는다 -->")}<link rel="stylesheet" href="/fonts.css">
</body></html>`.s
  );
}
