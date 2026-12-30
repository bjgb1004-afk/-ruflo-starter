import { passesFilters } from "@/features/backtest/recipes";
import { countCombinationsByShape } from "@/features/backtest/pascal";
import { KOREA_LOTTO_6_45, type FilterConfig, type LottoDraw, type Rng } from "@/features/backtest/types";

// "쓰기 싫은 번호를 빼고 뽑는다." 가중치로 번호를 추리지 않는다 - 유저가 뺀 것만 빠지고,
// 남은 것 안에서는 전부 똑같이 뽑힌다. 2026-11-18에 지운 "번호 분석실"이 어려웠던 건
// 가중치 8종을 0~5단계로 돌리게 한 것 때문이었고, 그 조작은 여기 없다.
//
// 조건을 걸어도 당첨 확률은 달라지지 않는다. 이 모듈이 바꾸는 것은 **조합의 모양**뿐이다.
// 그래서 화면에서도 "유리한 조합"이라고 말하지 않고 "남은 조합이 몇 개인지"만 보여준다
// (그 숫자는 countCombinationsByShape가 정확히 센다).

const RULE = KOREA_LOTTO_6_45;

/** 공 색깔과 같은 구간 나눔(LottoBall.getBallColor). 유저가 보는 경계와 어긋나면 안 된다. */
export const SECTORS: readonly { label: string; from: number; to: number }[] = [
  { label: "1~10", from: 1, to: 10 },
  { label: "11~20", from: 11, to: 20 },
  { label: "21~30", from: 21, to: 30 },
  { label: "31~40", from: 31, to: 40 },
  { label: "41~45", from: 41, to: 45 },
];

export interface ExcludeConditions {
  /** 최근 몇 회차에 나온 번호를 뺄지. 0이면 빼지 않는다. */
  recentDraws: number;
  /** 뺄 구간의 label(SECTORS 참고). */
  excludedSectors: readonly string[];
  /** 뺄 끝수(번호의 끝자리 0~9). 3이면 3·13·23·33·43이 빠진다. */
  excludedEndings: readonly number[];
  /** [홀, 짝] 개수. null이면 조건 없음. */
  oddEven: readonly [number, number] | null;
  /** [최소, 최대] 합계. null이면 조건 없음. */
  sumRange: readonly [number, number] | null;
  /** 번호판에서 하나씩 뺀 번호(제외수). */
  excluded: readonly number[];
  /** 모든 게임에 꼭 넣을 번호(고정수). 위 조건으로 빠진 번호라도 여기 있으면 살아난다. */
  fixed: readonly number[];
}

/** 꼭 넣을 번호는 5개까지. 6개를 다 정하면 뽑을 게 없다 - 그건 "직접 고르기" 화면의 일이다. */
export const MAX_FIXED = RULE.pickCount - 1;

/** 번호판에서 n을 눌렀을 때. 한 번호가 "뺄 번호"이면서 "꼭 넣을 번호"일 수는 없다. */
export function toggleNumber(
  { excluded, fixed }: Pick<ExcludeConditions, "excluded" | "fixed">,
  n: number,
  mode: "exclude" | "fix",
): Pick<ExcludeConditions, "excluded" | "fixed"> {
  const without = { excluded: excluded.filter((x) => x !== n), fixed: fixed.filter((x) => x !== n) };
  if (mode === "exclude") {
    return excluded.includes(n) ? without : { ...without, excluded: [...without.excluded, n] };
  }
  if (fixed.includes(n)) return without;
  return fixed.length >= MAX_FIXED ? { excluded, fixed } : { ...without, fixed: [...without.fixed, n] };
}

/**
 * 조건을 빼고 남은 번호. 오름차순.
 *
 * 최근 출현과 구간 제외가 같은 번호를 가리켜도 한 번만 빠진다(Set으로 모으기 때문).
 * recentDraws가 가진 회차보다 커도 있는 만큼만 본다.
 */
export function buildPool(draws: readonly LottoDraw[], conditions: ExcludeConditions): number[] {
  const excluded = new Set<number>(conditions.excluded);

  if (conditions.recentDraws > 0) {
    for (const d of draws.slice(-conditions.recentDraws)) {
      for (const n of d.numbers) excluded.add(n);
    }
  }

  for (const label of conditions.excludedSectors) {
    const sector = SECTORS.find((s) => s.label === label);
    if (!sector) continue;
    for (let n = sector.from; n <= sector.to; n++) excluded.add(n);
  }

  for (let n = 1; n <= RULE.maxNumber; n++) {
    if (conditions.excludedEndings.includes(n % 10)) excluded.add(n);
  }

  for (const n of conditions.fixed) excluded.delete(n);

  return Array.from({ length: RULE.maxNumber }, (_, i) => i + 1).filter((n) => !excluded.has(n));
}

/**
 * 모양 조건만 엔진 필터로 옮긴다. 번호 제외는 필터가 아니라 풀로 처리하므로 여기 안 들어간다.
 * 설정하지 않은 항목은 키 자체를 넣지 않는다 - passesFilters가 "없으면 통과"로 읽는다.
 */
export function conditionFilters(
  conditions: ExcludeConditions,
): Pick<FilterConfig, "oddEven" | "sumRange"> {
  return {
    ...(conditions.oddEven
      ? { oddEven: [[conditions.oddEven[0], conditions.oddEven[1]]] as [number, number][] }
      : {}),
    ...(conditions.sumRange
      ? { sumRange: [conditions.sumRange[0], conditions.sumRange[1]] as [number, number] }
      : {}),
  };
}

/**
 * 남은 조합 수. 꼭 넣을 번호는 이미 정해졌으니, 그만큼 홀짝·합계를 덜어내고 나머지 자리만 센다.
 */
export function countRemaining(
  pool: readonly number[],
  filters: Pick<FilterConfig, "oddEven" | "sumRange">,
  fixed: readonly number[],
): number {
  const odd = fixed.filter((n) => n % 2 === 1).length;
  const sum = fixed.reduce((s, n) => s + n, 0);
  if (filters.sumRange && filters.sumRange[1] < sum) return 0;
  return countCombinationsByShape(
    { ...RULE, pickCount: RULE.pickCount - fixed.length },
    {
      ...(filters.oddEven
        ? { oddEven: filters.oddEven.map(([o, e]) => [o - odd, e - (fixed.length - odd)] as [number, number]) }
        : {}),
      ...(filters.sumRange
        ? { sumRange: [Math.max(0, filters.sumRange[0] - sum), filters.sumRange[1] - sum] as [number, number] }
        : {}),
    },
    pool.filter((n) => !fixed.includes(n)),
  );
}

// 조건이 좁으면 무작위로 뽑은 게 계속 탈락한다. 무한히 돌 수는 없으니 시도를 끊는다.
// ponytail: 통과 비율이 1/20,000보다 낮으면 못 찾고 빈손으로 돌아온다. 화면이 먼저
// countCombinationsByShape로 "남은 조합 수"를 보고 0이면 부르지 않게 되어 있으므로,
// 실제로 빈손이 되는 건 "조합은 있는데 극히 드문" 경우뿐이다. 그때는 찾은 만큼만 준다.
const MAX_ATTEMPTS = 20_000;

/**
 * 풀에서 조건을 만족하는 조합을 count개까지 뽑는다. 같은 조합은 두 번 주지 않는다.
 * 가능한 조합이 count보다 적으면 있는 만큼만, 하나도 없으면 빈 배열.
 */
export function pickGames(
  pool: readonly number[],
  filters: Pick<FilterConfig, "oddEven" | "sumRange">,
  count: number,
  rng: Rng,
  fixed: readonly number[] = [],
): number[][] {
  const need = RULE.pickCount - fixed.length;

  const games: number[][] = [];
  const seen = new Set<string>();
  // 섞을 배열을 한 번만 만든다. 앞 need칸만 뒤섞어 쓰므로 매번 내용은 그대로 풀이다.
  const shuffling = pool.filter((n) => !fixed.includes(n));
  if (shuffling.length < need || count <= 0) return [];

  for (let attempt = 0; attempt < MAX_ATTEMPTS && games.length < count; attempt++) {
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rng() * (shuffling.length - i));
      [shuffling[i], shuffling[j]] = [shuffling[j], shuffling[i]];
    }
    const picked = [...fixed, ...shuffling.slice(0, need)].sort((a, b) => a - b);

    const key = picked.join(",");
    if (seen.has(key)) continue;
    if (!passesFilters(picked, RULE, filters)) continue;

    seen.add(key);
    games.push(picked);
  }

  return games;
}
