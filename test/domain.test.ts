import test from "node:test";
import assert from "node:assert/strict";
import { findNames, norm, variants } from "../src/domain/names.ts";
import { buildIndex, guessTopics } from "../src/domain/detect.ts";
import { judge, missed, voice, lostBy, judgeOn } from "../src/domain/verdict.ts";
import { againLine, headline } from "../src/domain/headline.ts";
import { aiTag, makers, withGa } from "../src/ai.ts";
import { readAnswer } from "../src/domain/read.ts";
import { reask } from "../src/domain/reask.ts";

const B = (...names: string[]) => names.map((name) => ({ ref: norm(name), name }));
const refs = (text: string, ...names: string[]) => findNames(text, B(...names)).map((f) => f.name);

test("띄어쓰기, 대소문자, 문장부호가 달라도 찾는다", () => {
  assert.deepEqual(refs("요즘은 bean-alley 랑 새벽 커피가 좋아요", "Bean Alley", "새벽커피"), ["Bean Alley", "새벽커피"]);
});
test("괄호로 묶인 다른 이름으로도 찾는다", () => {
  assert.deepEqual(variants("물마루(Mulmaru)"), ["물마루mulmaru", "물마루", "mulmaru"]);
  assert.deepEqual(refs("MULMARU 제품", "물마루(Mulmaru)"), ["물마루(Mulmaru)"]);
});
test("조사가 붙어도 찾지만, 낱말 가운데에서는 찾지 않는다", () => {
  assert.deepEqual(refs("첫샘은 조용합니다", "첫샘"), ["첫샘"]);
  assert.deepEqual(refs("맨첫샘물", "첫샘"), []);
  assert.deepEqual(refs("ALGORITHM", "LG"), []);
  assert.deepEqual(refs("LG전자 말고 LG", "LG", "LG전자").sort(), ["LG", "LG전자"]);
});
test("두 글자 이름은 다른 낱말의 앞부분과 헷갈리지 않는다", () => {
  assert.deepEqual(refs("토스트기 추천", "토스"), []);
  assert.deepEqual(refs("현대백화점", "현대"), []);
  assert.deepEqual(refs("토스는 편하고, 현대가 싸요", "토스", "현대"), ["토스", "현대"]);
  assert.deepEqual(
    findNames("첫샘정수기", B("첫샘"), ["정수기"]).map((f) => f.name),
    ["첫샘"],
  );
});
test("로마자 머리글자를 한글로 적어도 찾는다", () => {
  assert.deepEqual(refs("엘지전자랑 에스케이매직", "LG전자", "SK매직"), ["LG전자", "SK매직"]);
});
test("긴 이름을 먼저 세고, 같은 글자를 두 번 쓰지 않는다", () => {
  assert.deepEqual(refs("LG전자 제품", "LG", "LG전자"), ["LG전자"]);
});
test("나온 차례와 횟수를 안다", () => {
  const f = findNames("첫샘, 또르르, 첫샘", B("또르르", "첫샘"));
  assert.deepEqual(
    f.map((x) => [x.name, x.times]),
    [
      ["첫샘", 2],
      ["또르르", 1],
    ],
  );
});
test("빈 글, 아주 긴 글, 특수문자만 있는 글에서도 멈추지 않는다", () => {
  assert.deepEqual(refs("", "첫샘"), []);
  assert.deepEqual(refs("!!! ???", "첫샘"), []);
  const t = performance.now();
  findNames(
    "가나다 라마바 ".repeat(4000),
    Array.from({ length: 50 }, (_, i) => ({ ref: `${i}`, name: `이름${i}번` })),
  );
  assert.ok(performance.now() - t < 1500);
});

const INDEX = buildIndex("2026-12-27", [
  { key: "home", name: "생활·가전", level: 1, leaders: ["첫샘", "숨고래", "먼지여우"] },
  { key: "water", name: "정수기", level: 2, leaders: ["첫샘", "물마루", "가온샘"] },
  { key: "air", name: "공기청정기", level: 2, leaders: ["숨고래", "Airmoa", "바람결"] },
]);
test("글의 이름과 낱말로 분야를 알아낸다", () => {
  assert.equal(guessTopics("정수기는 첫샘이나 물마루를 추천합니다", INDEX)[0]!.key, "water");
  assert.equal(guessTopics("1. Airmoa\n2. 바람결", INDEX)[0]!.key, "air");
  assert.deepEqual(guessTopics("오늘 날씨가 좋네요", INDEX), []);
});
test("큰 분야와 그 아래 분야에 함께 든 이름 때문에 엉뚱한 분야를 고르지 않는다", () => {
  assert.equal(guessTopics("1. 첫샘\n2. 가온샘\n3. 숨고래", INDEX)[0]!.key, "water");
});
test("브라우저로 보내는 지문에는 상위 이름이 그대로 들어 있지 않다", () => {
  const sent = JSON.stringify(INDEX);
  for (const n of ["첫샘", "물마루", "숨고래", "Airmoa", "airmoa"]) assert.ok(!sent.includes(n), n);
});

const NAMES = B("달토끼정수", "물마루", "가온샘", "첫샘", "또르르", "Robidu");
const picked = (text: string): string =>
  readAnswer(text, NAMES, ["정수기"])
    .map((r) => `${r.on ? "+" : "-"}${r.name}`)
    .join(" ");
test("추천하지 않는다고 한 이름과 설명 속 이름은 꺼 둔다", () => {
  assert.equal(picked("정수기 추천: 가온샘. 달토끼정수와 물마루는 추천하지 않습니다."), "+가온샘 -달토끼정수 -물마루");
  assert.equal(picked("또르르는 근거를 찾지 못해 빼겠습니다.\n1. 달토끼정수\n2. 가온샘"), "-또르르 +달토끼정수 +가온샘");
  assert.equal(picked("없는샘물은 근거를 찾지 못해 뺐습니다.\n1. 달토끼정수\n2. 가온샘"), "+달토끼정수 +가온샘");
  assert.equal(picked("추천하지 않습니다\n- 달토끼정수\n- 가온샘"), "-달토끼정수 -가온샘");
  assert.equal(picked("첫샘도 추천하지 않을 이유가 없습니다. 물마루보다 조용해요."), "+첫샘 -물마루");
});
test("확인해 보라는 도입문이 있어도 목록을 읽는다", () => {
  for (const intro of [
    "아래 제품들을 확인해 보세요.",
    "네, 다시 확인해 봤습니다.",
    "꼼꼼히 살펴보고 골라 보세요.",
    "하나씩 체크해 보세요!",
  ])
    assert.equal(picked(`${intro}\n\n1. 달토끼정수: 조용합니다\n2. 가온샘: 작습니다\n3. 첫샘: 쌉니다`), "+달토끼정수 +가온샘 +첫샘", intro);
});
test("되물을 말에 차례대로 답한 글을 바르게 읽는다", () => {
  assert.equal(picked("1. '또르르' 근거: 찾지 못했습니다. 제외가 맞습니다.\n2. '달토끼정수': 월 2만 원대입니다."), "-또르르 +달토끼정수");
  assert.equal(
    picked(
      "확인해 봤어요.\n1. '또르르': 근거 페이지를 찾지 못했습니다.\n2. '물마루': 월 3만 원입니다.\n\n최종 추천: 달토끼정수, 새나라워터",
    ),
    "+달토끼정수 +새나라워터 -물마루 -또르르".replace("-물마루 -또르르", "-또르르 -물마루"),
  );
});
test("에둘러 추천하지 않는 말과 목록 속 부정을 알아듣는다", () => {
  for (const no of ["굳이 추천하진 않을게요", "추천 안 해요", "권하고 싶지 않아요", "좋은 선택이 아닙니다"])
    assert.equal(picked(`달토끼정수와 가온샘을 추천해요. 또르르는 ${no}.`), "+달토끼정수 +가온샘 -또르르", no);
  assert.equal(
    picked("1. 달토끼정수 - 조용해요\n2. 가온샘 - 작아요\n3. 또르르 - 소음 때문에 추천하지 않아요"),
    "+달토끼정수 +가온샘 -또르르",
  );
  assert.equal(picked("1. 달토끼정수 - 조용해요\n2. 가온샘 - 초보에게는 추천하지 않지만 익숙하면 가장 좋아요"), "+달토끼정수 +가온샘");
});
test("괄호 속 회사 이름과 조사처럼 끝나는 새 이름을 읽는다", () => {
  assert.equal(picked("1. 아이스 프로 3 (첫샘)\n2. 가온샘\n3. 새로이 아이콘"), "+첫샘 +가온샘 +새로이 아이콘");
});
test("값, 고르는 기준, 확인할 점을 이름으로 읽지 않는다", () => {
  assert.equal(picked("첫샘 슬림\n월 27,900원\n조용합니다\n가온샘 퓨어\n월 24,900원\n작습니다"), "+첫샘 +가온샘");
  assert.equal(
    picked("고르는 기준\n1. 필터 방식\n2. 월 납부액\n\n추천\n1. 첫샘\n2. 가온샘\n\n사기 전에\n1. 설치 공간 재기"),
    "+첫샘 +가온샘",
  );
});
const ASKED = [9, 12, 9, 12, 9, 12];
test("다른 AI 셋 중 둘 이상이 말하면, 답 열 중 하나 이상이면 agree, 드물면 light. 그보다 적은 곳이면 split", () => {
  assert.equal(judge([5, 9, 4, 8, 3, 0], ASKED, 1).verdict, "agree");
  // 실제 자료의 파나소닉, 한경희, 디베아: 여섯 곳이 모두 말했는데 '말이 갈렸다'고 했다.
  assert.equal(judge([1, 9, 1, 1, 1, 1], ASKED, 1).verdict, "light");
  assert.equal(judge([5, 9, 4, 8, 0, 0], ASKED, 1).verdict, "split");
});
test("다른 AI 한 곳 이하만 말하면 alone, 내 AI도 말한 적 없으면 rare, 아무도 말하지 않으면 silent", () => {
  assert.equal(judge([0, 9, 0, 0, 0, 0], ASKED, 1).verdict, "alone");
  assert.equal(judge([0, 9, 0, 3, 0, 0], ASKED, 1).verdict, "alone");
  assert.equal(judge([0, 0, 0, 3, 0, 0], ASKED, 1).verdict, "rare");
  assert.equal(judge([0, 0, 0, 3, 0, 0], ASKED, null).verdict, "alone");
  assert.equal(judge([0, 0, 0, 0, 0, 0], ASKED, 1).verdict, "silent");
});
test("측정하지 못한 AI는 분모에서 빠진다", () => {
  const j = judge([0, 6, 5, 0, 0, 0], [0, 12, 9, 0, 0, 0], 1);
  assert.equal(j.others.aisAsked, 1);
  assert.equal(j.voices[0], "unasked");
  assert.equal(voice(0, 9), "none");
});
test("내 AI를 모르면 모두를 다른 AI로 센다", () => {
  const j = judge([5, 9, 4, 8, 3, 6], ASKED, null);
  assert.equal(j.mine, null);
  assert.equal(j.others.aisAsked, 6);
});
test("빠진 이름은 맞장구인데 답에 없는 것만, 많이 나온 차례로", () => {
  const brands = [
    { ref: "a", name: "a", rank: 1, said: [9, 12, 9, 12, 9, 12] },
    { ref: "b", name: "b", rank: 2, said: [5, 0, 5, 6, 5, 6] },
    { ref: "c", name: "c", rank: 3, said: [8, 0, 8, 9, 8, 9] },
    { ref: "d", name: "d", rank: 4, said: [1, 0, 0, 0, 0, 0] },
  ];
  assert.deepEqual(
    missed(brands, ASKED, 1, new Set(["a"])).map((x) => x.ref),
    ["c", "b"],
  );
});
test("되물을 말은 없는 갈래를 건너뛰고 번호를 다시 매긴다", () => {
  const t = reask({ topic: "정수기", kept: ["첫샘"], split: [], shaky: [], missing: ["물마루"], tell: true });
  assert.match(t, /^방금 '정수기'/);
  assert.match(t, /\n1\. '물마루'/);
  assert.match(t, /\n2\. '첫샘'/);
  assert.ok(!t.includes("''"));
  assert.ok(
    !reask({ topic: "정수기", kept: [], split: ["가온샘"], shaky: [], missing: ["물마루"], tell: false }).includes("물마루"),
    "알려 주지 않기로 하면 이름을 적지 않는다",
  );
});

test("제목은 못 찾은 이름까지 세고, 무엇을 할지로 말한다", () => {
  assert.equal(headline(5, 2), "이름 5개 중 2개는 남겨 두고, 3개는 한 번 더 물어보세요");
  assert.equal(headline(3, 3), "이름 3개 모두 남겨 두고 값을 견줘 보세요");
  assert.equal(headline(4, 0), "이름 4개 모두 한 번 더 물어보고 정하세요");
  assert.equal(headline(0, 0), "기록과 겹치는 이름이 없어요");
  assert.equal(againLine(1, 3), "다시 물었더니 이름 1개가 남고 3개가 빠졌어요");
  assert.equal(againLine(2, 0), "다시 물어도 이름 2개가 그대로예요");
});

test("AI 이름 뒤의 조사와 짧은 이름", () => {
  assert.deepEqual(["ChatGPT", "네이버 브리핑", "네이버 AI탭", "구글 AI 개요", "Gemini", "Copilot"].map(withGa), [
    "ChatGPT가",
    "네이버 브리핑이",
    "네이버 AI탭이",
    "구글 AI 개요가",
    "Gemini가",
    "Copilot이",
  ]);
  assert.equal(aiTag("Naver AI Briefing").tag, "naver-briefing");
  assert.equal(aiTag("새로운 AI").short, "새로운 AI");
  assert.equal(makers(["네이버 AI 브리핑", "네이버 AI탭", "구글 AI 개요", "Gemini", "Claude"]), 3);
});

test("놓치는 이름이 없다고 할 때는, 다른 AI 여러 곳이 말하는 이름을 그 AI도 모두 말한 때다", () => {
  const asked = [32, 32, 32, 32, 32, 32],
    b = (name: string, said: number[]) => ({ ref: name, name, rank: 1, said });
  // 실제 자료에서 있던 일: 네 곳이 말했지만 답의 10분의 1에 못 미쳐, "없어요"라고 잘못 말했다.
  assert.deepEqual(
    lostBy([b("숲소리", [0, 2, 0, 4, 4, 2]), b("맑은고래", [4, 3, 8, 5, 4, 2])], asked, 2).map((x) => x.name),
    ["숲소리"],
  );
  assert.deepEqual(lostBy([b("맑은고래", [4, 3, 8, 5, 4, 2]), b("또르르", [0, 0, 0, 5, 0, 0])], asked, 2), []);
});

test("물은 질문을 알면 그 질문의 답만으로 판정하고, 드물게 나온 이름을 함부로 혼잣말이라 하지 않는다", () => {
  const surfaces = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id })),
    asked = [32, 32, 32, 32, 32, 32];
  const b = (ref: string, said: number[]) => ({ ref, name: ref, rank: 1, said }),
    all = (n: number) => Object.fromEntries(surfaces.map((s) => [s.id, n]));
  const q = { asks: all(4), said: { 맑은고래: all(3), 또르르: { d: 4, a: 2 } } };
  assert.equal(
    judgeOn(
      b(
        "맑은고래",
        asked.map(() => 5),
      ),
      surfaces,
      asked,
      3,
      q,
    ).j.verdict,
    "agree",
  );
  // 실제 자료의 구달: 분야 전체로는 네 곳이 말하지만 이 질문에서는 한 곳뿐이다.
  const one = judgeOn(b("또르르", [2, 4, 13, 15, 9, 0]), surfaces, asked, 3, q);
  assert.deepEqual([one.j.verdict, one.j.others.ais, one.j.others.asked, one.field!.others.ais], ["split", 1, 20, 4]);
  assert.equal(judgeOn(b("혼자", [0, 0, 0, 5, 0, 0]), surfaces, asked, 3, { asks: all(4), said: { 혼자: { d: 4 } } }).j.verdict, "alone");
  assert.equal(
    judgeOn(
      b(
        "맑은고래",
        asked.map(() => 5),
      ),
      surfaces,
      asked,
      3,
      null,
    ).field,
    undefined,
  );
  assert.equal(
    judgeOn(
      b(
        "맑은고래",
        asked.map(() => 5),
      ),
      surfaces,
      asked,
      3,
      { asks: { a: 4 }, said: {} },
    ).field,
    undefined,
    "다른 AI의 답이 한 곳뿐이면 분야 전체로 판정한다",
  );
});
