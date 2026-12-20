/**
 * 절기(節氣) 시각 제공자.
 *
 * 태양 황경 계산(VSOP87)은 직접 구현하지 않고 lunar-typescript 에 위임한다.
 * 검증: 라이브러리 값 +1시간(KST)이 KASI 공표 입춘 시각과 초 단위로 일치한다.
 * (2024-02-04 17:27:07 / 2025-02-03 23:10:28 / 2026-02-04 05:02:08)
 *
 * 라이브러리는 입력 벽시계를 중국 표준시(UTC+8)로 해석한다. 이 파일이 그 경계를
 * 흡수해서, 바깥에는 절대 시각(epoch ms)만 노출한다.
 */
import { Solar } from 'lunar-typescript';

const CST_OFFSET_MS = 8 * 3_600_000;

/** 24절기 한글 이름. */
export type TermName =
  | '입춘' | '우수' | '경칩' | '춘분' | '청명' | '곡우'
  | '입하' | '소만' | '망종' | '하지' | '소서' | '대서'
  | '입추' | '처서' | '백로' | '추분' | '한로' | '상강'
  | '입동' | '소설' | '대설' | '동지' | '소한' | '대한';

const CHINESE_TO_KOREAN: Record<string, TermName> = {
  立春: '입춘', 雨水: '우수', 惊蛰: '경칩', 春分: '춘분', 清明: '청명', 谷雨: '곡우',
  立夏: '입하', 小满: '소만', 芒种: '망종', 夏至: '하지', 小暑: '소서', 大暑: '대서',
  立秋: '입추', 处暑: '처서', 白露: '백로', 秋分: '추분', 寒露: '한로', 霜降: '상강',
  立冬: '입동', 小雪: '소설', 大雪: '대설', 冬至: '동지', 小寒: '소한', 大寒: '대한',
};

/**
 * 12절(節) — 월(月)이 바뀌는 절기. 나머지 12개는 중기(中氣)라 월주를 가르지 않는다.
 * 순서는 인월(寅月)부터.
 */
export const MAJOR_TERMS: TermName[] = [
  '입춘', '경칩', '청명', '입하', '망종', '소서',
  '입추', '백로', '한로', '입동', '대설', '소한',
];

export type TermMoment = { name: TermName; epochMs: number };

function lunarAt(epochMs: number) {
  // epoch 를 중국 표준시 벽시계로 바꿔서 넘긴다. 시스템 시간대에 의존하지 않는다.
  const cst = new Date(epochMs + CST_OFFSET_MS);
  return Solar.fromYmdHms(
    cst.getUTCFullYear(),
    cst.getUTCMonth() + 1,
    cst.getUTCDate(),
    cst.getUTCHours(),
    cst.getUTCMinutes(),
    cst.getUTCSeconds(),
  ).getLunar();
}

function toMoment(jieQi: { getName(): string; getSolar(): { toYmdHms(): string } }): TermMoment {
  const chinese = jieQi.getName();
  const korean = CHINESE_TO_KOREAN[chinese];
  if (!korean) throw new Error(`알 수 없는 절기 이름: ${chinese}`);

  const solar = jieQi.getSolar();
  const [date, time] = solar.toYmdHms().split(' ');
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi, s] = time.split(':').map(Number);

  return { name: korean, epochMs: Date.UTC(y, m - 1, d, h, mi, s) - CST_OFFSET_MS };
}

/** 주어진 시각 이전(같으면 포함)의 가장 가까운 12절. 월주를 가르는 기준이다. */
export function previousMajorTerm(epochMs: number): TermMoment {
  return toMoment(lunarAt(epochMs).getPrevJie());
}

/** 주어진 시각 이후의 가장 가까운 12절. 대운수 계산에 쓴다. */
export function nextMajorTerm(epochMs: number): TermMoment {
  return toMoment(lunarAt(epochMs).getNextJie());
}

/** 주어진 시각 이전의 가장 가까운 절기(절·중기 구분 없음). */
export function previousTerm(epochMs: number): TermMoment {
  return toMoment(lunarAt(epochMs).getPrevJieQi());
}

/** 주어진 시각 이후의 가장 가까운 절기(절·중기 구분 없음). */
export function nextTerm(epochMs: number): TermMoment {
  return toMoment(lunarAt(epochMs).getNextJieQi());
}

/** 해당 시각이 속한 사주상의 연도. 입춘 전이면 전년이다. */
export function sajuYear(epochMs: number): number {
  const cst = new Date(epochMs + CST_OFFSET_MS);
  const calendarYear = cst.getUTCFullYear();
  const ipchun = ipchunOf(calendarYear);
  return epochMs < ipchun ? calendarYear - 1 : calendarYear;
}

/** 특정 연도의 입춘 시각. */
export function ipchunOf(year: number): number {
  // 2월 4일 언저리에서 앞뒤로 찾는다. 입춘은 항상 2/3~2/5 사이다.
  const probe = Date.UTC(year, 1, 6) - CST_OFFSET_MS;
  const prev = previousMajorTerm(probe);
  if (prev.name !== '입춘') throw new Error(`입춘 탐색 실패: ${year} -> ${prev.name}`);
  return prev.epochMs;
}
