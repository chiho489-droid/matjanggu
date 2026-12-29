/** 이름 뒤의 조사. 한글로 끝나지 않으면 읽는 법을 몰라 둘 다 적는다. */
const closed = (word: string): boolean | null => {
  const c = (word.replace(/\s*[([（].*$/, "").at(-1) ?? "").charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 > 0 : null;
};
const pick = (word: string, a: string, b: string): string => {
  const x = closed(word);
  return word + (x === null ? `${a}(${b})` : x ? a : b);
};
export const eul = (word: string): string => pick(word, "을", "를");
export const neun = (word: string): string => pick(word, "은", "는");
