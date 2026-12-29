// API 응답이 공식 OpenAPI 문서와 맞는지 본다.
// 모의 서버:  node tools/contract.mjs mock          실제 API:  GENRANK_API_KEY=... node tools/contract.mjs live   (호출 10회)
import { readFile } from "node:fs/promises";
import { check } from "./schema.mjs";
const live = process.argv[2] === "live";
const doc = process.env.GENRANK_OPENAPI
  ? JSON.parse(await readFile(process.env.GENRANK_OPENAPI, "utf8"))
  : await (await fetch("https://www.genrank.com/api/v2/docs")).json();
let base = "https://www.genrank.com/api/v2",
  key = process.env.GENRANK_API_KEY,
  stop = () => {};
if (!live) {
  const { server } = await import("./mock-genrank.mjs");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/api/v2`;
  key = "grk_mock";
  stop = () => server.close();
}
const cat = live ? "services-health-dental" : "products-home-water",
  q = live ? "dental-network-brands-affordable" : "products-home-water-best";
const calls = [
  ["/runs", "?weeks=4&"],
  ["/categories", "?"],
  ["/categories/{key}/matrix", "?limit=50&"],
  ["/categories/{key}/history", "?weeks=12&top=50&"],
  ["/categories/{key}/citations", "?limit=12&urls=2&"],
  ["/categories/{key}/graph", "?nodes=50&domains=30&"],
  ["/categories/{key}/questions", "?limit=20&"],
  ["/questions/{slug}/results", "?"],
  ["/questions/{slug}/history", "?weeks=8&"],
  ["/entities/search", `?q=${encodeURIComponent(live ? "스타벅스" : "맑은고래")}&`],
];
let wrong = 0;
for (const [route, query] of calls) {
  const res = await fetch(base + route.replace("{key}", cat).replace("{slug}", q) + query + "language=ko", {
    headers: { Authorization: `Bearer ${key}` },
  });
  const op = doc.paths[route]?.get ?? doc.paths[`/api/v2${route}`]?.get;
  let schema = op.responses["200"].content["application/json"].schema;
  if (schema.$ref) schema = doc.components.schemas[schema.$ref.split("/").pop()];
  const errs = res.ok ? check(schema, await res.json()) : [`HTTP ${res.status}`];
  wrong += errs.length;
  console.log(`${errs.length ? "다름" : "맞음"}  ${route}`, errs.slice(0, 6).join(" / "));
}
stop();
process.exit(wrong ? 1 : 0);
