// 브라우저에 보낼 파일을 public/에 만든다: 스크립트, 스타일, 글꼴, 아이콘, 앱 정보
import { build } from "esbuild";
import subsetFont from "subset-font";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
const root = new URL("..", import.meta.url),
  at = (p) => new URL(p, root);

await rm(at("public/fonts"), { recursive: true, force: true });
await mkdir(at("public/fonts/p"), { recursive: true });

// 본문 글꼴: 화면에 나온 글자가 든 조각만 내려받는다(Pretendard, SIL OFL 1.1)
const pre = at("node_modules/pretendard/dist/web/variable/");
const css = (await readFile(new URL("pretendardvariable-dynamic-subset.css", pre), "utf8"))
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replaceAll("./woff2-dynamic-subset/PretendardVariable.subset.", "/fonts/p/")
  .replace(/\s*\n\s*/g, "");
for (const f of await readdir(new URL("woff2-dynamic-subset/", pre)))
  await cp(new URL(`woff2-dynamic-subset/${f}`, pre), at(`public/fonts/p/${f.replace("PretendardVariable.subset.", "")}`));

// 제목 글꼴: 정해진 제목에 쓰는 글자만 담는다(Bagel Fat One, SIL OFL 1.1)
const said =
  "맞장구 AI가 골라 준 그 물건, 다음 주에도 추천할까? 기록과 겹치는 이름이 없어요 이 이름은 남겨 두고 값을 알아보세요 모두 견줘 중 개는 한 번 더 물어보세요 물어보고 정하세요 가끔만 나오는 이름이에요 나와요 다시 물었더니 남고 빠졌어요 물어도 그대로예요 남은 0123456789 .,?!:";
await writeFile(
  at("public/fonts/display.woff2"),
  await subsetFont(await readFile(at("node_modules/@expo-google-fonts/bagel-fat-one/400Regular/BagelFatOne_400Regular.ttf")), said, {
    targetFormat: "woff2",
  }),
);
await writeFile(at("public/fonts.css"), css);
// 공유 그림에 쓰는 글꼴: 자주 쓰는 한글 2,350자와 로마자(KS X 1001)
const common = Array.from({ length: 25 * 94 }, (_, i) =>
  new TextDecoder("euc-kr").decode(new Uint8Array([0xb0 + Math.floor(i / 94), 0xa1 + (i % 94)])),
).join("");
const plain = `${common}${String.fromCharCode(...Array.from({ length: 95 }, (_, i) => i + 32))}“”‘’…·~–—×°+%`;
for (const [from, to] of [
  ["node_modules/pretendard/dist/public/static/alternative/Pretendard-Bold.ttf", "card-text"],
  ["node_modules/@expo-google-fonts/bagel-fat-one/400Regular/BagelFatOne_400Regular.ttf", "card-title"],
])
  await writeFile(at(`public/fonts/${to}.ttf`), await subsetFont(await readFile(at(from)), plain, { targetFormat: "truetype" }));

const style = await build({ entryPoints: [fileURLToPath(at("client/style.css"))], minify: true, write: false });
await writeFile(
  at("public/style.css"),
  `@font-face{font-family:Bagel;src:url(/fonts/display.woff2) format("woff2");font-display:swap}${style.outputFiles[0].text}`,
);

const entry = (n) => fileURLToPath(at(`client/${n}.ts`));
const pages = await build({
  entryPoints: ["base", "home", "result"].map(entry),
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  write: false,
  outdir: "out",
});
const hash = createHash("sha256").update(style.outputFiles[0].text);
for (const f of pages.outputFiles) {
  hash.update(f.text);
  await writeFile(at(`public/${f.path.split(/[\\/]/).pop()}`), f.text);
}
const sw = await build({
  entryPoints: [entry("sw")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
  define: { VERSION: JSON.stringify(hash.digest("hex").slice(0, 10)) },
});
await writeFile(at("public/sw.js"), sw.outputFiles[0].text);

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#ffcf33"/><path fill="#d3341f" d="M32 29C23 29 16 21 11 17v30c5-4 12-12 21-12z"/><path fill="#1f4fbf" d="M32 29c9 0 16-8 21-12v30c-5-4-12-12-21-12z"/><ellipse cx="11" cy="32" rx="4" ry="15" fill="#a82413"/><ellipse cx="53" cy="32" rx="4" ry="15" fill="#163c96"/><rect x="29.5" y="27" width="5" height="10" rx="1.5" fill="#16130d"/></svg>`;
await writeFile(at("public/icon.svg"), icon);
await writeFile(
  at("public/manifest.webmanifest"),
  JSON.stringify({
    name: "맞장구",
    short_name: "맞장구",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffcf33",
    theme_color: "#ffcf33",
    description: "AI가 골라 준 그 물건, 다음 주에도 추천할까? 받은 답에서 꾸준히 나오는 이름을 가려 줍니다.",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { src: "/icon-512.png", type: "image/png", sizes: "512x512", purpose: "any maskable" },
    ],
    share_target: {
      action: "/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "title", text: "text", url: "url" },
    },
  }),
);
await writeFile(
  at("public/offline.html"),
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>인터넷 연결이 없어요 | 맞장구</title><link rel="stylesheet" href="/style.css"></head><body><header class="top"><a class="logo" href="/">맞장구</a></header><main><section class="wrap head"><h1>인터넷 연결이 없어요</h1><p class="lead">한 번 열어 본 분야와 결과는 연결이 없어도 다시 볼 수 있어요. 처음 보는 화면은 연결한 뒤에 열어 주세요.</p><p><a class="go go-a" href="/">첫 화면으로</a></p></section></main></body></html>`,
);
await writeFile(
  at("public/robots.txt"),
  "User-agent: *\nDisallow: /api/\nAllow: /\n\nSitemap: https://matjanggu.matjanggu.workers.dev/sitemap.xml\n",
);
await writeFile(
  at("public/_headers"),
  `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/sw.js\n  Cache-Control: no-cache\n`,
);
console.log("public/ 준비됨");
