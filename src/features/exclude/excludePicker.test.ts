import { seededRng } from "@/features/backtest/engine";
import { KOREA_LOTTO_6_45, type LottoDraw } from "@/features/backtest/types";
import { countPassingCombinations } from "@/features/backtest/pascal";
import { passesFilters } from "@/features/backtest/recipes";
import {
  SECTORS,
  buildPool,
  conditionFilters,
  countRemaining,
  pickGames,
  toggleNumber,
  type ExcludeConditions,
} from "./excludePicker";

const RULE = KOREA_LOTTO_6_45;

const draw = (round: number, numbers: number[]): LottoDraw => ({ round, numbers, bonus: 7 });

const DRAWS: LottoDraw[] = [
  draw(1, [1, 2, 3, 4, 5, 6]),
  draw(2, [11, 12, 13, 14, 15, 16]),
  draw(3, [21, 22, 23, 24, 25, 26]),
];

const NONE: ExcludeConditions = {
  recentDraws: 0,
  excludedSectors: [],
  excludedEndings: [],
  oddEven: null,
  sumRange: null,
  excluded: [],
  fixed: [],
};

describe("buildPool", () => {
  it("조건이 없으면 45개 전부 쓴다", () => {
    expect(buildPool(DRAWS, NONE)).toHaveLength(45);
  });

  it("최근 N회에 나온 번호를 뺀다", () => {
    const pool = buildPool(DRAWS, { ...NONE, recentDraws: 1 });
    // 마지막 회차(3회)의 21~26만 빠진다
    expect(pool).toHaveLength(39);
    expect(pool).not.toContain(21);
    expect(pool).not.toContain(26);
    expect(pool).toContain(1);
  });

  it("N이 회차 수보다 크면 있는 회차까지만 뺀다", () => {
    const pool = buildPool(DRAWS, { ...NONE, recentDraws: 99 });
    expect(pool).toHaveLength(45 - 18);
    expect(pool).not.toContain(1);
    expect(pool).not.toContain(16);
  });

  it("고른 구간을 뺀다", () => {
    const pool = buildPool(DRAWS, { ...NONE, excludedSectors: ["41~45"] });
    expect(pool).toHaveLength(40);
    expect(pool).not.toContain(41);
    expect(pool).not.toContain(45);
    expect(pool).toContain(40);
  });

  it("최근 출현과 구간 제외가 겹쳐도 한 번만 뺀다", () => {
    // 1회차 번호 1~6은 전부 1~10 구간 안에 있다. 둘 다 걸어도 1~10은 열 개가 통째로 빠지고,
    // 나머지 두 회차(11~16, 21~26)가 각각 여섯 개씩 더 빠진다.
    const pool = buildPool(DRAWS, { ...NONE, recentDraws: 99, excludedSectors: ["1~10"] });
    expect(pool).toHaveLength(45 - 10 - 6 - 6);
  });

  it("고른 끝수를 뺀다", () => {
    const pool = buildPool(DRAWS, { ...NONE, excludedEndings: [3, 0] });
    // 끝수 3은 다섯 개(3·13·23·33·43), 끝수 0은 네 개(10·20·30·40)다.
    expect(pool).toHaveLength(45 - 5 - 4);
    for (const n of [3, 43, 10, 40]) expect(pool).not.toContain(n);
  });

  it("오름차순으로 준다", () => {
    const pool = buildPool(DRAWS, NONE);
    expect(pool).toEqual([...pool].sort((a, b) => a - b));
  });
});

describe("conditionFilters", () => {
  it("설정한 것만 필터로 넘긴다", () => {
    expect(conditionFilters(NONE)).toEqual({});
    expect(conditionFilters({ ...NONE, oddEven: [3, 3] })).toEqual({ oddEven: [[3, 3]] });
    expect(conditionFilters({ ...NONE, sumRange: [100, 180] })).toEqual({ sumRange: [100, 180] });
  });
});

describe("pickGames", () => {
  it("풀 안의 번호만 쓴다", () => {
    const pool = buildPool(DRAWS, { ...NONE, excludedSectors: ["41~45"] });
    const games = pickGames(pool, {}, 5, seededRng("a"));
    expect(games).toHaveLength(5);
    for (const g of games) {
      expect(g).toHaveLength(6);
      for (const n of g) expect(pool).toContain(n);
    }
  });

  it("뽑은 조합은 전부 조건을 만족한다", () => {
    const filters = conditionFilters({ ...NONE, oddEven: [3, 3], sumRange: [100, 180] });
    const games = pickGames(buildPool(DRAWS, NONE), filters, 5, seededRng("b"));
    expect(games).toHaveLength(5);
    for (const g of games) expect(passesFilters(g, RULE, filters)).toBe(true);
  });

  it("같은 조합을 두 번 주지 않는다", () => {
    // 1~7에서 6개를 고르는 방법은 7가지뿐이다. 10개를 달라고 해도 7개가 끝이다.
    const games = pickGames([1, 2, 3, 4, 5, 6, 7], {}, 10, seededRng("c"));
    const keys = new Set(games.map((g) => g.join(",")));
    expect(keys.size).toBe(games.length);
    expect(games.length).toBeLessThanOrEqual(7);
  });

  it("번호가 6개보다 적으면 빈 배열", () => {
    expect(pickGames([1, 2, 3], {}, 5, seededRng("d"))).toEqual([]);
  });

  it("조건을 만족하는 조합이 없으면 빈 배열", () => {
    // 1~6의 합은 21 하나뿐이라 200~255를 요구하면 통과할 조합이 없다.
    const games = pickGames([1, 2, 3, 4, 5, 6], { sumRange: [200, 255] }, 5, seededRng("e"));
    expect(games).toEqual([]);
  });

  it("오름차순으로 정렬해 준다", () => {
    const games = pickGames(buildPool(DRAWS, NONE), {}, 3, seededRng("f"));
    for (const g of games) expect(g).toEqual([...g].sort((a, b) => a - b));
  });
});

describe("번호판", () => {
  it("뺀 번호는 빠지고, 꼭 넣을 번호는 구간을 빼도 남는다", () => {
    const pool = buildPool(DRAWS, { ...NONE, excludedSectors: ["1~10"], excluded: [45], fixed: [7] });
    expect(pool).toHaveLength(45 - 10 - 1 + 1);
    expect(pool).toContain(7);
    expect(pool).not.toContain(45);
  });

  it("꼭 넣을 번호가 모든 게임에 들어가고 남은 조합 수와 실제 개수가 같다", () => {
    const pool = [3, 8, 11, 14, 20, 25, 31, 36, 40, 45];
    const fixed = [8, 31];
    expect(countRemaining(pool, {}, fixed)).toBe(70); // C(8, 4)
    const filters = conditionFilters({ ...NONE, oddEven: [3, 3], sumRange: [100, 140] });
    const games = pickGames(pool, filters, 1000, seededRng("fix"), fixed);
    for (const g of games) {
      expect(g).toHaveLength(6);
      expect(g).toEqual(expect.arrayContaining(fixed));
      expect(passesFilters(g, RULE, filters)).toBe(true);
    }
    expect(games.length).toBeGreaterThan(0);
    expect(games).toHaveLength(countRemaining(pool, filters, fixed));
  });

  it("꼭 넣을 번호가 없으면 하나씩 다 세어본 값과 같다", () => {
    const pool = buildPool(DRAWS, { ...NONE, excludedSectors: ["1~10", "11~20", "41~45"] });
    const filters = conditionFilters({ ...NONE, oddEven: [2, 4] });
    expect(countRemaining(pool, filters, [])).toBe(countPassingCombinations(pool, RULE, filters));
  });

  it("꼭 넣을 번호만으로 조건을 넘으면 0이다", () => {
    expect(countRemaining(buildPool(DRAWS, NONE), { sumRange: [21, 99] }, [44, 45, 43])).toBe(0);
    expect(countRemaining(buildPool(DRAWS, NONE), { oddEven: [[0, 6]] }, [7])).toBe(0);
  });

  it("누르면 켜지고 다시 누르면 꺼지며, 두 칸에 동시에 있지 않다", () => {
    const off = toggleNumber({ excluded: [], fixed: [7] }, 7, "exclude");
    expect(off).toEqual({ excluded: [7], fixed: [] });
    expect(toggleNumber(off, 7, "exclude")).toEqual({ excluded: [], fixed: [] });
    expect(toggleNumber(off, 7, "fix")).toEqual({ excluded: [], fixed: [7] });
  });

  it("꼭 넣을 번호는 5개까지다", () => {
    const full = { excluded: [9], fixed: [1, 2, 3, 4, 5] };
    expect(toggleNumber(full, 9, "fix")).toEqual(full);
  });
});

describe("SECTORS", () => {
  it("공 색깔과 같은 다섯 구간이다", () => {
    expect(SECTORS.map((s) => s.label)).toEqual(["1~10", "11~20", "21~30", "31~40", "41~45"]);
  });
});
