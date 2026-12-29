import assert from "node:assert/strict";
import { test } from "node:test";
import { cardSvg, wrap } from "../src/views/card-svg.ts";
import { everyWeek, weeksOf } from "../src/domain/repeat.ts";
import { eul, neun, quoteEul } from "../src/domain/josa.ts";
import { markOf, tallyOf, tallyText } from "../src/domain/again.ts";
import { ofTen, prove } from "../src/domain/proof.ts";
import { groupReplay, mend } from "../src/domain/group.ts";
import { modelOf } from "../src/domain/reasons.ts";
import { digest, plainText, spots } from "../src/domain/paper.ts";
import { since } from "../src/domain/since.ts";
import { toReplay } from "../src/genrank.ts";
import { ics, nextMonday } from "../src/ics.ts";
import { priceLink } from "../src/links.ts";

const replay = {
  slug: "q",
  weeks: ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"],
  names: [
    { ref: "a", name: "맑은고래" },
    { ref: "b", name: "물빛상점" },
  ],
  by: { x: { asked: [true, true, false, true], order: { a: [1, 1, null, 2], b: [null, 3, null, null] } } },
};
test("받은 주만 세고, 주별 기록에 없는 이름은 0주가 아니라 모른다고 한다", () => {
  assert.deepEqual([weeksOf(replay, "x", "a")?.said, weeksOf(replay, "x", "a")?.of, weeksOf(replay, "x", "b")?.said], [3, 3, 1]);
  assert.equal(weeksOf(replay, "x", "z"), null);
  assert.equal(weeksOf(replay, "없는AI", "a"), null);
  assert.deepEqual([everyWeek(replay, "x")?.names.map((n) => n.name), everyWeek(replay, "x")?.seen], [["맑은고래"], 2]);
});
test("일정은 다음 기록이 나온 월요일 아침 9시(한국)이고, 이미 지났으면 다음 주로 미룬다", () => {
  assert.equal(new Date(nextMonday("2026-12-27", Date.parse("2026-12-30T00:00:00Z"))).toISOString(), "2027-01-04T00:00:00.000Z");
  assert.equal(new Date(nextMonday("2026-12-27", Date.parse("2027-01-05T00:00:00Z"))).toISOString(), "2027-01-11T00:00:00.000Z");
  const text = ics({
    topic: "유모차",
    names: ["맑은고래", "물빛상점"],
    url: "https://x.test/r?b=a,b",
    edition: "2026-12-27",
    now: Date.parse("2026-12-30T00:00:00Z"),
  });
  assert.ok(
    text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75) &&
      text.includes("DTSTART:20270104T000000Z") &&
      text.replace(/\r\n /g, "").includes("맑은고래\\, 물빛상점"),
  );
});
test("조사와 값 알아보기 주소", () => {
  assert.deepEqual(
    [
      eul("리안"),
      eul("부가부"),
      eul("Bose"),
      neun("줄즈"),
      eul("CHP-7220N"),
      eul("버즈 4 Pro 2"),
      eul("디즈니+"),
      eul("Beats Fit"),
      quoteEul("커피"),
    ],
    ["리안을", "부가부를", "Bose를", "줄즈는", "CHP-7220N을", "버즈 4 Pro 2를", "디즈니+를", "Beats Fit을(를)", "‘커피’를"],
  );
  assert.match(decodeURIComponent(priceLink("맑은고래", "유모차 및 카시트", true).href), /shopping\.naver\.com.*query=맑은고래 유모차$/);
  assert.match(decodeURIComponent(priceLink("새벽렌터카", "렌터카", false).href), /search\.naver\.com.*query=새벽렌터카$/);
});
test("공유 그림의 글은 칸을 넘지 않게 나누고, 꺾쇠를 글자로 다룬다", () => {
  assert.deepEqual(wrap("하나 둘 셋 넷", 4, 2), ["하나 둘", "셋 넷"]);
  assert.ok(wrap("아주아주아주아주 긴 이름", 5, 1)[0]!.endsWith("…"));
  const svg = cardSvg({ over: "<b>", title: "가 & 나", rows: [{ name: "이름", note: "7주 중 3주", left: 0.4, right: 0 }], foot: "출처" });
  assert.ok(svg.includes("&lt;b&gt;") && svg.includes("가 &amp; 나") && !svg.includes("<b>"));
});

const weeks = (said: number, of: number) => ({ by: "weeks" as const, said, of, hit: null });
test("판정: 네 번에 세 번 이상이면 늘, 한 번 이하면 어쩌다, 그 사이는 드나듦, 0번이면 처음", () => {
  assert.deepEqual(
    [7, 6, 5, 2, 1, 0].map((n) => markOf(weeks(n, 7))),
    ["steady", "steady", "comes", "comes", "once", "first"],
  );
  assert.deepEqual([markOf(weeks(3, 4)), markOf(weeks(1, 4)), markOf(weeks(2, 2)), markOf(null)], ["steady", "once", "none", "none"]);
});
test("주별 기록에 없는 이름은 4주의 답에서, 내 AI를 모르면 모두 합쳐서 센다", () => {
  const surfaces = [
      { id: "x", name: "ChatGPT" },
      { id: "y", name: "Claude" },
    ],
    answers = { slug: "q", question: "", week: null, answers: [], silent: [], asks: { x: 4, y: 4 }, said: { z: { x: 2 } }, called: {} },
    base = { surfaces, replay, answers: answers as never };
  assert.deepEqual(tallyOf("a", { ...base, mine: 0 }), { by: "weeks", said: 3, of: 3, hit: [true, true, true] });
  assert.deepEqual(tallyOf("z", { ...base, mine: 0 }), { by: "month", said: 2, of: 4, hit: null });
  assert.deepEqual(tallyOf("a", { ...base, mine: null }), { by: "pool", said: 3, of: 3, hit: null });
  assert.deepEqual(tallyOf("z", { ...base, mine: null }), { by: "pool", said: 2, of: 8, hit: null });
  assert.equal(tallyText({ by: "month", said: 2, of: 4, hit: null }, "ChatGPT"), "ChatGPT 최근 4주 중 2주");
});
const W = ["2026-11-22", "2026-11-29", "2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"];
const turn = (slug: string, order: Record<string, (number | null)[]>) => ({
  slug,
  weeks: W,
  names: Object.keys(order).map((n) => ({ ref: n, name: n })),
  by: { x: { asked: W.map(() => true), order } },
});
test("검산은 받은 답에 있던 이름만, 그 앞까지의 기록으로 나눠, 다음 주에도 나왔는지 센다", () => {
  const one = (i: number) =>
    turn(`q${i}`, {
      늘: [1, 1, 1, 1, 1, 1],
      들락: [2, null, 2, null, 2, null],
      처음: [null, null, null, null, 3, 3],
      없음: [null, null, null, null, null, 4],
    });
  const p = prove(
    Array.from({ length: 20 }, (_, i) => one(i)),
    "2026-12-27",
  )!;
  assert.deepEqual([p.from, p.to, p.questions, p.lately], ["2026-12-27", "2026-12-27", 20, { again: 20, all: 20 }]);
  assert.deepEqual(
    [p.groups.steady, p.groups.comes, p.groups.first],
    [
      { again: 20, all: 20 },
      { again: 0, all: 20 },
      { again: 20, all: 20 },
    ],
    "받은 답에 없던 ‘없음’은 세지 않는다",
  );
  assert.equal(ofTen({ again: 454, all: 504 }), 9);
  assert.equal(prove([one(1)], "2026-12-27"), null, "몇 개 안 되면 비율을 말하지 않는다");
  assert.equal(
    prove(
      Array.from({ length: 20 }, (_, i) => one(i)),
      "2027-01-03",
    ),
    null,
    "새 주의 기록이 없으면 셈하지 않는다",
  );
});
test("지난번에 본 뒤로 바뀐 판정과, 남겨 둔 이름이 또 나왔는지", () => {
  const r = turn("q", { 늘: [1, 1, 1, 1, 1, 1], 새로: [null, null, null, null, 2, 2], 빠짐: [2, 2, 2, 2, 2, null] }),
    names = ["늘", "새로", "빠짐", "모름"].map((n) => ({ ref: n, name: n }));
  const d = since(r, "x", names, null)!;
  assert.deepEqual([d.then, d.now, d.kept], ["2026-12-20", "2026-12-27", { all: 2, again: 1 }]);
  assert.deepEqual(d.moved, [{ ref: "새로", name: "새로", was: "once", is: "comes" }]);
  assert.equal(since(r, "x", names, "2026-12-06")!.then, "2026-12-06", "지난번에 본 주와 견준다");
  assert.equal(since(r, "x", names, "2026-12-27")!.then, "2026-12-20", "그 뒤로 새 기록이 없으면 한 주 전과 견준다");
  assert.equal(since(r, "x", names, "2026-12-27")!.early, true, "새 기록이 나오기 전이면 그렇다고 알린다");
  assert.deepEqual(
    [since(r, undefined, names, null)!.kept.all, since(r, undefined, names, null)!.moved.length],
    [0, 1],
    "AI를 몰라도 합친 기록으로 바뀐 판정은 말한다",
  );
});
test("글에서 이름의 자리를 찾는다: 긴 이름부터, 띄어쓰기가 달라도, 로마자는 낱말로만", () => {
  const got = spots("1. 맑은고래 샘3 추천. LG전자와 lg 그램, algae는 아님", [
    ["맑은고래", "맑은고래 샘 3"],
    ["LG전자", "LG"],
  ]);
  assert.deepEqual(
    got.filter((x) => x.i !== null).map((x) => [x.text, x.i]),
    [
      ["맑은고래 샘3", 0],
      ["LG전자", 1],
      ["lg", 1],
    ],
  );
  assert.equal(got.map((x) => x.text).join(""), "1. 맑은고래 샘3 추천. LG전자와 lg 그램, algae는 아님");
  assert.deepEqual(spots("글", []), [{ text: "글", i: null }]);
  const inside = spots("이탈리안 가죽, 벨트를 조이면 됩니다. 리안은 가볍고 조이는 튼튼합니다", [["리안"], ["조이"]]);
  assert.deepEqual(
    inside.flatMap((x) => (x.i === null ? [] : [x.text + x.i])),
    ["리안0", "조이1"],
    "다른 낱말의 일부는 칠하지 않는다",
  );
  assert.equal(plainText("## 추천\n**가온샘**: [공식](https://x.test)"), "추천\n가온샘: 공식");
});
test("긴 글에서는 이름마다 처음 나온 줄만 뽑고, 앞이 길면 줄인다", () => {
  const got = digest(
    "고르는 기준을 먼저 볼게요\n1. 맑은고래: 조용함\n맑은고래는 무난합니다\n여러 후기를 살펴보고 값과 설치까지 따져 보니 가장 무난한 것은 물빛 상점이었습니다",
    [["맑은고래"], ["물빛상점"]],
  );
  assert.deepEqual(
    got.map((r) => r.map((x) => x.text).join("")),
    ["1. 맑은고래: 조용함", "…고 값과 설치까지 따져 보니 가장 무난한 것은 물빛 상점이었습니다"],
  );
  assert.deepEqual(
    got.map((r) => r.find((x) => x.i !== null)!.i),
    [0, 1],
  );
});
test("인용이 어느 제품 이야기인지 붙인다", () => {
  const text =
    "1. 맑은고래\n- **맑은고래 비6**: 접는 무게 9.4kg에 등받이가 155도\n- 맑은고래는 무난합니다\n\n2. 물빛상점\n- 조용하다는 평이 많음";
  assert.equal(modelOf(text, "접는 무게 9.4kg에 등받이가 155도", ["맑은고래"]), "맑은고래 비6");
  assert.equal(modelOf(text, "조용하다는 평이 많음", ["물빛상점"]), null, "브랜드만 적혔으면 붙이지 않는다");
  assert.equal(modelOf(text, "없는 말", ["맑은고래"]), null);
});
test("4주의 답으로 확인되는 주만 채운다", () => {
  const r = turn("q", { 가: [1, null, null, null, null, null], 나: [2, 1, 1, 1, 1, 1] }),
    a = {
      slug: "q",
      week: "2026-12-27",
      question: "",
      silent: [],
      asks: { x: 4 },
      called: {},
      said: { 가: { x: 2 } },
      answers: [
        {
          id: "x",
          ai: "x",
          text: "",
          cites: [],
          names: [
            { ref: "나", name: "나" },
            { ref: "가", name: "가" },
          ],
        },
      ],
    };
  assert.deepEqual(mend(r, a as never).by.x!.order["가"], [1, null, null, null, null, 2], "마지막 주는 답에 뽑힌 이름으로");
  assert.deepEqual(
    mend(r, { ...a, said: { 가: { x: 4 } } } as never).by.x!.order["가"],
    [1, null, 0, 0, 0, 2],
    "네 주 모두 나왔다고 하면 모두",
  );
  assert.deepEqual(mend(r, { ...a, slug: "z" } as never), r, "다른 질문의 답은 쓰지 않는다");
});
test("자주 나온 이름이 하나도 뽑히지 않은 주는 물은 주에서 뺀다", () => {
  const p = (week_start: string, mentioned: boolean) => ({
    week_start,
    entity_id: "1",
    model_id: "m",
    mentioned,
    rank: mentioned ? 1 : null,
  });
  const r = toReplay({
    question: { slug: "q" },
    entities: [{ id: "1", slug: "a", name: "a" }],
    points: [p("2026-12-13", true), p("2026-12-20", false), p("2026-12-27", true)],
  });
  assert.deepEqual(groupReplay(r, (n) => n as never).by["m"]!.asked, [true, false, true]);
});
test("살 날까지 매주 알리는 일정", () => {
  const o = { topic: "유모차", names: [], url: "https://x.test/r", edition: "2026-12-27", now: Date.parse("2026-12-30T00:00:00Z") };
  assert.ok(ics({ ...o, weeks: 4 }).includes("RRULE:FREQ=WEEKLY;COUNT=4") && !ics(o).includes("RRULE"));
});
