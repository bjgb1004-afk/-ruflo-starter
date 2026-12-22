import type { LottoDraw } from "@/features/backtest/types";

// 보관함에 있는 내 번호를 회차 통계에 겹쳐 읽는다. 화면과 주간 알림이 같은 함수를 쓴다 -
// 따로 계산하면 알림에 박힌 숫자와 화면에 뜨는 숫자가 갈라진다.
//
// 이 파일은 예측하지 않는다. 과거에 무엇이 있었는지만 센다. 부르는 쪽 문구에서도 마찬가지다 -
// 설계서(docs/superpowers/specs/2026-12-22-weekly-number-report-design.md)의
// "정직성은 문구로 지킨다" 절 참고.

const MAX_NUMBER = 45;
/** "최근"을 몇 회차로 볼지. 미출현·홀짝·연속 비교에 쓴다. */
export const RECENT_WINDOW = 10;
/** 오래 안 나온 번호를 몇 개까지 보여줄지. 내 번호 기준. */
const COLDEST_COUNT = 2;
/** 보관함이 빈 사람에게 보여줄 전체 통계의 개수. */
const OVERALL_COUNT = 5;

const SECTORS: readonly { label: string; from: number; to: number }[] = [
  { label: "1~10", from: 1, to: 10 },
  { label: "11~20", from: 11, to: 20 },
  { label: "21~30", from: 21, to: 30 },
  { label: "31~40", from: 31, to: 40 },
  { label: "41~45", from: 41, to: 45 },
];

export interface ColdNumber {
  number: number;
  /** 마지막 출현 이후 지난 회차 수. 전체 회차 기준이다. */
  roundsSince: number;
  /** 내 게임들에 몇 번 들어있는지(중복 포함). */
  myCount: number;
}

export interface SectorCount {
  label: string;
  count: number;
}

export interface WeeklyReport {
  /** 집계에 쓴 마지막 회차. 화면의 "N회까지 반영"에 쓴다. */
  lastRound: number;
  /** 내 게임 수. */
  totalGames: number;
  /** 내가 고른 번호 개수(중복 포함). */
  totalNumbers: number;
  /** 마지막 회차 당첨번호 중 내가 고른 적 있는 번호. 보너스는 안 센다. */
  lastDrawMatched: number[];
  /** 최근 RECENT_WINDOW회에 한 번도 안 나온 내 번호(오름차순). */
  missingRecently: number[];
  /** 오래 안 나온 내 번호 상위 COLDEST_COUNT개. */
  coldest: ColdNumber[];
  /** 내 번호의 짝수 비율 0~1. 번호가 없으면 0. */
  myEvenRatio: number;
  /** 최근 RECENT_WINDOW회 당첨번호의 짝수 비율 0~1. */
  drawEvenRatio: number;
  sectors: SectorCount[];
  /** 연속된 두 수가 하나라도 있는 내 게임 수. */
  consecutiveGames: number;
  /** 최근 구간에서 연속이 있었던 회차 수. */
  consecutiveDraws: number;
  /** 최근 구간의 실제 회차 수. 회차가 10개보다 적으면 그만큼이다. */
  recentDraws: number;
  /** 최근 구간에 많이 나온 번호 상위 OVERALL_COUNT개. 보관함이 빈 화면에 쓴다. */
  hotRecently: number[];
  /** 전체 기준 가장 오래 안 나온 번호 상위 OVERALL_COUNT개. 보관함이 빈 화면에 쓴다. */
  coldestOverall: ColdNumber[];
}

/** 번호별 "마지막 출현 이후 지난 회차 수". 한 번도 안 나온 번호는 전체 회차 수로 친다. */
function roundsSinceLastSeen(draws: readonly LottoDraw[]): Map<number, number> {
  const lastSeenIndex = new Map<number, number>();
  draws.forEach((d, i) => {
    for (const n of d.numbers) lastSeenIndex.set(n, i);
  });

  const out = new Map<number, number>();
  for (let n = 1; n <= MAX_NUMBER; n++) {
    const i = lastSeenIndex.get(n);
    out.set(n, i === undefined ? draws.length : draws.length - 1 - i);
  }
  return out;
}

/** 정렬한 번호에 이웃한 두 수가 하나라도 있으면 true. */
function hasConsecutive(numbers: readonly number[]): boolean {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted.some((n, i) => i > 0 && n - sorted[i - 1] === 1);
}

function countEven(numbers: readonly number[]): number {
  return numbers.filter((n) => n % 2 === 0).length;
}

/** roundsSince가 큰 순, 동률이면 번호가 작은 순. */
function byColdest(a: ColdNumber, b: ColdNumber): number {
  return b.roundsSince - a.roundsSince || a.number - b.number;
}

/**
 * 회차와 내 게임들로 리포트를 만든다. 회차가 하나도 없으면 null - 그때는 보여줄 게 없다.
 * 게임이 없는 것은 null이 아니다. 보관함이 빈 사람에게도 전체 통계는 보여주기 때문이다.
 */
export function buildWeeklyReport(
  draws: readonly LottoDraw[],
  games: readonly (readonly number[])[],
): WeeklyReport | null {
  if (draws.length === 0) return null;

  const recent = draws.slice(-RECENT_WINDOW);
  const last = draws[draws.length - 1];

  // 중복을 포함해 센다 - 같은 번호를 여러 게임에 넣은 것도 성향이다.
  const myNumbers = games.flat();
  const myCounts = new Map<number, number>();
  for (const n of myNumbers) myCounts.set(n, (myCounts.get(n) ?? 0) + 1);
  const myUnique = [...myCounts.keys()].sort((a, b) => a - b);

  const recentDrawNumbers = recent.flatMap((d) => d.numbers);
  const recentNumbers = new Set(recentDrawNumbers);
  const since = roundsSinceLastSeen(draws);
  const cold = (n: number): ColdNumber => ({
    number: n,
    roundsSince: since.get(n) ?? draws.length,
    myCount: myCounts.get(n) ?? 0,
  });

  const recentFrequency = new Map<number, number>();
  for (const n of recentDrawNumbers) recentFrequency.set(n, (recentFrequency.get(n) ?? 0) + 1);

  return {
    lastRound: last.round,
    totalGames: games.length,
    totalNumbers: myNumbers.length,
    lastDrawMatched: last.numbers.filter((n) => myCounts.has(n)).sort((a, b) => a - b),
    missingRecently: myUnique.filter((n) => !recentNumbers.has(n)),
    coldest: myUnique.map(cold).sort(byColdest).slice(0, COLDEST_COUNT),
    myEvenRatio: myNumbers.length === 0 ? 0 : countEven(myNumbers) / myNumbers.length,
    // 회차당 6개라고 믿지 않고 실제 개수로 나눈다 - 데이터가 깨진 회차가 하나 섞여도
    // 비율이 조용히 틀어지지 않는다.
    drawEvenRatio: countEven(recentDrawNumbers) / recentDrawNumbers.length,
    sectors: SECTORS.map((s) => ({
      label: s.label,
      count: myNumbers.filter((n) => n >= s.from && n <= s.to).length,
    })),
    consecutiveGames: games.filter(hasConsecutive).length,
    consecutiveDraws: recent.filter((d) => hasConsecutive(d.numbers)).length,
    recentDraws: recent.length,
    hotRecently: [...recentFrequency.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, OVERALL_COUNT)
      .map(([n]) => n),
    coldestOverall: Array.from({ length: MAX_NUMBER }, (_, i) => cold(i + 1))
      .sort(byColdest)
      .slice(0, OVERALL_COUNT),
  };
}
