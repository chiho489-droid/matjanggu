// 정답을 붙인 답 40개. 이름은 모두 지어낸 것이고, 읽기 규칙을 짠 쪽이 아닌 다른 작업자가 만들었다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { score } from "../tools/accuracy.mjs";

test("이름 읽기: 추천한 이름을 찾은 비율과 읽은 이름이 맞은 비율이 95%를 넘는다", () => {
  const s = score(JSON.parse(readFileSync(fileURLToPath(import.meta.resolve("./answers.json")), "utf8")));
  assert.ok(s.recall > 0.95 && s.precision > 0.95, JSON.stringify({ recall: s.recall, precision: s.precision, bad: s.bad.slice(0, 5) }));
});
