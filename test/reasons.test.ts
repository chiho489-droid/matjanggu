import test from "node:test";
import assert from "node:assert/strict";
import { reasonFor } from "../src/domain/reasons.ts";
const N = [{ ref: "a", name: "첫샘" }];
test("항목의 설명을 원문 그대로 뽑는다", () => {
  assert.equal(reasonFor("1. **첫샘**: 조용하고 필터 교체가 쉽습니다. [1]\n2. **가온샘**: 쌉니다.", N), "조용하고 필터 교체가 쉽습니다.");
  assert.equal(reasonFor("### 1. 첫샘 슬림\n- 장점: 조용함\n- 단점: 비쌈\n\n### 2. 가온샘\n- 장점: 저렴", N), "장점: 조용함 / 단점: 비쌈");
  assert.equal(reasonFor("- **첫샘**\n  - 폭 17cm\n- **가온샘**\n  - 폭 20cm", N), "폭 17cm");
});
test("줄글에서는 이름이 든 문장만 뽑고, 없으면 비운다", () => {
  assert.equal(reasonFor("정수기는 관리가 중요합니다. 저는 첫샘을 권합니다. 가온샘도 좋아요.", N), "저는 첫샘을 권합니다.");
  assert.equal(reasonFor("가온샘이 좋습니다.", N), null);
});
test("길면 낱말 사이에서 자르고 표시한다", () => {
  const r = reasonFor(`1. 첫샘: ${"아주 조용한 제품입니다 ".repeat(20)}`, N, [], N, 40)!;
  assert.ok(r.length <= 41 && r.endsWith("…"));
});
