// 화면을 찍는다: node tools/shot.mjs <폴더> <너비> <경로>...
import { chromium } from "playwright-core";
const [dir, width, ...paths] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await (
  await b.newContext({ viewport: { width: +width, height: +width < 700 ? 844 : 900 }, deviceScaleFactor: 1, serviceWorkers: "block" })
).newPage();
p.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
for (const [i, x] of paths.entries()) {
  await p.goto(`${process.env.APP ?? "http://127.0.0.1:8788"}/${x.replace(/^\//, "")}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${dir}/${width}-${i}.png`, fullPage: true });
}
await b.close();
