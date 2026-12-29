/** 글 속에서 브랜드 이름을 찾는다. 브라우저와 서버가 같은 코드를 쓴다. */

export interface Named {
  ref: string;
  name: string;
}
export interface Found {
  ref: string;
  name: string;
  at: number;
  times: number;
}

/** 추천받아 살 수 있는 브랜드가 아닌 것: 인증기관, 정부, 원산지. GenRank의 이름 목록에는 있지만 추천으로 세지 않는다. */
const NOT_BRAND = new Set(
  `usp nsf ifos haccp gmp cgmp iso fda kc 식약처 식품의약품안전처 식품안전나라 소비자원 한국소비자원 공정거래위원회 건강보험심사평가원 심평원 국토교통부
  브라질 콜롬비아 에티오피아 케냐 과테말라 인도네시아 코스타리카 온두라스 페루 베트남 brazil colombia ethiopia kenya guatemala`.split(
    /\s+/,
  ),
);
export const notBrand = (name: string): boolean => NOT_BRAND.has(norm(name)) || NOT_BRAND.has(norm(name.split(/\s+/)[0] ?? ""));

const JUNK = /[\s\p{P}\p{S}]/u;
const HANGUL = /[가-힣]/;
const LATIN = /[a-z0-9]/i;

/** 띄어쓰기, 문장부호, 대소문자 차이를 없앤 꼴 */
export function norm(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFKC").toLowerCase()) if (!JUNK.test(ch)) out += ch;
  return out;
}

/** norm()과 같은 꼴에, 글자마다 원문 위치를 붙인 것 */
export function mapped(text: string): { src: string; flat: string; pos: number[] } {
  const src = text.normalize("NFKC");
  const low = src.toLowerCase();
  // 소문자로 바꿀 때 길이가 달라지는 글자(İ 등)가 있으면 위치가 어긋나므로 원문 그대로 쓴다.
  const base = low.length === src.length ? low : src;
  let flat = "";
  const pos: number[] = [];
  for (let i = 0; i < base.length; i++) {
    const ch = base[i]!;
    if (JUNK.test(ch)) continue;
    flat += ch;
    pos.push(i);
  }
  return { src, flat, pos };
}

const LETTERS: Record<string, string> = {
  A: "에이",
  B: "비",
  C: "씨",
  D: "디",
  E: "이",
  F: "에프",
  G: "지",
  H: "에이치",
  I: "아이",
  J: "제이",
  K: "케이",
  L: "엘",
  M: "엠",
  N: "엔",
  O: "오",
  P: "피",
  Q: "큐",
  R: "알",
  S: "에스",
  T: "티",
  U: "유",
  V: "브이",
  W: "더블유",
  X: "엑스",
  Y: "와이",
  Z: "제트",
};

/**
 * 한 이름이 적히는 여러 꼴. "스타벅스(Starbucks)"는 전체, 괄호 앞, 괄호 안으로 불리고,
 * "LG전자"는 "엘지전자"로도 적힌다.
 */
export function variants(name: string): string[] {
  const forms = [name];
  const m = /^(.+?)\s*[([（]\s*(.+?)\s*[)\]）]\s*$/.exec(name);
  // 괄호 안은 다른 표기일 때만 이름으로 본다. "(2026)", "(1세대)", "(WD724RE)"는 이름이 아니다.
  if (m) forms.push(m[1]!, ...(/\d/.test(m[2]!) || m[2]!.split(/\s+/).length > 3 ? [] : [m[2]!]));
  for (const f of [...forms]) {
    const caps = /^([A-Z]{2,4})(?![A-Za-z0-9])/.exec(f);
    if (caps) forms.push([...caps[1]!].map((c) => LETTERS[c]).join("") + f.slice(caps[1]!.length));
  }
  return [...new Set(forms.map(norm))].filter((v) => v.length >= 2);
}

/**
 * 그 자리가 낱말의 처음인가. "청정수기"에서 "정수기"를 찾지 않으려는 것이다.
 * 끝은 로마자만 본다. 한글 이름 뒤에는 조사가 바로 붙기 때문이다.
 */
export function startsWord(src: string, at: number): boolean {
  const prev = src[at - 1],
    cur = src[at];
  if (!prev || !cur) return true;
  if (HANGUL.test(cur)) return !HANGUL.test(prev);
  return !(LATIN.test(cur) && LATIN.test(prev));
}
export function endsWord(src: string, at: number): boolean {
  const cur = src[at],
    next = src[at + 1];
  return !(cur && next && LATIN.test(cur) && LATIN.test(next));
}

const JOSA =
  /^(?:은|는|이|가|을|를|와|과|도|의|에|로|으로|만|랑|이랑|나|이나|보다|부터|까지|처럼|에서|에게|이라|라|이고|고|이며|며|이라고|라고|이라는|라는|입니다|이에요|예요|이다)(?![가-힣])/;

/**
 * 두 글자 한글 이름은 다른 낱말의 앞부분이기 쉽다("토스트기"의 토스, "현대백화점"의 현대).
 * 뒤가 끝이거나, 조사이거나, 그 분야의 낱말(tails)일 때만 이름으로 본다.
 */
function cleanEnd(src: string, at: number, length: number, tails: readonly string[]): boolean {
  if (length > 2 || !HANGUL.test(src[at] ?? "")) return true;
  const rest = src.slice(at + 1);
  return !HANGUL.test(rest[0] ?? "") || JOSA.test(rest) || tails.some((t) => rest.startsWith(t));
}

/** 긴 이름부터 찾고, 한 번 쓴 글자는 다시 쓰지 않는다("LG전자"를 "LG"로 또 세지 않게). */
export function findNames(text: string, brands: readonly Named[], tails: readonly string[] = []): Found[] {
  const { src, flat, pos } = mapped(text);
  const used = new Uint8Array(flat.length);
  const hits = new Map<string, Found>();
  const keys = brands.flatMap((b) => variants(b.name).map((v) => ({ v, b }))).sort((a, b) => b.v.length - a.v.length);
  for (const { v, b } of keys) {
    for (let i = flat.indexOf(v); i !== -1; i = flat.indexOf(v, i + 1)) {
      const end = i + v.length - 1;
      if (used.subarray(i, end + 1).some(Boolean)) continue;
      if (!startsWord(src, pos[i]!) || !endsWord(src, pos[end]!) || !cleanEnd(src, pos[end]!, v.length, tails)) continue;
      used.fill(1, i, end + 1);
      const hit = hits.get(b.ref);
      if (hit) {
        hit.times++;
        hit.at = Math.min(hit.at, pos[i]!);
      } else hits.set(b.ref, { ref: b.ref, name: b.name, at: pos[i]!, times: 1 });
    }
  }
  return [...hits.values()].sort((a, b) => a.at - b.at);
}
