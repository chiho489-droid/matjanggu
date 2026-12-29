/** 받은 답의 글에서 이름이 적힌 자리를 찾는다. 서버(예시)와 브라우저(붙여 넣은 글)가 함께 쓴다. */
export interface Spot {
  text: string;
  /** 몇 번째 이름인지. 이름이 아니면 null */ i: number | null;
}
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 굵은 글씨, 제목, 링크 표시를 풀고 빈 줄을 줄인다. */
export const plainText = (text: string): string =>
  text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/!?\[((?:[^[\]]|\[[^[\]]*\])+)\]\([^)\s]*\)/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/^(\s*)[*-]\s+/gm, "$1• ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

export function spots(text: string, names: readonly (readonly string[])[]): Spot[] {
  const words = names
    .flatMap((xs, i) => [...new Set(xs)].filter((w) => w.trim().length >= 2).map((w) => ({ w: w.trim(), i })))
    .sort((a, b) => b.w.length - a.w.length);
  if (!words.length) return [{ text, i: null }];
  // 로마자 이름은 다른 낱말의 일부가 아닐 때만 찾는다. 띄어쓰기는 달라도 된다.
  const re = new RegExp(
    words
      .map(
        ({ w }) =>
          `(${/^[a-z0-9]/i.test(w) ? "(?<![a-z0-9])" : ""}${w.split(/\s+/).map(esc).join("\\s*")}${/[a-z0-9]$/i.test(w) ? "(?![a-z0-9])" : ""})`,
      )
      .join("|"),
    "gi",
  );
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
