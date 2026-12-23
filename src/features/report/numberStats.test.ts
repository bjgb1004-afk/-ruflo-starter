import type { LottoDraw } from "@/features/backtest/types";
import { buildNumberStats, matchBaseline, shapeOf, type ReportGame } from "./numberStats";

const draw = (round: number, numbers: number[], bonus = 45): LottoDraw => ({ round, numbers, bonus });

// 손으로 셀 수 있는 회차 네 개.
const DRAWS: LottoDraw[] = [
  draw(1, [1, 2, 3, 10, 20, 30]),
  draw(2, [1, 5, 11, 21, 31, 41]),
  draw(3, [2, 6, 12, 22, 32, 42]),
  draw(4, [1, 7, 13, 23, 33, 43], 9),
];
const GAMES: ReportGame[] = [
  { drawNo: 4, numbers: [1, 7, 13, 14, 15, 16] }, // 3개 = 5등
  { drawNo: 3, numbers: [1, 7, 20, 21, 25, 26] }, // 0개
  { drawNo: 5, numbers: [1, 7, 13, 23, 33, 9] }, // 추첨 전
];
const stats = (period = 0) => buildNumberStats(DRAWS, GAMES, period)!;

describe("shapeOf", () => {
  it("합계·홀수·저번호·연속·AC를 센다", () => {
    // 차이가 1~5 다섯 가지뿐이라 AC는 0
    expect(shapeOf([1, 2, 3, 4, 5, 6])).toEqual({ sum: 21, odd: 3, low: 6, ac: 0, consecutivePairs: 5 });
    // 차이 15개가 전부 다르면 AC는 최대값 10
    expect(shapeOf([1, 2, 5, 11, 13, 18]).ac).toBe(10);
  });

  it("순서가 섞여 들어와도 같다", () => {
    expect(shapeOf([6, 1, 5, 2, 4, 3])).toEqual(shapeOf([1, 2, 3, 4, 5, 6]));
  });
});

describe("matchBaseline", () => {
  it("0개~6개를 다 더하면 1이고, 3개 이상은 2.38%다", () => {
    const all = [0, 1, 2, 3, 4, 5, 6].map(matchBaseline);
    expect(all.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
    expect(all.slice(3).reduce((s, v) => s + v, 0)).toBeCloseTo(0.02383, 4);
    expect(matchBaseline(6)).toBeCloseTo(1 / 8145060, 12);
  });
});

describe("buildNumberStats", () => {
  it("회차나 게임이 없으면 null", () => {
    expect(buildNumberStats([], GAMES, 0)).toBeNull();
    expect(buildNumberStats(DRAWS, [], 0)).toBeNull();
  });

  it("성적은 추첨이 끝난 게임만, 그 게임이 들어간 회차와만 견준다", () => {
    const { record } = stats();
    expect(record.checkedGames).toBe(2);
    expect(record.wonGames).toBe(1);
    expect(record.rankCounts[5]).toBe(1);
    expect(record.averageMatch).toBeCloseTo(1.5);
    expect(record.bestMatch).toBe(3);
    expect(record.bestRound).toBe(4);
    expect(record.rows[3].games).toBe(1);
    expect(record.rows[0].ratio).toBeCloseTo(0.5);
  });

  it("추첨 끝난 게임이 하나도 없으면 최고 회차는 null", () => {
    const { record } = buildNumberStats(DRAWS, [GAMES[2]], 0)!;
    expect(record.checkedGames).toBe(0);
    expect(record.bestRound).toBeNull();
    expect(record.averageMatch).toBe(0);
  });

  it("번호별로 출현·순위·간격을 센다", () => {
    const one = stats().numbers.find((n) => n.number === 1)!;
    // 1은 1·2·4회에 나왔다: 3번, 1위, 간격 1과 2, 지난 회차에 나와 경과 0
    expect(one).toEqual({
      number: 1,
      myCount: 3,
      myRatio: 1,
      periodCount: 3,
      totalCount: 3,
      totalRank: 1,
      roundsSince: 0,
      averageGap: 1.5,
      maxGap: 2,
    });
    const never = stats().numbers.find((n) => n.number === 14)!;
    expect(never.totalCount).toBe(0);
    expect(never.roundsSince).toBe(4);
    expect(never.averageGap).toBeNull();
    expect(never.maxGap).toBeNull();
  });

  it("기간을 좁히면 기간 출현만 바뀌고 전체 출현은 그대로다", () => {
    const one = stats(2).numbers.find((n) => n.number === 1)!;
    expect(one.periodCount).toBe(1); // 3·4회 중 4회만
    expect(one.totalCount).toBe(3);
    expect(stats(2).periodRounds).toBe(2);
    expect(stats(2).periodExpected).toBeCloseTo(12 / 45);
  });

  it("비교표는 양쪽 다 더하면 100%다", () => {
    const s = stats();
    for (const rows of [s.sumRows, s.oddRows, s.lowRows, s.sectorRows, s.endingRows]) {
      expect(rows.reduce((t, r) => t + r.mineRatio, 0)).toBeCloseTo(1);
      expect(rows.reduce((t, r) => t + r.actualRatio, 0)).toBeCloseTo(1);
    }
    for (const rows of [s.sectorRows, s.endingRows]) {
      expect(rows.reduce((t, r) => t + (r.baseline ?? 0), 0)).toBeCloseTo(1);
    }
    // 41~45는 번호가 5개뿐이라 기준이 절반이다
    expect(s.sectorRows[4].baseline).toBeCloseTo(5 / 45);
    // 끝수 0은 10·20·30·40 네 개
    expect(s.endingRows[0].baseline).toBeCloseTo(4 / 45);
  });

  it("홀짝 줄은 홀수 개수 그대로다", () => {
    // [1,7,13,14,15,16] 홀 4 / [1,7,20,21,25,26] 홀 4 / [1,7,13,23,33,9] 홀 6
    const s = stats();
    expect(s.oddRows.find((r) => r.label === "4:2")!.mine).toBe(2);
    expect(s.oddRows.find((r) => r.label === "6:0")!.mine).toBe(1);
  });

  it("이월수는 바로 앞 회차와만 견준다", () => {
    // 4회 게임 vs 3회 = 0, 3회 게임 vs 2회 = 1·21 두 개, 5회 게임 vs 4회 = 1·7·13·23·33 다섯 개
    expect(stats().carried.mine).toBeCloseTo(7 / 3);
    // 실제: 2회 vs 1회 = 1, 3회 vs 2회 = 0, 4회 vs 3회 = 0. 1회는 앞이 없어 뺀다
    expect(stats().carried.actual).toBeCloseTo(1 / 3);
  });

  it("두 번 이상 같이 넣은 쌍만 준다", () => {
    const { pairs } = stats();
    expect(pairs[0]).toEqual({ a: 1, b: 7, myCount: 3, together: 1 });
    expect(pairs.every((p) => p.myCount >= 2)).toBe(true);
  });

  it("게임별 점검은 이번에 살 회차를 고르고 지난 회차 전부에 대입한다", () => {
    const { checks } = stats();
    expect(checks.drawNo).toBe(5);
    expect(checks.upcoming).toBe(true);
    expect(checks.games).toHaveLength(1);
    // 4회 [1,7,13,23,33,43] 보너스 9 → 5개 + 보너스 = 2등
    expect(checks.games[0].pastRanks[2]).toBe(1);
    expect(checks.games[0].carried).toBe(5);
  });

  it("추첨 전 게임이 없으면 마지막으로 넣은 회차를 보여주고, 이월수는 그 앞 회차와 견준다", () => {
    const { checks } = buildNumberStats(DRAWS, GAMES.slice(0, 2), 0)!;
    expect(checks.drawNo).toBe(4);
    expect(checks.upcoming).toBe(false);
    expect(checks.games[0].carried).toBe(0);
  });

  it("같은 번호를 여러 장 사도 점검표에는 한 줄이다", () => {
    const { checks } = buildNumberStats(DRAWS, [GAMES[2], GAMES[2]], 0)!;
    expect(checks.total).toBe(1);
  });

  it("보너스를 모르는 회차에서도 등수가 부풀지 않는다", () => {
    const noBonus: LottoDraw[] = [{ round: 1, numbers: [1, 2, 3, 4, 5, 6] }];
    const s = buildNumberStats(noBonus, [{ drawNo: 1, numbers: [1, 2, 3, 4, 5, 7] }], 0)!;
    expect(s.record.rankCounts[2]).toBe(0);
    expect(s.record.rankCounts[3]).toBe(1);
  });
});
