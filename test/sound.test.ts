import test from "node:test";
import assert from "node:assert/strict";
import { sameSound, sounds } from "../src/domain/sound.ts";
import { similar } from "../src/domain/read.ts";
const N = (name: string) => ({ ref: name, name });
test("한글로 적은 로마자 이름이 같은 소리 뼈대를 갖는다", () => {
  for (const [a, b] of [
    ["로비두", "Robidu"],
    ["모피", "Moppy"],
    ["빈앨리", "Bean Alley"],
    ["스타벅스", "Starbucks"],
    ["블루드롭", "BlueDrop"],
    ["패로티", "Parrotti"],
    ["도르간", "Dorgan"],
    ["모르젠트", "Morgent"],
    ["소리듀", "Soridew"],
    ["에어모아", "Airmoa"],
    ["Hello Bueong", "Hello부엉"],
    ["메종 톨로", "Maison Tolo"],
  ] as const)
    assert.ok(sameSound(a, b), `${a} ${[...sounds(a)]} / ${b} ${[...sounds(b)]}`);
  assert.ok(!sameSound("로비두", "Moppy"));
});
test("업종 말만 다른 이름을 같은 회사로 묻는다", () => {
  assert.equal(similar("한들 인앤아웃", [N("한들홈시스"), N("첫샘")])?.name, "한들홈시스");
  assert.equal(similar("KM전자 퓨리 오브제", [N("KM 퓨리")])?.name, "KM 퓨리");
  assert.equal(similar("로비두 S", [N("Moppy"), N("Robidu")])?.name, "Robidu");
  assert.equal(similar("움브라 K", [N("Umbra K")])?.name, "Umbra K");
  assert.equal(similar("에어모아 미니", [N("Airmoa"), N("숨고래")])?.name, "Airmoa");
  assert.equal(similar("새나라워터", [N("새벽물"), N("누리워터")]), null);
});
