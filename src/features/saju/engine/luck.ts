/**
 * 대운·세운 — 시간의 흐름.
 *
 * 원국이 타고난 판이라면 운은 그 판에 들어오는 손님이다. "왜 하필 지금 이 일이"에
 * 답하는 부분이라, 고민 상담을 표방하는 이 앱에서 가장 많이 쓰이는 계산이다.
 */
import {
  DEFAULT_OPTIONS,
  pillarsAt,
  type Chart,
  type ChartOptions,
} from './chart';
import {
  BRANCHES,
  STEMS,
  stemPolarity,
  type Pillar,
} from './ganzhi';
import { nextMajorTerm, previousMajorTerm } from './solarTerms';

export type LuckDirection = '순행' | '역행';

export type MajorLuck = {
  pillar: Pillar;
  /** 이 대운이 시작되는 만 나이 */
  startAge: number;
  /** 다음 대운 직전까지의 만 나이 */
  endAge: number;
  /** 대운 이전 구간(월주가 그대로 작용하는 시기)이면 true */
  isBeforeFirstLuck: boolean;
};

/**
 * 대운의 방향.
 * 년간이 양인 남자와 음인 여자는 순행, 나머지는 역행. 명리의 오래된 약속이다.
 */
export function luckDirection(chart: Chart): LuckDirection {
  const yangYear = stemPolarity(chart.year.stem) === '양';
  const male = chart.gender === '남';
  return yangYear === male ? '순행' : '역행';
}

/**
 * 대운수 — 첫 대운이 시작되는 나이.
 * 순행이면 다음 절입까지, 역행이면 지난 절입부터의 거리를 3일당 1년으로 환산한다.
 */
export function luckStartAge(chart: Chart): number {
  const direction = luckDirection(chart);
  const distanceMs =
    direction === '순행'
      ? nextMajorTerm(chart.epochMs).epochMs - chart.epochMs
      : chart.epochMs - previousMajorTerm(chart.epochMs).epochMs;

  const days = distanceMs / 86_400_000;
  return Math.max(1, Math.round(days / 3));
}

/**
 * 대운 목록. 첫 항목은 대운이 들어오기 전 구간으로, 월주가 그대로 작용한다.
 * 그 뒤로는 월주에서 순행/역행으로 한 칸씩 옮긴 간지가 10년씩 이어진다.
 */
export function majorLuckCycles(chart: Chart, count = 9): MajorLuck[] {
  const direction = luckDirection(chart);
  const step = direction === '순행' ? 1 : -1;
  const startAge = luckStartAge(chart);

  const cycles: MajorLuck[] = [
    {
      pillar: chart.month,
      startAge: 0,
      endAge: startAge - 1,
      isBeforeFirstLuck: true,
    },
  ];

  const stemIndex = STEMS.indexOf(chart.month.stem);
  const branchIndex = BRANCHES.indexOf(chart.month.branch);

  for (let i = 1; i <= count; i += 1) {
    cycles.push({
      pillar: {
        stem: STEMS[(((stemIndex + step * i) % 10) + 10) % 10],
        branch: BRANCHES[(((branchIndex + step * i) % 12) + 12) % 12],
      },
      startAge: startAge + (i - 1) * 10,
      endAge: startAge + i * 10 - 1,
      isBeforeFirstLuck: false,
    });
  }

  return cycles;
}

/**
 * 만 나이. 생일이 지났는지로 센다.
 * 대운 구간 판정에 쓰이므로 한국식 세는 나이가 아니라 만 나이여야 한다.
 */
export function ageAt(chart: Chart, atEpochMs: number): number {
  const birth = new Date(chart.epochMs);
  const now = new Date(atEpochMs);

  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < birth.getUTCMonth() ||
    (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate());

  if (beforeBirthday) age -= 1;
  return age;
}

export function currentMajorLuck(chart: Chart, atEpochMs: number): MajorLuck {
  const age = ageAt(chart, atEpochMs);
  const cycles = majorLuckCycles(chart, 12);
  const found = cycles.find((c) => age >= c.startAge && age <= c.endAge);

  // 목록 끝을 넘어선 고령이면 마지막 대운을 계속 쓴다.
  return found ?? cycles[cycles.length - 1];
}

export type LuckSnapshot = {
  /** 현재 대운 */
  major: MajorLuck;
  /** 세운 — 올해의 간지 */
  year: Pillar;
  /** 월운 — 이 달의 간지 */
  month: Pillar;
  /** 일운 — 오늘의 간지 */
  day: Pillar;
  age: number;
};

/** 특정 시점에 이 사람에게 들어와 있는 운 전부. */
export function luckAt(
  chart: Chart,
  atEpochMs: number,
  options: ChartOptions = DEFAULT_OPTIONS,
): LuckSnapshot {
  const now = pillarsAt(atEpochMs, options);

  return {
    major: currentMajorLuck(chart, atEpochMs),
    year: now.year,
    month: now.month,
    day: now.day,
    age: ageAt(chart, atEpochMs),
  };
}
