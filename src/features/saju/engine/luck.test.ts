import { buildChart, type BirthInput } from './chart';
import { pillarText, stemPolarity } from './ganzhi';
import {
  ageAt,
  currentMajorLuck,
  luckAt,
  luckDirection,
  luckStartAge,
  majorLuckCycles,
} from './luck';
import { civilToEpoch } from './time';

const MALE: BirthInput = {
  calendar: '양력', year: 1990, month: 5, day: 20, hour: 14, minute: 30, gender: '남',
};

describe('대운 방향', () => {
  it('년간이 양인 남자는 순행, 여자는 역행', () => {
    // 1990년 = 경오년, 경은 양간.
    const male = buildChart(MALE);
    const female = buildChart({ ...MALE, gender: '여' });

    expect(stemPolarity(male.year.stem)).toBe('양');
    expect(luckDirection(male)).toBe('순행');
    expect(luckDirection(female)).toBe('역행');
  });

  it('년간이 음이면 남녀가 뒤집힌다', () => {
    // 1991년 = 신미년, 신은 음간.
    const male = buildChart({ ...MALE, year: 1991 });
    const female = buildChart({ ...MALE, year: 1991, gender: '여' });

    expect(stemPolarity(male.year.stem)).toBe('음');
    expect(luckDirection(male)).toBe('역행');
    expect(luckDirection(female)).toBe('순행');
  });
});

describe('대운수', () => {
  it('절입 직후에 태어난 순행은 대운수가 크다', () => {
    // 입춘 직후 출생 + 순행 = 다음 절입(경칩)까지 약 30일 = 10 근처.
    const chart = buildChart({
      calendar: '양력', year: 1990, month: 2, day: 5, hour: 12, minute: 0, gender: '남',
    });
    expect(luckDirection(chart)).toBe('순행');
    expect(luckStartAge(chart)).toBeGreaterThanOrEqual(8);
    expect(luckStartAge(chart)).toBeLessThanOrEqual(10);
  });

  it('대운수는 1 이상 10 이하다', () => {
    let seed = 5;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    for (let i = 0; i < 500; i += 1) {
      const chart = buildChart({
        calendar: '양력',
        year: 1950 + Math.floor(rand() * 76),
        month: 1 + Math.floor(rand() * 12),
        day: 1 + Math.floor(rand() * 28),
        hour: Math.floor(rand() * 24),
        minute: 0,
        gender: rand() < 0.5 ? '남' : '여',
      });

      const age = luckStartAge(chart);
      expect(age).toBeGreaterThanOrEqual(1);
      expect(age).toBeLessThanOrEqual(10);
    }
  });
});

describe('대운 목록', () => {
  it('첫 항목은 대운 이전 구간이고 월주를 쓴다', () => {
    const chart = buildChart(MALE);
    const cycles = majorLuckCycles(chart);

    expect(cycles[0].isBeforeFirstLuck).toBe(true);
    expect(pillarText(cycles[0].pillar)).toBe(pillarText(chart.month));
    expect(cycles[0].startAge).toBe(0);
  });

  it('대운은 10년씩 끊기고 빈틈이 없다', () => {
    const cycles = majorLuckCycles(buildChart(MALE));

    for (let i = 1; i < cycles.length; i += 1) {
      expect(cycles[i].startAge).toBe(cycles[i - 1].endAge + 1);
      expect(cycles[i].endAge - cycles[i].startAge).toBe(9);
    }
  });

  it('순행은 월주에서 한 칸씩 앞으로 간다', () => {
    const chart = buildChart(MALE); // 월주 신사
    const cycles = majorLuckCycles(chart);

    expect(pillarText(chart.month)).toBe('신사');
    expect(pillarText(cycles[1].pillar)).toBe('임오');
    expect(pillarText(cycles[2].pillar)).toBe('계미');
  });

  it('역행은 뒤로 간다', () => {
    const chart = buildChart({ ...MALE, gender: '여' });
    const cycles = majorLuckCycles(chart);

    expect(pillarText(chart.month)).toBe('신사');
    expect(pillarText(cycles[1].pillar)).toBe('경진');
    expect(pillarText(cycles[2].pillar)).toBe('기묘');
  });
});

describe('나이와 현재 대운', () => {
  it('생일 전날과 당일에서 만 나이가 갈린다', () => {
    const chart = buildChart(MALE); // 1990-05-20
    const before = civilToEpoch({ year: 2026, month: 5, day: 19, hour: 12, minute: 0 });
    const onBirthday = civilToEpoch({ year: 2026, month: 5, day: 20, hour: 12, minute: 0 });

    expect(ageAt(chart, before)).toBe(35);
    expect(ageAt(chart, onBirthday)).toBe(36);
  });

  it('현재 나이가 속한 대운을 고른다', () => {
    const chart = buildChart(MALE);
    const at = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });
    const current = currentMajorLuck(chart, at);
    const age = ageAt(chart, at);

    expect(age).toBeGreaterThanOrEqual(current.startAge);
    expect(age).toBeLessThanOrEqual(current.endAge);
  });

  it('아주 어린 나이는 대운 이전 구간에 잡힌다', () => {
    const chart = buildChart({ ...MALE, year: 2025 });
    const at = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });

    expect(currentMajorLuck(chart, at).isBeforeFirstLuck).toBe(true);
  });
});

describe('운 스냅샷', () => {
  it('세운·월운·일운이 그 시점의 기둥과 같다', () => {
    const chart = buildChart(MALE);
    const at = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });
    const snapshot = luckAt(chart, at);

    // 2026년은 병오년. 9월 14일은 백로(9/7) 이후라 유월.
    expect(pillarText(snapshot.year)).toBe('병오');
    expect(snapshot.month.branch).toBe('유');
    expect(snapshot.day).toBeTruthy();
  });

  it('연말과 연초 사이 입춘에서 세운이 바뀐다', () => {
    const chart = buildChart(MALE);
    const beforeIpchun = civilToEpoch({ year: 2026, month: 2, day: 4, hour: 4, minute: 0 });
    const afterIpchun = civilToEpoch({ year: 2026, month: 2, day: 4, hour: 6, minute: 0 });

    expect(pillarText(luckAt(chart, beforeIpchun).year)).toBe('을사');
    expect(pillarText(luckAt(chart, afterIpchun).year)).toBe('병오');
  });
});
