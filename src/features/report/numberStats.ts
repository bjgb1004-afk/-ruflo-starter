import { computeWinRank, type WinRank } from "@/features/qr/checkWinnings";
import { SECTORS } from "@/features/exclude/excludePicker";
import type { LottoDraw } from "@/features/backtest/types";

// 내 번호 리포트의 "숫자로 보는" 부분. weeklyReport.ts가 소식 한 줄을 만든다면 여기는
// 표에 들어갈 값을 전부 센다(2026-12-23, "분석이 약하다 - 숫자로 디테일하게" 요청).
//
// 규칙은 weeklyReport.ts와 같다. **과거를 세기만 하고 다음을 말하지 않는다.**
// 대신 비교할 자리에는 언제나 "기준"을 같이 준다 - 41~45는 번호가 5개뿐이라 원래 적게
// 나오는데, 기준 없이 실제 비율만 놓으면 "불리한 구간"으로 잘못 읽힌다.

const MAX_NUMBER = 45;
const PICK = 6;
/** 1~22가 저, 23~45가 고. 번호대 분석(bandGenerator)과 같은 경계다. */
const LOW_MAX = 22;

export interface ReportGame {
  /** 이 게임을 넣은 회차. */
  drawNo: number;
  numbers: readonly number[];
}

/** 비교 기간. 0이면 전체 회차. */
export const PERIODS: readonly { label: string; value: number }[] = [
  { label: "최근 10회", value: 10 },
  { label: "최근 50회", value: 50 },
  { label: "최근 100회", value: 100 },
  { label: "전체", value: 0 },
];

// ---------- 게임 하나의 모양 ----------

export interface GameShape {
  sum: number;
  odd: number;
  low: number;
  /** AC값. 여섯 수의 차이가 몇 가지인지에서 5를 뺀 값(0~10). 클수록 간격이 제각각이다. */
  ac: number;
  /** 이웃한 두 수의 쌍이 몇 개인지. 3·4·5면 2쌍. */
  consecutivePairs: number;
}

export function shapeOf(numbers: readonly number[]): GameShape {
  const sorted = [...numbers].sort((a, b) => a - b);
  const diffs = new Set<number>();
  let consecutivePairs = 0;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) diffs.add(sorted[j] - sorted[i]);
    if (i > 0 && sorted[i] - sorted[i - 1] === 1) consecutivePairs += 1;
  }
  return {
    sum: sorted.reduce((s, n) => s + n, 0),
    odd: sorted.filter((n) => n % 2 === 1).length,
    low: sorted.filter((n) => n <= LOW_MAX).length,
    ac: Math.max(0, diffs.size - (PICK - 1)),
    consecutivePairs,
  };
}

// ---------- 기준값 ----------

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
  return Math.round(out);
}

const TOTAL_COMBOS = choose(MAX_NUMBER, PICK);

/** 아무 번호나 한 게임 넣었을 때 정확히 k개 맞는 비율. 성적표 옆에 놓는 기준이다. */
export function matchBaseline(k: number): number {
  return (choose(PICK, k) * choose(MAX_NUMBER - PICK, PICK - k)) / TOTAL_COMBOS;
}

// ---------- 결과 타입 ----------

export interface MatchRow {
  matchCount: number;
  games: number;
  /** 추첨이 끝난 내 게임 중 비율 0~1. */
  ratio: number;
  baseline: number;
}

export interface MyRecord {
  /** 추첨이 끝나 대조할 수 있었던 게임 수. */
  checkedGames: number;
  /** 5등 이상 게임 수. */
  wonGames: number;
  rankCounts: Record<Exclude<WinRank, null>, number>;
  averageMatch: number;
  bestMatch: number;
  /** bestMatch를 낸 가장 최근 회차. 대조한 게임이 없으면 null. */
  bestRound: number | null;
  rows: MatchRow[];
}

export interface NumberRow {
  number: number;
  /** 내 게임들에 들어간 횟수. */
  myCount: number;
  /** 내 게임 중 이 번호가 든 비율 0~1. */
  myRatio: number;
  /** 고른 기간의 출현 횟수. */
  periodCount: number;
  /** 전체 회차 출현 횟수. */
  totalCount: number;
  /** 전체 출현 순위 1~45. 횟수가 같으면 같은 순위. */
  totalRank: number;
  /** 마지막 출현 이후 지난 회차. 0이면 지난 회차에 나왔다. */
  roundsSince: number;
  /** 평균 몇 회 만에 다시 나왔는지. 두 번 미만 나왔으면 null. */
  averageGap: number | null;
  /** 가장 오래 비었던 간격(회). 두 번 미만이면 null. */
  maxGap: number | null;
}

export interface CompareRow {
  label: string;
  /** 내 쪽 개수(게임 수 또는 번호 수). */
  mine: number;
  mineRatio: number;
  /** 고른 기간의 실제 당첨번호 비율. */
  actualRatio: number;
  /** 번호 개수로 따진 기준 비율. 필요 없는 표에서는 없다. */
  baseline?: number;
}

export interface AverageRow {
  mine: number | null;
  actual: number | null;
}

export interface PairRow {
  a: number;
  b: number;
  /** 내 게임 중 둘을 같이 넣은 횟수. */
  myCount: number;
  /** 전체 회차에서 둘이 같이 나온 횟수. */
  together: number;
}

export interface GameCheck extends GameShape {
  numbers: number[];
  /** 직전 회차 당첨번호와 겹치는 개수(이월수). */
  carried: number;
  /** 전체 회차에 대입했을 때 등수별 횟수. */
  pastRanks: Record<Exclude<WinRank, null>, number>;
}

export interface NumberStats {
  totalGames: number;
  /** 비교에 쓴 실제 회차 수. */
  periodRounds: number;
  totalRounds: number;
  lastRound: number;
  record: MyRecord;
  /** 마지막 회차에 넣은 게임들. 없으면 games가 0이다. */
  lastRoundGames: { games: number; bestMatch: number };
  numbers: NumberRow[];
  /** 한 번호가 이 기간에 나올 평균 횟수. */
  periodExpected: number;
  sum: { mine: { average: number; min: number; max: number }; actualAverage: number };
  sumRows: CompareRow[];
  oddRows: CompareRow[];
  lowRows: CompareRow[];
  sectorRows: CompareRow[];
  endingRows: CompareRow[];
  consecutive: CompareRow;
  ac: AverageRow;
  carried: AverageRow;
  pairs: PairRow[];
  /** 아무 두 번호나 같이 나온 평균 횟수(전체 회차). */
  pairExpected: number;
  /** 이번에 살 회차 게임. 없으면 가장 최근에 넣은 회차 게임. */
  checks: { drawNo: number; upcoming: boolean; total: number; games: GameCheck[] };
}

const SUM_BUCKETS: readonly { label: string; from: number; to: number }[] = [
  { label: "99 이하", from: 0, to: 99 },
  { label: "100~119", from: 100, to: 119 },
  { label: "120~139", from: 120, to: 139 },
  { label: "140~159", from: 140, to: 159 },
  { label: "160~179", from: 160, to: 179 },
  { label: "180 이상", from: 180, to: 999 },
];

/** 표에 보여줄 게임 수. 과거 전체에 대입하는 셈이라 끝없이 늘리지 않는다. */
export const MAX_CHECKS = 10;
const MAX_PAIRS = 5;

const emptyRanks = (): Record<Exclude<WinRank, null>, number> => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
const ratio = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);
const average = (values: readonly number[]) =>
  values.length === 0 ? null : values.reduce((s, v) => s + v, 0) / values.length;
const overlap = (a: readonly number[], b: readonly number[]) => a.filter((n) => b.includes(n)).length;
const pairKey = (a: number, b: number) => a * 100 + b;

/** 보너스가 비어 있는 회차는 0으로 넘긴다 - 0은 번호에 없어 2등이 잘못 나오지 않는다. */
const rankIn = (numbers: readonly number[], draw: LottoDraw): WinRank =>
  computeWinRank([...numbers], draw.numbers, draw.bonus ?? 0);

/** 게임 하나하나의 값을 칸에 나눠 담아 내 쪽과 실제 쪽 비율을 나란히 만든다. */
function compareGames(
  labels: readonly string[],
  bucketOf: (s: GameShape) => number,
  mine: readonly GameShape[],
  actual: readonly GameShape[],
): CompareRow[] {
  return labels.map((label, i) => {
    const count = mine.filter((s) => bucketOf(s) === i).length;
    return {
      label,
      mine: count,
      mineRatio: ratio(count, mine.length),
      actualRatio: ratio(actual.filter((s) => bucketOf(s) === i).length, actual.length),
    };
  });
}

/** 번호 하나하나를 칸에 나눠 담는다(구간·끝수). 칸마다 번호 개수가 달라 기준을 같이 준다. */
function compareNumbers(
  labels: readonly string[],
  bucketOf: (n: number) => number,
  mine: readonly number[],
  actual: readonly number[],
): CompareRow[] {
  const all = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1);
  return labels.map((label, i) => {
    const count = mine.filter((n) => bucketOf(n) === i).length;
    return {
      label,
      mine: count,
      mineRatio: ratio(count, mine.length),
      actualRatio: ratio(actual.filter((n) => bucketOf(n) === i).length, actual.length),
      baseline: all.filter((n) => bucketOf(n) === i).length / MAX_NUMBER,
    };
  });
}

function buildRecord(byRound: ReadonlyMap<number, LottoDraw>, games: readonly ReportGame[]): MyRecord {
  const counts = new Array<number>(PICK + 1).fill(0);
  const rankCounts = emptyRanks();
  let checkedGames = 0;
  let matchSum = 0;
  let bestMatch = 0;
  let bestRound: number | null = null;

  for (const game of games) {
    const draw = byRound.get(game.drawNo);
    if (!draw) continue; // 아직 추첨 전이거나 회차 정보가 없다
    const matched = overlap(game.numbers, draw.numbers);
    checkedGames += 1;
    matchSum += matched;
    counts[matched] += 1;
    const rank = rankIn(game.numbers, draw);
    if (rank !== null) rankCounts[rank] += 1;
    if (bestRound === null || matched > bestMatch || (matched === bestMatch && draw.round > bestRound)) {
      bestMatch = matched;
      bestRound = draw.round;
    }
  }

  return {
    checkedGames,
    wonGames: Object.values(rankCounts).reduce((s, c) => s + c, 0),
    rankCounts,
    averageMatch: ratio(matchSum, checkedGames),
    bestMatch,
    bestRound,
    rows: counts.map((count, matchCount) => ({
      matchCount,
      games: count,
      ratio: ratio(count, checkedGames),
      baseline: matchBaseline(matchCount),
    })),
  };
}

function buildNumberRows(
  draws: readonly LottoDraw[],
  span: readonly LottoDraw[],
  games: readonly ReportGame[],
): NumberRow[] {
  // 번호별로 나온 회차의 자리(0부터)를 모아두면 횟수·간격·경과가 한 번에 나온다.
  const seenAt = Array.from({ length: MAX_NUMBER + 1 }, () => [] as number[]);
  draws.forEach((d, i) => {
    for (const n of d.numbers) seenAt[n]?.push(i);
  });
  const spanStart = draws.length - span.length;

  const myCounts = new Map<number, number>();
  for (const g of games) for (const n of g.numbers) myCounts.set(n, (myCounts.get(n) ?? 0) + 1);

  return [...myCounts.entries()]
    .map(([number, myCount]) => {
      const at = seenAt[number];
      const gaps = at.slice(1).map((v, i) => v - at[i]);
      return {
        number,
        myCount,
        myRatio: ratio(myCount, games.length),
        periodCount: at.filter((i) => i >= spanStart).length,
        totalCount: at.length,
        totalRank: 1 + seenAt.slice(1).filter((other) => other.length > at.length).length,
        roundsSince: at.length === 0 ? draws.length : draws.length - 1 - at[at.length - 1],
        averageGap: average(gaps),
        maxGap: gaps.length === 0 ? null : Math.max(...gaps),
      };
    })
    .sort((a, b) => b.myCount - a.myCount || a.number - b.number);
}

function buildPairs(draws: readonly LottoDraw[], games: readonly ReportGame[]): PairRow[] {
  const mine = new Map<number, number>();
  for (const g of games) {
    const s = [...g.numbers].sort((a, b) => a - b);
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j < s.length; j++) {
        const k = pairKey(s[i], s[j]);
        mine.set(k, (mine.get(k) ?? 0) + 1);
      }
  }
  return [...mine.entries()]
    // 한 번만 같이 넣은 쌍은 "자주 묶었다"가 아니다. 게임이 적으면 표가 통째로 빈다.
    .filter(([, count]) => count >= 2)
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .slice(0, MAX_PAIRS)
    .map(([key, myCount]) => {
      const a = Math.floor(key / 100);
      const b = key % 100;
      return {
        a,
        b,
        myCount,
        together: draws.filter((d) => d.numbers.includes(a) && d.numbers.includes(b)).length,
      };
    });
}

function buildChecks(draws: readonly LottoDraw[], games: readonly ReportGame[]): NumberStats["checks"] {
  const last = draws[draws.length - 1];
  const drawNo = games.reduce((max, g) => Math.max(max, g.drawNo), 0);
  // 같은 번호를 여러 장 산 사람이 있다 - 표에서는 한 줄이면 된다.
  const unique = new Map<string, readonly number[]>();
  for (const g of games) {
    if (g.drawNo !== drawNo) continue;
    const sorted = [...g.numbers].sort((a, b) => a - b);
    unique.set(sorted.join(","), sorted);
  }
  // 직전 회차 = 넣은 회차 바로 앞. 이미 추첨된 회차를 보여줄 때 자기 자신과 견주면 안 된다.
  const previous = drawNo > last.round ? last : draws.find((d) => d.round === drawNo - 1);

  return {
    drawNo,
    upcoming: drawNo > last.round,
    total: unique.size,
    games: [...unique.values()].slice(0, MAX_CHECKS).map((numbers) => {
      const pastRanks = emptyRanks();
      for (const d of draws) {
        const rank = rankIn(numbers, d);
        if (rank !== null) pastRanks[rank] += 1;
      }
      return {
        numbers: [...numbers],
        ...shapeOf(numbers),
        carried: previous ? overlap(numbers, previous.numbers) : 0,
        pastRanks,
      };
    }),
  };
}

/**
 * 회차(오름차순)와 내 게임으로 표에 들어갈 숫자를 전부 센다.
 * 회차나 게임이 하나도 없으면 null - 견줄 게 없다.
 */
export function buildNumberStats(
  draws: readonly LottoDraw[],
  games: readonly ReportGame[],
  period: number,
): NumberStats | null {
  if (draws.length === 0 || games.length === 0) return null;

  const span = period > 0 ? draws.slice(-period) : draws;
  const last = draws[draws.length - 1];
  const byRound = new Map(draws.map((d) => [d.round, d]));

  const myShapes = games.map((g) => shapeOf(g.numbers));
  const actualShapes = span.map((d) => shapeOf(d.numbers));
  const myNumbers = games.flatMap((g) => [...g.numbers]);
  const actualNumbers = span.flatMap((d) => d.numbers);
  const mySums = myShapes.map((s) => s.sum);

  const lastGames = games.filter((g) => g.drawNo === last.round);
  const countRatio = Array.from({ length: PICK + 1 }, (_, i) => `${PICK - i}:${i}`);

  // 이월수는 "바로 앞 회차"가 있는 것만 센다. 앞 회차를 모르는 것을 0개로 치면 평균이 낮아진다.
  const carriedFrom = (round: number, numbers: readonly number[]) => {
    const prev = byRound.get(round - 1);
    return prev ? [overlap(numbers, prev.numbers)] : [];
  };

  return {
    totalGames: games.length,
    periodRounds: span.length,
    totalRounds: draws.length,
    lastRound: last.round,
    record: buildRecord(byRound, games),
    lastRoundGames: {
      games: lastGames.length,
      bestMatch: lastGames.reduce((max, g) => Math.max(max, overlap(g.numbers, last.numbers)), 0),
    },
    numbers: buildNumberRows(draws, span, games),
    periodExpected: (span.length * PICK) / MAX_NUMBER,
    sum: {
      mine: { average: average(mySums) ?? 0, min: Math.min(...mySums), max: Math.max(...mySums) },
      actualAverage: average(actualShapes.map((s) => s.sum)) ?? 0,
    },
    sumRows: compareGames(
      SUM_BUCKETS.map((b) => b.label),
      (s) => SUM_BUCKETS.findIndex((b) => s.sum >= b.from && s.sum <= b.to),
      myShapes,
      actualShapes,
    ),
    oddRows: compareGames(countRatio, (s) => PICK - s.odd, myShapes, actualShapes),
    lowRows: compareGames(countRatio, (s) => PICK - s.low, myShapes, actualShapes),
    sectorRows: compareNumbers(
      SECTORS.map((s) => s.label),
      (n) => SECTORS.findIndex((s) => n >= s.from && n <= s.to),
      myNumbers,
      actualNumbers,
    ),
    endingRows: compareNumbers(
      Array.from({ length: 10 }, (_, i) => `끝수 ${i}`),
      (n) => n % 10,
      myNumbers,
      actualNumbers,
    ),
    consecutive: compareGames(["연속 번호"], (s) => (s.consecutivePairs > 0 ? 0 : 1), myShapes, actualShapes)[0],
    ac: { mine: average(myShapes.map((s) => s.ac)), actual: average(actualShapes.map((s) => s.ac)) },
    carried: {
      mine: average(games.flatMap((g) => carriedFrom(g.drawNo, g.numbers))),
      actual: average(span.flatMap((d) => carriedFrom(d.round, d.numbers))),
    },
    pairs: buildPairs(draws, games),
    pairExpected: (draws.length * choose(PICK, 2)) / choose(MAX_NUMBER, 2),
    checks: buildChecks(draws, games),
  };
}
