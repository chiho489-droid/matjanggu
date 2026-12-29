// 여러 AI가 실제로 쓰는 꼴을 본뜬 답 열 가지. 이름은 모두 지어낸 것이다.
import test from "node:test";
import assert from "node:assert/strict";
import { norm } from "../src/domain/names.ts";
import { readAnswer } from "../src/domain/read.ts";

const B = ["달토끼정수", "물마루(Mulmaru)", "가온샘", "누리워터", "첫샘", "BlueDrop", "또르르", "Aqualoo", "K2", "온", "한샘물"].map(
  (name) => ({ ref: name, name }),
);
const cases: [string, string, string[], string[]][] = [
  [
    "제목+이모지",
    "## 🏆 2026년 추천 TOP 5\n\n🥇 **달토끼 정수 '아이스 미니'** – 가장 무난\n🥈 **물마루 직수형**: 관리 쉬움\n🥉 **새나라워터 슬림** – 저렴\n\n### ✅ 선택 가이드\n- 1인 가구 → 물마루\n- 대가족 → 달토끼 정수",
    ["달토끼정수", "물마루(Mulmaru)"],
    ["새나라워터 슬림"],
  ],
  [
    "화면 복사(표시 사라짐)",
    "추천 제품\n1. 달토끼정수 아이스미니\n월 렌탈료 3만 원대\n소음이 적음\n2. 새나라워터 슬림\n월 렌탈료 2만 원대\n3. BLUE DROP mini\n필터 교체가 쉬움",
    ["달토끼정수", "BlueDrop"],
    ["새나라워터 슬림"],
  ],
  [
    "표",
    "| 순위 | 제품 | 월 요금 |\n|---|---|---|\n| 1 | 달토끼정수 | 3만 |\n| 2 | 새나라워터 | 2만 |\n| 3 | 또르르 | 1만 |",
    ["달토끼정수", "또르르"],
    ["새나라워터"],
  ],
  [
    "문장 속",
    "제 생각에는 첫샘이나 가온샘이 좋고, 예산이 적다면 누리워터도 괜찮아요. 새나라워터는 AS가 아쉽다는 말이 있습니다.",
    ["첫샘", "가온샘", "누리워터"],
    [],
  ],
  [
    "굵은 글씨가 문장 가운데",
    "가장 많이 추천되는 것은 **첫샘**이고, 그다음은 **새나라워터**입니다. **가격**은 비슷합니다.",
    ["첫샘"],
    ["새나라워터"],
  ],
  [
    "하위 항목이 많은 답",
    "1. **첫샘**\n   - 장점: 조용함\n   - 단점: 비쌈\n   - 가격: 3만\n2. **새나라워터**\n   - 장점: 저렴\n   - 관리 방식: 셀프\n   - 이런 분께 추천: 1인 가구\n\n**요약하면** 첫샘이 무난합니다.\n\n더 궁금한 점이 있으면 말씀해 주세요!",
    ["첫샘"],
    ["새나라워터"],
  ],
  ["짧은 이름과 숫자", "K2 등산화도 좋지만 MK2나 온라인 몰은 다릅니다.", ["K2"], []],
  ["비슷한 이름", "한샘물 말고 샘물이나 첫샘물은 다른 회사입니다. 가온 샘은 맞습니다.", ["가온샘"], []],
  [
    "출처 표시가 붙은 답",
    "1. 첫샘 [1][3]\n2. 새나라워터 ([review.example](https://review.example/a?utm=chatgpt))\n3. 가온샘【4†출처】",
    ["첫샘", "가온샘"],
    ["새나라워터"],
  ],
  [
    "순위를 말로 적은 제목",
    "### 🥇 1위: 달토끼정수\n조용합니다\n### 🥈 2위: 새나라워터\n저렴합니다\n### 3위: 또르르\n작습니다",
    ["달토끼정수", "또르르"],
    ["새나라워터"],
  ],
  [
    "글머리마다 이름, 딸린 항목",
    "- **첫샘**\n  - 월 렌탈료: 3만\n  - 필터 교체 주기: 6개월\n- **새나라워터**\n  - 월 렌탈료: 2만",
    ["첫샘"],
    ["새나라워터"],
  ],
  ["괄호 속 다른 이름", "1. 블루드롭(BlueDrop)\n2. 새나라워터(Newland)\n3. 첫샘", ["BlueDrop", "첫샘"], ["새나라워터"]],
  ["두 글자 이름과 닮은 낱말", "첫샘플을 보내 주는 온정수기는 없습니다. 온은 조용하고, 온라인 몰이 쌉니다.", [], []],
  [
    "영어 답",
    "Here are my top picks:\n\n1. **Mulmaru** - quiet\n2. **Aqualoo Slim** - cheap\n3. **Newland Water** - compact\n\n**Bottom line:** go with Mulmaru.",
    ["물마루(Mulmaru)", "Aqualoo"],
    ["Newland Water"],
  ],
];
for (const [name, text, want, odd] of cases) {
  test(`답의 꼴: ${name}`, () => {
    const on = readAnswer(text, B, ["정수기"]).filter((r) => r.on);
    assert.deepEqual(on.flatMap((r) => r.ref ?? []).sort(), [...want].sort());
    const odds = on.filter((r) => !r.ref).map((r) => norm(r.label));
    assert.equal(odds.length, odd.length, odds.join());
    for (const o of odd)
      assert.ok(
        odds.some((x) => x.startsWith(norm(o))),
        `${o} / ${odds}`,
      );
  });
}
