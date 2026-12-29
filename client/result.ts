import { againLine, headline } from "../src/domain/headline.ts";
import { plainText, spots } from "../src/domain/paper.ts";
import { reask } from "../src/domain/reask.ts";
import {
  $,
  analyze,
  fillTopics,
  fromHash,
  getJson,
  hashOf,
  keepJob,
  lastJob,
  past,
  resultUrl,
  savePast,
  say,
  serviceWorker,
  Told,
} from "./common.ts";
import { confirmNames } from "./confirm.ts";
import { eul } from "../src/domain/josa.ts";
import { CHATS } from "../src/links.ts";

const ask = $<HTMLTextAreaElement>("reask"),
  box = $("unknown"),
  ul = $("unknown-list");
const here = new URL(location.href),
  key = here.searchParams.get("c") ?? "";
let odd = fromHash("x");
const oddBefore = fromHash("y");
let edited = false;
/** 공유받은 주소에는 못 찾은 이름의 수만 있고 이름은 없다. */
const onlyCount = odd.length ? 0 : Number($("title")?.dataset["unknown"] ?? 0);

const read = (k: string): string[] => {
  try {
    return JSON.parse(ask?.dataset[k] ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** 기록에서 못 찾은 이름까지 넣어 제목, 확인할 이름, 장구 줄을 다시 맞춘다. */
function drawTop(): void {
  const h1 = $("title"),
    row = $("check"),
    line = $("lineup");
  const count = odd.length || onlyCount;
  if (h1)
    h1.textContent = h1.dataset["stay"]
      ? againLine(
          Number(h1.dataset["stay"]) + oddBefore.filter((n) => odd.includes(n)).length,
          Number(h1.dataset["gone"]) + oddBefore.filter((n) => !odd.includes(n)).length,
        )
      : headline(Number(h1.dataset["rows"]) + count, Number(h1.dataset["steady"]));
  if (row && !onlyCount) {
    const names = [...(JSON.parse(row.dataset["names"] ?? "[]") as string[]), ...odd];
    row.hidden = !names.length;
    row.querySelector("span")!.replaceChildren(
      ...names.flatMap((n, i) => {
        const b = document.createElement("b");
        b.textContent = n;
        return i ? [", ", b] : [b];
      }),
    );
  }
  if (line) {
    for (const li of line.querySelectorAll("[data-odd]")) li.remove();
    for (const n of odd) {
      const li = document.createElement("li"),
        b = document.createElement("b"),
        tag = document.createElement("span"),
        gap = document.createElement("span");
      li.dataset["odd"] = "";
      gap.className = "drum drum-s no-drum";
      b.textContent = n;
      tag.className = "tag tag-none";
      tag.textContent = "상위 이름에 없음";
      li.append(gap, b, tag);
      line.append(li);
    }
  }
}

/** 주소를 지금 상태에 맞춘다: 수는 서버도 보는 자리에, 이름은 # 뒤에 */
function setUrl(refs?: string[]): string {
  const u = new URL(location.href);
  if (refs) u.searchParams.set("b", refs.join(","));
  if (odd.length) u.searchParams.set("u", String(odd.length));
  else u.searchParams.delete("u");
  return u.pathname + u.search.replaceAll("%2C", ",") + hashOf(odd, oddBefore);
}
/** 이름을 넣거나 빼고 넘어가도, 붙인 글이 이 결과의 것임을 잊지 않게 한다. */
function carry(refs: string[]): void {
  const job = lastJob();
  if (job && job.refs === refsNow().join(",")) keepJob({ ...job, refs: refs.join(",") });
}
const go = (refs: string[]): void => {
  carry(refs);
  location.href = setUrl(refs);
};
const refsNow = (): string[] => (here.searchParams.get("b") ?? "").split(",").filter(Boolean);

function draw(): void {
  drawTop();
  if (box && ul) {
    box.hidden = !odd.length;
    ul.replaceChildren(
      ...odd.map((name) => {
        const li = document.createElement("li"),
          b = document.createElement("b"),
          find = document.createElement("button"),
          drop = document.createElement("button"),
          out = document.createElement("p");
        b.textContent = name;
        find.type = drop.type = "button";
        find.className = drop.className = "small";
        find.textContent = "다르게 적힌 이름인지 찾아보기";
        drop.textContent = "이름이 아니에요";
        drop.setAttribute("aria-label", `${name}: 이름이 아니에요`);
        out.setAttribute("role", "status");
        find.addEventListener("click", async () => {
          find.disabled = true;
          out.textContent = "GenRank에 묻는 중이에요.";
          try {
            const r = await getJson<{
              hits: { ref: string; name: string; said: number; asked: number; categories: { key: string; name: string }[] }[];
            }>(`/api/find.json?q=${encodeURIComponent(name)}`);
            const h = r.hits[0];
            if (!h) out.textContent = "GenRank 기록 어디에도 없었어요. 정말 있는 이름인지 공식 페이지나 지도에서 확인해 보세요.";
            else if (h.categories.some((c) => c.key === key)) {
              out.textContent = `이 분야의 ‘${h.name}’ 이름을 다르게 적은 것 같아요. `;
              const same = document.createElement("button");
              same.type = "button";
              same.className = "small";
              same.textContent = `‘${h.name}’ 이름으로 가려내기`;
              same.addEventListener("click", () => {
                odd = odd.filter((x) => x !== name);
                go([...new Set([...refsNow(), h.ref])]);
              });
              out.append(same);
            } else {
              out.textContent = `‘${h.name}’ 이름으로 기록이 있어요. 답 ${h.asked}개 중 ${h.said}개에 나왔습니다. 분야: `;
              h.categories.forEach((c, i) => {
                const a = document.createElement("a");
                a.href = `/c/${c.key}`;
                a.textContent = c.name;
                out.append(i ? ", " : "", a);
              });
            }
          } catch (e) {
            out.textContent = e instanceof Told ? e.message : "지금은 찾을 수 없어요.";
            find.disabled = false;
          }
        });
        drop.addEventListener("click", () => {
          odd = odd.filter((x) => x !== name);
          history.replaceState(null, "", setUrl());
          draw();
        });
        const row = document.createElement("div");
        row.append(b, find, drop);
        li.append(row, out);
        return li;
      }),
    );
  }
  if (ask && !edited)
    ask.value = reask({
      topic: ask.dataset["topic"] ?? "",
      kept: read("kept"),
      split: read("split"),
      shaky: [...read("shaky"), ...odd],
      missing: read("missing"),
      tell: $<HTMLInputElement>("tell")?.checked ?? false,
    });
  for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-keep]")) {
    if (odd.length || oddBefore.length) a.hash = hashOf(odd, oddBefore);
    else a.hash = "";
    const u = new URL(a.href);
    if (odd.length) u.searchParams.set("u", String(odd.length));
    else if (!onlyCount) u.searchParams.delete("u");
    a.href = u.href;
  }
}
draw();
for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-keep]"))
  a.addEventListener("click", () => carry((new URL(a.href).searchParams.get("b") ?? "").split(",").filter(Boolean)));
$("tell")?.addEventListener("change", () => {
  edited = false;
  draw();
});
// 되묻기 전 답에 있던, 상위 이름에 없는 이름도 앞뒤 견주기에 넣는다.
if (oddBefore.length || odd.length) {
  const put = (id: string, more: string[]): void => {
    const dd = $(id);
    if (!dd || !more.length) return;
    const all = [...(JSON.parse(dd.dataset["names"] ?? "[]") as string[]), ...more];
    dd.replaceChildren(
      ...all.flatMap((n, i) => {
        const b = document.createElement("b");
        b.textContent = n;
        return i ? [", ", b] : [b];
      }),
    );
  };
  put(
    "d-stay",
    oddBefore.filter((n) => odd.includes(n)),
  );
  put(
    "d-gone",
    oddBefore.filter((n) => !odd.includes(n)),
  );
  put(
    "d-new",
    odd.filter((n) => !oddBefore.includes(n)),
  );
}
ask?.addEventListener("input", () => {
  edited = true;
});

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
for (const btn of document.querySelectorAll<HTMLButtonElement>("button[data-copy]")) {
  const label = btn.textContent;
  btn.addEventListener("click", async () => {
    if (await copy(ask!.value)) {
      btn.textContent = "복사했어요";
      setTimeout(() => {
        btn.textContent = label;
      }, 2000);
      say("원래 AI에 붙여 넣어 물어보세요. 새 답을 받으면 ‘새 답을 받았다면’에 넣어 앞뒤를 견줄 수 있어요.");
    } else {
      ask!.focus();
      ask!.select();
      say("자동 복사가 안 돼요. 골라 둔 글을 직접 복사해 주세요.");
    }
  });
}
/** 지금 본 판정을 적어 둔다. 다음에 왔을 때 새 기록과 견준다. */
function seenNow(): { week?: string; v?: Record<string, string> } {
  const line = $("lineup"),
    week = line?.dataset["week"];
  if (!line || !week) return {};
  return { week, v: JSON.parse(line.dataset["v"] ?? "{}") as Record<string, string> };
}
/** 새 대화에는 앞의 답이 없으므로, 무엇을 추천받았는지부터 적어 준다. */
function fresh(prompt: string): string {
  const names = [...document.querySelectorAll("#lineup > li > b")].map((b) => b.firstChild?.textContent?.trim() ?? "").filter(Boolean);
  const from = `다른 대화에서 '${ask?.dataset["topic"] ?? ""}' 추천으로 ${eul(names.join(", "))} 받았어.`;
  // 고쳐 쓴 글은 한 줄도 버리지 않는다.
  if (edited) return `${from}\n${prompt}`;
  const [, ...rest] = prompt.split("\n");
  return [`${from} 사기 전에 다시 확인하고 싶으니 아래 순서로 답해 줘.`, ...rest].join("\n");
}
for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-chat]"))
  a.addEventListener("click", (ev) => {
    const chat = CHATS.find((c) => c.tag === a.dataset["chat"])!;
    ev.preventDefault();
    const done = copy(fresh(ask!.value));
    window.open(chat.open(fresh(ask!.value)), "_blank", "noopener");
    void done.then((ok) => {
      say(
        chat.fills
          ? `${chat.name}의 새 대화에 되물을 말을 넣었어요. 새 답을 받으면 ‘새 답을 받았다면’에 넣어 주세요.`
          : ok
            ? `되물을 말을 복사했어요. ${chat.name}에 붙여 넣어 주세요.`
            : `자동 복사가 안 됐어요. ‘한 번 더 물어보세요’ 칸의 글을 복사해 ${chat.name}에 붙여 넣어 주세요.`,
      );
    });
  });
/** 살 날까지 매주 알리도록 일정의 횟수를 바꾼다. 며칠 안에 산다면 다음 기록을 기다릴 새가 없으니 바로 묻게 한다. */
const until = $<HTMLSelectElement>("until"),
  untilSay = $("until-say");
if (until && untilSay) {
  const say0 = untilSay.textContent,
    link = document.querySelector<HTMLAnchorElement>(".when [data-ics]")!,
    href = link.getAttribute("href")!,
    label = link.textContent;
  until.addEventListener("change", () => {
    const n = until.value;
    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-ics]"))
      a.href = href.replace(/&n=\d+$/, `&n=${n === "0" ? 1 : n}`);
    if (n === "0") link.setAttribute("href", "#ask");
    link.textContent = n === "0" ? "지금 한 번 더 물어보기" : label;
    untilSay.textContent = n === "0" ? "다음 기록은 월요일에 나와요. 그 전에 사신다면, 지금 한 번 더 묻고 새 답과 견줘 보세요." : say0;
  });
}

/** 붙여 넣은 글에 판정을 표시한다. 글은 이 기기에만 있어서 서버가 아니라 여기서 한다. */
const paper = $("paper"),
  sheet = $("paper-text"),
  myJob = lastJob();
if (paper && sheet && paper.hidden && myJob?.text && myJob.refs === refsNow().join(",")) {
  const lis = [...document.querySelectorAll<HTMLElement>("#lineup > li")],
    label = new Map(myJob.labels ?? []);
  const rows = lis.map((li) => ({
    mark: li.dataset["mark"] ?? "none",
    names:
      "odd" in li.dataset
        ? [li.querySelector("b")!.textContent!]
        : [...(JSON.parse(li.dataset["names"] ?? "[]") as string[]), label.get(li.dataset["ref"] ?? "") ?? ""],
  }));
  sheet.replaceChildren(
    ...spots(
      plainText(myJob.text),
      rows.map((r) => r.names),
    ).map((x) => {
      if (x.i === null) return document.createTextNode(x.text);
      const m = document.createElement("mark");
      m.className = `k k-${rows[x.i]!.mark}`;
      m.dataset["i"] = String(x.i);
      m.textContent = x.text;
      return m;
    }),
  );
  paper.hidden = false;
}

// 첫머리에는 이름이 없는 답이 많다. 처음 나온 이름이 보이는 자리까지 내려 둔다.
const firstMark = sheet?.querySelector<HTMLElement>(".k");
if (sheet && firstMark) sheet.scrollTop = Math.max(0, firstMark.offsetTop - 36);

/** 내 이름들이 주마다 나왔다 빠졌다 하는 모습을 한 주씩 넘긴다. */
const flip = $<HTMLButtonElement>("flip"),
  weekSay = $("flip-say");
if (flip && weekSay) {
  const weeks = JSON.parse(flip.parentElement!.dataset["weeks"] ?? "[]") as string[],
    label = flip.textContent,
    all = [...document.querySelectorAll<HTMLElement>("#lineup > li")],
    lis = all.filter((li) => li.dataset["hit"]),
    marks = [...document.querySelectorAll<HTMLElement>("#paper-text .k")].filter((m) => all[Number(m.dataset["i"])]?.dataset["hit"]),
    line = $("lineup")!;
  const nameOf = (li: HTMLElement): string => li.querySelector("b")!.textContent!.trim();
  // 글이 길어도 한눈에 보이게, 내 이름들을 한 줄로도 켜고 끈다.
  const row = document.createElement("ul"),
    chips = lis.map((li) => {
      const c = document.createElement("li");
      c.textContent = nameOf(li);
      return c;
    });
  row.className = "chips-now";
  row.hidden = true;
  row.setAttribute("aria-hidden", "true");
  row.append(...chips);
  weekSay.after(row);
  let timer = 0,
    at = -1;
  const show = (w: number): void => {
    at = w;
    const on = lis.filter((li) => li.dataset["hit"]![w] === "1");
    for (const m of marks) m.classList.toggle("off", !on.includes(all[Number(m.dataset["i"])]!));
    for (const li of lis) {
      li.classList.toggle("off", !on.includes(li));
      li.querySelectorAll(".dots circle").forEach((c, i) => c.classList.toggle("now", i === w));
    }
    chips.forEach((c, i) => c.classList.toggle("off", !on.includes(lis[i]!)));
    weekSay.textContent = `${weeks[w]} 주의 답: ${on.length ? on.map(nameOf).join(", ") : "내 이름은 하나도 없었어요"}`;
  };
  const stop = (): void => {
    clearInterval(timer);
    timer = 0;
    at = -1;
    line.classList.remove("flipping");
    row.hidden = true;
    for (const m of marks) m.classList.remove("off");
    for (const li of lis) {
      li.classList.remove("off");
      li.querySelectorAll(".now").forEach((c) => c.classList.remove("now"));
    }
    flip.textContent = label;
  };
  flip.hidden = !lis.length;
  flip.addEventListener("click", () => {
    // 움직임을 줄여 달라고 한 기기에서는 누를 때마다 한 주씩만 넘긴다.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (at + 1 >= weeks.length) return stop();
      line.classList.add("flipping");
      row.hidden = false;
      show(at + 1);
      flip.textContent = at + 1 < weeks.length ? `다음 주 보기 (${at + 1}/${weeks.length})` : "모두 보기";
      return;
    }
    if (timer) return stop();
    line.classList.add("flipping");
    row.hidden = false;
    flip.textContent = "멈추기";
    show(0);
    timer = window.setInterval(() => {
      if (at + 1 < weeks.length) return show(at + 1);
      stop();
      const always = lis.filter((li) => !li.dataset["hit"]!.includes("0")).length;
      weekSay.textContent = always ? `${weeks.length}주 내내 나온 이름은 ${always}개예요.` : `${weeks.length}주 내내 나온 이름은 없어요.`;
    }, 900);
  });
}
const again = $<HTMLFormElement>("again");
again?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const out = $("again-say")!,
    d = again.dataset,
    text = $<HTMLTextAreaElement>("next")!.value;
  out.textContent = "읽는 중이에요.";
  try {
    const a = await analyze({ text, ai: d["ai"] ?? "", topic: "", key: d["key"] ?? "" });
    out.textContent = "";
    confirmNames($("again-read")!, a, {
      label: "이 이름들로 견주기",
      go: (refs, more, _q, labels) => {
        keepJob({ text, ai: d["ai"] ?? "", topic: "", refs: refs.slice(0, 20).join(","), labels });
        location.href = resultUrl({
          key: a.key,
          ai: d["ai"] ?? "",
          refs,
          odd: more,
          before: (d["refs"] ?? "").split(",").filter(Boolean),
          beforeOdd: odd,
          told: $<HTMLInputElement>("tell")?.checked ?? false,
          q: here.searchParams.get("q") ?? "",
        });
      },
    });
  } catch (e) {
    out.textContent = e instanceof Told ? e.message : "견주지 못했어요. 다시 해 주세요.";
  }
});
$("share")?.addEventListener("click", async () => {
  const url = location.origin + location.pathname + location.search;
  if (navigator.share && matchMedia("(pointer:coarse)").matches) {
    try {
      await navigator.share({ title: document.title, url });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  say((await copy(url)) ? "결과 주소를 복사했어요. 붙여 넣은 글과 못 찾은 이름은 들어 있지 않아요." : `이 주소를 복사해 주세요: ${url}`);
});

const swap = $<HTMLFormElement>("swap"),
  field = $<HTMLInputElement>("swap-q");
field?.addEventListener("focus", () => void fillTopics().catch(() => {}), { once: true });
swap?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const job = lastJob();
  // 예시나 공유받은 결과를 보고 있을 때는 전에 붙인 글을 끌어다 쓰지 않는다.
  if (!job || job.refs !== swap.dataset["refs"]) {
    location.href = `/?topic=${encodeURIComponent(field!.value)}#tool`;
    return;
  }
  field!.setCustomValidity("");
  try {
    const a = await analyze({ text: job.text, ai: job.ai, topic: field!.value });
    const on = a.reads.filter((r) => r.on),
      refs = on.flatMap((r) => r.ref ?? []);
    keepJob({ ...job, topic: field!.value, refs: refs.slice(0, 20).join(",") });
    location.href = resultUrl({ key: a.key, ai: job.ai, refs, odd: on.filter((r) => !r.ref).map((r) => r.label) });
  } catch (e) {
    field!.setCustomValidity(e instanceof Told ? e.message : "바꾸지 못했어요.");
    field!.reportValidity();
    field!.addEventListener("input", () => field!.setCustomValidity(""), { once: true });
  }
});

const mine = lastJob();
if (mine && mine.refs === refsNow().join(",")) {
  const url = location.pathname + location.search + location.hash;
  const id = (u: string): string => {
    const p = new URL(u, location.origin).searchParams;
    return `${p.get("c")}|${p.get("b")}|${p.get("p")}`;
  };
  savePast([{ url, title: document.title, at: Date.now(), ...seenNow() }, ...past().filter((p) => id(p.url) !== id(url))]);
}
serviceWorker();
