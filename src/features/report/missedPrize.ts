import { replay, type ReplayResult } from "@/features/backtest/replay";
import type { LottoDraw } from "@/features/backtest/types";

export interface MissedPrize {
  numbers: number[];
  result: ReplayResult;
}

/**
 * 내 번호 가운데, 지난 회차에 매주 샀더라면 가장 많이 받았을 한 조합.
 *
 * 전부 더하지 않고 하나만 고른다. 합계는 번호를 많이 저장한 사람일수록 커질 뿐이고,
 * 한 조합의 금액이라야 놓친 당첨금 화면에서 같은 번호를 돌렸을 때와 숫자가 같다.
 */
export function bestMissedPrize(draws: readonly LottoDraw[], games: readonly (readonly number[])[]): MissedPrize | null {
  if (draws.length === 0) return null;
  const seen = new Set<string>();
  let best: MissedPrize | null = null;
  for (const game of games) {
    const numbers = [...game].sort((a, b) => a - b);
    const key = numbers.join(",");
    // 번호가 6개가 아니거나 겹치면 replay가 던진다. 저장된 한 줄이 이상하다고 화면 전체를 죽이지 않는다.
    if (seen.has(key) || new Set(numbers).size !== 6) continue;
    seen.add(key);
    const result = replay(numbers, draws);
    if (!best || result.totalPrize > best.result.totalPrize) best = { numbers, result };
  }
  return best;
}
