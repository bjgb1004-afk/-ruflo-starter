import { seededRng } from "@/features/backtest/engine";
import { KOREA_LOTTO_6_45, type LottoDraw } from "@/features/backtest/types";
import { passesFilters } from "@/features/backtest/recipes";
import {
  SECTORS,
  buildPool,
  conditionFilters,
  pickGames,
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
  oddEven: null,
  sumRange: null,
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

describe("SECTORS", () => {
  it("공 색깔과 같은 다섯 구간이다", () => {
    expect(SECTORS.map((s) => s.label)).toEqual(["1~10", "11~20", "21~30", "31~40", "41~45"]);
  });
});
