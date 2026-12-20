/**
 * 한국 음력(KASI 기준) 변환.
 *
 * ## 왜 따로 만들었나
 *
 * `lunar-typescript` 는 중국 역법이다. 음력의 초하루는 **삭(朔, 달이 완전히 가려지는
 * 순간)이 들어 있는 날**인데, "그 날"을 어느 표준시로 자르느냐가 나라마다 다르다.
 * 중국은 UTC+8, 한국은 UTC+9 — **딱 한 시간 차이**다.
 *
 * 평소엔 아무 문제가 없다. 그런데 삭이 밤 11시에서 자정 사이에 들면, 중국에선 그날이
 * 초하루지만 한국에선 이미 날짜가 넘어가 다음 날이 초하루가 된다. 2026년이 그랬다:
 *
 *     삭 = 중국시각 2026-10-10 23:50 = 한국시각 2026-10-11 00:50
 *     → 중국 음력 9월 1일 = 10월 10일 / 한국 음력 9월 1일 = 10월 11일
 *
 * 2026년 한 해에만 열두 달 중 한 달이 이렇다. "한 세기에 며칠" 수준이 아니다.
 *
 * ## 왜 이게 중요한가
 *
 * 음력으로 생일을 입력한 사람의 양력 날짜가 하루 틀리면 **일주(日柱)가 통째로 다른
 * 간지가 된다.** 일간은 사주 해석의 기준점이라 오늘의 운세·궁합·만세력이 전부 다른
 * 사람 것으로 나간다. 손없는날도 음력 끝자리로 정해지므로 같이 밀린다.
 *
 * ## 어떻게 고쳤나
 *
 * 데이터를 밖에서 받아오지 않는다. 라이브러리가 이미 삭 시각을 천문 계산으로 구하고
 * 있고(`ShouXingUtil.shuoHigh`), 거기에 중국 표준시 보정(+8시간)이 들어가 있다.
 * **한 시간만 더하면 한국 표준시가 된다.** 달의 구성(몇 번째 달이 윤달인가, 열두 달인가
 * 열세 달인가)은 라이브러리 것을 그대로 쓰고, 초하루 날짜만 다시 자른다.
 *
 * 한국천문연구원 공표 2026년 열두 달 초하루와 대조해 12/12 일치를 확인했다
 * (`tests/koreanLunar.test.ts`).
 *
 * ponytail: 윤달이 어느 달에 붙는지(무중치윤법)는 중기(中氣) 시각으로 정해지므로
 * 원칙적으로는 그것도 한국 시각으로 다시 판정해야 한다. 중기가 자정 근처에 걸리면서
 * 동시에 윤달 위치까지 바뀌는 경우는 훨씬 드물어 지금은 라이브러리 판정을 그대로 쓴다.
 * 실제 불일치가 보고되면 그때 중기도 옮긴다.
 */
import { LunarYear, Solar, ShouXingUtil } from 'lunar-typescript';

/** 한국 표준시는 중국 표준시보다 한 시간 빠르다. 이 한 시간이 전부다. */
const KST_OFFSET_DAYS = 1 / 24;

/** 삭 주기(일). 어느 삭인지 번호를 매길 때만 쓴다. */
const SYNODIC_MONTH = 29.5306;

/** 라이브러리가 삭 번호를 셀 때 쓰는 기준값들. `calcShuo` 구현과 같아야 한다. */
const SHUO_EPOCH_JD = 2451551;
const SHUO_SEARCH_PAD = 14;

/** 절기(중기) 쪽 기준값. `calcQi` 구현과 같아야 한다. */
const QI_EPOCH_JD = 2451259;
const QI_SEARCH_PAD = 7;
const TROPICAL_YEAR = 365.2422;

export type KoreanLunarDate = {
  year: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
};

type LunarMonthSpan = {
  year: number;
  month: number;
  isLeapMonth: boolean;
  /** 초하루 — J2000 기준 정수 날짜 번호 */
  firstDay: number;
};

/** 양력 날짜 → J2000 기준 정수 날짜 번호. 시각은 버리고 날짜만 센다. */
function dayNumberOf(year: number, month: number, day: number): number {
  return Math.floor(Solar.fromYmd(year, month, day).getJulianDay() - Solar.J2000 + 0.5);
}

function solarOfDayNumber(dayNumber: number): { year: number; month: number; day: number } {
  const solar = Solar.fromJulianDay(dayNumber + Solar.J2000 - 0.5);
  return { year: solar.getYear(), month: solar.getMonth(), day: solar.getDay() };
}

/**
 * 중국 기준 초하루를 한국 기준 초하루로 옮긴다.
 *
 * 그 달의 삭이 정확히 언제였는지 다시 구해서, 한국 시각으로 어느 날에 드는지 본다.
 * 결과는 그대로이거나 하루 뒤다.
 */
/**
 * 중국 기준 날짜를 한국 기준으로 옮긴다. 그대로이거나 하루 뒤다.
 *
 * **가드가 핵심이다.** 라이브러리는 1959년 이전 구간에서 천문 공식이 아니라 당시
 * 실제로 반포된 역법을 적은 **역사 표**를 쓴다. 그 구간에서 공식 값을 들이대면
 * 역사와 어긋난다(1900~2100 사이 1914·1916·1920년의 3개 달이 그렇다).
 * 그래서 **공식과 라이브러리 값이 다르면 손대지 않는다** — 표를 믿는다.
 */
function koreanDayOf(chinaDay: number, preciseChinaTime: number): number {
  if (Math.floor(preciseChinaTime + 0.5) !== chinaDay) return chinaDay;
  return Math.floor(preciseChinaTime + KST_OFFSET_DAYS + 0.5);
}

/** 그 삭의 정확한 시각(중국 표준시, 반올림 전). */
function shuoTimeAt(dayFromJ2000: number): number {
  const absolute = dayFromJ2000 + Solar.J2000;
  const index = Math.floor((absolute + SHUO_SEARCH_PAD - SHUO_EPOCH_JD) / SYNODIC_MONTH);
  return ShouXingUtil.shuoHigh(index * Math.PI * 2);
}

/** 그 절기(중기 포함)의 정확한 시각(중국 표준시, 반올림 전). */
function qiTimeAt(dayFromJ2000: number): number {
  const absolute = dayFromJ2000 + Solar.J2000;
  const index = Math.floor(((absolute + QI_SEARCH_PAD - QI_EPOCH_JD) / TROPICAL_YEAR) * 24);
  return ShouXingUtil.qiHigh((index * Math.PI) / 12);
}

function koreanFirstDay(chinaFirstJulianDay: number): number {
  const chinaDay = Math.round(chinaFirstJulianDay - Solar.J2000);
  return koreanDayOf(chinaDay, shuoTimeAt(chinaDay));
}

/**
 * 윤달이 몇 번째 달에 붙는가 — 무중치윤법(無中置閏).
 *
 * 동지가 든 달부터 세어, **중기(中氣)가 하나도 안 든 첫 달**이 윤달이다. 그런데
 * "중기가 그 달 안에 들었나"는 날짜 비교라서, 삭과 중기 중 하나라도 한국 시각에서
 * 하루 밀리면 판정이 통째로 뒤집힌다. 실제로 그런 해가 있다:
 *
 *     2012년 — 중국 윤4월 / **한국 윤3월**
 *     2017년 — 중국 윤6월 / **한국 윤5월**
 *
 * 둘 다 한국천문연구원 공표값이 한국 쪽이다. 16은 "그 해에 윤달이 없다"는 뜻이다.
 *
 * ponytail: 라이브러리에는 일반 규칙이 안 통하는 해를 따로 적어둔 예외 목록이 있는데
 * 비공개라 읽을 수 없다. 그래서 이 함수의 중국 기준 결과가 라이브러리의 실제 윤달과
 * 어긋나면(= 예외가 적용된 해면) 손대지 않고 라이브러리를 따른다. 아래 호출부 참고.
 */
function genericLeapIndex(lunarYear: number, useKorean: boolean): number {
  const seed = Math.floor((lunarYear - 2000) * 365.2422 + 180);
  let w = Math.floor((seed - 355 + 183) / TROPICAL_YEAR) * TROPICAL_YEAR + 355;
  if (ShouXingUtil.calcQi(w) > seed) w -= TROPICAL_YEAR;

  const qi: number[] = [];
  for (let i = 0; i < 26; i += 1) {
    const china = ShouXingUtil.calcQi(w + 15.2184 * i);
    qi.push(useKorean ? koreanDayOf(china, qiTimeAt(china)) : china);
  }

  let shuoSeed = ShouXingUtil.calcShuo(qi[0]);
  if (shuoSeed > qi[0]) shuoSeed -= 29.53;

  const shuo: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    const china = ShouXingUtil.calcShuo(shuoSeed + SYNODIC_MONTH * i);
    shuo.push(useKorean ? koreanDayOf(china, shuoTimeAt(china)) : china);
  }

  if (shuo[13] > qi[24]) return 16; // 윤달 없는 해
  let i = 1;
  while (shuo[i + 1] > qi[2 * i] && i < 13) i += 1;
  return i;
}

/**
 * 한국 기준으로 윤달 자리를 옮긴다.
 *
 * 라이브러리가 준 달 목록을 그대로 쓰되, 윤달이 한 칸 앞뒤로 움직여야 하면 그만큼만
 * 옮기고 번호를 다시 매긴다(윤달은 바로 앞 달의 번호를 물려받는다).
 * 예외 목록이 적용된 해이거나 움직일 자리가 없으면 라이브러리 판정을 그대로 둔다.
 */
function relocateLeapMonth(lunarYear: number, spans: LunarMonthSpan[]): LunarMonthSpan[] {
  const shift = genericLeapIndex(lunarYear, true) - genericLeapIndex(lunarYear, false);
  if (shift !== -1 && shift !== 1) return spans;

  const current = spans.findIndex((m) => m.isLeapMonth);
  const moved = current + shift;
  if (current < 0 || moved < 1 || moved >= spans.length) return spans;

  let next = spans[0].month;
  return spans.map((span, index) => {
    if (index === moved) return { ...span, month: next - 1, isLeapMonth: true };
    const result = { ...span, month: next, isLeapMonth: false };
    next += 1;
    return result;
  });
}

const monthCache = new Map<number, LunarMonthSpan[]>();

function monthsOfLunarYear(lunarYear: number): LunarMonthSpan[] {
  const cached = monthCache.get(lunarYear);
  if (cached) return cached;

  const spans = LunarYear.fromYear(lunarYear)
    .getMonthsInYear()
    .map((month) => ({
      year: month.getYear(),
      month: Math.abs(month.getMonth()),
      isLeapMonth: month.isLeap(),
      firstDay: koreanFirstDay(month.getFirstJulianDay()),
    }))
    .sort((a, b) => a.firstDay - b.firstDay);

  const adjusted = relocateLeapMonth(lunarYear, spans);
  monthCache.set(lunarYear, adjusted);
  return adjusted;
}

/** 찾는 날짜가 걸칠 수 있는 달들. 연초·연말을 위해 앞뒤 해까지 본다. */
function candidateMonths(lunarYear: number): LunarMonthSpan[] {
  return [
    ...monthsOfLunarYear(lunarYear - 1),
    ...monthsOfLunarYear(lunarYear),
    ...monthsOfLunarYear(lunarYear + 1),
  ].sort((a, b) => a.firstDay - b.firstDay);
}

/** 양력 → 한국 음력. */
export function solarToKoreanLunar(year: number, month: number, day: number): KoreanLunarDate {
  const target = dayNumberOf(year, month, day);
  const months = candidateMonths(year);

  // 초하루가 찾는 날짜를 넘지 않는 달 중 가장 늦은 것.
  let found: LunarMonthSpan | null = null;
  for (const span of months) {
    if (span.firstDay > target) break;
    found = span;
  }
  if (!found) {
    throw new Error(`한국 음력 변환 범위를 벗어났습니다: ${year}-${month}-${day}`);
  }

  return {
    year: found.year,
    month: found.month,
    day: target - found.firstDay + 1,
    isLeapMonth: found.isLeapMonth,
  };
}

/** 한국 음력 → 양력. */
export function koreanLunarToSolar(date: KoreanLunarDate): {
  year: number;
  month: number;
  day: number;
} {
  const wantLeap = date.isLeapMonth === true;
  const span = monthsOfLunarYear(date.year).find(
    (m) => m.month === date.month && m.isLeapMonth === wantLeap,
  );
  if (!span) {
    const what = wantLeap ? `윤${date.month}월` : `${date.month}월`;
    throw new Error(`${date.year}년에는 음력 ${what}이 없습니다`);
  }
  return solarOfDayNumber(span.firstDay + date.day - 1);
}

/** 그 음력 달이 며칠까지 있는가. 큰달 30일, 작은달 29일. */
export function koreanLunarMonthDays(
  year: number,
  month: number,
  isLeapMonth = false,
): number {
  const all = candidateMonths(year);
  const index = all.findIndex(
    (m) => m.year === year && m.month === month && m.isLeapMonth === isLeapMonth,
  );
  if (index < 0 || index + 1 >= all.length) {
    throw new Error(`${year}년 음력 ${month}월의 길이를 구할 수 없습니다`);
  }
  return all[index + 1].firstDay - all[index].firstDay;
}

/** 음력 날짜에 해당하는 양력 날짜. 그 달에 없는 날짜는 마지막 날로 당긴다. */
export function koreanLunarToSolarClamped(date: KoreanLunarDate): {
  year: number;
  month: number;
  day: number;
} {
  const limit = koreanLunarMonthDays(date.year, date.month, date.isLeapMonth);
  return koreanLunarToSolar({ ...date, day: Math.min(date.day, limit) });
}
