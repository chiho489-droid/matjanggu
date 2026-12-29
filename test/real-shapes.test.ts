import assert from "node:assert/strict";
import { test } from "node:test";
import { aiTag } from "../src/ai.ts";
import { readAnswer } from "../src/domain/read.ts";
import { reasonFor } from "../src/domain/reasons.ts";
import { heardAs } from "../src/domain/sound.ts";
import { families, named } from "../src/domain/family.ts";
import { groupAnswers, groupMatrix } from "../src/domain/group.ts";
import { nearest } from "../src/domain/question.ts";
import { toAnswers, toTopics } from "../src/genrank.ts";

// 실제 AI 답 114개에서 틀렸던 글의 꼴을, 지어낸 이름으로 옮긴 것이다.
const brands = ["맑은고래", "물빛상점", "솔마루", "Robidu", "로비두파리", "한들홈"].map((name) => ({ ref: name, name }));
const on = (text: string, tails: string[] = []) =>
  readAnswer(text, brands, tails)
    .filter((r) => r.on)
    .map((r) => r.ref ?? `?${r.label}`);

test("쓰임새: 이름 꼴에서는 쌍점 앞의 쓰임새를 이름으로 읽지 않는다", () => {
  assert.deepEqual(
    on("- **얼음을 많이 쓰는 대가족: 맑은고래 스탠다드**\n 저장고가 큽니다.\n- **좁은 주방: 물빛상점 미니**\n 폭이 좁습니다."),
    ["맑은고래", "물빛상점"],
  );
  assert.deepEqual(on("* **아이폰 쓰는 분** ➔ 맑은고래\n* **음질 먼저** ➔ 물빛상점"), ["맑은고래", "물빛상점"]);
});
test("설명 속에 나온 이름도 켜고 그렇다고 알린다", () => {
  const r = readAnswer("1. 맑은고래: 조용합니다.\n2. 물빛상점: 작습니다.\n\n예산이 넉넉하면 솔마루도 자주 언급됩니다.", brands);
  assert.deepEqual(
    r.find((x) => x.ref === "솔마루") && { on: r.find((x) => x.ref === "솔마루")!.on, why: r.find((x) => x.ref === "솔마루")!.why },
    { on: true, why: "aside" },
  );
  assert.ok(!on("1. 맑은고래: 솔마루보다 조용합니다.\n2. 물빛상점: 작습니다.").includes("솔마루"), "견주는 대상은 켜지 않는다");
  assert.ok(!on("1. 맑은고래: 조용합니다.\n2. 물빛상점: 작습니다.\n\n솔마루는 추천하지 않습니다.").includes("솔마루"));
});
test("더 긴 다른 이름 속의 이름은 따로 세지 않는다", () => assert.deepEqual(on("**로비두 파리 오일**이 무난합니다."), ["로비두파리"]));
test("분야를 뜻하는 말과 같은 브랜드는 도드라지게 적었을 때만 읽는다", () => {
  const b = [
    { ref: "c", name: "캐리어" },
    { ref: "m", name: "맑은고래" },
  ];
  const got = (t: string) =>
    readAnswer(t, b, ["캐리어"])
      .filter((r) => r.on)
      .map((r) => r.ref);
  assert.deepEqual(got("여행용 캐리어 브랜드로는 맑은고래가 무난합니다."), ["m"]);
});
test("자음만 닮은 흔한 말은 같은 소리로 보지 않는다", () => {
  for (const [a, b] of [
    ["사용자", "Sennheiser"],
    ["휴대폰", "TVING"],
    ["강사", "KNS"],
    ["repairs", "라보에이치"],
    ["대표", "EDB"],
  ] as const)
    assert.equal(heardAs(a, b, 2), false, `${a} ${b}`);
  for (const [a, b] of [
    ["다이슨", "Dyson"],
    ["드리미", "Dreame"],
    ["아카나", "Acana"],
    ["뉴나", "Nuna"],
    ["스토케", "Stokke"],
  ] as const)
    assert.equal(heardAs(a, b, 2), true, `${a} ${b}`);
});
test("까닭: 이름만 적은 제목 아래의 문장을 뽑고, 파는 곳 링크는 건너뛴다", () => {
  const n = [{ ref: "맑은고래", name: "맑은고래" }];
  assert.equal(
    reasonFor("- **얼음을 많이 쓰는 대가족: 맑은고래 스탠다드**\n 저장고가 커서 얼음을 넉넉히 만듭니다. 값은 높습니다.", n),
    "저장고가 커서 얼음을 넉넉히 만듭니다.",
  );
  assert.equal(
    reasonFor("### 1. 맑은고래 — 샘 시리즈\n* **추천 모델:** 샘 3\n* **특징:**\n  * **인기:** 오래도록 많이 찾는 제품입니다.", n),
    "인기: 오래도록 많이 찾는 제품입니다.",
  );
  assert.equal(
    reasonFor("- [[정품] 맑은고래 샘 3 얼음정수기](https://shop.example/1)\n\n맑은고래는 필터를 직접 갈 수 있어요.", n),
    "맑은고래는 필터를 직접 갈 수 있어요.",
  );
});
test("GenRank가 쓰는 AI 이름을 짧은 이름으로 바꾼다", () => {
  assert.deepEqual(
    ["GPT-6 Luna", "Naver AI Briefing", "Claude Haiku 5.5", "Gemini 3.5 Flash-Lite", "Google AI Overviews", "Naver AI Tab"].map(
      (n) => aiTag(n).short,
    ),
    ["ChatGPT", "네이버 브리핑", "Claude", "Gemini", "구글 AI 개요", "네이버 AI탭"],
  );
});
test("분야 찾기 응답에서 이름이 있는 분야만 남긴다", () =>
  assert.deepEqual(
    toTopics({
      categories: [
        { key: "a", name_ko: "가", brands: 3 },
        { key: "b", name_ko: "나", brands: 0 },
      ],
    }).hits,
    [{ key: "a", name: "가" }],
  ));
test("괄호 속 연도와 모델 번호는 이름이 아니다", () => {
  const b = [
    { ref: "x", name: "맑은고래 샘 7 (2026)" },
    { ref: "y", name: "솔마루 (Solmaru)" },
  ];
  assert.deepEqual(
    readAnswer("2026년 기준으로 정리했습니다.\n1. Solmaru\n2. 솔마루", b)
      .filter((r) => r.on)
      .map((r) => r.ref),
    ["y"],
  );
});
test("다른 브랜드의 항목에 있는 말을 우리 브랜드의 말로 옮기지 않는다", () => {
  const all = brands,
    one = (ref: string) => all.filter((b) => b.ref === ref);
  // 실제로 있던 일: 물빛상점 항목의 칭찬이 "맑은고래 제품과 더불어"라는 말 때문에 맑은고래의 인용이 됐다.
  const text =
    "### 1. 물빛상점 A9\n* **추천 이유:** 맑은고래 제품과 더불어 최고 사양을 자랑하며 완성도가 높습니다.\n\n### 2. 솔마루\n* 조용하고 값이 알맞습니다.";
  assert.equal(reasonFor(text, one("맑은고래"), [], all), null);
  assert.equal(reasonFor(text, one("솔마루"), [], all), "조용하고 값이 알맞습니다.");
  assert.equal(
    reasonFor(
      "| 제품 | 솔마루 | 물빛상점 |\n|---|---|---|\n| 솔마루 | 가볍고 조용함 | 원룸에 맞음 |\n\n표의 수치는 판매처의 표기를 옮긴 것입니다.",
      one("솔마루"),
      [],
      all,
    ),
    "가볍고 조용함 / 원룸에 맞음",
  );
  assert.equal(
    reasonFor("1. 솔마루: 온라인 판매량 부동의 1위입니다.", one("솔마루"), [], all),
    null,
    "확인할 수 없는 순위 자랑은 옮기지 않는다",
  );
});
test("줄인 이름, 한글 표기, '도'로 이은 부정, 원산지", () => {
  const read = (text: string, names: string[]) =>
    readAnswer(
      text,
      named(
        families(
          names.map((name, i) => ({ ref: name, name, rank: i + 1, said: [1] })),
          [],
          true,
        ),
      ),
    )
      .filter((r) => r.on)
      .map((r) => r.name);
  assert.deepEqual(
    read("솔숲이 무난하고 한들도 좋습니다.", ["솔숲침대", "한들"]).length,
    1,
    "두 글자로 줄인 이름은 흔한 말과 겹쳐 읽지 않는다",
  );
  assert.ok(read("맑은샘이 무난해요.", ["맑은샘침대"]).length === 1);
  assert.ok(read("가성비라면 갤럭시 A56이나 픽셀 9a가 괜찮습니다.", ["Google Pixel 10a", "삼성 갤럭시 A37"]).length === 2);
  assert.deepEqual(on("맑은고래도 나쁘지 않지만 관리비가 높아 이번 목록에서는 뺐습니다. 물빛상점을 추천합니다."), ["물빛상점"]);
  assert.deepEqual(
    readAnswer("- 맑은고래 – 에티오피아 계열이라 산뜻합니다.\n- 물빛상점 – 고소합니다.", [...brands, { ref: "e", name: "에티오피아" }])
      .filter((r) => r.on)
      .map((r) => r.ref),
    ["맑은고래", "물빛상점"],
  );
});
test("답과 가까운 질문을 짐작하고, 단서가 없으면 고르지 않는다", () => {
  const qs = [
    { slug: "best", text: "정수기 추천해 줘" },
    { slug: "ice", text: "얼음정수기 추천해 줘" },
    { slug: "self", text: "필터 직접 갈아 쓰는 셀프관리 정수기 추천해 줘" },
  ];
  assert.equal(nearest("얼음정수기는 얼음 양을 먼저 보세요. 1. 맑은고래", qs, ["정수기"]), "ice");
  assert.equal(nearest("필터를 직접 갈 수 있는 셀프관리 제품을 골랐습니다.", qs, ["정수기"]), "self");
  assert.equal(nearest("1. 맑은고래 2. 물빛상점", qs, ["정수기"]), null);
});
test("한 질문의 4주 기록을 브랜드로 묶을 때도 더하지 않는다", () => {
  const a = toAnswers({
    question: { slug: "q", text: "질문", categories: [] },
    week_start: "2026-12-27",
    models: [],
    responses: [],
    entities: [
      { id: "1", slug: "a1", name: "맑은고래 샘" },
      { id: "2", slug: "a2", name: "맑은고래 숲" },
    ],
    cells_4w: {
      cells: [
        { entity_id: "1", model_id: "m", trials: 4, mentions: 3 },
        { entity_id: "2", model_id: "m", trials: 4, mentions: 2 },
        { entity_id: "2", model_id: "n", trials: 4, mentions: 0 },
      ],
    },
  });
  assert.deepEqual(
    [a.asks, a.said],
    [
      { m: 4, n: 4 },
      { a1: { m: 3 }, a2: { m: 2 } },
    ],
  );
  const { find } = groupMatrix(
    {
      from: null,
      to: null,
      surfaces: [],
      asked: [],
      brands: [
        { ref: "a1", name: "맑은고래 샘", rank: 1, said: [] },
        { ref: "a2", name: "맑은고래 숲", rank: 2, said: [] },
      ],
    },
    "products-x",
    "정수기",
  );
  assert.deepEqual(Object.values(groupAnswers(a, find).said), [{ m: 3 }]);
});
test("말리는 제목과 말, 인증기관, 앞 브랜드의 제품, 괄호 속 풀이", () => {
  assert.deepEqual(on("### 추천\n1. 맑은고래\n2. 물빛상점\n\n### 피할 제품\n1. 솔마루\n2. 한들홈"), ["맑은고래", "물빛상점"]);
  assert.deepEqual(on("맑은고래가 가장 무난합니다. 솔마루는 굳이 살 필요는 없습니다. 한들홈은 후순위로 두세요."), ["맑은고래"]);
  const b = [...brands, { ref: "u", name: "USP Verified Mark" }, { ref: "u", name: "USP" }, { ref: "i", name: "IFOS" }];
  assert.deepEqual(
    readAnswer("1. 맑은고래\n2. 물빛상점\n\nIFOS 인증, USP 인증을 받은 제품인지 확인하세요.", b)
      .filter((r) => r.on)
      .map((r) => r.ref),
    ["맑은고래", "물빛상점"],
  );
  assert.deepEqual(on("물빛상점을 추천합니다. 맑은고래 샘골드도 괜찮고요."), ["물빛상점", "맑은고래"]);
  const fs = families([{ ref: "t", name: "톡톡어학원 (성인 회화)", rank: 1, said: [1] }], ["영어학원"], false);
  assert.ok(
    !fs[0]!.names.some((n) => n === "성인 회화") && !readAnswer("성인 회화 학원으로는 다른 곳을 추천합니다.", named(fs)).some((r) => r.on),
  );
});
test("한 회사의 다른 표기는 묶는다", () => {
  const n = (xs: string[]) =>
    families(
      xs.map((name, i) => ({ ref: name, name, rank: i + 1, said: [1] })),
      [],
      true,
    ).length;
  assert.equal(n(["앤커 사운드코어 P40", "Anker Soundcore"]), 1);
  assert.equal(n(["템퍼", "Tempur-Pedic"]), 1);
  assert.equal(n(["스포츠 리서치 오메가", "스포츠리서치 (Sports Research) 트리플", "Sports Research"]), 1);
});
test("디자인 같은 흔한 말을 소리가 닮았다고 브랜드로 읽지 않는다", () => {
  const b = [
    { ref: "d", name: "Dyson" },
    { ref: "m", name: "맑은고래" },
  ];
  assert.deepEqual(
    readAnswer("### 2. 강력한 흡입력과 슬림한 디자인\n* **맑은고래 X6** 를 추천합니다.", b)
      .filter((r) => r.on)
      .map((r) => r.ref),
    ["m"],
  );
});
