/** 끼워 넣는 값은 모두 글자로 바꾼다. 표시를 그대로 넣으려면 raw()로 밝혀야 한다. */
export class Raw {
  readonly s: string;
  constructor(s: string) {
    this.s = s;
  }
  toString(): string {
    return this.s;
  }
}
export const raw = (s: string): Raw => new Raw(s);
const MAP: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => MAP[c]!);
type Part = Raw | string | number | null | undefined | false | readonly Part[];
const put = (v: Part): string =>
  v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join("") : v === null || v === undefined || v === false ? "" : esc(String(v));
export const html = (t: TemplateStringsArray, ...v: Part[]): Raw =>
  new Raw(t.reduce((out, s, i) => out + s + (i < v.length ? put(v[i]) : ""), ""));
