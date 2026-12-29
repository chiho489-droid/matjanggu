import assert from "node:assert/strict";
import { test } from "node:test";
import { cardSvg, wrap } from "../src/views/card-svg.ts";
import { everyWeek, weeksOf } from "../src/domain/repeat.ts";
import { eul, neun } from "../src/domain/josa.ts";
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
  assert.deepEqual([eul("리안"), eul("부가부"), eul("Bose"), neun("줄즈")], ["리안을", "부가부를", "Bose을(를)", "줄즈는"]);
  assert.match(decodeURIComponent(priceLink("맑은고래", "유모차 및 카시트", true).href), /shopping\.naver\.com.*query=맑은고래 유모차$/);
  assert.match(decodeURIComponent(priceLink("새벽렌터카", "렌터카", false).href), /search\.naver\.com.*query=새벽렌터카$/);
});
test("공유 그림의 글은 칸을 넘지 않게 나누고, 꺾쇠를 글자로 다룬다", () => {
  assert.deepEqual(wrap("하나 둘 셋 넷", 4, 2), ["하나 둘", "셋 넷"]);
  assert.ok(wrap("아주아주아주아주 긴 이름", 5, 1)[0]!.endsWith("…"));
  const svg = cardSvg({ over: "<b>", title: "가 & 나", rows: [{ name: "이름", note: "7주 중 3주", left: 0.4, right: 0 }], foot: "출처" });
  assert.ok(svg.includes("&lt;b&gt;") && svg.includes("가 &amp; 나") && !svg.includes("<b>"));
});
