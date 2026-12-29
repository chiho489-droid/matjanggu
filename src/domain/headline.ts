/** 되물은 뒤의 제목 */
export const againLine = (stay: number, gone: number): string =>
  gone === 0
    ? `다시 물어도 이름 ${stay}개가 그대로예요`
    : stay === 0
      ? "다시 물었더니 남은 이름이 없어요"
      : `다시 물었더니 이름 ${stay}개가 남고 ${gone}개가 빠졌어요`;

/**
 * 결과 화면의 제목. 무엇을 할지로 말한다: 남겨 두고 값을 볼 이름과, 한 번 더 물을 이름.
 * 기록에서 못 찾은 이름은 브라우저만 알기 때문에 서버와 브라우저가 함께 쓴다.
 */
export function headline(total: number, agree: number, light = 0): string {
  if (total === 0) return "기록과 겹치는 이름이 없어요";
  if (agree === total) return total === 1 ? "이 이름은 남겨 두고 값을 알아보세요" : `이름 ${total}개 모두 남겨 두고 값을 견줘 보세요`;
  if (agree > 0) return `이름 ${total}개 중 ${agree}개는 남겨 두고, ${total - agree}개는 한 번 더 물어보세요`;
  if (light === total)
    return total === 1 ? "가끔만 나오는 이름이에요. 한 번 더 물어보세요" : `이름 ${total}개 모두 가끔만 나와요. 한 번 더 물어보세요`;
  return total === 1 ? "이 이름은 한 번 더 물어보고 정하세요" : `이름 ${total}개 모두 한 번 더 물어보고 정하세요`;
}
