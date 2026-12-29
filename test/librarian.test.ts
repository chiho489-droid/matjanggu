import test from "node:test";
import assert from "node:assert/strict";
import { Librarian, type Doc, type Store } from "../src/librarian.ts";
import { SPEC, UpstreamError, methodFamily, readMeter, safeUrl, toHistory, toReplay, type Fetcher } from "../src/genrank.ts";

function memory(): Store & { docs: Map<string, Doc> } {
  const docs = new Map<string, Doc>(),
    kv = new Map<string, string>();
  return {
    docs,
    doc: (id) => docs.get(id) ?? null,
    put: (d) => void docs.set(d.id, d),
    ids: (p) => [...docs.keys()].filter((k) => k.startsWith(p)).sort(),
    prune: (t) => {
      let n = 0;
      for (const [k, d] of docs)
        if (d.at < t) {
          docs.delete(k);
          n++;
        }
      return n;
    },
    get: (k) => (kv.has(k) ? JSON.parse(kv.get(k)!) : null),
    set: (k, v) => void kv.set(k, JSON.stringify(v)),
  };
}
const runs = (week: string) => ({
  runs: [
    { week_start: week, status: "completed", completed_at: `${week}T06:00:00Z` },
    { week_start: "2099-01-04", status: "running", completed_at: null },
  ],
});
const matrix = {
  window: null,
  surfaces: [{ model_id: "x", name: "X" }],
  rows: [{ id: "1", slug: "a", name: "A", rank: 1, cells: [{ model_id: "x", trials: 12, mentions: 6 }] }],
};

function setup(over: { week?: string; reply?: (path: string) => unknown } = {}) {
  const store = memory(),
    calls: string[] = [],
    bg: Promise<unknown>[] = [];
  const env = {
    now: Date.parse("2026-12-29T12:00:00+09:00"),
    week: over.week ?? "2026-12-27",
    fail: null as UpstreamError | null,
    stale: false,
  };
  const fetcher: Fetcher = async (path) => {
    calls.push(path);
    if (env.fail) throw env.fail;
    const json = path.startsWith("/runs") ? runs(env.week) : (over.reply?.(path) ?? matrix);
    return { json, meter: {}, stale: env.stale };
  };
  const lib = new Librarian({ store, fetcher, now: () => env.now, later: (p) => void bg.push(p.catch(() => {})) });
  return { store, calls, env, lib, settle: () => Promise.all(bg) };
}

test("한 번 받은 자료는 같은 판 동안 다시 받지 않는다", async () => {
  const { lib, calls } = setup();
  await lib.read(SPEC.matrix("a"));
  await lib.read(SPEC.matrix("a"));
  assert.equal(calls.filter((c) => c.includes("/matrix")).length, 1);
});
test("동시에 찾아도 한 번만 받는다", async () => {
  const { lib, calls } = setup();
  await lib.edition();
  await Promise.all(Array.from({ length: 8 }, () => lib.read(SPEC.matrix("a"))));
  assert.equal(calls.filter((c) => c.includes("/matrix")).length, 1);
});
test("다음 판이 나올 수 있는 날까지는 판을 다시 묻지 않는다", async () => {
  const { lib, calls, env } = setup();
  await lib.edition();
  env.now += 3 * 864e5;
  await lib.edition();
  assert.equal(calls.length, 1);
});
test("새 판이 나오면 지난 자료를 먼저 주고 뒤에서 새로 받는다", async () => {
  const { lib, env, settle } = setup();
  await lib.read(SPEC.matrix("a"));
  env.now += 7 * 864e5;
  env.week = "2027-01-03";
  await lib.edition();
  await settle();
  const first = await lib.read(SPEC.matrix("a"));
  assert.ok(first.ok && first.old && first.edition === "2026-12-27");
  await settle();
  const next = await lib.read(SPEC.matrix("a"));
  assert.ok(next.ok && !next.old && next.edition === "2027-01-03");
});
test("새 자료를 못 받으면 지난 자료를 지난 것이라고 알리며 준다", async () => {
  const { lib, env, settle } = setup();
  await lib.read(SPEC.matrix("a"));
  env.now += 7 * 864e5;
  env.week = "2027-01-03";
  await lib.edition();
  await settle();
  env.fail = new UpstreamError("down", "x", 30);
  await lib.read(SPEC.matrix("a"));
  await settle();
  const got = await lib.read(SPEC.matrix("a"));
  assert.ok(got.ok && got.old);
});
test("GenRank가 옛 답을 대신 보내면 새 자료로 치지 않고 반 시간 뒤에 다시 받는다", async () => {
  const { lib, env, calls, settle } = setup();
  await lib.edition();
  env.stale = true;
  await lib.read(SPEC.matrix("a"));
  const got = await lib.read(SPEC.matrix("a"));
  assert.ok(got.ok && got.old);
  assert.equal(calls.filter((c) => c.includes("/matrix")).length, 1);
  env.stale = false;
  env.now += 31 * 60_000;
  await lib.read(SPEC.matrix("a"));
  await settle();
  const next = await lib.read(SPEC.matrix("a"));
  assert.ok(next.ok && !next.old);
});
test("고장이 나면 잠시 멈추고, 그동안 GenRank를 두드리지 않는다", async () => {
  const { lib, env, calls } = setup();
  await lib.edition();
  env.fail = new UpstreamError("down", "x", 30);
  const a = await lib.read(SPEC.matrix("a"));
  const n = calls.length;
  const b = await lib.read(SPEC.matrix("b"));
  assert.ok(!a.ok && !b.ok && b.why === "down" && b.retryAfter > 0);
  assert.equal(calls.length, n);
  env.fail = null;
  env.now += 31_000;
  assert.ok((await lib.read(SPEC.matrix("b"))).ok);
});
test("없는 분야 하나 때문에 다른 분야까지 멈추지 않는다", async () => {
  const { lib, env } = setup();
  await lib.edition();
  env.fail = new UpstreamError("missing", "x");
  assert.ok(!(await lib.read(SPEC.matrix("zz"))).ok);
  env.fail = null;
  assert.ok((await lib.read(SPEC.matrix("a"))).ok);
});
test("1분 한도를 넘겨 보내지 않는다", async () => {
  const { lib, calls } = setup();
  await lib.edition();
  await Promise.all(Array.from({ length: 30 }, (_, i) => lib.read(SPEC.matrix(`k${i}`))));
  assert.equal(calls.length, 10);
});
test("미리 받기는 방문자 몫을 남기고 멈춘다", async () => {
  const { lib, calls, env } = setup();
  await lib.edition();
  lib.meter({ minute: { limit: 1000, left: 999, resetAt: 0 }, day: { limit: 100, left: 45 }, month: { limit: 1000, left: 900 } });
  const more = await lib.warm(Array.from({ length: 40 }, (_, i) => `k${i}`));
  assert.equal(more, true);
  assert.equal(lib.status().dayLeft, 40);
  assert.ok((await lib.read(SPEC.matrix("visitor"))).ok, "방문자는 계속 읽을 수 있다");
  assert.ok(calls.length > 1);
  void env;
});
test("하루가 지나면 장부가 다시 찬다", async () => {
  const { lib, env } = setup();
  await lib.edition();
  lib.meter({ day: { limit: 100, left: 0 } });
  const no = await lib.read(SPEC.matrix("a"));
  assert.ok(!no.ok && no.why === "limit");
  env.now += 864e5;
  assert.ok((await lib.read(SPEC.matrix("a"))).ok);
});
test("처음 여는 분야는 화면에 바로 쓰는 것만 기다리고, 접힌 자료는 뒤에서 받는다", async () => {
  const replies: Record<string, unknown> = {
    questions: { questions: [{ slug: "q1", text: "질문", status: "active" }] },
    results: { question: { slug: "q1", text: "질문", categories: [] }, week_start: null, models: [], responses: [] },
  };
  const { lib, calls } = setup({
    reply: (p) =>
      p.includes("/history?") && p.startsWith("/questions")
        ? { question: { slug: "q1" }, entities: [], points: [] }
        : p.includes("/questions?")
          ? replies["questions"]
          : p.includes("/results")
            ? replies["results"]
            : p.includes("/matrix")
              ? matrix
              : { hello: 1 },
  });
  lib.meter({ minute: { limit: 600, left: 600, resetAt: 0 } });
  const b = await lib.category("a");
  assert.ok(b.matrix.ok && b.questions && b.replay && b.answers && b.history === null && b.sources === null);
  assert.equal(
    calls
      .filter((c) => !c.startsWith("/runs"))
      .slice(0, 4)
      .filter((c) => /matrix|questions/.test(c)).length,
    4,
  );
});
test("형식이 다른 응답은 저장하지 않는다", async () => {
  const { lib, store } = setup({ reply: () => ({ hello: 1 }) });
  const got = await lib.read(SPEC.matrix("a"));
  assert.ok(!got.ok && got.why === "shape");
  assert.equal(store.docs.has("matrix:a"), false);
});
test("머리글의 한도를 읽고, 없으면 비워 둔다", () => {
  assert.deepEqual(readMeter(new Headers({ "X-Quota-Limit": "1000", "X-Quota-Remaining": "7" })), { day: { limit: 1000, left: 7 } });
  assert.deepEqual(readMeter(new Headers()), {});
});
test("http가 아닌 출처 주소는 링크로 만들지 않는다", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("https://a.example/x"), "https://a.example/x");
});

test("재는 방법의 큰 판이 다르면 순위를 잇지 않고, 4판부터 7판까지는 잇는다", () => {
  assert.equal(methodFamily("4.3"), methodFamily("7.1"));
  assert.notEqual(methodFamily("3.2"), methodFamily("4.0"));
  assert.notEqual(methodFamily("7.1"), methodFamily("8.0"));
  const h = toHistory({
    weeks: [
      ["2026-12-06", "7.0"],
      ["2026-12-13", "7.1"],
      ["2026-12-20", "8.0"],
      ["2026-12-27", "8.0"],
    ].map(([week_start, methodology_version]) => ({ week_start, methodology_version })),
    entities: [{ id: "1", slug: "a", name: "A", current_rank: 2 }],
    points: [
      ["2026-12-06", 1],
      ["2026-12-20", 3],
      ["2026-12-27", 2],
    ].map(([week_start, rank]) => ({ week_start, entity_id: "1", rank, score: 1 })),
  });
  assert.deepEqual(h, { weeks: ["2026-12-20", "2026-12-27"], ranks: { a: [3, 2] }, cut: true });
});
test("주별 답 기록: 물었는데 안 나온 주와 묻지 못한 주를 가른다", () => {
  const p = (week_start: string, model_id: string | null, mentioned: boolean, rank: number | null, entity_id = "1") => ({
    week_start,
    entity_id,
    model_id,
    mentioned,
    rank,
  });
  const r = toReplay({
    question: { slug: "q", status: "active" },
    entities: [
      { id: "1", slug: "a", name: "A" },
      { id: "2", slug: "b", name: "B" },
    ],
    points: [
      p("2026-12-13", "x", true, 2),
      p("2026-12-20", "x", false, null),
      p("2026-12-20", "x", true, 1, "2"),
      p("2026-12-27", null, true, 1),
    ],
  });
  assert.deepEqual(r.weeks, ["2026-12-13", "2026-12-20", "2026-12-27"]);
  assert.deepEqual(r.by["x"], { asked: [true, true, false], order: { a: [2, null, null], b: [null, 1, null] } });
});
