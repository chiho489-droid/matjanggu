/// <reference lib="webworker" />
declare const VERSION: string;
const sw = self as unknown as ServiceWorkerGlobalScope;
const SHELL = `shell-${VERSION}`,
  SEEN = "seen";
const FILES = ["/offline.html", "/style.css", "/fonts.css", "/base.js", "/home.js", "/result.js", "/icon.svg", "/fonts/display.woff2"];

sw.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(FILES))
      .then(() => sw.skipWaiting()),
  );
});
sw.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

/** 본 화면은 60개까지만 남긴다. */
async function keep(req: Request, res: Response): Promise<void> {
  const c = await caches.open(SEEN);
  await c.put(req, res);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - 60))) await c.delete(k);
}

/** 화면과 자료: 새것 먼저, 안 되면 지난번 것 */
async function fresh(e: FetchEvent): Promise<Response> {
  try {
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(keep(e.request, res.clone()));
    // 서버가 잠시 못 주는 때에도 지난번 화면이 있으면 그것을 보여 준다.
    if (res.status < 500) return res;
    return (await caches.match(e.request)) ?? res;
  } catch {
    const old = await caches.match(e.request);
    if (old) return old;
    if (e.request.mode === "navigate") return (await caches.match("/offline.html")) ?? Response.error();
    return Response.error();
  }
}
/** 글꼴과 그림: 받아 둔 것 먼저 */
async function stored(req: Request): Promise<Response> {
  const old = await caches.match(req);
  if (old) return old;
  const res = await fetch(req);
  if (res.ok) await (await caches.open(SHELL)).put(req, res.clone());
  return res;
}
/** 휴대폰의 '공유'로 온 글은 기기 안에 잠깐 두었다가 첫 화면이 가져간다. 서버로는 가지 않는다. */
async function share(req: Request): Promise<Response> {
  const f = await req.formData();
  const text = ["title", "text", "url"]
    .map((k) => f.get(k))
    .filter((v): v is string => typeof v === "string" && !!v)
    .join("\n");
  await (await caches.open("inbox")).put("/inbox", new Response(text));
  return Response.redirect("/?shared=1#tool", 303);
}

sw.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === "POST" && url.pathname === "/share") return e.respondWith(share(e.request));
  if (e.request.method !== "GET" || url.pathname === "/api/find.json" || url.pathname === "/healthz") return;
  if (/^\/(fonts\/|icon|og\.png)/.test(url.pathname)) return e.respondWith(stored(e.request));
  e.respondWith(fresh(e));
});
