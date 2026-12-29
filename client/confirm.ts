/** 읽은 이름을 보여 주고, 아닌 것은 빼고 빠진 것은 넣게 한 뒤 결과로 간다. */
import { findNames, norm } from "../src/domain/names.ts";
import type { Read } from "../src/domain/read.ts";
import { Told, type Analysis } from "./common.ts";

const NOTE: Record<NonNullable<Read["why"]>, string> = {
  similar: "",
  new: "상위 이름에 없음",
  negated: "추천하지 않는다고 한 이름",
  aside: "설명 속에 나온 이름",
  unsure: "이름인지 확실하지 않음",
};

export function confirmNames(
  box: HTMLElement,
  a: Analysis,
  o: {
    label: string;
    /** 무엇을 물은 답인지 고르게 할지 */ ask?: boolean;
    /** 어느 AI의 답인지 아직 모를 때 고를 것들: [표시, 이름] */ ais?: [string, string][];
    go: (refs: string[], odd: string[], q: string, labels: [string, string][], ai: string) => void;
    topic?: (key: string) => void;
  },
): void {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const reads = [...a.reads];
  const title = el("h2", `‘${a.name}’ 답에서 이 이름들을 읽었어요`),
    hint = el("p", "추천한 이름이 아니면 눌러서 빼 주세요.", "hint");
  title.tabIndex = -1;
  const list = el("ul", "", "reads");
  const draw = (): void => {
    list.replaceChildren(
      ...reads.map((r, i) => {
        const li = el("li"),
          label = el("label"),
          tick = el("input"),
          text = el("span");
        tick.type = "checkbox";
        tick.checked = r.on;
        tick.id = `${box.id}-${i}`;
        tick.addEventListener("change", () => {
          reads[i] = { ...r, on: tick.checked };
          r = reads[i]!;
        });
        text.append(el("b", r.label));
        const note =
          r.why === "similar"
            ? `기록의 ‘${r.name}’ 이름으로 봤어요`
            : r.why
              ? NOTE[r.why]
              : r.ref && norm(r.name) !== norm(r.label)
                ? `‘${r.name}’ 브랜드로 볼게요`
                : "";
        if (note) text.append(el("small", note));
        label.append(tick, text);
        li.append(label);
        if (r.why === "similar") {
          const no = el("button", "다른 이름이에요", "link");
          no.type = "button";
          no.addEventListener("click", () => {
            reads[i] = { ...r, ref: null, name: r.label, why: "new", on: true };
            draw();
          });
          li.append(no);
        }
        return li;
      }),
    );
  };
  draw();
  const add = el("div", "", "adds"),
    input = el("input"),
    put = el("button", "넣기", "small"),
    out = el("p", "", "say");
  input.id = `${box.id}-add`;
  input.placeholder = "빠진 이름 넣기";
  input.maxLength = 30;
  input.autocomplete = "off";
  input.setAttribute("aria-label", "빠진 이름 넣기");
  put.type = "button";
  out.setAttribute("role", "status");
  const push = (): void => {
    const name = input.value.trim();
    if (norm(name).length < 2) {
      out.textContent = "두 글자 이상 적어 주세요.";
      return;
    }
    const hit = findNames(name, a.brands, a.tails)[0];
    const same = reads.findIndex((r) => (hit ? r.ref === hit.ref : norm(r.label) === norm(name)));
    if (same >= 0) reads[same] = { ...reads[same]!, on: true };
    else
      reads.push({
        label: name,
        ref: hit?.ref ?? null,
        name: a.brands.find((b) => b.ref === hit?.ref)?.name ?? name,
        on: true,
        why: hit ? null : "new",
        at: 1e9,
      });
    input.value = "";
    out.textContent = "";
    draw();
  };
  put.addEventListener("click", push);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      push();
    }
  });
  add.append(input, put);
  const which = el("select"),
    asked = el("p", "", "asked");
  if (o.ask && a.questions.length > 1) {
    const label = el("label", "이렇게 물으셨나요?");
    which.id = `${box.id}-q`;
    label.htmlFor = which.id;
    which.append(
      ...[{ slug: "", text: "잘 모르겠어요 (대표 질문으로 볼게요)" }, ...a.questions].map((q) => {
        const p = el("option", q.text);
        p.value = q.slug;
        return p;
      }),
    );
    which.value = a.near ?? "";
    asked.append(
      label,
      which,
      el(
        "small",
        a.near
          ? "글을 보고 짐작했어요. 맞는지 봐 주세요. 이 질문을 매주 물은 기록으로 가려요."
          : "비슷한 질문을 고르면 그 질문을 매주 물은 기록으로 가려요.",
      ),
    );
  }
  const whose = el("select"),
    owner = el("p", "", "asked");
  if (o.ais?.length) {
    const label = el("label", "어느 AI의 답인가요?");
    whose.id = `${box.id}-ai`;
    label.htmlFor = whose.id;
    whose.append(
      ...[["", "잘 모르겠어요"] as [string, string], ...o.ais].map(([v, t]) => {
        const p = el("option", t);
        p.value = v;
        return p;
      }),
    );
    owner.append(label, whose, el("small", "고르면 그 AI가 매주 한 답으로 가리고, 한 주씩 넘겨 볼 수 있어요."));
  }
  const go = el("button", o.label, "go");
  go.type = "button";
  go.addEventListener("click", () => {
    const on = reads.filter((r) => r.on);
    if (!on.length) {
      out.textContent = "이름을 하나 이상 골라 주세요.";
      return;
    }
    go.disabled = true;
    o.go(
      [...new Set(on.flatMap((r) => r.ref ?? []))],
      [...new Set(on.filter((r) => !r.ref).map((r) => r.label.slice(0, 30)))],
      which.value,
      on.flatMap((r): [string, string][] => (r.ref ? [[r.ref, r.label]] : [])),
      whose.value,
    );
  });
  const parts: HTMLElement[] = [
    title,
    hint,
    list,
    add,
    out,
    ...(asked.childElementCount ? [asked] : []),
    ...(owner.childElementCount ? [owner] : []),
    go,
  ];
  if (o.topic && a.others.length) {
    const p = el("p", `‘${a.name}’ 답이 아니면: `, "others");
    for (const g of a.others) {
      const b = el("button", g.name, "small");
      b.type = "button";
      b.addEventListener("click", () => o.topic!(g.key));
      p.append(b);
    }
    parts.push(p);
  }
  box.replaceChildren(...parts);
  box.hidden = false;
  title.focus({ preventScroll: true });
  box.scrollIntoView({ block: "nearest" });
}
export { Told };
