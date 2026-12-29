/** 칠한 답을 한 주씩 넘긴다. 첫 화면의 예시와 결과 화면이 함께 쓴다. */
import { neun } from "../src/domain/josa.ts";
import { $ } from "./common.ts";

interface Bit {
  name: string;
  /** 주마다 나왔으면 1. 주별 기록이 없는 이름은 빈 글 */ hit: string;
}
const STEP = 950;

/** each: 한 주를 보일 때(멈추면 null) 부른다. auto: 화면에 보이면 한 번 저절로 넘긴다. */
export function player(o: { auto: boolean; each?: (week: number | null) => void }): void {
  const box = $("flip-box"),
    btn = $<HTMLButtonElement>("flip"),
    say = $("flip-say"),
    row = $("flip-names");
  if (!box || !btn || !say || !row) return;
  const read = <T>(k: string): T[] => JSON.parse(box.dataset[k] ?? "[]") as T[],
    weeks = read<string>("weeks"),
    tracks = read<Bit>("tracks"),
    extra = read<Bit>("extra"),
    ai = box.dataset["ai"] ?? "AI",
    bits = [...tracks.filter((t) => t.hit), ...extra],
    chips = [...row.children] as HTMLElement[],
    marks = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("#paper-text .k, #paper-full .k")],
    rest = btn.textContent,
    calm = matchMedia("(prefers-reduced-motion: reduce)");
  if (!bits.length || weeks.length < 3) return;
  let timer = 0,
    at = -1;
  const show = (w: number): void => {
    at = w;
    box.classList.add("on");
    const on = bits.filter((t) => t.hit[w] === "1");
    chips.forEach((c, i) => c.classList.toggle("off", !on.includes(bits[i]!)));
    for (const m of marks()) {
      const t = tracks[Number(m.dataset["i"])];
      m.classList.toggle("off", !!t?.hit && t.hit[w] !== "1");
      m.classList.toggle("dim", !t?.hit);
    }
    say.textContent = `${weeks[w]} 주 답에 나온 이름: ${on.length ? on.map((t) => t.name).join(", ") : "하나도 없음"}`;
    o.each?.(w);
  };
  const stop = (done: boolean): void => {
    clearInterval(timer);
    timer = 0;
    at = -1;
    box.classList.remove("on");
    for (const e of [...chips, ...marks()]) e.classList.remove("off", "dim");
    const count = (t: Bit): number => [...t.hit].filter((x) => x === "1").length,
      always = tracks.filter((t) => t.hit && !t.hit.includes("0")).map((t) => t.name),
      // 가장 뜻밖인 것: 이 답에는 있지만 거의 나오지 않던 이름
      rare = tracks.filter((t) => t.hit && count(t) * 2 <= weeks.length).sort((a, b) => count(a) - count(b))[0],
      more = extra[0];
    say.textContent = done
      ? `${weeks.length}주 내내 나온 이름은 ${always.length ? `${always.join(", ")}${always.length < tracks.length ? "뿐이에요" : "예요"}` : "없어요"}.${rare ? ` ${neun(rare.name)} ${count(rare)}주만 나왔어요.` : more ? ` 이 답에 없는 ${more.name}도 ${count(more)}주 나왔어요.` : ""}`
      : `${ai}에게 같은 질문을 ${weeks.length}주 동안 물었을 때, 이 이름들이 나왔을까요?`;
    btn.textContent = done ? "다시 넘겨 보기" : rest;
    o.each?.(null);
  };
  const run = (): void => {
    btn.textContent = "멈추기";
    show(0);
    timer = window.setInterval(() => (at + 1 < weeks.length ? show(at + 1) : stop(true)), STEP);
  };
  btn.hidden = false;
  btn.addEventListener("click", () => {
    // 움직임을 줄여 달라고 한 기기에서는 누를 때마다 한 주씩만 넘긴다.
    if (calm.matches) {
      if (at + 1 >= weeks.length) return stop(true);
      show(at + 1);
      btn.textContent = at + 1 < weeks.length ? `다음 주 보기 (${at + 1}/${weeks.length})` : "모두 보기";
    } else if (timer) stop(false);
    else run();
  });
  if (!o.auto || calm.matches || !("IntersectionObserver" in window)) return;
  const eye = new IntersectionObserver(
    (seen) => {
      if (!seen.some((x) => x.isIntersecting)) return;
      eye.disconnect();
      window.setTimeout(() => !timer && at < 0 && btn.textContent === rest && run(), 900);
    },
    { threshold: 0.9 },
  );
  eye.observe(row);
}
