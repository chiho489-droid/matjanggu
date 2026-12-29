/** GenRank가 주는 AI 이름을 화면에 쓸 짧은 이름과 주소에 쓸 이름으로 바꾼다. */
import { norm } from "./domain/names.ts";

const KNOWN: [RegExp, string, string][] = [
  [/naver.*brief|네이버.*브리핑/i, "naver-briefing", "네이버 브리핑"],
  [/naver.*tab|네이버.*탭/i, "naver-tab", "네이버 AI탭"],
  [/google.*overview|구글.*개요/i, "google-overview", "구글 AI 개요"],
  [/google.*mode|구글.*모드/i, "google-mode", "구글 AI 모드"],
  [/chatgpt|gpt/i, "chatgpt", "ChatGPT"],
  [/gemini|제미나이/i, "gemini", "Gemini"],
  [/claude|클로드/i, "claude", "Claude"],
  [/copilot|코파일럿/i, "copilot", "Copilot"],
];
/** 이름 뒤의 '이/가'. 로마자 이름은 읽는 소리를 따른다. */
export function withGa(short: string): string {
  const last = short.at(-1) ?? "",
    code = last.charCodeAt(0) - 0xac00;
  const closed = code >= 0 && code < 11172 ? code % 28 > 0 : /(copilot|[lmn])$/i.test(short);
  return short + (closed ? "이" : "가");
}
export function aiTag(name: string): { tag: string; short: string } {
  for (const [re, tag, short] of KNOWN) if (re.test(name)) return { tag, short };
  return { tag: norm(name), short: name };
}

const MAKER: Record<string, string> = {
  "naver-briefing": "네이버",
  "naver-tab": "네이버",
  "google-overview": "구글",
  "google-mode": "구글",
  gemini: "구글",
  chatgpt: "OpenAI",
  claude: "Anthropic",
  copilot: "Microsoft",
};
/** AI 여러 곳이 모두 다른 회사는 아니다. 회사로는 몇 곳인지 센다. */
export const makers = (names: string[]): number =>
  new Set(
    names.map((n) => {
      const t = aiTag(n).tag;
      return MAKER[t] ?? t;
    }),
  ).size;
