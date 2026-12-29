/** 대조 결과를 가지고 원래 AI에게 되물을 말을 만든다. */
export interface ReaskInput {
  topic: string;
  kept: string[];
  split: string[];
  shaky: string[];
  missing: string[];
  /** 빠진 이름을 알려 주고 물을지. 알려 주면 AI가 그 이름을 그대로 받아 적기 쉬워서 처음에는 꺼 둔다. */
  tell: boolean;
}

const list = (xs: string[]): string => xs.map((x) => `'${x}'`).join(", ");

export function reask({ topic, kept, split, shaky, missing, tell }: ReaskInput): string {
  const out = [`방금 '${topic}' 추천을 다시 확인하고 싶어. 아래 순서로 답해 줘.`];
  if (shaky.length) out.push(`${list(shaky)}: 추천한 근거가 된 페이지 주소를 하나씩 알려 줘. 못 찾으면 못 찾았다고 말해 줘.`);
  if (split.length)
    out.push(
      `${list(split)}: 같은 질문을 매주 물은 기록을 보니 나온 주도 있고 빠진 주도 있었어. 어떤 사람에게 맞고 어떤 사람에게 안 맞는지 나눠서 알려 줘.`,
    );
  if (missing.length && tell)
    out.push(
      `${list(missing)}: 같은 질문에 자주 나오는 이름인데 네 답에는 없었어. 뺀 까닭이 있으면 말하고, 없으면 같은 기준으로 넣어서 다시 비교해 줘.`,
    );
  else if (missing.length) out.push("같은 기준에 맞는데 빠뜨린 이름이 있으면 까닭과 함께 알려 줘. 없으면 없다고 말해 줘.");
  if (kept.length) out.push(`${list(kept.slice(0, 3))}: 지금 값과 조건을 공식 페이지에서 확인해 줘. 확인한 날짜도 적어 줘.`);
  out.push("내가 정하기 전에 직접 확인해야 할 것을 세 가지만 짚어 줘.");
  out.push("맨 끝에 '최종 추천: 이름, 이름' 꼴로 한 줄만 적어 줘.");
  return out.map((line, i) => (i === 0 ? line : `${i}. ${line}`)).join("\n");
}
