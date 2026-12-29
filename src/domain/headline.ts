/** 되물은 뒤의 제목 */
export const againLine = (stay: number, gone: number): string =>
  gone === 0
    ? `다시 물어도 이름 ${stay}개가 그대로예요`
    : stay === 0
      ? "다시 물었더니 남은 이름이 없어요"
      : `다시 물었더니 이름 ${stay}개가 남고 ${gone}개가 빠졌어요`;

/** 결과 화면의 제목. 기록에서 못 찾은 이름은 브라우저만 알기 때문에 서버와 브라우저가 함께 쓴다. */
export function headline(total: number, agree: number, light = 0): string {
  if (total === 0) return "기록과 겹치는 이름이 없어요";
  if (agree === 0 && light > 0)
    return light === total
      ? `이름 ${total}개${total > 1 ? " 모두" : "는"} 여러 AI가 가끔 말하는 이름이에요`
      : `이름 ${total}개 가운데 ${light}개는 여러 AI가 가끔 말해요`;
  if (agree === 0)
    return total === 1 ? "이 이름에는 다른 AI가 맞장구치지 않아요" : `이름 ${total}개 가운데 다른 AI가 맞장구친 이름은 없어요`;
  if (agree === total) return total === 1 ? "이 이름에는 다른 AI도 맞장구쳐요" : `이름 ${total}개 모두에 다른 AI도 맞장구쳐요`;
  return `이름 ${total}개 가운데 ${agree}개에 다른 AI도 맞장구쳐요`;
}
