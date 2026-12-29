import assert from "node:assert/strict";
import { test } from "node:test";
import { families, finder, named } from "../src/domain/family.ts";
import { groupHistory, groupMatrix, groupReplay } from "../src/domain/group.ts";
import { findNames } from "../src/domain/names.ts";

// 이름은 모두 지어낸 것이다.
const rows = (xs: [string, number[]][]) => xs.map(([name, said], i) => ({ ref: `r${i}`, name, rank: i + 1, said }));
const group = (names: string[], topic: string[] = [], goods = true) =>
  families(rows(names.map((n) => [n, [1, 1]])), topic, goods).map((f) => [f.name, f.members.map((m) => m.name)]);

test("제품 이름을 브랜드로 묶고, 브랜드만 적힌 이름을 대표로 쓴다", () => {
  assert.deepEqual(group(["맑은고래 샘 3", "맑은고래", "물빛상점 초소형", "맑은고래 얼음샘 미니"]), [
    ["맑은고래", ["맑은고래 샘 3", "맑은고래", "맑은고래 얼음샘 미니"]],
    ["물빛상점", ["물빛상점 초소형"]],
  ]);
});
test("한글과 로마자로 적힌 같은 이름은 한글로 부른다", () => {
  assert.deepEqual(group(["Robidu Electronics", "로비두 스팀 울트라"]), [["로비두", ["Robidu Electronics", "로비두 스팀 울트라"]]]);
  assert.deepEqual(group(["타로벨라 (Tarobella)", "타로벨라"])[0]![0], "타로벨라");
});
test("전자가 붙고 안 붙은 이름은 같은 회사다", () => assert.equal(group(["ZD전자", "ZD 맑은샘 얼음"]).length, 1));
test("제품 이름만 적힌 것은 그 말을 쓰는 브랜드가 하나일 때만 넣는다", () => {
  assert.equal(group(["솔마루 은하버즈 4", "은하버즈 3 프로"]).length, 1);
  assert.equal(group(["솔마루 은하버즈 4", "한들 은하버즈 2", "은하버즈 3 프로"]).length, 3);
});
test("두루 쓰는 앞 낱말, 분야 낱말, 지역만 같다고 묶지 않는다", () => {
  assert.equal(group(["프리미엄 솔 필터", "프리미엄 강 필터"]).length, 2);
  assert.equal(group(["커피 솔마루", "커피 한들"], ["커피"]).length, 2);
});
test("물건이 아닌 분야는 이름 전체가 다른 이름의 앞부분일 때만 묶는다", () => {
  assert.equal(group(["새벽대학교 치과병원", "새벽대학교 어린이병원"], ["치과"], false).length, 2);
  assert.equal(group(["솔마루통신", "솔마루통신 알뜰"], [], false).length, 1);
});
test("&로 이은 이름은 한 낱말로 본다", () => assert.equal(group(["Bowden & Wilk Px8", "보우든 스피커"]).length, 2));
test("횟수는 더하지 않고 가장 큰 것을 쓰며, 한 번이라도 말한 AI는 모두 센다", () => {
  const [f] = families(
    rows([
      ["맑은고래 샘", [3, 0, 1]],
      ["맑은고래 숲", [2, 4, 0]],
    ]),
    [],
    true,
  );
  assert.deepEqual(f!.said, [3, 4, 1]);
  assert.equal(f!.least, true);
  assert.equal(families(rows([["솔마루", [3, 0, 1]]]), [], true)[0]!.least, false);
});
test("글에 다른 제품이 적혀 있어도 브랜드로 찾는다", () => {
  const fs = families(
    rows([
      ["맑은고래", [1]],
      ["맑은고래 샘 3", [1]],
      ["Robidu", [1]],
      ["로비두 울트라", [1]],
    ]),
    [],
    true,
  );
  assert.deepEqual(
    findNames("1. 맑은고래 숲 9\n2. Robidu X9", named(fs)).map((h) => h.ref),
    ["r0", "r2"],
  );
  const find = finder(fs, true);
  assert.equal(find({ ref: "none", name: "로비두 새 제품" })?.name, "로비두");
  assert.equal(find({ ref: "none", name: "한들홈" }), null);
});
test("주별 기록도 묶는다: 가장 높은 순위, 가장 먼저 나온 차례", () => {
  const m = {
    from: null,
    to: null,
    surfaces: [{ id: "a", name: "A" }],
    asked: [4],
    brands: rows([
      ["맑은고래 샘", [1]],
      ["맑은고래 숲", [1]],
      ["솔마루", [1]],
    ]),
  };
  const g = groupMatrix(m, "products-home-water", "정수기");
  const h = groupHistory({ weeks: ["1", "2"], cut: false, ranks: { r0: [5, null], r1: [3, 9] } }, g.matrix);
  assert.deepEqual(h.ranks, { r0: [3, 9] });
  const r = groupReplay(
    {
      slug: "q",
      weeks: ["1", "2"],
      names: [
        { ref: "r0", name: "맑은고래 샘" },
        { ref: "z", name: "맑은고래 봄" },
        { ref: "w", name: "한들홈" },
      ],
      by: { a: { asked: [true, true], order: { r0: [2, null], z: [1, 3], w: [null, 1] } } },
    },
    g.find,
  );
  assert.deepEqual(
    r.names.map((n) => n.name),
    ["맑은고래", "한들홈"],
  );
  assert.deepEqual(r.by["a"]!.order, { r0: [1, 3], w: [null, 1] });
});
