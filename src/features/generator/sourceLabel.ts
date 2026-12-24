import { GENIUSES } from "./geniusGenerator";
import { BAND_SOURCE } from "./recordGeneratedTickets";

// 수학 분석 코너 이름. 생성기 화면의 칩 이름과 집계 라벨이 갈라지지 않게 여기 한 곳에만 둔다.
export const MATH_CHIPS: Record<string, string> = {
  archimedes: "아르키메데스",
  pascal: "파스칼",
  fibonacci: "피보나치",
  gaussian: "가우시안",
  euler: "오일러",
};

// 집계에 들어간 코너 이름을 사람이 읽는 말로 바꾼다. 모르는 값이 와도 화면이 깨지지 않게
// 그대로 돌려준다(새 코너를 추가하고 이 함수를 깜빡해도 숫자는 보여야 한다).
export function sourceLabel(source: string): string {
  if (source === BAND_SOURCE) return "번호대 분석";
  // 사주 코너만 사람마다 번호가 다르다(다른 코너는 전원이 같은 번호를 본다). 게임 수가
  // 쓴 사람 수에 비례해 늘어나므로 성적표에서 코너끼리 게임 수를 견주면 안 된다 -
  // 그래서 이름에 "내 번호"를 붙여 성격이 다르다는 걸 드러낸다.
  if (source === "saju") return "내 사주 번호";
  // 제외 뽑기도 사람마다 조건이 달라 번호가 다르다 - 사주와 같은 이유로 코너끼리 게임 수를
  // 견주면 안 된다. 이름에 "내 조건"을 붙여 성격이 다르다는 걸 드러낸다.
  if (source === "exclude") return "내 조건으로 뽑기";
  if (source === "machine") return "로또 추첨기";
  const [kind, id] = source.split(":");
  if (kind === "genius") return `천재들의 한수 · ${GENIUSES.find((g) => g.id === id)?.name ?? id}`;
  if (kind === "math") return `수학 분석 · ${MATH_CHIPS[id] ?? id}`;
  return source;
}
