/** AI의 답 원문에서 어떤 이름을 두고 한 말만 뽑는다. 요약하거나 고치지 않고 원문 그대로 자른다. */
import { findNames, type Named } from "./names.ts";

const MARK = /^\s*(?:#{1,6}\s|\d{1,2}[.)]\s|[-*•·]\s|\*\*|\||🥇|🥈|🥉)/u;
const tidy = (s: string): string =>
  s
    .replace(/!?\[((?:[^[\]]|\[[^[\]]*\])+)\]\([^)]*\)/g, "$1")
    .replace(/【[^】]*】|\[\d+(?:,\s*\d+)*\]|\s*\(+(?:[\w-]+\.)+[a-z]{2,}[^()\s]*\)+/gi, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*(?:\d{1,2}[.)]|[-•·])\s*/, "")
    .replace(/^[^\p{L}\p{N}‘“'"(]+/u, "")
    .replace(/\s+/g, " ")
    .trim();
const short = (s: string, max: number): string => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, "")}…`);
const depth = (l: string): number => /^\s*/.exec(l)![0].length;
/** 까닭을 말하는 온전한 문장인가. "얼음을 많이 쓰는 대가족: 맑은고래 스탠다드"처럼 이름만 적은 줄과 가른다. */
const tells = (s: string): boolean =>
  s.length >= 12 && /\s/.test(s) && !BOAST.test(s) && /(?:[가-힣](?:요|다|죠|음|임|됨|함)|[a-z]{3,})[.!?]?["'”’)]*$/.test(s);
/** 확인할 수 없는 순위 자랑("부동의 1위")과 파는 곳의 상품 제목은 까닭으로 옮기지 않는다. */
const BOAST = /\d\s*(?:위|순위)|부동의|판매량?\s*1/,
  GOODS = /\d\s*(?:ml|g|kg|매|캡슐|개입|팩|개)(?![가-힣a-z])|[x×]\s?\d|정품|무료배송|\]/i;
const sentences = (s: string): string[] =>
  s
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
const LINK = /\]\(https?:/,
  LINKS = /!?\[(?:[^[\]]|\[[^[\]]*\])+\]\([^)]*\)/g;
const NEXT = /^\s*(?:#{1,6}\s|\d{1,2}[.)]\s|\*\*\d|-{3,}\s*$|\|)/;

/** 이름 바로 뒤에 오면 그 이름의 이야기가 아니다: "삼성 제품과 더불어", "맑은고래보다" */
const ASIDE = /^\s*(?:\S{1,8})?\s*(?:과|와|이랑|하고)?\s*(?:더불어|비교|견줘|견주|달리|함께\s|보다|대신|처럼|만큼|못지않)/;
/** 표나 값을 두고 하는 주의 말 */
const NOTICE = /표의|수치는|표기를|기준입니다|기준이며|변동될|달라질 수|확인하세요|확인해 주세요|참고하세요/;

/**
 * names: 찾는 브랜드의 이름들. all: 그 분야의 모든 이름. 다른 브랜드의 항목 아래에 있거나 다른 브랜드가 먼저 나온 문장은
 * 그 브랜드의 이야기이므로 쓰지 않는다. 주인이 분명하지 않으면 비운다.
 */
export function reasonFor(
  text: string,
  names: readonly Named[],
  tails: readonly string[] = [],
  all: readonly Named[] = names,
  max = 110,
): string | null {
  const lines = text.replace(/\r/g, "").split("\n"),
    me = names[0]?.ref;
  const first = (s: string) => findNames(s, all, tails)[0];
  /** 이 문장이 우리 이름의 이야기인가 */
  const about = (s: string): boolean => {
    const f = first(s);
    if (f?.ref !== me) return false;
    const rest = s.slice(f!.at);
    return !ASIDE.test(rest.slice(Math.max(...names.map((n) => (rest.startsWith(n.name) ? n.name.length : 0)), 2)));
  };
  const clean = (s: string): boolean => tells(s) && !NOTICE.test(s);
  let spare: string | null = null,
    owner: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!,
      plain = tidy(line);
    if (!plain) continue;
    const row = /^\s*\|/.test(line),
      head = /^\s*#/.test(line),
      item = MARK.test(line) || plain.length <= 30;
    // 표의 머리줄
    if (row && /^\s*\|[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "")) continue;
    // 링크 하나뿐인 줄은 파는 곳의 제목이지 AI가 한 말이 아니다.
    if (LINK.test(line) && line.replace(LINKS, "").replace(/[^\p{L}]/gu, "").length < 4) continue;
    const lead = first(plain);
    if (head || /^\s{0,1}(?:\d{1,2}[.)]|[-*•·]|\*\*)/.test(line)) owner = lead?.ref ?? (head ? null : owner);
    if (!findNames(plain, names, tails).length) continue;
    if (item && lead?.ref === me) {
      if (row) {
        const cells = plain
            .split(/\s*\|\s*/)
            .map((c) => c.trim())
            .filter(Boolean),
          at = cells.findIndex((c) => first(c)?.ref === me);
        const more = cells
          .slice(at + 1)
          .filter((c) => /[가-힣a-z]{2}/i.test(c))
          .join(" / ");
        if (more.length >= 6) spare ??= short(more, max);
        continue;
      }
      // 이름 뒤에 바로 이어 적은 설명
      const parts = plain.split(/\s*(?::|：|\s[–—-]\s|–|—)\s*/),
        at = parts.findIndex((p) => first(p)?.ref === me),
        after = parts
          .slice(at + 1)
          .join(" ")
          .trim();
      const own = (s: string): boolean => {
        const f = first(s);
        return clean(s) && (!f || f.ref === me);
      };
      const said = sentences(after).find(own);
      if (said) return short(said, max);
      // 딸린 줄들. 다음 항목이 나오거나, 빈 줄 뒤에 들여 쓰지 않은 줄이 오면 멈춘다.
      const under: string[] = [];
      let gap = false;
      for (const next of lines.slice(i + 1, i + 14)) {
        if (!next.trim()) {
          if (under.length) break;
          gap = true;
          continue;
        }
        if (
          NEXT.test(next) ||
          (gap && !head && !/^\s/.test(next)) ||
          (MARK.test(next) && MARK.test(line) && !/^\s*(?:#|\d)/.test(line) && depth(next) <= depth(line))
        )
          break;
        if (LINK.test(next) && next.replace(LINKS, "").replace(/[^\p{L}]/gu, "").length < 4) continue;
        const t = tidy(next),
          full = sentences(t).find(own);
        if (full) return short(full, max);
        if (t.length >= 3 && !/[:：]$/.test(t) && !NOTICE.test(t) && (first(t)?.ref ?? me) === me) under.push(t);
      }
      spare ??= after.length >= 6 && !NOTICE.test(after) ? short(after, max) : under.length ? short(under.join(" / "), max) : null;
    }
    if (owner !== null && owner !== me) continue;
    const sentence = sentences(plain).find((s) => clean(s) && about(s));
    if (sentence) return short(sentence, max);
  }
  return spare && !BOAST.test(spare) && !GOODS.test(spare) ? spare : null;
}

/**
 * 그 말이 어느 제품 이야기인지: 말이 나온 자리에서 거슬러 올라가 그 브랜드가 적힌 줄을 찾는다.
 * 같은 브랜드의 다른 모델 사양을 추천받은 모델의 것으로 읽지 않게 하려는 것이다.
 */
export function modelOf(text: string, quote: string, called: readonly string[]): string | null {
  const lines = text.split("\n").map(tidy),
    key = quote.replace(/[….]+$/, "").slice(0, 12),
    at = lines.findIndex((l) => l.includes(key));
  if (at < 0) return null;
  for (let i = at; i >= Math.max(0, at - 6); i--) {
    const line = i === at ? lines[i]!.slice(0, lines[i]!.indexOf(key)) : lines[i]!;
    if (!called.some((n) => n.length > 1 && line.toLowerCase().includes(n.toLowerCase()))) continue;
    const name = line
      .replace(/^[\s•*·-]*(?:\d{1,2}[.)]\s*)?/, "")
      .replace(/^.*\|\s*(?=\S)/, "")
      .split(/[:：。]|\.\s/)[0]!
      .replace(/\s*[—–-]\s*$/, "")
      .trim();
    // 상점의 상품 제목처럼 보이는 것은 붙이지 않는다.
    return name.length >= 2 && name.length <= 34 && !/[★☆[\]【】]/.test(name) && !called.includes(name) ? name : null;
  }
  return null;
}
