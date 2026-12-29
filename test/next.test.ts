import assert from "node:assert/strict";
import { test } from "node:test";
import { cardSvg, wrap } from "../src/views/card-svg.ts";
import { everyWeek, weeksOf } from "../src/domain/repeat.ts";
import { eul, neun, quoteEul } from "../src/domain/josa.ts";
import { markOf, tallyOf, tallyText } from "../src/domain/again.ts";
import { ofTen, prove } from "../src/domain/proof.ts";
import { groupReplay } from "../src/domain/group.ts";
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
test("주별 기록에 없는 이름은 4주의 답에서, 내 AI를 모르면 모두 합쳐서, 고른 질문이 없으면 분야 순위에서 센다", () => {
  const surfaces = [
      { id: "x", name: "ChatGPT" },
      { id: "y", name: "Claude" },
    ],
    answers = { slug: "q", question: "", week: null, answers: [], silent: [], asks: { x: 4, y: 4 }, said: { z: { x: 2 } }, called: {} },
    base = { surfaces, replay, answers: answers as never, history: null };
  assert.deepEqual(tallyOf("a", { ...base, mine: 0 }), { by: "weeks", said: 3, of: 3, hit: [true, true, true] });
  assert.deepEqual(tallyOf("z", { ...base, mine: 0 }), { by: "month", said: 2, of: 4, hit: null });
  assert.deepEqual(tallyOf("a", { ...base, mine: null }), { by: "pool", said: 3, of: 3, hit: null });
  assert.deepEqual(tallyOf("z", { ...base, mine: null }), { by: "pool", said: 2, of: 8, hit: null });
  const t = tallyOf("a", {
    surfaces,
    mine: 0,
    replay: null,
    answers: null,
    history: { weeks: ["1", "2", "3", "4"], ranks: { a: [1, 11, null, 10] }, cut: false },
  });
  assert.deepEqual([t?.by, t?.said, t?.of, tallyText(t, "ChatGPT")], ["rank", 2, 4, "분야 10위 안 4주 중 2주"]);
});
test("검산은 마지막 주를 가리고 나눈 뒤, 그 주에 나왔는지 센다", () => {
  const w = ["2026-11-29", "2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"],
    one = (slug: string) => ({
      slug,
      weeks: w,
      names: ["늘", "들락", "처음"].map((n) => ({ ref: n, name: n })),
      by: {
        x: { asked: w.map(() => true), order: { 늘: [1, 1, 1, 1, 1], 들락: [2, null, 2, null, null], 처음: [null, null, null, null, 3] } },
      },
    });
  const p = prove(
    Array.from({ length: 20 }, (_, i) => one(`q${i}`)),
    "2026-12-27",
  )!;
  assert.deepEqual([p.until, p.week, p.questions], ["2026-12-20", "2026-12-27", 20]);
  assert.deepEqual(
    [p.groups.steady, p.groups.comes, p.groups.first],
    [
      { again: 20, all: 20 },
      { again: 0, all: 20 },
      { again: 20, all: 20 },
    ],
  );
  assert.equal(ofTen({ again: 181, all: 198 }), 9);
  assert.equal(prove([one("q")], "2026-12-27"), null, "몇 개 안 되면 비율을 말하지 않는다");
  assert.equal(
    prove(
      Array.from({ length: 20 }, (_, i) => one(`q${i}`)),
      "2027-01-03",
    ),
    null,
    "새 주의 기록이 없으면 셈하지 않는다",
  );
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
