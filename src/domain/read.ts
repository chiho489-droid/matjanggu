/**
 * 붙여 넣은 답에서 '추천된 이름'을 읽는다. 기계가 틀릴 수 있으므로 결과로 바로 쓰지 않고 사용자에게 확인받는다.
 *
 *  1. 구획: 글을 '추천', '확인할 점', '뺀 것', '출처'로 나눈다. 이름은 추천 구획에서만 뽑는다.
 *  2. 자리: 항목의 맨 앞에 온 이름을 추천으로 본다. 설명 속에 나온 이름도 켜 두되 그렇다고 알린다. GenRank도 답에 나온 이름을
 *     모두 세므로 세는 방식을 맞춘 것이다. 견주는 대상("A보다 조용한")과 말리는 이름은 꺼 둔다.
 *  3. 묶음: 낯선 이름은 기록에 있는 이름과 같은 목록에 나란히 있을 때만 이름으로 본다.
 *  4. 줄글: 이름이 든 마디에 "추천, 좋습니다"가 있는지, "권하지 않습니다"가 있는지 본다.
 *  5. 표기: 로비두=Robidu처럼 소리가 같거나, 한들=한들홈시스처럼 업종 말만 다르면 같은 이름인지 묻는다.
 */
import { findNames, norm, notBrand, variants, type Named } from "./names.ts";
import { heardAs, sounds } from "./sound.ts";

export type Why = "similar" | "new" | "negated" | "aside" | "unsure";
/** label: 답에 적힌 꼴, ref: 기록의 이름(없으면 null), on: 처음에 켜 둘지 */
export interface Read {
  label: string;
  ref: string | null;
  name: string;
  on: boolean;
  why: Why | null;
  at: number;
}

/* ---------- 낱말 ---------- */

const words = (s: string): Set<string> => new Set(s.split(/\s+/).map(norm));
/** 이름 자리에 와도 이름이 아닌 말 */
const LABELS =
  words(`가격 가격대 장점 단점 특징 추천 이유 결론 총평 요약 정리 참고 주의 주의사항 팁 비교 기준 종류 성능 디자인 기능 서비스 위치 주소 후기 평점 용량 크기 소음 필터
  관리 관리비 유지비 렌탈 렌탈료 요금 보증 설치 설치비 브랜드 제품 제품명 모델 모델명 항목 구분 순위 이름 업체 업체명 예산 용도 대상 출처 링크 마무리 최종 핵심 포인트 배송 할인 혜택
  맛 메뉴 분위기 영업시간 전화 사이즈 색상 재질 성분 원산지 구성 가성비 프리미엄 위생 안전 편의성 품질 신뢰도 접근성 전문성 강사 수강료 커리큘럼 보장 보험료 시설 주차 예약 체크리스트 방식
  무난 대중적 고급 저가 중가 고가 초보자 직장인 학생 가족 신혼부부 대가족 국내 해외 온라인 오프라인 기타 그외 입문 장거리 대회용 앱 곳 이곳 여기 이것 그것 저것 지역 평수 연식 날짜 조건 없음 무료 프로 맥스 미니 울트라 플러스 라이트 에어 슬림 스탠다드 시리즈 신제품 구형 신형
  pros cons price tip tips note summary best budget premium rating features free`);
const TAIL =
  /(추천|순위|이유|방법|기준|비교|정리|요약|팁|경우|대상|포인트|질문|사항|가이드|장단점|선택|렌탈료|요금|비용|주기|방식|여부|가능|납부액|체크리스트|리스트|기능|공간|견적|조건|특징|장점|단점|후기|종류|유형|타입|용도|목적|예산|상황|정책|보장|거리|시설|분위기|커리큘럼|성분|효과|옵션|불가|위주|입문|범위|기간|횟수|시간|날짜|일정|정도|수준|브랜드|제품|업체|모델|상품|라인업|점검|확인|상담|계약|약정|할인|혜택|필수|중요|표시|느낌|사용기|비교표|top\s*\d+)$/i;
const DOING = /(하|받|재|보|묻|읽|찾|고르|살피|따지|정하|챙기|내|쓰|사|두|맞추|줄이|늘리|나누|말리|헹구|바르)기$/;
const AMOUNT =
  /^(?:약|월|연|하루|총|1회)?\s*\d[\d,.~–-]*\s*(?:원|만|천|억|kg|g|l|ml|리터|%|퍼센트|개월|년|주|일|시간|분|평|단계|인|명|회|점|km|m|cm|mm|w|hz|gb|tb|세(?!대)|번|개|종|곳|층|호|㎡|db|k)/i;
/** 이름 뒤에 붙는 업종 말. 떼고도 같으면 같은 회사일 것으로 본다. */
const TRADE =
  /(?:전자|커피|홈시스|생활건강|코리아|그룹|컴퍼니|상회|연구소|클리닉|의원|병원|치과|피부과|한의원|학원|어학원|손해보험|손보|화재|생명|보험|은행|증권|카드|페이|호텔|리조트|펜션|하우스|익스프레스|이사|코스메틱|화장품|스토어|베이커리|제과|요양원|세무회계|테크|기어|랩|company|coffee|korea|lab|studio|hotel|clinic|academy|house)$/i;

/** 겉은 부정이지만 뜻은 추천인 말 */
const DOUBLE =
  /추천하지\s*않을\s*이유가?\s*없|빼놓을\s*수\s*없|빠질\s*수\s*없|빼면\s*섭섭|나쁘지\s*않|손색이?\s*없|아쉬울\s*(?:게|것이)\s*없|부족함이?\s*없/g;
const NOT =
  /추천하지|추천드리지|추천[^.]{0,14}(?:어렵|어려)|추천\s*대상이\s*아니|추천하진|추천드리진|추천\s*안\s|추천할\s*만하지|비추|권하지|권하진|권하고\s*싶지|권장하지|권해\s*드리지|좋은\s*선택(?:은|이)\s*아[니닙녜냐]|제외|빼겠|뺐|뺍니다|뺄게|뺀\s|빠졌|피하|찾지\s*못|확인되지|확인하지\s*못|확인할\s*수\s*없|알\s*수\s*없|맞지\s*않|고르지\s*않|넣지\s*않|담지\s*않|쓸\s*수\s*없|갈\s*수\s*없|가입할\s*수\s*없|끝났|종료|문\s*닫|폐업|공사\s*중|받지\s*마|쓰지\s*마|별로|탈락|살\s*필요[는가]?\s*없|굳이\s*(?:살|고를|쓸|갈)|후순위|우선순위에서\s*(?:밀|빼|뺐)|미루세요|\bskip\b|not\s+recommend|\bavoid\b|exclud|wouldn['’]t/i;
/** 목록 항목의 설명에 있으면 그 항목을 추천으로 보지 않는 말. "초보에게는 추천하지 않지만"처럼 이어지는 말은 뺀다. */
const DROP =
  /(?:추천하지|추천드리지|추천하진|추천드리진|권하지|권하진|권하고\s*싶지|권해\s*드리지)\s*않(?!지만|는\s*분|은\s*분)|추천\s*안\s*(?:해|합|드)|비추천|솔직히\s*비추|좋은\s*선택(?:은|이)\s*아[니닙녜냐]|(?:찾|확인하)지\s*못(?:했|해)|제외(?:가\s*맞|하겠|했|합)|(?:목록|후보|추천)에서\s*(?:뺐|빼|제외)|철회/;
const GOOD =
  /추천|권해|권합|권하|권할|좋|낫|나아|괜찮|어울|맞습|맞아요|넣어|고르세요|고르시|무난|제일|가장|으뜸|최고|1순위|첫\s*번째|두\s*번째|세\s*번째|그다음|다음은|꼭\s*가|부터\s*가|만합|만해|꼽|언급되|유명|인기|편하|편합|충분|recommend|best|great|good|top\s*pick|go\s+with|try/i;
/** 이름 바로 뒤에 오면 비교 대상이거나 예로 든 것 */
const COMPARED = /^(?:\s\S{1,8})?\s*(?:보다|(?:와|과|이랑|랑|하고)\s*(?:견주|비교|달리|다르)|에\s*비해|\s*대신|\s*같은|처럼|\s*말고)/;
const JOSA = "은|는|이|가|을|를|와|과|도|의|에|로|으로|만|랑|이랑|나|이나|보다|부터|까지|처럼|에서|에게";

/* ---------- 구획 ---------- */

type Section = "pick" | "check" | "reject" | "source";
const S_REJECT =
  /제외|빠진|빠지는|않은\s*(?:곳|제품|업체|이름)|비추천|추천하지|피해야|피하|피할|거를|말리는|사지\s*말|뺀|뺐|탈락|아쉬운\s*(?:곳|제품|점)|\bskip\b|not\s+recommend|\bavoid\b/i;
const S_SOURCE = /^(?:출처|참고\s*(?:자료|문헌|링크)|관련\s*(?:글|링크|문서)|sources?|references?)/i;
const S_CHECK =
  /확인|체크|볼\s*(?:것|점)|살펴|고를\s*때|고르는|고르세요|고르기|선택\s*(?:가이드|기준|팁|방법)|기준|주의|참고|팁|전에|기억|질문|알려\s*주|준비|챙길|챙기|방법|순서|조건|왜\s|이유|비용|가격|요금|how\s+to|tips?\b|check|before|note|faq/i;
const S_PICK = /추천|top\s*\d|순위|베스트|제품|업체|목록|리스트|후보|곳|picks?|브랜드|결론/i;
function sectionOf(label: string): Section | null {
  if (S_REJECT.test(label)) return "reject";
  if (S_SOURCE.test(label)) return "source";
  if (/추천|top\s*\d|순위/i.test(label) && !/기준|방법|전에|볼\s*(?:것|점)|이유|대상/.test(label)) return "pick";
  if (S_CHECK.test(label)) return "check";
  return S_PICK.test(label) ? "pick" : null;
}

/* ---------- 줄 ---------- */

const unlink = (s: string): string =>
  s.replace(/!?\[((?:[^[\]]|\[[^[\]]*\])+)\]\([^)]*\)/g, "$1").replace(/【[^】]*】|\[\d+(?:,\s*\d+)*\]/g, "");
const undress = (s: string): string =>
  unlink(s)
    .replace(/[*_`#>~]+/g, "")
    .replace(/^\s*\d{1,2}\uFE0F?\u20E3/u, "")
    .replace(/^[^\p{L}\p{N}‘’“”'"]+/u, "")
    .replace(/^(?:top\s*)?\d{1,2}\s*(?:위|등|순위)\s*[:.)\-–]?\s*|^top\s*\d{1,2}\s*[:.)\-–]?\s*/i, "")
    .replace(/^[^\p{L}\p{N}‘“'"]+/u, "")
    .trim();
const unquote = (s: string): string => s.replace(/[‘’“”'"「」『』]/g, "").trim();
const isSentence = (s: string): boolean => /\s/.test(s.trim()) && /(?:[가-힣][요다까죠음임됨지]|[a-z]{3,}\.)[.!?~ㅋㅎ]*$/.test(s.trim());
/** 이름과 설명을 가르는 표. 붙임표는 앞뒤에 띄어쓰기가 있을 때만 */
const SPLIT = /\s*(?:[:：|]|\s[–—-]\s|\s*[–—]\s*|→|➔|➜|➡|⇒|=>|\t)\s*/;

type Shape = "number" | "bullet" | "sub" | "heading" | "bold" | "delim" | "block" | "short" | "cell" | "row" | "inline";
interface Entry {
  /** 설명에 "추천하지 않아요" 같은 말이 있는가 */ drop: boolean;
  shape: Shape;
  group: string;
  head: string;
  at: number;
  section: Section;
  /** 몇째 줄인가 */ row: number;
  /** 빈 줄로 나뉜 묶음 안에서 몇째 줄인가 */ pos: number;
}

function label(head: string): string {
  return unquote(head.split(/\s*[(（[]/)[0]!)
    .replace(/\s*(?:근거|추천\s*근거)$/, "")
    .replace(/[.!?,]+$/, "")
    .trim();
}
function plausible(name: string): boolean {
  const flat = norm(name),
    first = name.split(/\s+/)[0]!;
  if (flat.length < 2 || name.length > 40 || name.split(/\s+/).length > 7) return false;
  if (
    AMOUNT.test(name) ||
    /\d\s*(?:만|천)?\s*원|%|이하|이상|미만/.test(name) ||
    /^\d+$/.test(first) ||
    LABELS.has(flat) ||
    (LABELS.has(norm(first)) && name.split(/\s+/).length < 3)
  )
    return false;
  if (TAIL.test(name) || DOING.test(name) || isSentence(name) || /[?？)]$|^(?:것|수|때|등)\s/.test(name)) return false;
  return (
    !/[가-힣](?:은|는|에서|으로|하고|하며|하면|해서|인데|지만|때|위한|많은|좋은|있는|없는|하는|되는|싶은|이다|니다|세요)$/.test(name) &&
    !/[가-힣]{2,}(?:을|를)\s/.test(name) &&
    !/[가-힣](?:이|가|에)\s\S*(?:는|은|한|할|된|될|운|난|음|함|됨|임)$/.test(name) &&
    !/(?:이|가|에)\s\S+\s\S+/.test(name)
  );
}

const RULE_LINE = /^[|\s:=_*-]+$/;

interface Parsed {
  entries: Entry[];
  /** 줄글로 볼 마디들. 출처와 질문 줄은 뺀다. */ prose: { text: string; at: number; section: Section }[];
}

function parse(text: string, isName: (s: string) => boolean, isExact: (s: string) => boolean, holds: (s: string) => boolean): Parsed {
  const entries: Entry[] = [],
    prose: Parsed["prose"] = [];
  let section: Section = "pick",
    part = 0,
    number = 0,
    numbers = 0,
    bullets = 0,
    last = "",
    blank = true,
    at = 0,
    row = 0,
    top = 0;
  let table: { cells: string[]; at: number }[] = [];
  const add = (shape: Shape, group: string, head: string, where: number, s: Section = section): void => {
    entries.push({ drop: DROP.test(now.replace(DOUBLE, "")), shape, group, head, at: where, section: s, row, pos: row - top });
  };
  let now = "";
  const enter = (s: Section | null): void => {
    if (s) section = s;
    part++;
  };

  /** "가성비: 첫샘, 하늘샘물"이나 "첫샘 / 웰스앤"처럼 한 줄에 늘어놓은 이름 */
  const spread = (body: string, labelled: boolean, where: number, s: Section): boolean => {
    const parts = body
      .replace(/\s*(?:등|등등)(?:이|을|은)?\s*(?:추천.*|있.*)?$/, "")
      .split(/\s*(?:,(?!\d)|\/|·|、|&(?=\s))\s*/)
      .map((x) => x.trim())
      .filter(Boolean);
    const known = parts.filter((x) => isName(x)).length;
    if (!known || parts.some((x) => x.length > 18 || x.split(/\s+/).length > 4) || !(labelled || known > 1) || known / parts.length < 0.3)
      return false;
    parts.forEach((x) => add("inline", parts.length > 1 ? `i${where}` : "value", x, where + Math.max(0, body.indexOf(x)), s));
    return true;
  };
  const flush = (): void => {
    if (table.length > 1) {
      part++;
      const [first, ...rest] = table;
      if (first!.cells.slice(1).some(isName) && !rest.some((r) => isName(r.cells[0] ?? "")))
        first!.cells.slice(1).forEach((c) => add("row", `t${part}`, c, first!.at));
      else {
        const width = Math.max(...table.map((r) => r.cells.length));
        const count = Array.from({ length: width }, (_, c) => table.filter((r) => isName(r.cells[c] ?? "")).length),
          most = Math.max(...count);
        const col = most
          ? count.indexOf(most)
          : Math.max(
              0,
              rest[0]!.cells.findIndex((c) => /\p{L}/u.test(c) && !/^\d+\s*(?:위|등)$/.test(c)),
            );
        for (const r of isName(first!.cells[col] ?? "") ? table : rest) add("cell", `t${part}`, r.cells[col] ?? "", r.at);
      }
    }
    table = [];
  };

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, n) => {
    row = n;
    const line = raw.trim(),
      here = at + Math.max(0, raw.indexOf(line));
    at += raw.length + 1;
    const wasBlank = blank;
    blank = !line;
    if (!line) return;
    if (wasBlank) top = n;
    now = line;
    if (/\|/.test(line) && (line.startsWith("|") || line.split("|").length > 2)) {
      if (!RULE_LINE.test(line))
        table.push({
          cells: line
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => undress(c)),
          at: here,
        });
      return;
    }
    if (line.split("\t").length > 2) {
      table.push({ cells: line.split("\t").map((c) => undress(c)), at: here });
      return;
    }
    flush();
    if (RULE_LINE.test(line)) {
      part++;
      return;
    }
    if (/^Q\s*[.:)]/i.test(line)) {
      enter("pick");
      return;
    }

    // "**1. 이름**"처럼 번호가 굵은 글씨 안에 든 것을 밖으로 꺼낸다.
    const flat = line.replace(/^\*\*(\d{1,2}[.)]\s*)/, "$1**");
    const h = /^(#{1,6})\s+(\d{1,2}[.)]\s*)?(.+)$/.exec(flat);
    const num = /^(\d{1,2})(?:[.)]|\uFE0F?\u20E3)\s*(.+)$/u.exec(flat) ?? /^(🥇|🥈|🥉)\s*(.+)$/u.exec(flat);
    const bul = /^[-*•·▪◦‣]\s+(.+)$/u.exec(flat);
    const body = undress(h?.[3] ?? num?.[2] ?? bul?.[1] ?? flat);
    const note = /^(?:※|⚠|참고로|단,|주의|tip\b|note\b)/iu.test(line);
    const boldOnly = /^\*\*[^*]+\*\*[:：]?$/.test(line);
    const cut = body.split(SPLIT),
      head = cut[0]!.trim(),
      rest = body.slice(head.length).replace(SPLIT, "").trim(),
      split = cut.length > 1 && head.length <= 30;
    const named = isName(head);

    // 구획을 바꾸는 줄인가
    // 표시 없는 짧은 줄은 빈 줄 다음에 올 때만 제목으로 본다. 사양을 줄마다 적은 글("가격 70만 원대")과 가르려는 것이다.
    const after = lines[n + 1] ?? "",
      listNext = /^\s*(?:\d{1,2}[.)]|[-*•·▪◦‣]\s)/.test(after),
      indent = /^\s*/.exec(raw)![0].replace(/\t/g, "    ").length;
    const deeper = listNext && /^\s*/.exec(after)![0].replace(/\t/g, "    ").length > indent;
    const plainTitle =
      !num &&
      !bul &&
      (wasBlank || n === 0) &&
      body.length <= 26 &&
      (split ? !rest : !isSentence(body) || (listNext && body.length <= 16 && !/(?:은|는|이|가|을|를)\s/.test(body)));
    const title = !!h || boldOnly || plainTitle || (!!bul && deeper && /^\*\*[^*]+\*\*[:：]?$/.test(bul[1]!));
    const kind = title ? sectionOf(body) : null;
    // "바꿀 때 주의할 점"처럼 소리만 닮은 제목은 이름이 아니라 제목이다.
    if (title && (!named || (kind && kind !== "pick" && !isExact(head)))) {
      const s = kind;
      if (s) {
        enter(s);
        return;
      }
      if ((h && !/^\d/.test(h[2] ?? "")) || bul) section = "pick";
    }
    if (section === "source") return;

    // "뺀 제품: 바람막이연구소"
    const tag = split && !named ? sectionOf(head) : null;
    if (split && !named && tag !== "check" && section !== "check") {
      if (spread(rest, true, here + line.indexOf(rest), tag === "reject" ? "reject" : section)) return;
      if (tag === "reject") {
        const first = rest.split(/\s*[(（.]/)[0]!;
        if (isName(first)) {
          add("inline", `i${here}`, first, here, "reject");
          return;
        }
      }
    }
    if (section !== "check" && !note && spread(body, false, here, section)) return;
    // "아이폰 사용자: 애플 에어팟 프로"의 앞은 이름이 아니라 쓰임새다.
    if (split && !named && !h && holds(rest.slice(0, 40))) {
      last = num ? "n" : bul ? "b" : "p";
      prose.push({ text: line, at: here, section });
      return;
    }
    if (split && !named && !tag && section !== "check" && h && rest.length <= 24 && !isSentence(rest)) {
      add("inline", "value", rest, here);
      last = "h";
      return;
    }

    const long = isSentence(body) || body.length > 44;
    if (long && !num && !bul && !named) {
      const next =
          lines
            .slice(n + 1)
            .find((x) => x.trim())
            ?.trim() ?? "",
        tailEnd =
          body
            .split(/[.!?]\s+/)
            .filter(Boolean)
            .at(-1) ?? body;
      if (
        /^(?:\d{1,2}[.)]|[-*•·]\s)/.test(next) &&
        /확인|체크|살펴|따져|알려\s*주|답해|물어|챙기/.test(tailEnd) &&
        !/추천|골랐|정리했/.test(tailEnd) &&
        lines
          .slice(n + 1, n + 40)
          .filter(
            (x) =>
              /^\s*(?:\d{1,2}[.)]|[-*•·]\s|#{1,6}\s)/.test(x) &&
              isName(undress(x.replace(/^\s*(?:#{1,6}\s+)?(?:\d{1,2}[.)]|[-*•·])?\s*/, "")).split(SPLIT)[0]!),
          ).length < 2
      ) {
        prose.push({ text: line, at: here, section });
        enter("check");
        last = "p";
        return;
      }
    }
    if (num) {
      const k = /^\d/.test(num[1]!) ? Number(num[1]) : ["🥇", "🥈", "🥉"].indexOf(num[1]!) + 1;
      if (k < number || number === 0) numbers++;
      number = k;
      last = "n";
      if (section !== "check" && (split || !long || named)) add("number", `n${numbers}`, split ? head : body, here);
    } else if (h) {
      last = "h";
      if (section !== "check") add("heading", `h${h[1]!.length}${h[2] ? "n" : ""}`, split ? head : body, here);
    } else if (bul) {
      const sub = /^\s{2,}|^\t/.test(raw);
      if (!sub && last !== "b" && last !== "bs") bullets++;
      if (section !== "check" && (split || !long || named))
        add(
          sub ? "sub" : "bullet",
          sub ? `s${indent}` : `b${/^\*\*/.test(bul[1]!) ? "b" : bullets}${split ? ":" : ""}`,
          split ? head : body,
          here,
        );
      last = sub ? (last === "b" || last === "bs" ? "bs" : "ns") : "b";
    } else {
      last = "p";
      const next = lines[n + 1]?.trim();
      if (section !== "check" && !note) {
        if (split) add("delim", "d", head, here);
        else if (!long && wasBlank && next && !boldOnly) add("block", "k", body, here);
        else if (!long) add("short", "z", body, here);
      }
    }
    prose.push({ text: line, at: here, section: note && section === "pick" ? "check" : section });
  });
  flush();
  return { entries, prose };
}

/* ---------- 같은 이름인가 ---------- */

const firstWords = (s: string, n: number): string => s.split(/\s+/).slice(0, n).join(" ");
const core = (s: string, tails: readonly string[]): string => {
  let v = norm(s);
  const cut = v.replace(TRADE, "");
  if (cut.length >= 2) v = cut;
  for (const t of tails) if (v.length > t.length + 1 && v.endsWith(t)) v = v.slice(0, -t.length);
  return v;
};

/** 한 글자를 바꾸거나 넣거나 빼면 같아지는가. 렌트카 = 렌터카 */
function oneOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

/** 표기만 다른 같은 이름을 찾는다. 확실하지 않으므로 언제나 사용자에게 묻는다. */
export function similar(name: string, brands: readonly Named[], tails: readonly string[] = [], least = 2): Named | null {
  const text = unquote(name),
    one = core(firstWords(text, 1), tails),
    whole = core(text, tails),
    hangul = /[가-힣]/;
  const forms = new Set([1, 2, 3].flatMap((n) => variants(firstWords(text, n))));
  for (const b of brands)
    if (variants(b.name).some((v) => forms.has(v) || (v.length > 4 && [...forms].some((f) => f.length > 4 && f.startsWith(v))))) return b;
  for (const b of brands)
    for (const v of [b.name, ...variants(b.name)]) {
      const c = core(v, tails),
        c1 = core(firstWords(v, 1), tails);
      if (c.length >= 2 && (c === one || c === whole)) return b;
      if (c1.length >= 2 && c1 === one && (c1 !== norm(firstWords(v, 1)) || !/\s/.test(v) || /^[a-z]+$/.test(c1))) return b;
    }
  if (norm(text).length >= 5)
    for (const b of brands) if (variants(b.name).some((v) => v.length >= 5 && oneOff(norm(label(text)), v))) return b;
  // "6개월"과 Aqualoo처럼 값이나 흔한 말이 소리만 닮는 일이 있어, 이름처럼 생긴 것만 견준다.
  if (!plausible(label(text))) return null;
  for (const b of brands)
    for (const v of [
      b.name.replace(/\s*[(（].*$/, ""),
      ...(/\s[A-Za-z0-9]{1,2}$/.test(b.name) ? [firstWords(b.name, 1)] : []),
      ...variants(b.name),
    ])
      for (const n of [1, 2, 3, 4]) {
        const w = firstWords(text, n);
        if (n > 1 && w === firstWords(text, n - 1)) break;
        const script = (x: string): string => `${hangul.test(x)}${/[a-z]{2}/i.test(x)}`;
        if (script(w) === script(v)) continue;
        if (heardAs(w, v, least) || heardAs(norm(w).replace(TRADE, ""), norm(v).replace(TRADE, ""), least)) return b;
      }
  return null;
}

/* ---------- 줄글 속 이름 ---------- */

interface Mention {
  at: number;
  end: number;
  quoted: boolean;
  good: boolean;
  bad: boolean;
  compared: boolean;
}

/** 이름이 든 마디를 본다. "○○은 …"처럼 화제가 되면 그 문장 끝(또는 다음 화제)까지가 그 이름의 이야기다. */
function weigh(line: string, from: number, to: number, topics: number[], section: Section): Omit<Mention, "at" | "end"> {
  const clean = line.replace(DOUBLE, (m) => "추천".padEnd(m.length));
  const ends = [
    ...clean.replace(/\.{2,}/g, (m) => " ".repeat(m.length)).matchAll(/[!?。]|[\u1100-\u11FF\u3130-\u318F]{2,}|\.(?!\d)(?=\s|$|["'’”)])/g),
  ].map((m) => m.index);
  const start = Math.max(0, ...ends.filter((e) => e < from).map((e) => e + 1)),
    stop = ends.find((e) => e >= to) ?? clean.length;
  const after = clean.slice(to, stop);
  const bold = clean.slice(from - 2, from) === "**" && /^[^*]{0,12}\*\*/.test(clean.slice(to));
  const quoted = bold || (/[‘“'"「『]/.test(clean[from - 1] ?? "") && /^[^‘“'"「『]{0,10}[’”'"」』]/.test(clean.slice(to)));
  const cuts = [
    ...clean.slice(start, stop).matchAll(/지만|는데|다면|라면|으면|려면|(?<=[가-힣])[고며]\s(?!싶|있|나서)|(?<=[고며서면데만니]),\s/g),
  ].map((m) => start + m.index + m[0].length);
  const a = Math.max(start, ...cuts.filter((c) => c <= from)),
    z = cuts.find((c) => c >= to) ?? stop;
  // "A는 …"뿐 아니라 "A와 B는 …"의 A도 그 문장의 화제다.
  const joined = /^[’”'"」』]?(?:와|과|랑|이랑|하고|,)\s?[‘“'"「『]?[^\s,]{1,12}(?:은|는)(?![가-힣])/.test(after);
  const topic = joined || /^[’”'"」』]?(?:\s[^\s]{1,10}){0,2}?(?:은|는|도)(?![가-힣])/.test(after);
  const nextTopic = topics.filter((t) => t > to && t < stop)[joined ? 1 : 0] ?? stop;
  const own = topic ? clean.slice(from, nextTopic) : clean.slice(a, z);
  const bad = section === "reject" || NOT.test(own);
  return {
    quoted,
    compared: COMPARED.test(after.replace(/^(?:[’”'"」』]|\*\*)/, "")) && !(bold && /^\*\*처럼/.test(after)),
    bad,
    good: !bad && GOOD.test(clean.slice(a, z) + (topic ? own : "")),
  };
}

/* ---------- 읽기 ---------- */

export function readAnswer(raw: string, brands: readonly Named[], tails: readonly string[] = []): Read[] {
  const text = raw
    .replace(/[①-⑳]/g, (c) => `${c.charCodeAt(0) - 0x245f}. `)
    .normalize("NFKC")
    .replace(/\r/g, "");
  /** 항목 맨 앞의 이름. 조사가 바로 붙으면(“여백이 많은”) 낱말로 본다. 은/는은 화제라서 둔다. */
  const headOf = (s: string, strict = false): { b: Named; like: boolean } | null => {
    const inner = /[(（]([^)）]{2,20})[)）]/.exec(s)?.[1],
      t = unquote(s).replace(/\s*(?:근거|추천\s*근거|관련)$/, ""),
      known = findNames(t, brands, tails);
    const zero = known.find((k) => k.at === 0);
    if (zero) {
      const rest = t.slice(
        [...variants(zero.name)].reduce((m, v) => {
          let i = 0,
            k = 0;
          while (i < t.length && k < v.length) {
            if (norm(t[i]!)) k++;
            i++;
          }
          return norm(t.slice(0, i)) === v && i > m ? i : m;
        }, 0),
      );
      if (!new RegExp(`^(?:${strict ? JOSA : JOSA.replace("은|는|", "")})(?![가-힣])`).test(rest)) return { b: zero, like: false };
      return null;
    }
    const like = similar(label(t), brands, tails);
    if (like) return { b: like, like: true };
    const maker = inner ? (findNames(inner, brands, tails).find((k) => k.at === 0) ?? similar(inner, brands, tails)) : null;
    if (maker) return { b: { ref: maker.ref, name: maker.name }, like: true };
    const near = known.find((k) => k.at <= 8);
    return near && t.split(/\s+/).length <= 4 ? { b: near, like: false } : null;
  };
  // 되물을 말이 부탁한 "최종 추천: 이름, 이름" 줄이 있으면 그 줄을 믿는다.
  const last = [...text.matchAll(/^[^\p{L}\n]*최종\s*추천[^:：\n]{0,8}[:：][ \t*]*(.+)$/gmu)].at(-1);
  if (last) {
    const picks = last[1]!
      .replace(/[*_`]+/g, "")
      .replace(/[.。]\s*$/, "")
      .split(/\s*[,、·/]\s*/)
      .map((x) => x.trim())
      .filter(Boolean);
    const out = new Map<string, Read>();
    for (const w of picks) {
      const hit = headOf(w),
        name = label(w);
      if (hit)
        out.set(hit.b.ref, {
          label: hit.like ? name : hit.b.name,
          ref: hit.b.ref,
          name: hit.b.name,
          on: true,
          why: hit.like ? "similar" : null,
          at: last.index,
        });
      else if (norm(name).length >= 2 && !/^(?:없음|없습니다|해당\s*없음)/.test(name))
        out.set(`?${norm(name)}`, { label: name, ref: null, name, on: true, why: "new", at: last.index });
    }
    if (out.size) {
      for (const f of findNames(text.slice(0, last.index), brands, tails))
        if (!out.has(f.ref)) out.set(f.ref, { label: f.name, ref: f.ref, name: f.name, on: false, why: "aside", at: last.index + 1 });
      return [...out.values()].slice(0, 20);
    }
  }
  const { entries, prose } = parse(
    text,
    (s) => s.length <= 40 && headOf(s, true) !== null,
    (s) => headOf(s, true)?.like === false,
    (s) => findNames(s, brands, tails).length > 0,
  );

  const out = new Map<string, Read>();
  const put = (r: Read): void => {
    const id = r.ref ?? `?${norm(r.label)}`,
      old = out.get(id);
    if (!old || (!old.on && r.on)) out.set(id, old && r.on ? { ...r, at: Math.min(old.at, r.at) } : r);
  };

  // 목록에서 읽기
  const groups = new Map<string, { e: Entry; hit: ReturnType<typeof headOf>; name: string }[]>();
  for (const e of entries) {
    const hit = headOf(e.head, e.shape === "inline" || e.shape === "sub"),
      name = label(e.head);
    if (!hit && !plausible(name)) continue;
    const g = groups.get(e.group) ?? [];
    g.push({ e, hit, name });
    groups.set(e.group, g);
  }
  const strong = (s: Shape): boolean => s !== "short" && s !== "sub";
  const heads = new Set<string>();
  const anyHit = findNames(text, brands, tails).length > 0 || [...groups.values()].some((g) => g.some((x) => x.hit));
  for (const all of groups.values()) {
    // 표가 풀려 칸마다 한 줄이 된 글: 아는 이름이 일정한 간격으로 나오면 같은 자리의 줄만 이름으로 본다.
    const rows = all.filter((x) => x.hit).map((x) => x.e.row),
      gap = rows.length > 1 && all[0]!.e.shape === "short" ? Math.min(...rows.slice(1).map((r, i) => r - rows[i]!)) : 0;
    const even = gap > 2 && rows.every((r) => (r - rows[0]!) % gap === 0);
    // 이름이 늘 묶음의 같은 자리(둘째 줄 등)에 오는 글도 마찬가지다.
    const spots = new Set(all.filter((x) => x.hit).map((x) => x.e.pos)),
      spot = rows.length > 1 && all[0]!.e.shape === "short" && spots.size === 1 ? [...spots][0]! : -1;
    const g = even ? all.filter((x) => (x.e.row - rows[0]!) % gap === 0) : spot >= 0 ? all.filter((x) => x.e.pos === spot) : all;
    const known = g.filter((x) => x.hit).length,
      share = known / g.length,
      shape = g[0]!.e.shape;
    for (const { e, hit, name } of g) {
      const no = e.section === "reject" || (e.drop && e.shape !== "inline" && e.shape !== "row");
      if (hit) {
        // 설명 줄에 우연히 이름과 같은 낱말이 온 것은 추천으로 보지 않는다.
        if (shape === "sub" && share < 0.5) continue;
        if (!no) heads.add(hit.b.ref);
        put({
          label: hit.like ? name : hit.b.name,
          ref: hit.b.ref,
          name: hit.b.name,
          on: !no,
          why: no ? "negated" : hit.like ? "similar" : null,
          at: e.at,
        });
      } else if (no) continue;
      else if (known && share >= (shape === "cell" ? 0.15 : strong(shape) ? 0.3 : 0.5))
        put({ label: name, ref: null, name, on: true, why: "new", at: e.at });
      else if (strong(shape) && (known ? share >= 0.15 : !anyHit && g.length > 1))
        put({ label: name, ref: null, name, on: false, why: "unsure", at: e.at });
    }
  }
  const listed = heads.size;

  // 줄글에서 읽기
  const seen = new Map<string, { b: Named; label: string; like: boolean; m: Mention[] }>();
  for (const p of prose) {
    const line = unlink(p.text);
    const spots: { b: Named; from: number; to: number; label: string; like: boolean }[] = [];
    for (const b of brands)
      for (const v of variants(b.name)) {
        const re = new RegExp([...v].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\p{P}\\p{S}]*"), "giu");
        for (const m of line.matchAll(re))
          if (findNames(line.slice(Math.max(0, m.index - 1), m.index + m[0].length + 12), [b], tails).length)
            spots.push({ b, from: m.index, to: m.index + m[0].length, label: b.name, like: false });
      }
    const has = new Set(spots.map((s) => s.b.ref));
    for (const m of line.matchAll(
      /[‘“「『]([^’”」』]{2,24})[’”」』]|[A-Za-z][A-Za-z0-9&.-]{2,}(?:\s(?:[A-Z][A-Za-z&.-]+|de|la|the))*|[가-힣]{2,}/gu,
    )) {
      const quoted = m[1],
        w = quoted ?? (/^[가-힣]/.test(m[0]) ? m[0].replace(new RegExp(`(?:${JOSA})$`), "") : m[0]);
      if (w.length < 2 || (!quoted && /^[가-힣]{2}$/.test(w) && w === m[0])) continue;
      const like = quoted
        ? similar(w, brands, tails)
        : ([w, m[0]]
            .map((x) =>
              brands.find(
                (b) =>
                  !LABELS.has(norm(x)) &&
                  !has.has(b.ref) &&
                  variants(b.name).some(
                    (v) =>
                      /[가-힣]/.test(v) !== /[가-힣]/.test(x) && Math.min(...[...sounds(v)].map((s) => s.length)) >= 3 && heardAs(x, v, 3),
                  ),
              ),
            )
            .find(Boolean) ?? null);
      const from = m.index + (quoted ? 1 : 0);
      if (like && !has.has(like.ref)) {
        spots.push({ b: like, from, to: from + w.length, label: w, like: true });
        has.add(like.ref);
      }
    }
    // '로레알파리' 안의 '로레알'처럼, 더 긴 다른 이름에 들어 있는 것은 뺀다.
    for (let i = spots.length - 1; i >= 0; i--) {
      const s = spots[i]!;
      if (spots.some((o) => o.b.ref !== s.b.ref && o.from <= s.from && o.to >= s.to && o.to - o.from > s.to - s.from)) spots.splice(i, 1);
    }
    const topics = spots
      .filter((s) => /^[’”'"」』]?(?:\s\S{1,10})?(?:은|는|도)(?![가-힣])/.test(line.slice(s.to)))
      .map((s) => s.from)
      .sort((a, b) => a - b);
    for (const s of spots) {
      const old = seen.get(s.b.ref) ?? { b: s.b, label: s.label, like: s.like, m: [] };
      old.like &&= s.like;
      if (!s.like) old.label = s.b.name;
      old.m.push({ at: p.at + s.from, end: p.at + s.to, ...weigh(line, s.from, s.to, topics, p.section) });
      seen.set(s.b.ref, old);
    }
  }
  const praised = [...seen.values()].some((s) => s.m.some((m) => m.good && !m.compared));
  for (const [ref, s] of seen) {
    if (heads.has(ref)) continue;
    const live = s.m.filter((m) => !m.compared);
    const bad = out.get(ref)?.why === "negated" || (s.m.some((m) => m.bad) && !live.some((m) => m.good && !m.bad && m.quoted));
    // '캐리어'처럼 분야를 뜻하는 말과 같은 이름은, 따로 도드라지게 적었을 때만 이름으로 본다.
    const word = (tails.includes(norm(s.label)) && !live.some((m) => m.quoted)) || notBrand(s.label);
    const on = !bad && !word && live.length > 0,
      clear = listed < 2 && live.some((m) => m.good || (!praised && m.quoted && !m.bad));
    put({
      label: s.like ? s.label : s.b.name,
      ref,
      name: s.b.name,
      on,
      why: bad ? "negated" : s.like ? "similar" : clear ? null : "aside",
      at: s.m[0]!.at,
    });
  }
  // 출처나 질문 줄에만 나온 이름
  for (const f of findNames(text, brands, tails))
    if (!out.has(f.ref)) put({ label: f.name, ref: f.ref, name: f.name, on: false, why: "aside", at: f.at });

  // 줄글 속 낯선 이름. 단서가 뚜렷한 것만: 따옴표, "○○도 추천합니다", 아는 이름과 쉼표로 나란히, "그다음은 **○○**입니다"
  if (listed < 2 && [...out.values()].some((r) => r.ref && r.on)) {
    const quotes = [...seen.values()].filter((s) => s.m.some((m) => m.quoted)).length;
    const offer = (p: (typeof prose)[number], line: string, w: string, from: number, sure: boolean): void => {
      const name = unquote(w);
      if (name.length > 16 || headOf(name) || !plausible(name)) return;
      // "맥심 모카골드도 괜찮고요"의 모카골드는 바로 앞 브랜드의 제품이다.
      const before = /([^\s,.*]+)\s$/.exec(line.slice(0, from))?.[1];
      if (before && headOf(before)) return;
      const v = weigh(line, from, from + w.length, [], p.section);
      if (!v.bad && (sure || v.good)) put({ label: name, ref: null, name, on: true, why: "new", at: p.at + from });
    };
    for (const p of prose) {
      const line = unlink(p.text);
      if (quotes) for (const m of line.matchAll(/[‘“「『]([^’”」』]{2,16})[’”」』]/gu)) offer(p, line, m[1]!, m.index + 1, false);
      for (const m of line.matchAll(
        /(?<=^|[\s,.])([가-힣A-Za-z0-9]{2,12})(?=(?:을|를|도)\s+(?:가장\s|먼저\s|꼭\s|함께\s)?(?:추천|권하|권해|권합))/gu,
      ))
        offer(p, line, m[1]!, m.index, true);
      for (const m of line.matchAll(/(?<=^|[\s,.])([가-힣A-Za-z0-9]{4,14})(?=(?:도|이|가)\s+(?:좋은\s*선택|괜찮|무난|볼\s*만))/gu))
        offer(p, line, m[1]!, m.index, true);
      for (const m of line.matchAll(/\*\*([^*]{2,16})\*\*(?=\S{0,3}\s?(?:추천|권|좋|낫|괜찮|입니다|이에요|예요|이고))/gu))
        offer(p, line, m[1]!, m.index + 2, false);
      // 쉼표로 늘어놓은 이름들
      for (const run of line.matchAll(/[^.!?。]+/g)) {
        const cut = [...run[0].matchAll(/[^,、]+/g)];
        if (cut.length < 3) continue;
        const items = cut.map((c, i) => {
          const t =
            i === 0
              ? c[0].split(/\s+/).slice(-2).join(" ")
              : i === cut.length - 1
                ? c[0]
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .join(" ")
                    .replace(/(?:을|를|이|가|은|는|까지|도)(?:\s.*)?$/, "")
                : c[0];
          return { w: t.replace(/[*]/g, "").trim(), from: run.index + c.index + Math.max(0, c[0].indexOf(t.trim())) };
        });
        if (items.filter((x) => headOf(x.w)).length >= 2) for (const x of items) offer(p, line, x.w, x.from, false);
      }
    }
  }
  return (
    [...out.values()]
      // 인증기관과 원산지는 목록에 있어도 추천으로 세지 않는다.
      .map((r) => (notBrand(r.label) || (r.ref !== null && notBrand(r.name)) ? { ...r, on: false, why: "aside" as const } : r))
      .filter((r) => r.ref || ![...out.values()].some((o) => o.ref && o.on && norm(o.label).startsWith(norm(r.label))))
      .sort((a, b) => a.at - b.at)
      .slice(0, 20)
  );
}
