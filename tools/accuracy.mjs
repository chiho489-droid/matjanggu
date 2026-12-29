// 이름 읽기가 얼마나 맞는지 잰다.
//   node tools/accuracy.mjs                 test/answers.json (지어낸 답, 정답 붙음)
//   node tools/accuracy.mjs --list          틀린 답을 낱낱이 보인다
import { readFile } from "node:fs/promises";
import { readAnswer } from "../src/domain/read.ts";
import { nameWords } from "../src/domain/detect.ts";
import { norm } from "../src/domain/names.ts";

export function score(cases) {
  const t = { right: 0, missed: 0, wrong: 0, stray: 0, whole: 0, n: cases.length, bad: [] };
  for (const c of cases) {
    const got = readAnswer(
      c.text,
      c.record.map((name) => ({ ref: name, name })),
      nameWords(c.topic),
    ).filter((r) => r.on && r.why !== "aside"); // 설명 속에 나온 이름은 켜 두되 그렇다고 알리므로 따로 본다
    const refs = new Set(got.filter((r) => r.ref).map((r) => r.ref)),
      odd = got.filter((r) => !r.ref).map((r) => norm(r.label));
    const same = (a, b) => a === b || a.startsWith(b) || b.startsWith(a);
    const miss = [...c.recommended.filter((r) => !refs.has(r)), ...c.unknown.filter((u) => !odd.some((o) => same(o, norm(u))))];
    const wrong = [...refs].filter((r) => !c.recommended.includes(r)),
      stray = odd.filter((o) => !c.unknown.some((u) => same(o, norm(u))));
    t.right += c.recommended.length + c.unknown.length - miss.length;
    t.missed += miss.length;
    t.wrong += wrong.length;
    t.stray += stray.length;
    if (miss.length || wrong.length || stray.length) t.bad.push({ id: c.id, style: c.style, miss, wrong, stray });
    else t.whole++;
  }
  t.recall = t.right / (t.right + t.missed);
  t.precision = t.right / (t.right + t.wrong + t.stray);
  return t;
}
if (process.argv[1]?.endsWith("accuracy.mjs")) {
  const file = process.argv.slice(2).find((a) => a.endsWith(".json")) ?? "test/answers.json";
  const s = score(JSON.parse(await readFile(file, "utf8")));
  console.log(
    `답 ${s.n}개 가운데 모두 맞은 답 ${s.whole}개. 추천한 이름을 찾은 비율 ${(s.recall * 100).toFixed(1)}%, 읽은 이름이 맞은 비율 ${(s.precision * 100).toFixed(1)}% (놓침 ${s.missed}, 추천이 아닌 기록 이름 ${s.wrong}, 이름이 아닌 것 ${s.stray})`,
  );
  if (process.argv.includes("--list"))
    for (const b of s.bad) console.log(b.id, b.style, JSON.stringify({ 놓침: b.miss, 추천아님: b.wrong, 이름아님: b.stray }));
}
