import { buildWeeklyReport } from "./weeklyReport";
import type { LottoDraw } from "@/features/backtest/types";

const draw = (round: number, numbers: number[]): LottoDraw => ({ round, numbers, bonus: 7 });

// 손으로 셀 수 있는 작은 묶음. 회차 3개뿐이라 "최근 10회"는 전체 3회가 된다.
const DRAWS: LottoDraw[] = [
  draw(1, [1, 2, 3, 4, 5, 6]),
  draw(2, [1, 2, 3, 4, 5, 7]),
  draw(3, [10, 11, 12, 13, 14, 15]),
];
const GAMES = [[1, 2, 3, 40, 41, 42]];

describe("buildWeeklyReport", () => {
  it("회차가 없으면 null - 보여줄 게 없다", () => {
    expect(buildWeeklyReport([], GAMES)).toBeNull();
  });

  it("지난 회차 당첨번호 중 내가 고른 적 있는 번호만 센다", () => {
    const r = buildWeeklyReport(DRAWS, [[10, 12, 30, 31, 32, 33]])!;
    expect(r.lastRound).toBe(3);
    expect(r.lastDrawMatched).toEqual([10, 12]);
  });

  it("보너스 번호는 세지 않는다", () => {
    // 보너스가 7인데 내 번호에 7이 있어도 맞은 것으로 치지 않는다.
    const r = buildWeeklyReport(DRAWS, [[7, 20, 21, 22, 23, 24]])!;
    expect(r.lastDrawMatched).toEqual([]);
  });

  it("최근 10회에 한 번도 안 나온 내 번호를 오름차순으로 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 1,2,3은 1·2회차에 나왔다. 40,41,42는 세 회차 모두에 없다.
    expect(r.missingRecently).toEqual([40, 41, 42]);
  });

  it("오래 안 나온 내 번호 2개를 경과 회차와 함께 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 40·41·42는 한 번도 안 나왔으므로 회차 수(3)로 친다. 동률이면 작은 번호 먼저.
    expect(r.coldest).toEqual([
      { number: 40, roundsSince: 3, myCount: 1 },
      { number: 41, roundsSince: 3, myCount: 1 },
    ]);
  });

  it("같은 번호를 여러 게임에 넣었으면 그 횟수를 센다", () => {
    // 40은 한 번도 안 나왔고(3회째), 6은 1회차가 마지막(2회째), 1~5는 2회차가 마지막(1회째).
    // 그래서 정렬 결과가 40 → 6 순이 되어 myCount를 확인할 수 있다.
    const r = buildWeeklyReport(DRAWS, [
      [40, 1, 2, 3, 4, 5],
      [40, 1, 2, 3, 4, 6],
    ])!;
    expect(r.coldest).toEqual([
      { number: 40, roundsSince: 3, myCount: 2 },
      { number: 6, roundsSince: 2, myCount: 1 },
    ]);
  });

  it("홀짝은 내 번호와 최근 10회 당첨번호를 따로 센다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 내 번호 6개 중 짝수는 2,40,42 = 3개
    expect(r.myEvenRatio).toBeCloseTo(3 / 6);
    // 세 회차 당첨번호 18개 중 짝수는 2,4,6 / 2,4 / 10,12,14 = 8개
    expect(r.drawEvenRatio).toBeCloseTo(8 / 18);
  });

  it("구간은 다섯 칸 전부, 0개인 칸도 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    expect(r.sectors).toEqual([
      { label: "1~10", count: 3 },
      { label: "11~20", count: 0 },
      { label: "21~30", count: 0 },
      { label: "31~40", count: 1 },
      { label: "41~45", count: 2 },
    ]);
  });

  it("연속번호는 내 게임 수와 회차 수를 따로 센다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 내 게임 [1,2,3,40,41,42]에는 1-2-3과 41-42가 있다
    expect(r.consecutiveGames).toBe(1);
    expect(r.totalGames).toBe(1);
    // 세 회차 모두 연속이 있다
    expect(r.consecutiveDraws).toBe(3);
    expect(r.recentDraws).toBe(3);
  });

  it("연속이 없는 게임은 안 센다", () => {
    const r = buildWeeklyReport(DRAWS, [[1, 3, 5, 7, 9, 11]])!;
    expect(r.consecutiveGames).toBe(0);
  });

  it("게임이 하나도 없어도 전체 통계는 준다 - 빈 화면용", () => {
    const r = buildWeeklyReport(DRAWS, [])!;
    expect(r.totalGames).toBe(0);
    expect(r.totalNumbers).toBe(0);
    expect(r.lastDrawMatched).toEqual([]);
    expect(r.missingRecently).toEqual([]);
    expect(r.coldest).toEqual([]);
    // 최근 10회 많이 나온 번호 상위 5: 1,2,3,4,5가 각 2회, 나머지는 1회
    expect(r.hotRecently).toEqual([1, 2, 3, 4, 5]);
    // 전체 기준 가장 오래 안 나온 번호 상위 5 - 한 번도 안 나온 번호는 회차 수(3)
    expect(r.coldestOverall).toEqual([
      { number: 8, roundsSince: 3, myCount: 0 },
      { number: 9, roundsSince: 3, myCount: 0 },
      { number: 16, roundsSince: 3, myCount: 0 },
      { number: 17, roundsSince: 3, myCount: 0 },
      { number: 18, roundsSince: 3, myCount: 0 },
    ]);
  });

  it("고른 번호 개수는 중복을 포함해 센다", () => {
    const r = buildWeeklyReport(DRAWS, [
      [1, 2, 3, 4, 5, 6],
      [1, 2, 3, 4, 5, 7],
    ])!;
    expect(r.totalGames).toBe(2);
    expect(r.totalNumbers).toBe(12);
  });
});
