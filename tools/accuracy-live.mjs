// 실제 답 원문으로 이름 읽기를 잰다. 정답은 GenRank가 같은 답에서 뽑아 둔 이름이다.
//   node tools/accuracy-live.mjs <응답을 담은 폴더> [--list]
// 폴더에는 /categories/{key}/matrix 와 /questions/{slug}/results 응답이 JSON 파일로 들어 있어야 한다.
// 답 원문은 GenRank의 자료이므로 저장소에 넣지 않는다.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { nameWords } from "../src/domain/detect.ts";
import { named } from "../src/domain/family.ts";
import { groupMatrix } from "../src/domain/group.ts";
import { norm } from "../src/domain/names.ts";
import { readAnswer } from "../src/domain/read.ts";
import { toAnswers, toMatrix } from "../src/genrank.ts";

const dir = process.argv[2],
  list = process.argv.includes("--list");
const mats = new Map(),
  results = [];
for (const f of (await readdir(dir)).filter((x) => x.endsWith(".json")).sort()) {
  const j = JSON.parse(await readFile(join(dir, f), "utf8"));
  if (j.surfaces && j.rows)
    mats.set(j.category.key, { ...groupMatrix(toMatrix(j), j.category.key, j.category.name_ko), topic: j.category.name_ko });
  else if (j.responses && j.cells_4w !== undefined) results.push(toAnswers(j));
}
const same = (a, b) => a === b || a.includes(b) || b.includes(a);
const t = { answers: 0, empty: 0, right: 0, missed: 0, wrong: 0, odd: 0, oddFound: 0, stray: 0, whole: 0 },
  done = new Set();
for (const a of results) {
  const key = a.categories.find((c) => mats.has(c));
  if (!key || done.has(a.slug)) continue;
  done.add(a.slug);
  const { matrix, find, topic } = mats.get(key),
    brands = named(matrix.brands),
    tails = nameWords(topic);
  for (const x of a.answers) {
    if (!x.names.length) {
      t.empty++;
      continue;
    }
    const gold = new Map(),
      odd = [];
    for (const n of x.names) {
      const f = find(n);
      if (f.in) gold.set(f.ref, f.name);
      else odd.push(n.name);
    }
    const reads = readAnswer(x.text, brands, tails).filter((r) => r.on),
      refs = new Set(reads.flatMap((r) => r.ref ?? [])),
      extra = reads.filter((r) => !r.ref).map((r) => r.label);
    const miss = [...gold].filter(([r]) => !refs.has(r)).map(([, n]) => n),
      wrong = [...refs].filter((r) => !gold.has(r)).map((r) => matrix.brands.find((b) => b.ref === r).name);
    const lost = odd.filter((o) => !extra.some((e) => same(norm(e), norm(o)))),
      stray = extra.filter((e) => !odd.some((o) => same(norm(e), norm(o))));
    t.answers++;
    t.right += gold.size - miss.length;
    t.missed += miss.length;
    t.wrong += wrong.length;
    t.odd += odd.length;
    t.oddFound += odd.length - lost.length;
    t.stray += stray.length;
    if (!miss.length && !wrong.length) t.whole++;
    if (list && (miss.length || wrong.length || lost.length || stray.length))
      console.log(
        `${topic} | ${x.ai}\n   놓침: ${miss.join(", ")}\n   GenRank에 없음: ${wrong.join(", ")}\n   낯선 이름 놓침: ${lost.join(", ")}\n   이름 아닌 것?: ${stray.join(", ")}`,
      );
  }
}
const pc = (a, b) => `${((a / b) * 100).toFixed(1)}%`;
console.log(`질문 ${done.size}개, 답 ${t.answers}개 (이름이 없는 답 ${t.empty}개는 뺌)`);
console.log(
  `기록에 있는 브랜드: GenRank가 뽑은 ${t.right + t.missed}개 가운데 ${t.right}개를 찾음 ${pc(t.right, t.right + t.missed)}, 찾은 ${t.right + t.wrong}개 가운데 GenRank에도 있는 것 ${pc(t.right, t.right + t.wrong)}, 브랜드가 모두 같은 답 ${t.whole}개`,
);
console.log(`상위에 없는 이름: ${t.odd}개 가운데 ${t.oddFound}개를 찾음 ${pc(t.oddFound, t.odd)}, GenRank가 뽑지 않은 것 ${t.stray}개`);
