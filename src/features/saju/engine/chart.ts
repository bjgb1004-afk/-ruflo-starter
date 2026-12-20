/**
 * 사주 원국(原局) 조립.
 *
 * 기둥마다 기준이 다르다는 점이 핵심이다:
 *   년주·월주 — 절기의 '절대 시각'과 출생 '절대 시각'을 비교한다. 경도 보정하지 않는다.
 *   일주·시주 — 출생지 경도로 옮긴 '진태양시'를 쓴다. 자시가 실제 밤중이어야 하기 때문이다.
 * 이 둘을 한 시각으로 뭉뚱그리면 어느 한쪽이 틀린다.
 */
import { koreanLunarToSolar, solarToKoreanLunar } from './koreanLunar';
import {
  BRANCHES,
  STEMS,
  type Branch,
  type Pillar,
  type Stem,
} from './ganzhi';
import { MAJOR_TERMS, previousMajorTerm, sajuYear } from './solarTerms';
import {
  DEFAULT_LONGITUDE,
  civilToEpoch,
  epochToUtcWallClock,
  trueSolarEpoch,
  type WallClock,
} from './time';

export type Gender = '남' | '여';

/** 유파가 갈리는 지점들. 기본값은 한국 주류를 따른다. */
export type ChartOptions = {
  /**
   * 일주가 바뀌는 시각.
   * '23:00' — 자시가 시작되면 다음 날 일진 (한국 주류, 기본값)
   * '00:00' — 자정에 바뀜 (야자시설)
   */
  dayBoundary: '23:00' | '00:00';
  /** 균시차 적용 여부. */
  applyEquationOfTime: boolean;
  /** 출생지 경도. 기본 서울. */
  longitude: number;
};

export const DEFAULT_OPTIONS: ChartOptions = {
  dayBoundary: '23:00',
  applyEquationOfTime: true,
  longitude: DEFAULT_LONGITUDE,
};

export type BirthInput = {
  calendar: '양력' | '음력';
  year: number;
  month: number;
  day: number;
  /** 음력이면서 윤달일 때만 true */
  isLeapMonth?: boolean;
  /** 생략하면 '시간 모름'. 시주 없이 3주로 본다. */
  hour?: number;
  minute?: number;
  gender: Gender;
};

export type Chart = {
  year: Pillar;
  month: Pillar;
  day: Pillar;
  /** 시간을 모르면 null. 이 경우 시주가 필요한 해석은 생략된다. */
  hour: Pillar | null;
  /** 일간(日干) — 사주 해석의 기준점 */
  dayMaster: Stem;
  gender: Gender;
  /** 출생 절대 시각 */
  epochMs: number;
  /** 진태양시 벽시계 */
  trueSolar: Required<WallClock>;
  /** 실제 계산에 쓰인 양력 날짜 (음력 입력이면 변환 결과) */
  solarDate: { year: number; month: number; day: number };
  timeKnown: boolean;
};

/**
 * 음력 → 양력. **한국 음력(KASI) 기준이다.**
 *
 * 2026-12-11: 중국 역법(lunar-typescript 기본값)을 쓰다가 한국 기준으로 바꿨다.
 * 삭(朔) 판정 자오선이 한 시간 달라서 1930~2050 사이 날짜의 **3.4% 가 어긋났다.**
 * "한 세기에 며칠" 이라던 옛 주석은 틀렸다.
 *
 * 음력 생일의 양력 날짜가 하루 틀리면 일주(日柱)가 통째로 바뀐다 — 일간은 사주
 * 해석의 기준점이라 그 사람 운세가 전부 남의 것이 된다. 이유와 검증은
 * `koreanLunar.ts` 와 `tests/koreanLunar.test.ts` 에 있다.
 */
function lunarToSolar(input: BirthInput): { year: number; month: number; day: number } {
  return koreanLunarToSolar({
    year: input.year,
    month: input.month,
    day: input.day,
    isLeapMonth: input.isLeapMonth === true,
  });
}

export function solarToLunar(year: number, month: number, day: number) {
  return solarToKoreanLunar(year, month, day);
}

/** 년주 — 입춘을 지나야 다음 해다. 갑자년 = 서기 4년 기준. */
function yearPillar(epochMs: number): Pillar {
  const year = sajuYear(epochMs);
  return {
    stem: STEMS[(((year - 4) % 10) + 10) % 10],
    branch: BRANCHES[(((year - 4) % 12) + 12) % 12],
  };
}

/**
 * 월주 — 12절이 월을 가른다.
 * 월간은 오호둔(五虎遁): 갑기년은 병인월부터, 을경년은 무인월부터, ...
 */
function monthPillar(epochMs: number, yearStem: Stem): Pillar {
  const term = previousMajorTerm(epochMs);
  const termIndex = MAJOR_TERMS.indexOf(term.name);
  if (termIndex < 0) throw new Error(`12절이 아님: ${term.name}`);

  // MAJOR_TERMS[0] = 입춘 = 인월. 인(寅)은 지지 순번 2.
  const branch = BRANCHES[(termIndex + 2) % 12];
  const firstMonthStem = ((STEMS.indexOf(yearStem) % 5) * 2 + 2) % 10;
  const stem = STEMS[(firstMonthStem + termIndex) % 10];

  return { stem, branch };
}

/** 일주 — 진태양시 날짜의 60갑자. 앵커: 1970-01-01(UTC) = 신사일. */
const DAY_ANCHOR_OFFSET = 17;

function dayPillar(apparent: Required<WallClock>, options: ChartOptions): Pillar {
  const rollsOver = options.dayBoundary === '23:00' && apparent.hour >= 23;
  const dayNumber =
    Math.floor(Date.UTC(apparent.year, apparent.month - 1, apparent.day) / 86_400_000) +
    (rollsOver ? 1 : 0);

  const index = (((dayNumber + DAY_ANCHOR_OFFSET) % 60) + 60) % 60;
  return { stem: STEMS[index % 10], branch: BRANCHES[index % 12] };
}

/**
 * 시주 — 진태양시 2시간 단위.
 * 시간은 오서둔(五鼠遁): 갑기일은 갑자시부터, 을경일은 병자시부터, ...
 */
function hourPillar(apparent: Required<WallClock>, dayStem: Stem): Pillar {
  const minutes = apparent.hour * 60 + apparent.minute;
  // 자시는 23:00 에 시작하므로 60분을 밀어서 나눈다.
  const branchIndex = Math.floor((minutes + 60) / 120) % 12;
  const firstHourStem = (STEMS.indexOf(dayStem) % 5) * 2;

  return {
    stem: STEMS[(firstHourStem + branchIndex) % 10],
    branch: BRANCHES[branchIndex] as Branch,
  };
}

/**
 * 임의 시점의 네 기둥. 출생이든 오늘이든 규칙은 같다.
 * 세운·월운·일운도 결국 "그 순간의 기둥"이라 이 함수 하나로 낸다.
 */
export function pillarsAt(
  epochMs: number,
  options: ChartOptions = DEFAULT_OPTIONS,
): { year: Pillar; month: Pillar; day: Pillar; hour: Pillar } {
  const apparent = epochToUtcWallClock(
    trueSolarEpoch(epochMs, {
      longitude: options.longitude,
      applyEquationOfTime: options.applyEquationOfTime,
    }),
  );

  const year = yearPillar(epochMs);
  const month = monthPillar(epochMs, year.stem);
  const day = dayPillar(apparent, options);

  return { year, month, day, hour: hourPillar(apparent, day.stem) };
}

/**
 * 실존하지 않는 양력 날짜(2월 31일 등)를 걸러낸다.
 *
 * Date 는 없는 날짜를 조용히 다음 달로 굴린다 — 2월 31일이 예외 없이 3월 2일
 * 사주로 나온다. 날짜가 틀리면 네 기둥이 전부 틀리므로 여기서 막는다. 폼뿐
 * 아니라 백업 가져오기·음력 변환 결과까지 이 한 곳을 지난다.
 */
function assertRealSolarDate(d: { year: number; month: number; day: number }): void {
  const rolled = new Date(Date.UTC(2000, d.month - 1, d.day));
  rolled.setUTCFullYear(d.year);
  if (
    rolled.getUTCFullYear() !== d.year ||
    rolled.getUTCMonth() + 1 !== d.month ||
    rolled.getUTCDate() !== d.day
  ) {
    throw new Error(`존재하지 않는 날짜: ${d.year}-${d.month}-${d.day}`);
  }
}

export function buildChart(input: BirthInput, options: ChartOptions = DEFAULT_OPTIONS): Chart {
  const solarDate =
    input.calendar === '음력'
      ? lunarToSolar(input)
      : { year: input.year, month: input.month, day: input.day };
  assertRealSolarDate(solarDate);

  const timeKnown = input.hour !== undefined;
  // 시간을 모르면 정오로 잡는다. 날짜 경계에서 가장 멀어 일주가 흔들리지 않는다.
  const civil: WallClock = {
    ...solarDate,
    hour: input.hour ?? 12,
    minute: input.minute ?? 0,
  };

  const epochMs = civilToEpoch(civil);
  const apparent = epochToUtcWallClock(
    trueSolarEpoch(epochMs, {
      longitude: options.longitude,
      applyEquationOfTime: options.applyEquationOfTime,
    }),
  );
  const { year, month, day, hour } = pillarsAt(epochMs, options);

  return {
    year,
    month,
    day,
    hour: timeKnown ? hour : null,
    dayMaster: day.stem,
    gender: input.gender,
    epochMs,
    trueSolar: apparent,
    solarDate,
    timeKnown,
  };
}
