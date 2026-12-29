/** 밖으로 나가는 주소를 한곳에 모은다. */
const enc = encodeURIComponent;

/** 숫자가 온 바로 그 GenRank 화면: 질문, 분야, 브랜드 */
export const genrank = {
  question: (slug: string): string => `https://www.genrank.com/ko-kr/q/${enc(slug)}`,
  category: (key: string): string => `https://www.genrank.com/ko-kr/c/${enc(key)}`,
  brand: (ref: string): string => `https://www.genrank.com/ko-kr/e/${enc(ref)}`,
};

/** 사기 전에 값을 알아볼 곳. 물건은 가격 비교, 서비스는 검색으로 보낸다. */
export function priceLink(name: string, topic: string, goods: boolean): { href: string; text: string } {
  const word = topic.split(/\s*(?:및|,|\/|·|\()\s*/)[0] ?? "";
  const q = enc(name.includes(word) ? name : `${name} ${word}`.trim());
  return goods
    ? { href: `https://search.shopping.naver.com/search/all?query=${q}`, text: "값 알아보기" }
    : { href: `https://search.naver.com/search.naver?query=${q}`, text: "더 알아보기" };
}

/** 질문을 미리 채워 새 대화를 여는 주소. 주소로 채울 수 없는 AI는 복사한 뒤 화면만 연다. */
export const CHATS: { tag: string; name: string; open: (prompt: string) => string; fills: boolean }[] = [
  { tag: "chatgpt", name: "ChatGPT", open: (p) => `https://chatgpt.com/?q=${enc(p)}`, fills: true },
  { tag: "claude", name: "Claude", open: (p) => `https://claude.ai/new?q=${enc(p)}`, fills: true },
  { tag: "gemini", name: "Gemini", open: () => "https://gemini.google.com/app", fills: false },
];
