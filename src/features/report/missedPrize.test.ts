import type { LottoDraw } from "@/features/backtest/types";
import { bestMissedPrize } from "./missedPrize";

const draw = (round: number, numbers: number[]): LottoDraw => ({ round, numbers, bonus: 45 });
const DRAWS = [draw(1, [1, 2, 3, 4, 5, 6]), draw(2, [1, 2, 3, 10, 11, 12])];

it("가장 많이 받았을 조합 하나를 고른다 - 여러 조합을 더하지 않는다", () => {
  // 앞 번호는 5등 한 번(5,000원), 뒤 번호는 4등 한 번 + 5등 한 번(55,000원).
  const best = bestMissedPrize(DRAWS, [
    [10, 11, 12, 30, 31, 32],
    [44, 4, 3, 2, 1, 43],
  ])!;
  expect(best.numbers).toEqual([1, 2, 3, 4, 43, 44]);
  expect(best.result.totalPrize).toBe(55_000);
  expect(best.result.hits).toHaveLength(2);
});

it("저장한 번호가 없거나 모양이 이상하면 null이다", () => {
  expect(bestMissedPrize(DRAWS, [])).toBeNull();
  expect(bestMissedPrize(DRAWS, [[1, 1, 2, 3, 4, 5]])).toBeNull();
  expect(bestMissedPrize([], [[1, 2, 3, 4, 5, 6]])).toBeNull();
});
