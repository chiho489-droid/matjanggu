/** 공유 그림(1200×630)의 모양. 화면마다 그 화면의 실제 자료로 그린다. */
/** 그림의 모양을 고치면 올린다. 저장해 둔 옛 그림을 다시 그리게 된다. */
export const LOOK = 2;

export interface Card {
  /** 위의 작은 글 */
  over: string;
  title: string;
  /** 아래 줄들. left, right: 장구 북면의 크기(0~1), null이면 장구를 그리지 않는다 */
  rows: { name: string; note: string; left: number | null; right: number | null }[];
  foot: string;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** 글자의 대강의 너비. 한글은 한 칸, 로마자와 숫자는 반 칸 남짓 */
const width = (s: string): number => [...s].reduce((t, c) => t + (/[가-힣“”‘’]/.test(c) ? 1 : c === " " ? 0.3 : 0.58), 0);

/** 띄어쓰기에서 줄을 나눈다. 마지막 줄이 넘치면 줄임표로 끝낸다. */
export function wrap(text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let row = "";
  for (const w of text.split(" ")) {
    if (row && width(`${row} ${w}`) > max) {
      out.push(row);
      row = w;
    } else row = row ? `${row} ${w}` : w;
  }
  if (row) out.push(row);
  const kept = out.slice(0, lines);
  const last = kept.length - 1;
  if (out.length > lines || width(kept[last] ?? "") > max) {
    let s = kept[last] ?? "";
    while (s && width(`${s}…`) > max) s = [...s].slice(0, -1).join("");
    kept[last] = `${s}…`;
  }
  return kept;
}

function drum(x: number, y: number, left: number, right: number): string {
  const h = (r: number) => 4 + Math.sqrt(Math.min(1, r)) * 26;
  const side = (r: number, dx: number, color: string, dark: string) =>
    r <= 0
      ? `<path d="M${x} ${y}h${dx}" stroke="${color}" stroke-width="3"/><circle cx="${x + dx}" cy="${y}" r="5" fill="#fff" stroke="${color}" stroke-width="3"/>`
      : `<path fill="${color}" d="M${x} ${y - 4}C${x + dx * 0.4} ${y - 5} ${x + dx * 0.7} ${y - h(r) * 0.6} ${x + dx} ${y - h(r)}V${y + h(r)}C${x + dx * 0.7} ${y + h(r) * 0.6} ${x + dx * 0.4} ${y + 5} ${x} ${y + 4}Z"/><ellipse cx="${x + dx}" cy="${y}" rx="8" ry="${h(r)}" fill="${dark}"/>`;
  return `${side(left, -62, "#d3341f", "#a82413")}${side(right, 62, "#1f4fbf", "#163c96")}<rect x="${x - 5}" y="${y - 8}" width="10" height="16" rx="3" fill="#16130d"/>`;
}

export function cardSvg(c: Card): string {
  const title = wrap(c.title, c.rows.length ? 10.4 : 16.5, c.rows.length ? 3 : 4),
    size = c.rows.length ? 62 : 68;
  const rows = c.rows.slice(0, 5),
    top = 315 - (rows.length * 84) / 2 + 42;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#ffcf33"/>
<g transform="translate(64 52)"><path fill="#d3341f" d="M28 17C18 17 11 7 5 3v34c6-4 13-14 23-14z"/><path fill="#1f4fbf" d="M28 17c10 0 17-10 23-14v34c-6-4-13-14-23-14z"/><text x="66" y="32" font-family="Bagel Fat One" font-size="36" fill="#16130d">맞장구</text></g>
<text x="64" y="160" font-family="Pretendard" font-size="28" fill="#4a4432">${esc(wrap(c.over, rows.length ? 19 : 36, 1)[0] ?? "")}</text>
${title.map((t, i) => `<text x="62" y="${240 + i * size * 1.26}" font-family="Bagel Fat One" font-size="${size}" fill="#16130d">${esc(t)}</text>`).join("")}
<text x="64" y="578" font-family="Pretendard" font-size="24" fill="#4a4432">${esc(wrap(c.foot, rows.length ? 24 : 44, 1)[0] ?? "")}</text>
${
  rows.length
    ? `<rect x="700" y="${top - 64}" width="452" height="${rows.length * 84 + 44}" rx="22" fill="#fff" stroke="#16130d" stroke-width="5"/>${rows
        .map((r, i) => {
          const y = top + i * 84,
            has = r.left !== null || r.right !== null;
          return `${has ? drum(794, y, r.left ?? 0, r.right ?? 0) : ""}<text x="${has ? 884 : 736}" y="${y - 3}" font-family="Pretendard" font-size="29" fill="#16130d">${esc(wrap(r.name, has ? 8.6 : 13, 1)[0]!)}</text><text x="${has ? 884 : 736}" y="${y + 27}" font-family="Pretendard" font-size="19" fill="#5b564b">${esc(wrap(r.note, has ? 13 : 20, 1)[0]!)}</text>`;
        })
        .join("")}`
    : ""
}</svg>`;
}
