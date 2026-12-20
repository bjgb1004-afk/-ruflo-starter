import {
  ipchunOf,
  nextMajorTerm,
  previousMajorTerm,
  sajuYear,
} from './solarTerms';
import { epochToUtcWallClock } from './time';

const KST = 9 * 3_600_000;

function kst(epochMs: number): string {
  const w = epochToUtcWallClock(epochMs + KST);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${w.year}-${p(w.month)}-${p(w.day)} ${p(w.hour)}:${p(w.minute)}:${p(w.second)}`;
}

describe('절기 시각', () => {
  // 한국천문연구원 공표 입춘 시각(KST)과 대조한다.
  it.each([
    [2024, '2024-02-04 17:27:07'],
    [2025, '2025-02-03 23:10:28'],
    [2026, '2026-02-04 05:02:08'],
  ])('%i년 입춘', (year, expected) => {
    expect(kst(ipchunOf(year))).toBe(expected);
  });

  it('1900~2100 전 구간에서 입춘을 찾는다', () => {
    for (let year = 1900; year <= 2100; year += 1) {
      const at = ipchunOf(year);
      const w = epochToUtcWallClock(at + KST);

      expect(w.year).toBe(year);
      expect(w.month).toBe(2);
      expect(w.day).toBeGreaterThanOrEqual(3);
      expect(w.day).toBeLessThanOrEqual(5);
    }
  });
});

describe('12절 탐색', () => {
  it('절기 시각 직전과 직후를 정확히 가른다', () => {
    const ipchun2026 = ipchunOf(2026);

    expect(previousMajorTerm(ipchun2026 - 1000).name).toBe('소한');
    expect(previousMajorTerm(ipchun2026).name).toBe('입춘');
    expect(previousMajorTerm(ipchun2026 + 1000).name).toBe('입춘');
  });

  it('다음 절을 찾는다', () => {
    const ipchun2026 = ipchunOf(2026);
    const next = nextMajorTerm(ipchun2026 + 1000);

    expect(next.name).toBe('경칩');
    expect(next.epochMs).toBeGreaterThan(ipchun2026);
  });

  it('연속한 12절 사이 간격은 28~32일이다', () => {
    let cursor = ipchunOf(2020);
    for (let i = 0; i < 60; i += 1) {
      const next = nextMajorTerm(cursor + 1000);
      const days = (next.epochMs - cursor) / 86_400_000;

      expect(days).toBeGreaterThan(28);
      expect(days).toBeLessThan(32);
      cursor = next.epochMs;
    }
  });
});

describe('사주 연도', () => {
  it('입춘 전에 태어나면 전년으로 본다', () => {
    const ipchun2026 = ipchunOf(2026);

    expect(sajuYear(ipchun2026 - 60_000)).toBe(2025);
    expect(sajuYear(ipchun2026)).toBe(2026);
    expect(sajuYear(ipchun2026 + 60_000)).toBe(2026);
  });

  it('1월 1일은 항상 전년 사주다', () => {
    for (const year of [1950, 1987, 2000, 2026]) {
      expect(sajuYear(Date.UTC(year, 0, 1, 3, 0, 0))).toBe(year - 1);
    }
  });

  it('12월 31일은 항상 당년 사주다', () => {
    for (const year of [1950, 1987, 2000, 2026]) {
      expect(sajuYear(Date.UTC(year, 11, 31, 3, 0, 0))).toBe(year);
    }
  });
});
