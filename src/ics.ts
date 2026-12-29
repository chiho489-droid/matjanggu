/** GenRank는 일요일마다 새로 잰다. 다음 기록이 나온 월요일 아침에 같은 이름들을 다시 대조하라는 일정을 만든다. */
const DAY = 864e5;
const stamp = (t: number): string => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
const text = (s: string): string => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
/** 한 줄은 75바이트까지 */
const fold = (line: string): string => {
  const out: string[] = [];
  let row = "",
    size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 73) {
      out.push(row);
      row = " ";
      size = 1;
    }
    row += ch;
    size += n;
  }
  return [...out, row].join("\r\n");
};

/** edition: 지금 기록의 주(일요일, YYYY-MM-DD). 이미 지난 날이면 그다음 주로 미룬다. */
export function nextMonday(edition: string | null, now: number): number {
  // 일요일 0시(한국)에서 하루 9시간 뒤 = 월요일 아침 9시(한국) = 월요일 0시(UTC)
  let t = (edition ? Date.parse(`${edition}T00:00:00Z`) : now - (new Date(now).getUTCDay() * DAY + (now % DAY))) + 8 * DAY;
  while (t < now + DAY) t += 7 * DAY;
  return t;
}

export function ics(o: { topic: string; names: string[]; url: string; edition: string | null; now: number; weeks?: number }): string {
  const t = nextMonday(o.edition, o.now);
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//matjanggu//ko",
      "BEGIN:VEVENT",
      `UID:${stamp(t)}-${[...o.url].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}@matjanggu`,
      `DTSTAMP:${stamp(o.now)}`,
      `DTSTART:${stamp(t)}`,
      `DTEND:${stamp(t + 10 * 6e4)}`,
      ...((o.weeks ?? 1) > 1 ? [`RRULE:FREQ=WEEKLY;COUNT=${o.weeks}`] : []),
      `SUMMARY:${text(`‘${o.topic}’ 사기 전에 새 기록으로 다시 가려내기`)}`,
      `DESCRIPTION:${text(`${o.names.length ? `눈여겨본 이름: ${o.names.join(", ")}\n` : ""}이번 주에도 AI가 같은 이름을 말했는지 보세요.\n${o.url}\n출처: GenRank.com`)}`,
      `URL:${o.url}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:맞장구",
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
