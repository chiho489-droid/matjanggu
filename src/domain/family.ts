/**
 * 제품 이름을 브랜드로 묶는다.
 *
 * GenRank의 순위에는 '코웨이'와 '코웨이 아이콘 얼음정수기 미니'가 따로 있고, 같은 회사가 '삼성'과 'Samsung Electronics'로 나뉘기도 한다.
 * 제품 이름은 답마다 조금씩 달라서 그대로 견주면 모두 드문 이름이 된다. 그래서 브랜드로 묶어 견준다.
 *
 * 한 답에 같은 브랜드의 제품이 둘 나올 수 있으므로 횟수를 더하지 않는다. 묶음에서 가장 큰 횟수를 '적어도 이만큼'으로 쓴다.
 * 어느 AI가 한 번이라도 말했는지는 묶어도 정확하다.
 */
import { norm, type Named } from "./names.ts";
import { heardAs } from "./sound.ts";
import type { Brand } from "./verdict.ts";

/** 회사 이름 뒤에 붙었다 떨어졌다 하는 말 */
const FIRM = /(전자|electronics)$/;
/** 여러 이름의 앞에 두루 오는 말. 이것만 같다고 묶지 않는다. */
export const COMMON = new Set(
  `the a la le el dr mr new more my real super smart pro best good natural organic premium original korea seoul
  더 뉴 닥터 미스터 라 르 리얼 슈퍼 스마트 프로 베스트 굿 내추럴 유기농 무농약 프리미엄 오리지널 국내산 국산 수입 무선 유선 미니 휴대용 가정용 업소용 원목 천연 순수 우리 신선한 착한 바른 참 진짜 국민 하이 올 원 오늘의 나의
  한국 국립 시립 도립 서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 강남 강북 강서 강동 송파 서초 마포 홍대 신촌 잠실 분당 판교 일산 수원 성남 용인 안양 부천 천안 청주 전주 포항 창원 김해 해운대
  brazil colombia ethiopia kenya guatemala 브라질 콜롬비아 에티오피아 케냐 과테말라 인도네시아 덴마크 스위스 독일 일본 미국 호주 캐나다 이탈리아 프랑스 스웨덴 캘리포니아 노르딕
  라이프 스포츠 네이처 뷰티 헬스 헬시 베이비 키즈 홈 하우스 그린 블루 블랙 화이트 골드 실버 비건 약산성 저자극 대용량 초경량 고농축 얼음 직수 접이식 충전식 신형 신상 인기 정품`.split(
    /\s+/,
  ),
);
/** 소리의 뼈대가 너무 짧아 소리로는 못 알아보는, 두 가지로 적히는 회사 */
const ALSO: Record<string, string> = {
  cuckoo: "쿠쿠",
  lg: "엘지",
  bbq: "비비큐",
  kt: "케이티",
  ikea: "이케아",
  sony: "소니",
  bose: "보스",
  iope: "아이오페",
  apple: "애플",
  airpods: "에어팟",
  macbook: "맥북",
  macmini: "맥미니",
  imac: "아이맥",
  iphone: "아이폰",
  ipad: "아이패드",
  galaxy: "갤럭시",
  beautyofjoseon: "조선미녀",
  nationalgeographic: "내셔널지오그래픽",
  tripcom: "트립닷컴",
  victorinox: "빅토리녹스",
  americantourister: "아메리칸투어리스터",
  google: "구글",
  xiaomi: "샤오미",
};
/** 한 회사를 적는 여러 꼴. 첫째가 화면에 쓰는 이름이다. */
const SAME: string[][] = [
  ["자로우", "재로우", "jarrow"],
  ["나우푸드", "나우푸즈", "nowfoods"],
  ["솔가", "solgar"],
  ["네이처메이드", "naturemade"],
  ["픽셀", "pixel"],
  ["젠하이저", "sennheiser"],
  ["에이수스", "아수스", "asus"],
  ["에이서", "acer"],
  ["뱅앤올룹슨", "bangolufsen"],
  ["모토로라", "motorola"],
  ["샤크", "shark"],
  ["앤커", "anker"],
  ["템퍼", "템퍼페딕", "tempur", "tempurpedic"],
  ["나우", "나우프레시", "나우프레쉬", "nowfresh"],
  ["스포츠리서치", "sportsresearch"],
  ["시저", "cesar"],
  ["오디지", "audeze"],
  ["비츠", "beats"],
  ["쏜", "쏜리서치", "thorne"],
  ["로지텍", "logitech"],
  ["씰리", "sealy"],
  ["허츠", "hertz"],
  ["에이비스", "avis"],
  ["부가부", "부가구", "bugaboo"],
  ["딥티크", "딥디크", "diptyque"],
  ["cj", "씨제이", "cj제일제당", "씨제이제일제당"],
  ["lg유플러스", "유플러스", "lgu+", "u+", "u+tv", "lgu", "utv"],
];
const KIN = new Map(SAME.flatMap((g) => g.map((w) => [w, g] as const)));
/** 회사 이름 없이도 두루 불리는 제품 이름 → 회사 */
const LINE: Record<string, string> = Object.fromEntries(
  (
    [
      ["애플", "airpods 에어팟 macbook 맥북 macmini 맥미니 imac 아이맥 iphone 아이폰 ipad 아이패드 mac 맥 애플워치"],
      ["삼성", "galaxy 갤럭시 비스포크 bespoke"],
      ["구글", "pixel 픽셀"],
      ["레노버", "thinkpad 씽크패드"],
      ["LG전자", "퓨리케어 코드제로 휘센 그램"],
    ] as const
  ).flatMap(([firm, xs]) => xs.split(" ").map((x) => [x, firm])),
);
/** 사람 이름처럼 두 낱말이 모여야 브랜드가 되는 앞 낱말. "Tom Ford"를 Tom으로 부르지 않으려는 것이다. */
const GIVEN = new Set(
  "tom jo paul louis elizabeth ralph marc giorgio calvin jean issey estee maison yves kate michael tommy hugo dolce saint 톰 조 폴 루이 엘리자베스 랄프 마크 조르지오 캘빈 장 이세이 에스티 메종 입생 케이트 마이클 타미 휴고 돌체".split(
    " ",
  ),
);
/** 떼어도 같은 곳을 가리키는 업종 말 */
const ENDS = ["침대", "제약", "식품", "어학원", "학원", "치과", "의원", "병원", "임플란트", "네트워크", "커피", "코리아"];
/** 앞뒤를 이어 이름을 만드는 말: Beauty of Joseon, 아쿠아 디 파르마 */
/** 뒤에 다른 말이 붙어도 어느 회사 것인지 아는 제품 이름: 갤럭시탭, 아이폰18, 애플펜슬, Z 폴드8 */
const lineOf = (t: readonly string[]): string | undefined =>
  LINE[t[0] ?? ""] ??
  [
    ["삼성", /^(?:갤럭시|galaxy|z폴드|z플립|zfold|zflip)/],
    ["애플", /^(?:아이폰|아이패드|에어팟|맥북|애플|iphone|ipad|airpods|macbook)/],
  ].flatMap(([firm, re]) => ((re as RegExp).test(t.slice(0, 2).join("")) ? [firm as string] : []))[0];
const LINK = new Set("of de di du la le and 오브 디 드 데 뒤 라 르 앤 엔".split(" "));

const cut = (w: string): string => {
  const s = w.replace(FIRM, "");
  return s.length >= 2 ? s : w;
};
/** 이름 뒤에 붙은 풀이: "National Geographic luggage brand", "싸이벡스 (유아용품 브랜드)" */
const plainName = (name: string): string =>
  name
    .replace(/\s*[([（][^)\]）]*(?:브랜드|brand)[)\]）]/i, "")
    .replace(/(?:\s+(?:luggage|coffee|mattress|skincare|pet\s*food))?\s+(?:brand|product)$/i, "")
    .trim() || name;
const bare = (name: string): string =>
  plainName(name)
    .replace(/\s*[([（].*?[)\]）]\s*/g, " ")
    .trim() || name;
/** "Bowers & Wilkins"는 한 낱말로 본다. */
const tokens = (name: string): string[] => {
  const t = bare(name)
    .replace(/\s*&\s*/g, "&")
    .replace(/^(?:new|신형|올뉴|더\s뉴)\s+/i, "")
    .replace(/\.(?:co\.kr|com|kr)$/i, "")
    .split(/[\s/·,]+/)
    .filter((x) => norm(x));
  let n = t.length > 2 && LINK.has(norm(t[1]!)) ? 3 : t.length > 1 && GIVEN.has(norm(t[0]!)) ? 2 : 1;
  while (n > 2 && n < t.length && /^(?:a|an|the)$/i.test(t[n - 1]!)) n++;
  return n > 1 ? [t.slice(0, n).join(" "), ...t.slice(n)] : t;
};
const hangul = (s: string): boolean => /^[가-힣]+$/.test(s);
const latin = (s: string): boolean => /^[a-z]+$/.test(s);

/** 긴 이름은 끝 글자만 달라도 같은 이름으로 본다. 아메리칸투어리스트 = 아메리칸투어리스터 */
const typo = (a: string, b: string): boolean => a.length >= 6 && a.length === b.length && a !== b && a.slice(0, -1) === b.slice(0, -1);
/** 오토유럽과 trip은 자음 차례가 같지만 첫소리가 다르다. */
const opens = (w: string): boolean =>
  /^[aeiouwyh]/.test(w) || (/^[가-힣]/.test(w) && [11, 18].includes(Math.floor((w.charCodeAt(0) - 0xac00) / 588)));
const alike = (a: string, b: string): boolean =>
  a === b || ALSO[a] === b || ALSO[b] === a || typo(a, b) || (KIN.get(a)?.includes(b) ?? false);
/** '오뚜기'와 '오뚜기밥', 'CJ'와 'CJ제일제당': 홀로 쓰인 이름 뒤에 말이 더 붙은 것. 두 글자 한글은 우연히 겹치기 쉬워 뺀다. */
const grows = (a: string, b: string): boolean =>
  b.length > a.length && b.startsWith(a) && (/^[가-힣]{3,}$/.test(a) || (/^[a-z]{2,}$/.test(a) && /[가-힣]/.test(b[a.length] ?? "")));
/** 같은 이름을 다른 글자로 적은 것 */
const other = (w: string): string[] =>
  [
    ALSO[w],
    ...(KIN.get(w) ?? []),
    ...Object.entries(ALSO)
      .filter(([, ko]) => ko === w)
      .map(([en]) => en),
  ].filter((x): x is string => !!x);
/** 괄호 안팎의 글자가 다른가. "씰리 (Sealy)"는 다른 표기이고 "톡톡어학원 (성인 회화)"는 풀이다. */
const mixed = (a: string, b: string): boolean => /[가-힣]/.test(a) !== /[가-힣]/.test(b);
/** 같은 회사를 적은 두 낱말인가. 소리는 한글과 로마자 사이에서만 견준다. */
function sameWord(a: string, b: string): boolean {
  return alike(a, b) || (((hangul(a) && latin(b)) || (latin(a) && hangul(b))) && opens(a) === opens(b) && heardAs(a, b, 3));
}

/** 우리말로 널리 불리는 이름이면 그렇게 적는다. LG나 KT처럼 로마자로 부르는 이름은 둔다. */
const shown = (key: string, name: string, whole: boolean): string =>
  whole && ALSO[key] && !/^(?:lg|kt|bbq)$/.test(key) ? ALSO[key]! : name;

export interface Member {
  ref: string;
  name: string;
  said: number[];
}
export interface Family extends Brand {
  /** 묶인 이름들. 혼자면 자기 하나 */
  members: Member[];
  /** 글에서 이 브랜드로 볼 이름들. 첫째가 화면에 쓰는 이름이다. */
  names: string[];
  /** 횟수가 '적어도'인지. 제품으로 센 것을 브랜드로 말할 때 true */
  least: boolean;
}

/**
 * topic: 분야 이름의 낱말들. '커피', '매트리스'처럼 분야를 뜻하는 말로는 묶지 않는다.
 * goods: 물건을 파는 분야인지. 물건 이름은 거의 '브랜드 + 제품'이라 첫 낱말로 묶는다. 병원이나 학원 이름은 첫 낱말이
 * 지역이나 대학일 때가 많아서, 이름 전체가 다른 이름의 앞부분일 때만 묶는다.
 */
export function families(brands: readonly Brand[], topic: readonly string[], goods: boolean): Family[] {
  const all = brands.map((b) => {
    const raw = tokens(b.name),
      t = raw.map(norm),
      inner = /[([（]\s*([^()[\]（）/]+?)\s*[)\]）]/.exec(b.name)?.[1] ?? "";
    // 이름 전체, 그리고 '씰리 (Sealy)'처럼 괄호에 다르게 적은 이름
    const full = [
      cut(t.join("")),
      ...(inner && t.length <= 2 && !/\d/.test(inner) && inner.split(/\s+/).length <= 2 && mixed(inner, bare(b.name))
        ? [cut(norm(inner))]
        : []),
    ];
    /** 앞 낱말 하나, 둘, 셋을 이은 것 */
    const lead = [1, 2, 3].filter((n) => n <= t.length).map((n) => cut(t.slice(0, n).join(""))),
      firm = goods ? lineOf(t) : undefined;
    // '해커스어학원'과 '해커스'
    if (t.length === 1) {
      const e = ENDS.find((x) => t[0]!.endsWith(x) && t[0]!.length - x.length >= 3);
      if (e) lead.push(t[0]!.slice(0, -e.length));
    }
    return {
      b,
      raw: firm ? [firm, ...raw] : raw,
      t: firm ? [norm(firm), ...t] : t,
      full,
      lead: firm ? [cut(norm(firm)), ...lead] : lead,
      line: firm ? raw[0]! : "",
    };
  });
  type One = (typeof all)[number];
  const weak = (w: string): boolean => w.length < 2 || COMMON.has(w) || /^\d+$/.test(w) || topic.includes(w);
  const parent = all.map((_, i) => i);
  const top = (i: number): number => {
    while (parent[i] !== i) i = parent[i]!;
    return i;
  };
  const join = (a: number, b: number): void => {
    const x = top(a),
      y = top(b);
    if (x !== y) parent[Math.max(x, y)] = Math.min(x, y);
  };
  const under = (a: One, c: One): boolean => a.full.some((f) => !topic.includes(f) && c.lead.some((l) => sameWord(f, l)));

  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const x = all[i]!,
        y = all[j]!;
      // '스포츠 리서치'와 '스포츠리서치'
      const glued =
        goods &&
        [
          [x, y],
          [y, x],
        ].some(([p, q]) =>
          p!.lead
            .slice(1)
            .some((l) => l.length >= 4 && !weak(l) && (l === q!.lead[0] || (q!.lead.slice(1).includes(l) && weak(q!.lead[0]!)))),
        );
      if (
        under(x, y) ||
        under(y, x) ||
        glued ||
        (goods &&
          !weak(x.lead[0]!) &&
          !weak(y.lead[0]!) &&
          (sameWord(x.lead[0]!, y.lead[0]!) ||
            (x.t.length === 1 && grows(x.lead[0]!, y.lead[0]!)) ||
            (y.t.length === 1 && grows(y.lead[0]!, x.lead[0]!)) ||
            x.lead.some((l) => l.length >= 3 && l === y.lead[0]) ||
            y.lead.some((l) => l.length >= 3 && l === x.lead[0])))
      )
        join(i, j);
    }
  // '맥북 에어'처럼 제품 이름만 적힌 것은, 그 말을 둘째 낱말로 쓰는 브랜드가 하나뿐이면 거기에 넣는다.
  if (goods)
    all.forEach((x, i) => {
      const w = x.lead[0]!;
      if (weak(w)) return;
      const owners = new Set(all.flatMap((y, j) => (y.t[1] && !weak(y.lead[0]!) && top(j) !== top(i) && alike(w, y.t[1]) ? [top(j)] : [])));
      if (owners.size === 1) join(i, [...owners][0]!);
    });

  const groups = new Map<number, number[]>();
  all.forEach((_, i) => {
    const r = top(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  return [...groups.values()].map((ids): Family => {
    const mine = ids.map((i) => all[i]!),
      first = mine[0]!;
    const members = mine.map(({ b }) => ({ ref: b.ref, name: b.name, said: b.said }));
    const said = first.b.said.map((_, k) => Math.max(...members.map((m) => m.said[k] ?? 0)));
    const base = { rank: first.b.rank, said, members };
    if (mine.length === 1) {
      // 하나뿐인 물건도 '아토팜 야외놀이 선스틱'은 아토팜으로 부른다. 로마자 이름은 어디까지가 브랜드인지 몰라 그대로 둔다.
      const w = first.lead[0]!,
        short = goods && first.t.length > 1 && (/^[가-힣]+\d*$/.test(w) || /\s/.test(first.raw[0]!)) && !weak(w);
      const plain = plainName(first.b.name),
        name = short || first.t.length === 1 ? shown(w, short ? first.raw[0]! : plain, true) : shown(norm(plain), plain, true);
      return {
        ...base,
        ref: first.b.ref,
        name,
        names: called([name, first.b.name, ...(first.line ? [first.line] : [])], topic),
        least: short,
      };
    }
    // 묶음의 이름: 브랜드만 적힌 이름 > 두루 쓰인 첫 낱말. 그 안에서는 한글로 적힌 것 먼저.
    const alone = mine.filter((x) => x.t.length === 1 && mine.some((y) => y !== x && under(x, y)));
    const heads = alone.length
      ? alone
      : goods
        ? mine.filter((x) => !weak(x.lead[0]!))
        : mine.filter((x) => mine.some((y) => y !== x && under(x, y)));
    const count = (x: One): number =>
      mine.filter((y) => y.lead.some((l) => sameWord(l, goods || alone.length ? x.lead[0]! : x.full[0]!))).length;
    const pick = [...(heads.length ? heads : mine)].sort(
      (x, y) => count(y) - count(x) || Number(hangul(y.lead[0]!)) - Number(hangul(x.lead[0]!)),
    )[0]!;
    const plain = alone.length || goods ? pick.raw[0]!.replace(/&/g, " & ") : bare(pick.b.name),
      key = cut(norm(plain));
    // 'Paul Bassett Signature'는 폴바셋과 소리가 같은 앞 두 낱말까지를 이름으로 본다.
    const also = mine.flatMap((x) => {
      const n = x.lead.findIndex((l) => sameWord(l, key));
      const s = n >= 0 ? x.raw.slice(0, n + 1).join(" ") : goods ? x.raw[0]! : "";
      return [s.replace(/&/g, " & "), x.line].filter((v) => v && !weak(cut(norm(v))));
    });
    // 같은 이름을 한글로도 적었으면 한글로 부른다.
    const name = also.find((s) => hangul(norm(s)) && sameWord(cut(norm(s)), key)) ?? shown(key, plain, goods);
    return { ...base, ref: pick.b.ref, name, names: called([name, plain, ...also, ...members.map((m) => m.name)], topic), least: true };
  });
}

/** 글에서 그 이름으로 볼 꼴들: 다른 글자로 적은 것, "룡플란트 치과"의 룡플란트, "해커스어학원"의 해커스, "미소.kr"의 미소 */
function called(names: string[], topic: readonly string[]): string[] {
  const more = names.flatMap((n) => {
    const t = tokens(n),
      w = norm(t.join("")),
      end = [...topic, ...ENDS];
    const last = t.length > 1 && end.includes(norm(t.at(-1)!)) ? [t.slice(0, -1).join(" ")] : [];
    const tail =
      t.length === 1
        ? end
            .filter((e) => w.endsWith(e) && w.length - e.length >= 3)
            .sort((a, b) => b.length - a.length)
            .slice(0, 1)
            .map((e) => w.slice(0, -e.length))
        : [];
    // "삼성 갤럭시 A37"은 글에서 갤럭시로만 불리기도 한다.
    const line = t.length > 1 ? LINE[norm(t[1]!)] : undefined,
      nick = line && alike(cut(norm(line)), cut(norm(t[0]!))) ? [t[1]!, ...other(norm(t[1]!))] : [];
    return [
      ...nick,
      ...other(cut(w)),
      ...(t.length > 1 ? other(cut(norm(t[0]!))) : []),
      ...last.filter((x) => norm(x).length >= 3),
      ...tail,
      ...(/\.(?:co\.kr|com|kr)$/i.test(n) ? [t.join(" ")] : []),
    ];
  });
  // 긴 제품 이름의 괄호 안("(정수기)", "(강아지용)")은 다른 표기가 아니라 풀이다.
  const whole = names.map((n) => {
    const inner = /[([（]\s*(.+?)\s*[)\]）]/.exec(n)?.[1];
    return inner && (!mixed(inner, bare(n)) || tokens(n).length > 2) ? bare(n) : n;
  });
  const seen = new Set<string>();
  return [...whole, ...more].filter((n) => {
    const k = norm(n);
    return k && !seen.has(k) && !!seen.add(k);
  });
}

/** 묶음에 없는 제품의 브랜드. 한글로 시작하는 물건 이름만 줄이고, 어디까지가 브랜드인지 모르면 그대로 둔다. */
export function brandName(name: string, topic: readonly string[], goods: boolean): string {
  const t = tokens(name),
    w = cut(norm(t[0] ?? ""));
  return goods && t.length > 1 && /^[가-힣]+\d*$/.test(w) && w.length > 1 && !COMMON.has(w) && !topic.includes(w) ? t[0]! : plainName(name);
}

/** 글에서 찾을 이름표. 같은 ref가 여러 번 나오며, 첫째가 화면에 쓰는 이름이다. */
export const named = (fs: readonly Family[]): Named[] => fs.flatMap((f) => f.names.map((name) => ({ ref: f.ref, name })));

/** 다른 자료(답 원문, 주별 기록)에 나온 이름이 어느 브랜드인지 찾는다. 순위 밖의 제품은 앞 낱말로 찾는다. */
export function finder(fs: readonly Family[], goods: boolean): (e: { ref: string; name: string }) => Family | null {
  const byRef = new Map(fs.flatMap((f) => f.members.map((m) => [m.ref, f] as const)));
  const byName = new Map<string, Family>();
  for (const f of fs)
    for (const n of f.names) {
      const k = cut(norm(bare(n)));
      if (!byName.has(k)) byName.set(k, f);
    }
  const heads = fs.flatMap((f) => [...new Set(f.names.map((n) => cut(norm(tokens(n)[0] ?? ""))))].map((h) => [h, f] as const));
  return (e) => {
    const hit = byRef.get(e.ref);
    if (hit) return hit;
    const u = tokens(e.name).map(norm),
      firm = goods ? lineOf(u) : undefined,
      t = firm ? [norm(firm), ...u] : u;
    if (!goods) return byName.get(cut(t.join(""))) ?? null;
    for (const n of [3, 2, 1]) {
      const f = n <= t.length ? byName.get(cut(t.slice(0, n).join(""))) : undefined;
      if (f) return f;
    }
    const w = cut(t[0] ?? ""),
      word = heads.find(([h]) => !COMMON.has(w) && sameWord(h, w));
    return word?.[1] ?? null;
  };
}
