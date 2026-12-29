import {
  $,
  analyze,
  fillTopics,
  getJson,
  keepJob,
  lastJob,
  past,
  patience,
  Pick,
  resultUrl,
  savePast,
  say,
  serviceWorker,
  Told,
} from "./common.ts";
import { confirmNames } from "./confirm.ts";
import { player } from "./play.ts";
import { MARK, type Mark } from "../src/domain/again.ts";

const form = $<HTMLFormElement>("tool")!,
  answer = $<HTMLTextAreaElement>("answer")!,
  ai = $<HTMLSelectElement>("ai")!,
  topic = $<HTMLInputElement>("topic")!;
const go = form.querySelector<HTMLButtonElement>("button[type=submit]")!,
  sample = $<HTMLButtonElement>("sample");
const url = new URL(location.href);

const busy = (on: boolean, label = "이름 가려내기"): void => {
  go.disabled = on;
  if (sample) sample.disabled = on;
  go.textContent = label;
  form.setAttribute("aria-busy", String(on));
};
const trouble = (e: unknown): void => {
  busy(false);
  say(e instanceof Told ? e.message : "가려내다가 문제가 생겼어요. 다시 해 주세요.");
};

/** 예시 답은 무엇을 물은 답인지 이미 안다. */
let known: { text: string; question: string } | null = null;
const choices = $("choices")!,
  read = $("read")!;
async function run(key?: string): Promise<void> {
  say("");
  choices.hidden = read.hidden = true;
  busy(true, "읽는 중");
  try {
    const job = { text: answer.value, ai: ai.value, topic: topic.value, ...(key && { key }) };
    const a = await analyze(job);
    if (known?.text === job.text) a.near = a.questions.find((q) => q.text === known!.question)?.slug ?? a.near;
    busy(false);
    confirmNames(read, a, {
      label: "이 이름들로 가려내기",
      topic: (k) => void run(k),
      ask: true,
      ais: job.ai ? [] : [...ai.options].filter((x) => x.value).map((x): [string, string] => [x.value, x.text]),
      go: (refs, odd, q, labels, chosen) => {
        const who = job.ai || chosen;
        keepJob({ text: job.text, ai: who, topic: job.topic, refs: refs.slice(0, 20).join(","), labels });
        location.href = resultUrl({ key: a.key, ai: who, refs, odd, q });
      },
    });
  } catch (e) {
    trouble(e);
    if (!(e instanceof Pick)) {
      (answer.value.trim() ? topic : answer).focus();
      return;
    }
    choices.replaceChildren(
      ...e.guesses.map((g) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "small";
        b.textContent = g.name;
        b.addEventListener("click", () => void run(g.key));
        return b;
      }),
    );
    choices.hidden = false;
    choices.querySelector("button")?.focus();
  }
}
form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  void run();
});

sample?.addEventListener("click", async () => {
  busy(true);
  say("예시를 가져오는 중이에요.");
  try {
    const s = await getJson<{ text: string; ai: string; question: string; topic: string }>("/api/sample.json");
    answer.value = s.text;
    known = { text: answer.value, question: s.question };
    topic.value = s.topic;
    const tag = [...ai.options].find((o) => o.text === s.ai || s.ai.includes(o.text));
    if (tag) ai.value = tag.value;
    busy(false);
    say(`${s.ai}에게 “${s.question}”라고 물어 받은 답이에요. 이제 ‘이름 가려내기’를 눌러 보세요.`);
    go.focus();
  } catch (e) {
    trouble(e);
  }
});

/** 휴대폰에서는 입력칸을 접어 두었다가, 쓰려고 할 때 펼친다. */
const unfold = (): void => form.classList.add("open");
answer.addEventListener("focus", unfold);
form.addEventListener("submit", unfold);
sample?.addEventListener("click", unfold);
if (url.search) unfold();

const paste = $<HTMLButtonElement>("paste");
if (paste && "readText" in (navigator.clipboard ?? {})) {
  paste.hidden = false;
  paste.addEventListener("click", async () => {
    unfold();
    try {
      answer.value = (await navigator.clipboard.readText()).slice(0, 20000);
      say(
        answer.value.trim() ? "붙여 넣었어요. 이제 ‘이름 가려내기’를 눌러 보세요." : "복사해 둔 글이 없어요. AI의 답을 먼저 복사해 주세요.",
      );
      go.focus();
    } catch {
      say("브라우저가 붙여 넣기를 막았어요. 칸을 눌러 직접 붙여 넣어 주세요.");
      answer.focus();
    }
  });
}

for (const el of [answer, topic]) el.addEventListener("focus", () => void fillTopics().catch(() => {}), { once: true });

if (url.searchParams.has("topic")) {
  topic.value = url.searchParams.get("topic")!.slice(0, 40);
  answer.focus({ preventScroll: true });
}
if (url.searchParams.get("shared") === "0") say("공유로 받기를 준비했어요. 한 번만 더 공유하거나, 여기에 붙여 넣어 주세요.");
if (url.searchParams.get("shared") === "1")
  void (async () => {
    const box = await caches.open("inbox"),
      got = await box.match("/inbox");
    if (!got) return;
    answer.value = (await got.text()).slice(0, 20000);
    await box.delete("/inbox");
    say("공유한 답을 받았어요. ‘이름 가려내기’를 눌러 주세요.");
    go.focus();
  })();
else if (!url.searchParams.has("again")) {
  const j = lastJob();
  if (
    j &&
    !answer.value &&
    performance.getEntriesByType("navigation").some((n) => (n as PerformanceNavigationTiming).type === "back_forward")
  ) {
    answer.value = j.text;
    topic.value = j.topic;
    ai.value = j.ai;
    unfold();
  }
}

const list = past();
if (list.length) {
  $("history")!.hidden = false;
  $("past")!.append(
    ...list.map((p) => {
      const li = document.createElement("li"),
        a = document.createElement("a"),
        t = document.createElement("time");
      // 그때 본 주를 함께 넘기면, 결과 맨 위에 그 뒤로 달라진 점이 나온다.
      const back = new URL(p.url, location.origin);
      if (p.week) back.searchParams.set("w", p.week);
      a.href = back.pathname + back.search + back.hash;
      a.textContent = p.title;
      t.textContent = new Date(p.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
      li.append(a, t);
      return li;
    }),
  );
  // 새 주의 기록이 나왔으면, 지난번 판정과 달라진 이름을 찾아 알려 준다.
  const now = $("history")!.dataset["edition"] ?? "";
  list.forEach((p, i) => {
    if (!now || !p.week || !p.v || p.week >= now) return;
    void getJson<{ week: string; v: Record<string, Mark> }>(`/api/r.json${p.url.replace(/^\/r/, "").replace(/#.*/, "")}`)
      .then((r) => {
        const moved = Object.entries(r.v).filter(([name, v]) => (p.v![name] ?? "") in MARK && p.v![name] !== v);
        const note = document.createElement("small");
        note.textContent = moved.length
          ? `새 기록에서 달라졌어요: ${moved.map(([name, v]) => `${name} ‘${MARK[p.v![name] as Mark].word}’ → ‘${MARK[v].word}’`).join(", ")}`
          : "새 기록에서도 그대로예요";
        if (moved.length) note.className = "moved";
        $("past")!.children[i]?.append(note);
      })
      .catch(() => {});
  });
  const wipe = document.createElement("button");
  wipe.type = "button";
  wipe.className = "link";
  wipe.textContent = "목록 지우기";
  wipe.addEventListener("click", () => {
    savePast([]);
    $("history")!.hidden = true;
  });
  $("history")!.append(wipe);
}
// 첫 장면: 실제 답에 칠한 이름이 주마다 켜지고 꺼진다.
player({ auto: true });
patience();
serviceWorker();
