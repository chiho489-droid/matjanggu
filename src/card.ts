/** 공유 그림을 PNG로 굽는다. */
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import { cardSvg, type Card } from "./views/card-svg.ts";

let ready: Promise<Uint8Array[]> | undefined;
/** 글꼴은 자산으로 두고 처음 그릴 때 한 번만 읽는다. */
export async function png(c: Card, assets: Fetcher): Promise<Uint8Array> {
  ready ??= (async () => {
    await initWasm(wasm);
    return Promise.all(
      ["card-text", "card-title"].map(
        async (f) => new Uint8Array(await (await assets.fetch(`https://assets.local/fonts/${f}.ttf`)).arrayBuffer()),
      ),
    );
  })().catch((e) => {
    ready = undefined;
    throw e;
  });
  const image = new Resvg(cardSvg(c), {
    font: { fontBuffers: await ready, loadSystemFonts: false, defaultFontFamily: "Pretendard" },
  }).render();
  const out = image.asPng();
  image.free();
  return out;
}
