import { useCallback, useMemo, useState } from "react";

const keyOf = (numbers: readonly number[]) => numbers.join(",");

/** 고른 게임만. 하나도 안 골랐으면 전부다 - 고르기는 하고 싶은 사람만 하는 일이다. */
export function chosenGames(games: readonly number[][], picked: ReadonlySet<string>): number[][] {
  const hit = games.filter((g) => picked.has(keyOf(g)));
  return hit.length > 0 ? hit : [...games];
}

/** 뽑은 게임 중 마음에 드는 것만 고르기. 전에는 뽑은 게 전부 보관함에 들어갔다. */
export function useGamePicks(games: readonly number[][]) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = useCallback((numbers: readonly number[]) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(keyOf(numbers))) next.add(keyOf(numbers));
      return next;
    });
  }, []);
  const isPicked = useCallback((numbers: readonly number[]) => picked.has(keyOf(numbers)), [picked]);
  const chosen = useMemo(() => chosenGames(games, picked), [games, picked]);
  // 조건을 바꿔 사라진 게임이 "고른 개수"에 남지 않게, 지금 보이는 것만 센다.
  const pickedCount = useMemo(() => games.filter((g) => picked.has(keyOf(g))).length, [games, picked]);

  return { toggle, isPicked, chosen, pickedCount };
}
