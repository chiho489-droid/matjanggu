// 실제 브라우저로 처음부터 끝까지 써 본다. 모의 GenRank와 앱을 스스로 띄우고, 끝나면 모두 끈다.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const axe = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
process.env.MOCK_MINUTE = "600"; // 시험은 1분 안에 여러 분야를 연다. 한도 지키기는 librarian.test.ts가 본다.
const { server } = await import("../tools/mock-genrank.mjs");
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const mock = `http://127.0.0.1:${server.address().port}`;
const set = (q) => fetch(`${mock}/__set?${q}`).then((r) => r.text());
const hits = (reset = false) => fetch(`${mock}/__hits${reset ? "?reset" : ""}`).then((r) => r.json());

/** 다른 프로그램이 쓰지 않는 포트 */
const free = () =>
  new Promise((r) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => r(port));
    });
  });
const PORT = await free(),
  INSPECT = await free(),
  APP = `http://127.0.0.1:${PORT}`;
const state = await mkdtemp(join(tmpdir(), "matjanggu-"));
const wrangler = spawn(
  process.execPath,
  [
    require.resolve("wrangler/package.json").replace("package.json", "bin/wrangler.js"),
    "dev",
    "--ip",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--inspector-port",
    String(INSPECT),
    "--persist-to",
    state,
    "--var",
    `GENRANK_BASE_URL:${mock}/api/v2`,
    "--var",
    "GENRANK_API_KEY:grk_mock",
    "--show-interactive-dev-session=false",
  ],
  { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } },
);
let log = "";
wrangler.stdout.on("data", (d) => (log += d));
wrangler.stderr.on("data", (d) => (log += d));
const until = async (what, fn, ms = 30000) => {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {
      /* 아직 */
    }
    if (Date.now() > end) throw new Error(`기다리다 끝남: ${what}\n${log.slice(-800)}`);
    await new Promise((r) => setTimeout(r, 200));
  }
};

let pass = 0;
const failed = [];
const ok = (cond, name, more = "") => {
  if (cond) pass++;
  else {
    failed.push(name);
    console.log(`  실패: ${name} ${more}`);
  }
};
const part = async (name, fn) => {
  const t = Date.now();
  try {
    await fn();
  } catch (e) {
    failed.push(name);
    console.log(`  실패: ${name}: ${e.message.split("\n").slice(0, 4).join(" ")}`);
  }
  console.log(`${name} (${((Date.now() - t) / 1000).toFixed(1)}초)`);
};

const PASTE =
  "정수기 고르는 기준부터 볼게요.\n\n### 1. 달토끼정수\n- 장점: 조용합니다\n\n### 2. 또르르\n- 장점: 작습니다\n\n### 3. 수달정수기\n- 장점: 쌉니다\n\n### 4. 없는샘물\n- 장점: 새로 나왔습니다\n\n### 결론\n달토끼정수가 무난합니다. 비밀번호 hunter2 는 적지 마세요.";
let browser;
try {
  await set("fail=503");
  await until("앱 시작", async () => (await fetch(`${APP}/style.css`)).ok, 60000);

  await part("1. 첫 자료도 없는데 GenRank가 멈춘 때", async () => {
    const r = await fetch(`${APP}/`),
      t = await r.text();
    ok(r.status === 200, "첫 화면은 그래도 열린다", r.status);
    ok(/지금 답하지 않아요/.test(t), "까닭을 말한다");
    ok((await fetch(`${APP}/c/products-home-water`)).status === 503, "분야는 503");
    ok((await (await fetch(`${APP}/healthz`)).json()).ok === false, "상태 주소가 고장을 알린다");
    const n = (await hits(true)).length;
    await Promise.all(Array.from({ length: 10 }, () => fetch(`${APP}/c/products-home-water`)));
    ok((await hits()).length <= 1, "멈춘 동안 계속 두드리지 않는다", `${n} → ${(await hits()).length}`);
  });
  await set("fail=off");
  await until(
    "미리 받기",
    async () => {
      const s = await (await fetch(`${APP}/healthz`)).json();
      if (!s.categories) await fetch(`${APP}/`);
      return s.categories >= 4;
    },
    25000,
  );

  browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "chrome", headless: true });
  const errors = [];
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push(`${p.url()} ${e.message}`));
    p.on(
      "console",
      (m) => m.type() === "error" && !/503|502|404|ERR_INTERNET|Failed to load/.test(m.text()) && errors.push(`${p.url()} ${m.text()}`),
    );
    return p;
  };
  const open = async (width, height, more = {}) =>
    browser
      .newContext({ viewport: { width, height }, serviceWorkers: "block", locale: "ko-KR", ...more })
      .then((c) => (c.setDefaultTimeout(10000), c));

  const phone = part("2. 붙여 넣고 대조하기(휴대폰)", async () => {
    const ctx = await open(390, 844, { hasTouch: true, isMobile: true });
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    const p = watch(await ctx.newPage()),
      sent = [];
    p.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
    const on = () =>
      p
        .locator("#read li")
        .evaluateAll((xs) => xs.filter((x) => x.querySelector("input").checked).map((x) => x.querySelector("b").textContent));
    const read = async (text, o = {}) => {
      await p.goto(`${APP}/?again=1`);
      await p.fill("#answer", text);
      if (o.ai) await p.selectOption("#ai", o.ai);
      if (o.topic) await p.fill("#topic", o.topic);
      await p.click("#tool button[type=submit]");
    };
    const go = async () => {
      await p.locator("#read .go").click();
      await p.waitForURL(/\/r\?/);
    };
    await p.goto(APP);
    ok((await p.locator("#answer").isVisible()) && (await p.locator("#answer").boundingBox()).y < 600, "붙여 넣는 칸이 첫 화면에 보인다");
    ok(
      (await p.locator("#ai").isHidden()) &&
        (await p.locator("#flip-names li").last().boundingBox()).y - (await p.locator(".mock").boundingBox()).height < 810,
      "휴대폰 첫 화면에 주마다 켜지고 꺼지는 이름까지 보인다",
      JSON.stringify(await p.locator("#flip-names li").last().boundingBox()),
    );
    await p.click("#tool button[type=submit]");
    ok(/먼저 붙여 넣어/.test(await p.locator("#say").textContent()), "빈 칸이면 할 일을 말한다");
    await read("오늘 점심 뭐 먹지");
    await p.waitForFunction(() => /알아내지 못했어요/.test(document.getElementById("say").textContent));
    ok(await p.evaluate(() => document.activeElement.id === "topic"), "분야를 못 찾으면 분야 칸으로 간다");
    await read("회의 준비: 커피는 각자 가져오기로 했습니다.");
    await p.locator("#choices button").first().waitFor();
    ok(/골라 주시거나/.test(await p.locator("#say").textContent()), "아는 이름이 없으면 결과를 지어내지 않고 분야를 묻는다");

    await read(PASTE, { ai: "chatgpt" });
    await p.locator("#read").waitFor();
    ok(
      JSON.stringify(await on()) === JSON.stringify(["달토끼정수", "또르르", "수달정수기", "없는샘물"]),
      "읽은 이름을 결과 전에 확인받는다",
      JSON.stringify(await on()),
    );
    ok((await p.locator("#read-q option").count()) === 4, "무엇을 물은 답인지 고를 수 있다");
    await p.selectOption("#read-q", { label: "정수기 많이 쓰는 브랜드끼리 비교해 줘" });
    await go();
    ok(
      /&q=products-home-water-compare/.test(p.url()) &&
        /“정수기 많이 쓰는 브랜드끼리 비교해 줘”/.test(await p.locator(".who summary").nth(1).innerText()),
      "고른 질문의 기록으로 가린다",
      await p.locator(".who summary").nth(1).innerText(),
    );
    ok(
      /\/q\/products-home-water-compare$/.test(await p.locator(".line figcaption .from a").getAttribute("href")) &&
        /11월 \d+일~12월 27일 주 측정/.test(await p.locator(".line figcaption").innerText()),
      "고른 질문의 기록으로 판정했다고 밝힌다",
      await p.locator(".line figcaption").innerText(),
    );
    await p.locator("#lineup .more summary").first().click();
    ok(
      /이 질문에서는 다른 AI \d곳 중 \d곳이 말했어요\. .*질문 3가지를 모두 합치면 \d곳 중 \d곳입니다/.test(
        await p.locator(".more .sum").first().innerText(),
      ),
      "이름을 누르면 그 자리에서 분야 전체의 기록이 펼쳐진다",
      await p.locator(".more .sum").first().innerText(),
    );
    ok(
      /이름 4개 중 1개는 남겨 두고, 3개는 한 번 더 물어보세요/.test(await p.locator("h1").textContent()),
      "제목이 못 찾은 이름까지 세어 말한다",
      await p.locator("h1").textContent(),
    );
    ok(
      /수달정수기, 없는샘물/.test(await p.locator("#check").innerText()),
      "근거를 물어볼 이름을 맨 위에서 짚는다",
      await p.locator("#check").innerText(),
    );
    ok(
      /네 번에 세 번 이상 나오면 ‘꾸준히 나와요’/.test(await p.locator(".line figcaption").textContent()),
      "판정 기준이 결과 카드에 있다",
      await p.locator(".line figcaption").innerText(),
    );
    ok((await p.locator(".quotes q").count()) >= 2, "AI들이 그 이름을 두고 한 말이 원문으로 나온다");
    ok(
      /남겨 둘 이름 달토끼정수/.test((await p.locator(".todo").innerText()).replace(/\s+/g, " ")) &&
        /또르르/.test(await p.locator("#check").innerText()),
      "남겨 둘 이름과 한 번 더 물을 이름을 맨 위에서 나눠 준다",
      await p.locator(".todo").innerText(),
    );
    ok(/[&?]u=1/.test(p.url()) && !/없는샘/.test(decodeURIComponent(new URL(p.url()).search)), "주소의 물음표 뒤에는 수만 있다");
    ok(!sent.some((u) => /hunter2|%EC%97%86%EB%8A%94%EC%83%98|없는샘/.test(u)), "붙여 넣은 글과 상위 이름에 없는 이름은 전송되지 않는다");
    const q = await p.inputValue("#reask");
    ok(
      /없는샘물/.test(q) && /수달정수기/.test(q) && /또르르/.test(q) && /최종 추천:/.test(q) && !/누리워터/.test(q),
      "되물을 말에 결과가 들어가고, 빠진 이름은 처음에 알려 주지 않는다",
      q,
    );
    await p.check("#tell");
    ok(/누리워터/.test(await p.inputValue("#reask")), "빠진 이름을 알려 주고 물을 수도 있다");
    await p.locator("#ask [data-copy]").click();
    ok((await p.evaluate(() => navigator.clipboard.readText())).startsWith("방금 '정수기'"), "되물을 말이 복사된다");
    await p.evaluate(() => {
      window.open = (u) => {
        window.opened = u;
        return null;
      };
    });
    await p.locator('.bar [data-chat="chatgpt"]').click();
    const chat = new URL(await p.evaluate(() => window.opened));
    ok(
      chat.host === "chatgpt.com" && /^다른 대화에서 '정수기' 추천으로 달토끼정수, 또르르/.test(chat.searchParams.get("q")),
      "ChatGPT의 새 대화에 되물을 말을 넣어 연다",
      chat.href.slice(0, 200),
    );
    ok(
      /[78]주 중 \d주/.test(await p.locator("#lineup .row-n").first().innerText()) && (await p.locator("#lineup .dots").count()) >= 2,
      "내 AI가 몇 주나 거듭 말했는지 이름마다 나온다",
      await p.locator("#lineup .row-n").first().innerText(),
    );
    ok(
      /10개 중 \d+개/.test(await p.locator(".fact").innerText()),
      "그 판정이 다음 주에도 맞았는지 말한다",
      await p.locator(".fact").innerText(),
    );
    await p.locator("#flip-names").scrollIntoViewIfNeeded();
    await p.waitForFunction(() => document.querySelectorAll("#lineup .dots .now").length > 0);
    ok(
      /주 답에 나온 이름: /.test(await p.locator("#flip-say").textContent()),
      "칠한 이름들이 저절로 한 주씩 넘어간다",
      await p.locator("#flip-say").textContent(),
    );
    await p.click("#flip");
    ok((await p.locator("#lineup > li.off, .k.off").count()) === 0, "멈추면 처음 모습으로 돌아온다");
    ok(
      /query=/.test(await p.locator("#lineup .buy").first().getAttribute("href")) &&
        /genrank\.com\/ko-kr\/e\//.test(await p.locator("#lineup .more .row-acts a").nth(1).getAttribute("href")),
      "남겨 둔 이름은 값 알아보기로, 이름마다 GenRank 기록으로 이어진다",
    );
    ok(
      (await p.locator("#paper-text .k-steady").count()) >= 1 &&
        /없는샘물/.test((await p.locator("#paper-text .k-none").allTextContents()).join()),
      "내가 붙여 넣은 글 위에 판정이 칠해진다",
      await p.locator("#paper-text").innerText(),
    );
    ok(
      /hunter2/.test(await p.locator("#paper-full").textContent()) && !/hunter2/.test(await p.locator("#paper-text").textContent()),
      "줄인 글에는 이름이 든 줄만, 전체 보기에는 붙여 넣은 그대로(기기 안에서만)",
    );
    ok(
      /12월 27일 주 답에|판정이 바뀐 이름/.test(await p.locator(".fact").innerText()),
      "한 주 전과 견주어 달라진 점을 말한다",
      await p.locator(".fact").innerText(),
    );
    const cal = await fetch(APP + (await p.locator('.bar [href^="/next.ics"]').getAttribute("href"))),
      when = await cal.text();
    ok(
      /text\/calendar/.test(cal.headers.get("content-type")) &&
        /DTSTART:\d{8}T000000Z/.test(when) &&
        /COUNT=4/.test(when) &&
        /달토끼정수/.test(when),
      "살 날까지 새 기록이 나오는 월요일마다 알린다",
      when.slice(0, 200),
    );
    await p.selectOption("#until", "2");
    ok(/&n=2$/.test(await p.locator(".when a[data-ics]").getAttribute("href")), "살 날을 고르면 알림 횟수가 바뀐다");
    await p.selectOption("#until", "0");
    ok(
      (await p.locator(".when a[data-ics]").getAttribute("href")) === "#ask" && /지금 한 번 더/.test(await p.locator(".when").innerText()),
      "며칠 안에 산다면 다음 기록을 기다리지 않고 지금 묻게 한다",
    );
    await p.fill("#reask", "이 이름들 가운데 접었을 때 가장 작은 것은?");
    await p.locator('.bar [data-chat="chatgpt"]').click();
    ok(
      /추천으로 달토끼정수.*받았어\.\n이 이름들 가운데 접었을 때 가장 작은 것은\?$/s.test(
        new URL(await p.evaluate(() => window.opened)).searchParams.get("q"),
      ),
      "고쳐 쓴 질문은 한 줄도 버리지 않는다",
      await p.evaluate(() => window.opened),
    );
    ok((await p.locator("#replay td .hit").count()) > 5, "매주 다시 물은 기록이 나온다");
    await p.getByRole("button", { name: "다르게 적힌 이름인지 찾아보기" }).click();
    await p.waitForFunction(() => /GenRank 기록 어디에도 없었어요/.test(document.getElementById("unknown").innerText));

    // 되물은 답: 알려 준 이름은 세지 않고, 근거를 못 대 뺀 이름은 빠진 이름으로
    await p.fill("#next", "없는샘물과 또르르는 근거를 찾지 못해 빼겠습니다.\n1. 달토끼정수\n2. 누리워터\n3. 새벽물");
    await p.locator("#again button[type=submit]").click();
    await p.locator("#again-read .go").click();
    await p.waitForURL(/&p=/);
    const diff = (await p.locator(".diff").innerText()).replace(/\s+/g, " ");
    ok(
      /남은 이름 달토끼정수 빠진 이름 또르르, 수달정수기, 없는샘물 .*새로 나온 이름 새벽물 내가 알려 준 이름 누리워터/.test(diff),
      "되물은 답과 앞뒤를 견준다",
      diff,
    );
    const fresh = await ctx.newPage();
    await fresh.goto(
      `${APP}/r?c=products-home-water&ai=chatgpt&b=${encodeURIComponent("달토끼정수")}&u=1&p=${encodeURIComponent("달토끼정수")}#x=${encodeURIComponent("처음샘물")}`,
    );
    ok(
      /새로 나온 이름 처음샘물/.test((await fresh.locator(".diff").innerText()).replace(/\s+/g, " ")),
      "새로 말한 이름이 상위 이름에 없어도 빠뜨리지 않는다",
    );
    await fresh.close();
    ok(
      /이름 1개가 남고 3개가 빠졌어요/.test(await p.locator("h1").textContent()),
      "되물은 뒤에는 달라진 점이 제목이다",
      await p.locator("h1").textContent(),
    );
    await p.goto(`${APP}/?again=1`);
    await p.evaluate((t) => navigator.clipboard.writeText(t), PASTE);
    await p.click("#paste");
    await p.waitForFunction(() => document.getElementById("answer").value.includes("달토끼정수"));
    ok(true, "붙여 넣기 단추로 한 번에 넣는다");
    await p.click("#tool button[type=submit]");
    await p.locator("#read-ai").waitFor();
    await p.selectOption("#read-ai", "chatgpt");
    await p.selectOption("#read-q", { label: "정수기 많이 쓰는 브랜드끼리 비교해 줘" });
    await p.locator("#read .go").click();
    await p.waitForURL(/\/r\?/);
    ok(/ai=chatgpt/.test(p.url()) && (await p.locator("#flip").isVisible()), "AI를 고르지 않았으면 확인할 때 묻고, 고르면 넘겨 볼 수 있다");
    const gone = await (
      await fetch(`${APP}/r?c=products-home-water&ai=chatgpt&b=${["달토끼정수", "사라진이름"].map(encodeURIComponent)}`)
    ).text();
    ok(/지금은 볼 수 없는 이름<\/b> 1개/.test(gone) && /이름 2개/.test(gone), "상위 이름에서 빠진 이름을 말없이 지우지 않는다");
    const back = await (
      await fetch(
        `${APP}/r?c=products-home-water&ai=chatgpt&b=${["달토끼정수", "누리워터"].map(encodeURIComponent)}&q=products-home-water-compare&w=2026-12-13`,
      )
    ).text();
    ok(
      /<p class="news">.*12월 13일 주에 남겨 둔 이름 \d+개(?:가 모두| 가운데 \d+개가|는) 12월 27일 주 답에/.test(back.replace(/\n/g, " ")),
      "알림으로 다시 열면 그사이 달라진 점이 맨 위에 나온다",
    );
    const blind = await (await fetch(`${APP}/r?c=products-home-water&ai=chatgpt&b=${encodeURIComponent("달토끼정수")}`)).text();
    ok(/무엇을 물었는지 몰라 대표 질문으로 봤어요/.test(blind), "물은 말을 고르지 않았으면 대표 질문으로 봤다고 밝힌다");
    const quiet = await (
      await fetch(
        `${APP}/r?c=products-home-water&ai=chatgpt&b=${["달토끼정수", "누리워터"].map(encodeURIComponent)}&p=${encodeURIComponent("달토끼정수")}`,
      )
    ).text();
    ok(!/내가 알려 준 이름/.test(quiet) && /새로 나온 이름/.test(quiet), "알려 주지 않았으면 스스로 말한 이름으로 센다");
    ok(
      !sent.some((u) => /없는샘|%EC%97%86%EB%8A%94%EC%83%98(?!.*find\.json)/.test(u.split("find.json")[0])),
      "앞 답의 이름도 서버로 보내지 않는다",
    );

    await read("로봇청소기 추천\n1. 먼지여우 X5\n2. 로비두 S\n3. 모피 M1\n방 구석이 많은 집이라면 먼지여우가 낫습니다.");
    await p.locator("#read").waitFor();
    const list = (await p.locator("#read").innerText()).replace(/\s+/g, " ");
    ok(
      /로비두 S 기록의 ‘Robidu’ 이름으로 봤어요/.test(list) && /구석이 설명 속에 나온 이름/.test(list),
      "표기가 다른 이름을 잇고, 설명 속에 나온 이름은 그렇다고 알린다",
      list,
    );
    await p.locator("#read li", { hasText: "구석이" }).locator("input").uncheck();
    await p.locator("#read li", { hasText: "모피" }).getByRole("button", { name: "다른 이름이에요" }).click();
    ok(
      /모피 M1 ?상위 이름에 없음/.test((await p.locator("#read li", { hasText: "모피" }).innerText()).replace(/\s+/g, " ")),
      "같은 이름이 아니라고 고칠 수 있다",
    );
    await p.fill("#read-add", "쓱쓱이");
    await p.keyboard.press("Enter");
    ok((await on()).includes("쓱쓱이"), "빠진 이름을 넣는다");
    await go();
    ok((await p.locator("#lineup > li").count()) === 4, "고친 대로 가려낸다", String(await p.locator("#lineup > li").count()));
    await p.locator(".folds summary", { hasText: "이야기가 아닌가요" }).click();
    await p.fill("#swap-q", "공기청정기");
    await p.click("#swap button");
    await p.waitForURL(/c=products-home-air/);
    ok(true, "분야를 바꿔 다시 대조한다");

    await read("정수기 추천: 1. 달토끼정수 2. 가온샘", { topic: "정수기 추천" });
    await p.locator("#read").waitFor();
    await go();
    ok(/c=products-home-water/.test(p.url()), "'정수기 추천'이라고 적어도 분야를 찾는다");
    await read("1. 해그늘 2. 볕가림 3. 하얀모래", { topic: "선크림" });
    await p.locator("#read").waitFor();
    ok(
      /선케어 및 자외선 차단제/.test(await p.locator("#read h2").textContent()),
      "분야 이름에 없는 말('선크림')로도 분야를 찾는다",
      await p.locator("#read h2").textContent(),
    );
    await p.goto(APP);
    ok((await p.locator("#past a").count()) >= 2, "지난번 대조가 첫 화면에 남는다");
    await p.evaluate(() => {
      const k = "matjanggu:past",
        v = JSON.parse(localStorage.getItem(k));
      v[0].week = "2026-12-20";
      v[0].v = Object.fromEntries(Object.keys(v[0].v).map((n) => [n, "once"]));
      localStorage.setItem(k, JSON.stringify(v));
    });
    await p.reload();
    await p.locator("#past .moved").waitFor();
    ok(
      /새 기록에서 달라졌어요: .*‘어쩌다 나와요’ → ‘(?:꾸준히 나와요|오락가락해요)’/.test(await p.locator("#past .moved").innerText()),
      "다시 오면 새 기록에서 달라진 이름을 알려 준다",
      await p.locator("#past .moved").innerText(),
    );
    await p.getByRole("button", { name: "목록 지우기" }).click();
    ok(await p.locator("#history").isHidden(), "목록을 지울 수 있다");
    await ctx.close();
  });

  const desk = part("3. 붙여 넣을 답이 없는 사람(PC, 자판만)", async () => {
    const ctx = await open(1280, 900),
      p = watch(await ctx.newPage());
    await p.goto(APP);
    ok(
      (await p.locator("#proof .tens li").count()) >= 2 && /10개 중 \d+개/.test(await p.locator("#proof .tens").innerText()),
      "제목의 물음에 지난 기록으로 맞춰 본 숫자로 답한다",
      await p.locator("#proof").innerText(),
    );
    ok(
      (await p.locator("#demo .k-steady").count()) > 0 && (await p.locator("#demo .k-comes").count()) > 0,
      "첫 화면의 실제 답에 꾸준히 나온 이름과 오락가락한 이름이 함께 칠해져 있다",
    );
    await p.waitForFunction(() => document.querySelectorAll("#demo .off").length > 0);
    ok(true, "누르지 않아도 주마다 이름이 꺼지고 켜진다");
    await p.waitForFunction(() => /내내 나온 이름은/.test(document.getElementById("flip-say").textContent), null, { timeout: 15000 });
    ok(
      (await p.locator("#demo .off").count()) === 0,
      "끝까지 넘기면 한 주도 빠지지 않은 이름을 말한다",
      await p.locator("#flip-say").textContent(),
    );
    await p.focus("#flip");
    await p.keyboard.press("Enter");
    ok(/멈추기/.test(await p.locator("#flip").textContent()), "자판으로 다시 넘기고 멈출 수 있다");
    await p.keyboard.press("Enter");
    await p.getByRole("link", { name: "예시 결과 보기" }).focus();
    await p.keyboard.press("Enter");
    await p.waitForURL(/\/r\?/);
    ok(/남겨 두/.test(await p.locator("h1").textContent()), "한 번 눌러 예시 결과까지 간다");
    await p.goto(APP);
    await p.focus("#sample");
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => document.getElementById("answer").value.length > 50);
    await p.keyboard.press("Enter");
    await p.locator("#read").waitFor();
    await p.locator("#read .go").focus();
    await p.keyboard.press("Enter");
    await p.waitForURL(/\/r\?/);
    ok(true, "예시 답을 칸에 넣고 자판만으로 끝까지 간다");
    await p.goto(APP);
    await p.fill("#q", "커피");
    await p.keyboard.press("Enter");
    await p.getByRole("link", { name: "커피 프랜차이즈" }).click();
    await p.locator("summary", { hasText: "한 AI에게만 물으면" }).click();
    await p.locator("#mine .picker").getByText("Claude").click();
    await p.waitForURL(/ai=claude/);
    ok(/Claude만 쓰면 놓치는 이름/.test(await p.locator("#mine").innerText()), "한 AI만 쓸 때 놓치는 이름");
    await p.locator(".qs a").first().click();
    await p.locator(".answers summary").first().click();
    ok((await p.locator(".raw mark").count()) > 0, "답 원문에서 이름이 도드라진다");
    await ctx.close();
  });

  await Promise.all([phone, desk]);

  const PAGES = [
    "/",
    `/c/products-home-water/b/${encodeURIComponent("달토끼정수")}`,
    "/c",
    "/c?q=%EA%B0%80%EC%A0%84",
    "/c/products-home-water?ai=claude",
    "/c/home",
    "/c/products-home-water/q/products-home-water-best",
    `/r?c=products-home-water&ai=chatgpt&b=${["달토끼정수", "또르르", "수달정수기"].map(encodeURIComponent)}#x=${encodeURIComponent("없는샘물")}`,
    "/r?c=products-home-water&b=",
    "/about",
    "/nowhere",
  ];
  await part("4. 접근성과 화면 넘침", async () => {
    await Promise.all(
      [390, 1280].map(async (width) => {
        const ctx = await open(width, 844, { bypassCSP: true, reducedMotion: "reduce" }),
          p = watch(await ctx.newPage());
        for (const path of PAGES) {
          await p.goto(APP + path);
          await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
          const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          ok(wide <= 0, `${width}px ${path} 옆으로 넘치지 않는다`, wide);
          await p.addScriptTag({ content: axe });
          const v = await p.evaluate(() =>
            axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }).then((r) =>
              r.violations.map(
                (x) =>
                  `${x.id}(${x.impact}) ${x.nodes
                    .slice(0, 2)
                    .map((n) => n.target)
                    .join(" ")}`,
              ),
            ),
          );
          ok(!v.length, `${width}px ${path} 접근성`, v.join(" | "));
          ok(/출처: ?GenRank\.com/.test((await p.locator("body").innerText()).replace(/\s+/g, " ")), `${path} 출처 표기`);
          ok((await p.locator(".mock").count()) === 1, `${path} 예시 자료 표시`);
        }
        await ctx.close();
      }),
    );
  });

  await part("5. 오프라인과 공유로 받기", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }),
      p = await ctx.newPage();
    await p.goto(APP);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    await p.goto(`${APP}/c/products-home-water`);
    await p.waitForTimeout(300);
    await p.goto(APP);
    await p.fill("#answer", PASTE);
    await p.click("#tool button[type=submit]");
    await p.locator("#read .go").click();
    await p.waitForURL(/\/r\?/);
    await p.waitForTimeout(300);
    const [req] = await Promise.all([
      p.waitForNavigation({ url: /shared=1/ }),
      p.evaluate(() => {
        const f = document.createElement("form");
        f.method = "post";
        f.action = "/share";
        f.enctype = "multipart/form-data";
        const i = document.createElement("textarea");
        i.name = "text";
        i.value = "공유한 정수기 답: 첫샘";
        f.append(i);
        document.body.append(f);
        f.submit();
      }),
    ]);
    void req;
    await p.waitForFunction(() => document.getElementById("answer").value.includes("첫샘"));
    ok(true, "공유한 글이 서버를 거치지 않고 칸에 들어온다");
    await ctx.setOffline(true);
    await p.goto(`${APP}/c/products-home-water`);
    ok(/정수기/.test(await p.locator("h1").textContent()), "본 분야는 오프라인에서도 열린다");
    await p.goto(`${APP}/c/products-beauty-sun`);
    ok(/연결이 없어요/.test(await p.locator("h1").textContent()), "처음 보는 화면은 까닭을 말한다");
    await ctx.close();
    ok(
      (await fetch(`${APP}/share`, { method: "POST", body: new FormData(), redirect: "manual" })).headers.get("location") ===
        "/?shared=0#tool",
      "준비 전의 공유는 글을 버리고 첫 화면으로 보낸다",
    );
  });

  await part("6. 받아 둔 뒤에 GenRank가 고장 난 때", async () => {
    for (const f of ["503", "429", "shape"]) {
      await set(`fail=${f}`);
      const r = await fetch(`${APP}/c/products-home-water`);
      ok(r.status === 200 && /달토끼정수/.test(await r.text()), `${f}: 받아 둔 분야는 그대로 열린다`, r.status);
    }
    await set("fail=shape");
    await new Promise((r) => setTimeout(r, 5200));
    const r = await fetch(`${APP}/c/edu`);
    ok(r.status === 502 && /읽지 못했어요/.test(await r.text()), "형식이 바뀌면 숫자를 지어내지 않고 멈춘다", r.status);
    await set("fail=off");
  });

  await part("7. 보안과 잘못된 주소", async () => {
    const r = await fetch(`${APP}/c?q=${encodeURIComponent('"><script>alert(1)</script>')}`),
      t = await r.text();
    ok(!t.includes("<script>alert"), "검색어가 코드로 들어가지 않는다");
    ok(/script-src 'self'/.test(r.headers.get("content-security-policy") ?? ""), "스크립트 출처 제한");
    ok((await fetch(`${APP}/c/${"x".repeat(200)}`)).status === 404, "이상한 주소는 404");
    await hits(true);
    ok(
      /선크림’ 질문이 들어 있는 분야 1개/.test(await (await fetch(`${APP}/c?q=${encodeURIComponent("선크림")}`)).text()),
      "분야 찾기도 묻는 말로 찾는다",
    );
    const map = await (await fetch(`${APP}/sitemap.xml`)).text(),
      brand = `/c/products-home-water/b/${encodeURIComponent("달토끼정수")}`;
    const robots = await (await fetch(`${APP}/robots.txt`)).text();
    ok(/Sitemap: /.test(robots) && !/Disallow: \/r\b/.test(robots), "공유한 결과의 그림을 가져갈 수 있게 막지 않는다", robots);
    const about = await (await fetch(`${APP}/about`)).text();
    ok(
      /맞춰 본 질문 \d+개/.test(about) && (about.match(/genrank\.com\/ko-kr\/q\//g) ?? []).length >= 4,
      "검산에 쓴 질문을 하나씩 되짚어 볼 수 있다",
    );
    ok(map.includes(`${brand}</loc>`) && /q\/products-home-water-best<\/loc>/.test(map), "사이트맵에 분야, 질문, 브랜드가 있다");
    const b = await (await fetch(APP + brand)).text();
    ok(
      /<title>달토끼정수, AI들은 얼마나 자주 말하나 \(정수기\)/.test(b) &&
        /og:image" content="[^"]*\/og\/b\/products-home-water\//.test(b) &&
        /genrank\.com\/ko-kr\/e\//.test(b),
      "브랜드마다 제목, 설명, 공유 그림이 있는 화면",
    );
    for (const u of [
      "/og/home.png",
      "/og/c/products-home-water.png",
      `/og/b/products-home-water/${encodeURIComponent("달토끼정수")}.png`,
      "/og/q/products-home-water/products-home-water-best.png",
      `/og/r.png?c=products-home-water&b=${encodeURIComponent("달토끼정수")}`,
    ]) {
      const r = await fetch(APP + u),
        n = (await r.arrayBuffer()).byteLength;
      ok(
        r.headers.get("content-type") === "image/png" && r.url.includes("/og/") && n > 8000,
        `공유 그림 ${u.slice(0, 24)}`,
        `${r.status} ${n}`,
      );
    }
    ok((await fetch(`${APP}/c/products-home-water/b/no-such`)).status === 404, "없는 브랜드는 404");
    const paths = [...map.matchAll(/<loc>([^<]+)/g)].map((m) => new URL(m[1].replaceAll("&amp;", "&")).pathname),
      codes = await Promise.all(paths.filter((x) => x.includes("/b/")).map(async (x) => ((await fetch(APP + x)).ok ? "" : x)));
    ok(codes.length > 20 && codes.every((x) => !x), "사이트맵의 브랜드 주소가 모두 열린다", codes.filter(Boolean).slice(0, 3).join(" "));
    const long = await fetch(`${APP}/c/products-home-water/b/${encodeURIComponent("가".repeat(60))}`);
    ok(/GenRank가 아직 재지 않은 분야|찾는 자료가 없어요/.test(await long.text()), "이름이 길어도 브랜드 화면으로 알아듣는다");
    ok(
      (await fetch(`${APP}/c/no-such`)).status === 404 && (await fetch(`${APP}/c/products-home-water/q/no-such`)).status === 404,
      "없는 분야와 질문은 404",
    );
    ok((await fetch(`${APP}/c/products-home-water/q/%E0%A4%A`)).status === 404, "깨진 주소도 404");
    ok((await hits()).length === 0, "없는 주소로는 호출 횟수를 쓰지 않는다");
    await fetch(`${APP}/api/c/edu.json`);
    ok((await hits()).filter((h) => h.includes("/edu/")).length <= 1, "이름표만 필요할 때는 한 번만 부른다", JSON.stringify(await hits()));
    ok(
      /다른 AI/.test(
        await (
          await fetch(`${APP}/r?c=products-home-water&ai=chatgpt&q=products-home-water-compare&u=2&b=${encodeURIComponent("달토끼정수")}`)
        )
          .text()
          .then((t) => (/이름 3개 중 1개는/.test(t) ? t : "")),
      ),
      "공유받은 주소도 못 찾은 이름의 수를 말한다",
    );
    ok((await fetch(`${APP}/`, { method: "POST" })).status === 405, "다른 방식의 요청은 거절");
    const all = await (await fetch(`${APP}/api/index.json`)).text();
    ok(!all.includes("달토끼정수"), "분야 목록에 순위 이름이 드러나지 않는다");
    for (const f of ["home.js", "result.js", "base.js", "sw.js"])
      ok(!/grk_|GENRANK_API_KEY/.test(await (await fetch(`${APP}/${f}`)).text()), `${f}에 키가 없다`);
  });

  await part("8. 첫 화면 속도(느린 휴대폰 흉내)", async () => {
    const lcp = [],
      cls = [];
    for (let i = 0; i < 3; i++) {
      const ctx = await open(390, 844),
        p = await ctx.newPage(),
        cdp = await ctx.newCDPSession(p);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 150,
        downloadThroughput: 1.6e6 / 8,
        uploadThroughput: 750e3 / 8,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await p.addInitScript(() => {
        window.__m = { lcp: 0, cls: 0 };
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) __m.lcp = e.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) if (!e.hadRecentInput) __m.cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await p.goto(APP, { waitUntil: "load" });
      await p.waitForFunction(() => __m.lcp > 0);
      await p.waitForTimeout(800);
      const m = await p.evaluate(() => __m);
      lcp.push(m.lcp);
      cls.push(m.cls);
      await ctx.close();
    }
    lcp.sort((a, b) => a - b);
    cls.sort((a, b) => a - b);
    console.log(`  큰 글이 보이기까지 ${lcp.map(Math.round).join(", ")}ms, 화면 밀림 ${cls[1].toFixed(3)}`);
    // 시험하는 컴퓨터가 붐비면 두 배까지 흔들린다. 코드가 무거워졌는지는 가장 빠른 값으로 본다.
    ok(lcp[0] > 0 && lcp[0] < 2500, "2.5초 안에 보인다", lcp);
    ok(cls[1] < 0.1, "화면이 밀리지 않는다", cls[1]);
  });
  ok(!errors.length, "브라우저 오류 없음", errors.slice(0, 4).join(" | "));
} catch (e) {
  failed.push(e.message);
  console.log(e.message);
} finally {
  await browser?.close();
  wrangler.kill();
  server.close();
  server.closeAllConnections();
  await new Promise((r) => {
    const t = setTimeout(r, 4000);
    wrangler.once("exit", () => {
      clearTimeout(t);
      r();
    });
  });
  await rm(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
console.log(`\n통과 ${pass}, 실패 ${failed.length}`);
process.exit(failed.length ? 1 : 0);
