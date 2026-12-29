/** 이름 뒤의 조사. 숫자와 로마자는 흔히 읽는 소리로 가리고, 읽는 법이 갈리는 끝소리만 둘 다 적는다. */
const closed = (word: string): boolean | null => {
  const end = (word.replace(/\s*[([（].*$/, "").at(-1) ?? "").toLowerCase(),
    c = end.charCodeAt(0) - 0xac00;
  if (c >= 0 && c < 11172) return c % 28 > 0;
  if (/[013678lmn]/.test(end)) return true;
  return /[2459aeiouyrszxfvhj+]/.test(end) ? false : null;
};
const tail = (word: string, a: string, b: string): string => {
  const x = closed(word);
  return x === null ? `${a}(${b})` : x ? a : b;
};
export const eul = (word: string): string => word + tail(word, "을", "를");
export const neun = (word: string): string => word + tail(word, "은", "는");
/** 작은따옴표를 씌운 말: ‘커피’를 */
export const quoteEul = (word: string): string => `‘${word}’${tail(word, "을", "를")}`;
