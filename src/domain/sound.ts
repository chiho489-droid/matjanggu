/** 한글 표기와 로마자 표기가 같은 이름인지 소리의 뼈대(자음 차례)로 견준다. 로비두 = Robidu, 스타벅스 = Starbucks */

const LEAD = ["k", "k", "n", "t", "t", "l", "m", "p", "p", "s", "s", "", "s", "s", "s", "k", "t", "p", ""];
const TAIL = [
  "",
  "k",
  "k",
  "k",
  "n",
  "n",
  "n",
  "t",
  "l",
  "l",
  "l",
  "l",
  "l",
  "l",
  "l",
  "l",
  "m",
  "p",
  "p",
  "t",
  "t",
  "n",
  "t",
  "t",
  "k",
  "t",
  "p",
  "",
];
const squeeze = (s: string): string =>
  s
    .replace(/[^klmnpst-]/g, "")
    .replace(/-+/g, "")
    .replace(/(.)\1+/g, "$1");

function hangul(w: string): string {
  let out = "";
  for (const ch of w) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out += `${LEAD[Math.floor(c / 588)]}-${TAIL[c % 28]}`;
    else if (/[a-z]/.test(ch)) return "";
  }
  return squeeze(out);
}

function latin(w: string, keepR: boolean, softG: boolean, hardNg: boolean): string {
  let s = w
    .replace(/&/g, "n")
    .replace(/tch|ch|sh/g, "s")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/ng/g, hardNg ? "nk" : "n");
  if (softG) s = s.replace(/g(?=[eiy])/g, "s");
  s = s
    .replace(/r(?=[^aeiouy]|$)/g, keepR ? "l" : "")
    .replace(/r/g, "l")
    .replace(/[jz]/g, "s")
    .replace(/x/g, "ks")
    .replace(/[cgq]/g, "k")
    .replace(/[bfv]/g, "p")
    .replace(/d/g, "t");
  return squeeze(s.replace(/[aeiouyhw]/g, "-"));
}

const both = [false, true];
const romans = (w: string): string[] => both.flatMap((r) => both.flatMap((g) => both.map((n) => latin(w, r, g, n))));

/** 로마자는 r, g, ng를 읽는 법이 둘이라 뼈대가 여럿일 수 있다. "Hello부엉"처럼 섞어 쓴 이름은 토막마다 읽어 잇는다. */
const heard = new Map<string, Set<string>>();
export function sounds(word: string): Set<string> {
  const known = heard.get(word);
  if (known) return known;
  let out = [""];
  for (const m of word
    .normalize("NFKC")
    .toLowerCase()
    .matchAll(/[가-힣]+|[a-z&][a-z&'’. -]*/g)) {
    const next = /[가-힣]/.test(m[0]) ? [hangul(m[0])] : romans(m[0]);
    out = [...new Set(out.flatMap((a) => next.map((b) => squeeze(a + b))))];
  }
  const all = new Set(out.filter(Boolean));
  if (heard.size > 4000) heard.clear();
  heard.set(word, all);
  return all;
}

const V = ["a", "e", "a", "e", "o", "e", "o", "e", "o", "a", "e", "e", "o", "u", "o", "e", "i", "u", "", "i", "i"];
const C1 = ["k", "k", "n", "t", "t", "l", "m", "p", "p", "s", "s", "", "s", "s", "s", "k", "t", "p", "h"];
/** 모음까지 남긴 거친 소리. 아카나 = akana = Acana, 뉴나 = nuna */
function rough(word: string): string {
  let out = "";
  for (const ch of word.normalize("NFKC").toLowerCase()) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += c >= 0 && c < 11172 ? C1[Math.floor(c / 588)]! + V[Math.floor((c % 588) / 28)]! + TAIL[c % 28]! : ch;
  }
  if (/[가-힣]/.test(word)) return out.replace(/(.)\1+/g, "$1");
  return out
    .replace(/tch|ch|sh/g, "s")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cgq]/g, "k")
    .replace(/[jz]/g, "s")
    .replace(/x/g, "ks")
    .replace(/[bfv]/g, "p")
    .replace(/d/g, "t")
    .replace(/r(?=[^aeiouy]|$)/g, "")
    .replace(/r/g, "l")
    .replace(/ie$|y/g, "i")
    .replace(/ea|ee/g, "i")
    .replace(/ou|oo/g, "u")
    .replace(/w/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/[^a-z]/g, "");
}
/** 자음이 적어 뼈대로는 못 알아보는 짧은 이름을, 모음까지 같을 때만 같다고 본다. */
export const sameRough = (a: string, b: string): boolean => {
  const x = rough(a);
  return x.length >= 3 && x === rough(b);
};

const VOWEL = ["a", "e", "a", "e", "e", "e", "e", "e", "o", "a", "e", "e", "o", "u", "e", "e", "i", "u", "", "i", "i"];
/** 자음이 하나뿐이면(에어모아 = Airmoa) 뼈대만으로는 모자라 끝의 두 모음까지 본다. */
const ending = (word: string): string =>
  [...word.normalize("NFKC").toLowerCase()]
    .map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00;
      return c >= 0 && c < 11172 ? VOWEL[Math.floor((c % 588) / 28)]! : /[aeiou]/.test(ch) ? ch : ch === "y" ? "i" : "";
    })
    .join("")
    .slice(-2);

export function sameSound(a: string, b: string, least = 2): boolean {
  const y = sounds(b);
  return [...sounds(a)].some(
    (k) =>
      y.has(k) &&
      (k.length >= least ||
        (least === 2 && k.length === 1 && Math.min(a.length, b.length) >= 3 && ending(a).length === 2 && ending(a) === ending(b))),
  );
}

/** 한 글자를 넣고 빼고 바꾸는 횟수 */
function steps(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}
/**
 * 자음 차례가 같고, 모음까지 넣은 소리도 얼추 같은가. 자음만 보면 '휴대폰'이 TVING, '사용자'가 Sennheiser가 된다.
 * 실제 답 114개에서 그런 일이 있어 넣었다.
 */
export function heardAs(a: string, b: string, least = 2): boolean {
  // KNS처럼 글자를 하나씩 읽는 줄임말은 소리로 견주지 않는다.
  if ([a, b].some((w) => /[a-z]/i.test(w) && !/[aeiouy]/i.test(w))) return false;
  if (sameRough(a, b)) return true;
  // EDB처럼 짧은 줄임말은 자음 두엇이 우연히 겹치기 쉽다.
  if ([a, b].some((w) => /^[a-z]{1,3}(?![a-z])/i.test(w)) || !sameSound(a, b, least)) return false;
  const x = rough(a),
    y = rough(b);
  return steps(x, y) <= Math.max(1, Math.floor(Math.max(x.length, y.length) * 0.42));
}
