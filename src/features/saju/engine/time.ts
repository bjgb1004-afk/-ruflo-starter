/**
 * 시간 보정 — 사주 계산의 토대.
 *
 * 사용자가 아는 것은 "출생증명서에 적힌 벽시계 시각"이다. 여기서 절대 시각(epoch)을
 * 얻으려면 그 날짜에 실제로 시행 중이던 한국 표준시와 서머타임을 되돌려야 하고,
 * 시주(時柱)를 뽑으려면 다시 출생지 경도의 진태양시로 옮겨야 한다.
 *
 * 이 파일은 그 두 변환만 담당한다. 간지 산술은 ganzhi.ts.
 */

import birthPlaces from './data/birthPlaces.json';

/** 벽시계 시각. 어느 시간대인지는 문맥이 정한다. */
export type WallClock = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second?: number;
};

/**
 * 한국 표준시 시행 이력.
 *
 * 1954-1961 구간을 빠뜨리면 그 시기 출생자의 시주가 통째로 30분 밀린다.
 * 지금 60-70대이고, 이 앱은 가족 등록이 핵심 기능이라 반드시 필요하다.
 *
 * offsetMinutes 는 UTC 대비 분. 각 구간은 [시작, 다음 구간 시작) 이다.
 */
const STANDARD_OFFSET_HISTORY: { from: string; offsetMinutes: number }[] = [
  { from: '1908-04-01', offsetMinutes: 510 }, // UTC+8:30, 127.5°E
  { from: '1912-01-01', offsetMinutes: 540 }, // UTC+9,    135°E
  { from: '1954-03-21', offsetMinutes: 510 }, // UTC+8:30, 127.5°E
  { from: '1961-08-10', offsetMinutes: 540 }, // UTC+9,    135°E (현재)
];

/**
 * 한국 서머타임 시행 구간. [시작, 종료) — 종료일 당일은 표준시로 돌아간 것으로 본다.
 *
 * 1987-1988 구간이 특히 중요하다. 해당 출생자가 현재 앱의 핵심 사용 연령대다.
 */
const DST_PERIODS: { start: string; end: string }[] = [
  { start: '1948-06-01', end: '1948-09-13' },
  { start: '1949-04-03', end: '1949-09-11' },
  { start: '1950-04-01', end: '1950-09-10' },
  { start: '1951-05-06', end: '1951-09-09' },
  { start: '1955-05-05', end: '1955-09-09' },
  { start: '1956-05-20', end: '1956-09-30' },
  { start: '1957-05-05', end: '1957-09-22' },
  { start: '1958-05-04', end: '1958-09-21' },
  { start: '1959-05-03', end: '1959-09-20' },
  { start: '1960-05-01', end: '1960-09-18' },
  { start: '1987-05-10', end: '1987-10-11' },
  { start: '1988-05-08', end: '1988-10-09' },
];

/** 'YYYY-MM-DD' 를 비교 가능한 정수 YYYYMMDD 로. */
function dateKey(iso: string): number {
  return Number(iso.replace(/-/g, ''));
}

function wallClockKey(w: WallClock): number {
  return w.year * 10000 + w.month * 100 + w.day;
}

const OFFSET_HISTORY_KEYS = STANDARD_OFFSET_HISTORY.map((entry) => ({
  key: dateKey(entry.from),
  offsetMinutes: entry.offsetMinutes,
}));

const DST_KEYS = DST_PERIODS.map((period) => ({
  start: dateKey(period.start),
  end: dateKey(period.end),
}));

/** 해당 날짜에 시행 중이던 한국 표준시 오프셋(분). */
export function standardOffsetMinutes(when: WallClock): number {
  const key = wallClockKey(when);
  let offset = OFFSET_HISTORY_KEYS[0].offsetMinutes;
  for (const entry of OFFSET_HISTORY_KEYS) {
    if (key >= entry.key) offset = entry.offsetMinutes;
  }
  return offset;
}

/** 해당 날짜에 서머타임이 시행 중이었으면 60, 아니면 0. */
export function dstOffsetMinutes(when: WallClock): number {
  const key = wallClockKey(when);
  return DST_KEYS.some((p) => key >= p.start && key < p.end) ? 60 : 0;
}

/**
 * 출생증명서의 벽시계 시각 → 절대 시각(epoch ms).
 *
 * 시스템 시간대에 의존하지 않는다. 엔진은 어느 기기에서 돌려도 같은 결과를 내야 한다.
 */
export function civilToEpoch(when: WallClock): number {
  const utcMs = Date.UTC(
    when.year,
    when.month - 1,
    when.day,
    when.hour,
    when.minute,
    when.second ?? 0,
  );
  const offset = standardOffsetMinutes(when) + dstOffsetMinutes(when);
  return utcMs - offset * 60_000;
}

/** 절대 시각 → UTC 벽시계. 진태양시를 읽을 때도 이걸 쓴다. */
export function epochToUtcWallClock(epochMs: number): Required<WallClock> {
  const d = new Date(epochMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/**
 * 균시차(Equation of Time), 분 단위. 진태양시 - 평균태양시.
 *
 * ponytail: 오차 약 ±30초의 근사식. 균시차 자체가 ±16분짜리 미세 보정이고
 * 적용 여부부터 유파가 갈리는 항목이라 이 정밀도로 충분하다.
 * 초 단위 정확도가 필요해지면 Meeus 25장 식으로 교체.
 */
export function equationOfTimeMinutes(epochMs: number): number {
  const dayOfYear = Math.floor((epochMs - Date.UTC(new Date(epochMs).getUTCFullYear(), 0, 1)) / 86_400_000) + 1;
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

export type TrueSolarOptions = {
  /** 출생지 경도(동경 양수). 서울 126.994 */
  longitude: number;
  /** 균시차 적용 여부. 유파가 갈리는 지점이라 설정으로 노출한다. */
  applyEquationOfTime: boolean;
};

/**
 * 절대 시각 → 진태양시 벽시계.
 *
 * 반환값을 UTC 로 읽으면 그게 진태양시다. 즉 `epochToUtcWallClock(trueSolarEpoch(...))`.
 * 시주와 일주 경계 판정에만 쓴다. 년주·월주는 절기와 절대 시각으로 비교하므로 보정하지 않는다.
 */
export function trueSolarEpoch(epochMs: number, options: TrueSolarOptions): number {
  const longitudeMinutes = options.longitude * 4;
  const eot = options.applyEquationOfTime ? equationOfTimeMinutes(epochMs) : 0;
  return epochMs + (longitudeMinutes + eot) * 60_000;
}

/**
 * 출생지 경도. 전국 시·군 전부가 들어 있다(광역시는 구를 합쳐 하나).
 *
 * 주요 도시 16곳만 손으로 골라 두었더니 문경에서 태어난 사람이 고를 자리가 없었다.
 * 목록을 통계청 시군구 경계에서 통째로 뽑아 `tools/make_birth_places.py` 로 만든다 —
 * 빠진 곳을 하나씩 끼워 넣는 방식은 다음 사람에게 또 터진다.
 */
export const BIRTH_PLACES: { name: string; longitude: number }[] = birthPlaces;

/** 저장된 경도로 지역 이름을 되찾는다. 경계 데이터가 갱신돼 경도가 미세하게
 *  움직여도 고른 지역이 유지되도록 정확히 같은 값이 아니라 가장 가까운 곳을 쓴다. */
export function nearestBirthPlace(longitude: number): string {
  return BIRTH_PLACES.reduce((a, b) =>
    Math.abs(a.longitude - longitude) <= Math.abs(b.longitude - longitude) ? a : b,
  ).name;
}

export const DEFAULT_LONGITUDE = 126.994; // 서울
