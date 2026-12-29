/** 받은 답의 글에서 이름이 적힌 자리를 찾는다. 서버(예시)와 브라우저(붙여 넣은 글)가 함께 쓴다. */
export interface Spot {
  text: string;
  /** 몇 번째 이름인지. 이름이 아니면 null */ i: number | null;
}
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 굵은 글씨, 제목, 링크 표시를 풀고 빈 줄을 없앤다. */
export const plainText = (text: string): string =>
  text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/!?\[((?:[^[\]]|\[[^[\]]*\])+)\]\([^)\s]*\)/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/^(\s*)[*-]\s+/gm, "$1• ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

/** 다른 낱말의 일부를 칠하지 않는다: '이탈리안'의 리안, '조이면'의 조이, algae의 lg */
const JOSA = "은|는|이|가|을|를|의|와|과|도|로|만|에|랑|나|라|보다|부터|까지|처럼|으로";
const before = (w: string): string => (/^[a-z0-9]/i.test(w) ? "(?<![a-z0-9])" : /^[가-힣]/.test(w) ? "(?<![가-힣])" : "");
const after = (w: string): string =>
  /[a-z0-9]$/i.test(w) ? "(?![a-z0-9])" : /^[가-힣]{2}$/.test(w) ? `(?=$|[^가-힣]|(?:${JOSA})(?![가-힣]{2}))` : "";
/** 네 글자가 넘는 한글 이름은 '실버 크로스'처럼 띄어 써도 찾는다. */
const body = (w: string): string =>
  w
    .split(/\s+/)
    .map((x) => (/^[가-힣]{4,}$/.test(x) ? [...x].join("\\s?") : esc(x)))
    .join("\\s*");

export function spots(text: string, names: readonly (readonly string[])[]): Spot[] {
  const words = names
    .flatMap((xs, i) => [...new Set(xs)].filter((w) => w.trim().length >= 2).map((w) => ({ w: w.trim(), i })))
    .sort((a, b) => b.w.length - a.w.length);
  if (!words.length) return [{ text, i: null }];
  const re = new RegExp(words.map(({ w }) => `(${before(w)}${body(w)}${after(w)})`).join("|"), "gi");
  const out: Spot[] = [];
  let end = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > end) out.push({ text: text.slice(end, m.index), i: null });
    out.push({ text: m[0], i: words[m.slice(1).findIndex((x) => x !== undefined)]!.i });
    end = m.index + m[0].length;
  }
  if (end < text.length) out.push({ text: text.slice(end), i: null });
  return out;
}

/** 긴 글을 다 보이지 않고, 이름마다 처음 나온 줄만 뽑는다. 이름 앞이 길면 앞을 줄인다. */
export function digest(text: string, names: readonly (readonly string[])[]): Spot[][] {
  const seen = new Set<number>();
  return plainText(text)
    .split("\n")
    .flatMap((line) => {
      const row = spots(line.trim(), names),
        fresh = row.flatMap((x) => (x.i !== null && !seen.has(x.i) ? [x.i] : []));
      if (!fresh.length) return [];
      fresh.forEach((i) => seen.add(i));
      const first = row[0]!;
      return [first.i === null && first.text.length > 34 ? [{ text: `…${first.text.slice(-26)}`, i: null }, ...row.slice(1)] : row];
    });
}
