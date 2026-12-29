// 아이콘과 공유 그림(og.png)을 다시 만든다: node scripts/images.mjs   (크롬이 있어야 한다. 결과는 저장소에 넣어 둔다)
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const pub = new URL("../public/", import.meta.url);
const svg = await readFile(new URL("icon.svg", pub), "utf8");
const font = (await readFile(new URL("fonts/display.woff2", pub))).toString("base64");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
const file = (n) => fileURLToPath(new URL(n, pub));
for (const n of [180, 192, 512]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg.replace('rx="14"', 'rx="0"')}`);
  await p.screenshot({ path: file(`icon-${n}.png`) });
}
const cone = (x, c, d) =>
  `<path fill="${c}" d="M600 372C${x < 600 ? 500 : 700} 366 ${x < 600 ? 410 : 790} 280 ${x} 214v360C${x < 600 ? 410 : 790} 508 ${x < 600 ? 500 : 700} 422 600 416z"/><ellipse cx="${x}" cy="394" rx="44" ry="180" fill="#fff" stroke="${d}" stroke-width="12"/>`;
await p.setViewportSize({ width: 1200, height: 630 });
await p.setContent(
  `<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}*{margin:0}body{background:#ffcf33;color:#16130d;font-family:B;width:1200px;height:630px;overflow:hidden;position:relative}h1{font-weight:400;font-size:64px;line-height:1.2;position:absolute;left:70px;top:48px}svg{position:absolute;inset:0}</style><svg viewBox="0 0 1200 630">${cone(330, "#d3341f", "#a82413")}${cone(870, "#1f4fbf", "#163c96")}<g fill="none" stroke="#fff" stroke-width="5"><path d="M330 226 870 310 330 394 870 478 330 562M870 226 330 310 870 394 330 478 870 562"/></g><rect x="582" y="364" width="36" height="60" rx="8" fill="#16130d"/></svg><h1>내 AI가 골라 준 이름, 다른 AI도 맞장구칠까?</h1>`,
);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: file("og.png") });
await b.close();
