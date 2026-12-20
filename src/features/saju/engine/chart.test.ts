import { Solar } from 'lunar-typescript';
import { buildChart, solarToLunar, type ChartOptions } from './chart';
import { pillarHanja, pillarText } from './ganzhi';
import { ipchunOf } from './solarTerms';
import { dstOffsetMinutes } from './time';

/**
 * lunar-typescript 는 입력을 중국 표준시(UTC+8)로 읽고 경도 보정을 하지 않는다.
 * 우리 엔진을 경도 120도 + 균시차 없음으로 맞추면 진태양시가 정확히 CST 벽시계와
 * 같아지므로, 네 기둥 전부를 1:1로 대조할 수 있다.
 */
const CST_EQUIVALENT: ChartOptions = {
  dayBoundary: '23:00',
  applyEquationOfTime: false,
  longitude: 120,
};

/** KST 벽시계를 같은 순간의 CST 벽시계로 (1961-08-10 이후, 서머타임 없는 날짜 전용). */
function kstToCstWallClock(y: number, m: number, d: number, h: number, mi: number) {
  const shifted = new Date(Date.UTC(y, m - 1, d, h, mi) - 3_600_000);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
    h: shifted.getUTCHours(),
    mi: shifted.getUTCMinutes(),
  };
}

function libraryPillars(y: number, m: number, d: number, h: number, mi: number) {
  const c = kstToCstWallClock(y, m, d, h, mi);
  const eight = Solar.fromYmdHms(c.y, c.m, c.d, c.h, c.mi, 0).getLunar().getEightChar();
  // 유파 1 = 23시에 일주가 바뀐다. 우리 기본값(dayBoundary '23:00')과 같은 규칙.
  eight.setSect(1);
  return {
    year: eight.getYear(),
    month: eight.getMonth(),
    day: eight.getDay(),
    hour: eight.getTime(),
  };
}

describe('사주 원국 — 외부 구현과 교차 검증', () => {
  it('1962~2100 무작위 2000건에서 네 기둥이 모두 일치한다', () => {
    // 시드 고정 LCG. 실패를 재현할 수 있어야 한다.
    let seed = 20260914;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    const mismatches: string[] = [];

    for (let i = 0; i < 2000; i += 1) {
      const year = 1962 + Math.floor(rand() * 139);
      const month = 1 + Math.floor(rand() * 12);
      const day = 1 + Math.floor(rand() * 28);
      const hour = Math.floor(rand() * 24);
      const minute = Math.floor(rand() * 60);

      // 서머타임 구간은 이 대조에서 뺀다. 라이브러리는 한국 서머타임을 모르므로
      // 시주가 한 칸 어긋나는데, 그건 우리가 맞는 경우다. 별도 테스트가 따로 검증한다.
      if (dstOffsetMinutes({ year, month, day, hour, minute }) !== 0) continue;

      const chart = buildChart(
        { calendar: '양력', year, month, day, hour, minute, gender: '남' },
        CST_EQUIVALENT,
      );
      const expected = libraryPillars(year, month, day, hour, minute);
      const actual = {
        year: pillarHanja(chart.year),
        month: pillarHanja(chart.month),
        day: pillarHanja(chart.day),
        hour: chart.hour ? pillarHanja(chart.hour) : '',
      };

      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        mismatches.push(
          `${year}-${month}-${day} ${hour}:${minute} → ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`,
        );
      }
    }

    expect(mismatches.slice(0, 5)).toEqual([]);
  });
});

describe('경계 케이스', () => {
  it('입춘 직전은 전년, 직후는 당년 간지다', () => {
    const ipchun = ipchunOf(2026); // 2026-02-04 05:02:08 KST
    const before = buildChart({
      calendar: '양력', year: 2026, month: 2, day: 4, hour: 5, minute: 0, gender: '남',
    });
    const after = buildChart({
      calendar: '양력', year: 2026, month: 2, day: 4, hour: 6, minute: 0, gender: '남',
    });

    expect(before.epochMs).toBeLessThan(ipchun);
    expect(after.epochMs).toBeGreaterThan(ipchun);
    expect(pillarText(before.year)).toBe('을사'); // 2025년
    expect(pillarText(after.year)).toBe('병오'); // 2026년
  });

  it('일주 경계 설정이 23시대 출생을 가른다', () => {
    // 경도 135도 + 균시차 없음 = 진태양시가 벽시계와 같다. 경계 규칙만 따로 본다.
    const noShift: ChartOptions = { dayBoundary: '23:00', applyEquationOfTime: false, longitude: 135 };
    const at = (hour: number, minute: number, boundary: ChartOptions['dayBoundary']) =>
      pillarText(
        buildChart(
          { calendar: '양력', year: 2026, month: 9, day: 14, hour, minute, gender: '남' },
          { ...noShift, dayBoundary: boundary },
        ).day,
      );

    // 자시(23:00~) 안에서만 갈린다.
    expect(at(23, 30, '23:00')).not.toBe(at(23, 30, '00:00'));
    expect(at(22, 30, '23:00')).toBe(at(22, 30, '00:00'));
    expect(at(0, 30, '23:00')).toBe(at(0, 30, '00:00'));
  });

  it('경도·균시차 보정이 자시 진입 여부를 바꾼다', () => {
    // 서울은 벽시계보다 약 32분 이르다. 9월 중순 균시차는 +4분 남짓.
    const chart = buildChart({
      calendar: '양력', year: 2026, month: 9, day: 14, hour: 23, minute: 15, gender: '남',
    });

    expect(chart.trueSolar.hour).toBe(22);
    expect(chart.trueSolar.minute).toBeGreaterThanOrEqual(45);
    expect(chart.trueSolar.minute).toBeLessThanOrEqual(52);
    // 진태양시로는 아직 자시가 아니므로 술시(戌)여야 한다.
    expect(chart.hour?.branch).toBe('해');
  });

  it('서머타임 시행 연도는 시주가 한 시간 당겨진다', () => {
    // 1988-07-01 은 서머타임 시행 중. 벽시계 12:00 은 실제로는 표준시 11:00.
    const dst = buildChart({
      calendar: '양력', year: 1988, month: 7, day: 1, hour: 12, minute: 0, gender: '남',
    });
    const sameYearNoDst = buildChart({
      calendar: '양력', year: 1988, month: 12, day: 1, hour: 11, minute: 0, gender: '남',
    });

    expect(dst.trueSolar.hour).toBe(sameYearNoDst.trueSolar.hour);
  });

  it('1954~1961 은 표준시가 UTC+8:30 이라 진태양시가 30분 늦다', () => {
    const inOldOffset = buildChart({
      calendar: '양력', year: 1958, month: 3, day: 15, hour: 12, minute: 0, gender: '남',
    });
    const inCurrentOffset = buildChart({
      calendar: '양력', year: 1965, month: 3, day: 15, hour: 12, minute: 0, gender: '남',
    });

    const minutes = (c: typeof inOldOffset) => c.trueSolar.hour * 60 + c.trueSolar.minute;
    expect(minutes(inOldOffset) - minutes(inCurrentOffset)).toBe(30);
  });

  it('시간을 모르면 시주가 없고 나머지 세 기둥은 나온다', () => {
    const chart = buildChart({
      calendar: '양력', year: 1990, month: 5, day: 20, gender: '여',
    });

    expect(chart.hour).toBeNull();
    expect(chart.timeKnown).toBe(false);
    expect(pillarText(chart.year)).toBe('경오');
    expect(chart.dayMaster).toBeTruthy();
  });
});

describe('음력 입력', () => {
  it('음력을 양력으로 옮겨 계산한다', () => {
    const lunar = buildChart({
      calendar: '음력', year: 1990, month: 4, day: 26, hour: 10, minute: 0, gender: '남',
    });
    const asSolar = buildChart({
      calendar: '양력',
      year: lunar.solarDate.year, month: lunar.solarDate.month, day: lunar.solarDate.day,
      hour: 10, minute: 0, gender: '남',
    });

    expect(pillarText(lunar.day)).toBe(pillarText(asSolar.day));
  });

  it('윤달을 구분한다', () => {
    const normal = buildChart({
      calendar: '음력', year: 2025, month: 6, day: 1, hour: 10, minute: 0, gender: '남',
    });
    const leap = buildChart({
      calendar: '음력', year: 2025, month: 6, day: 1, isLeapMonth: true, hour: 10, minute: 0, gender: '남',
    });

    expect(normal.solarDate).not.toEqual(leap.solarDate);
    expect(leap.solarDate).toEqual({ year: 2025, month: 7, day: 25 });
  });

  it('양력→음력 변환이 왕복한다', () => {
    const back = solarToLunar(2025, 7, 25);
    expect(back).toEqual({ year: 2025, month: 6, day: 1, isLeapMonth: true });
  });
});

describe('존재하지 않는 양력 날짜', () => {
  const base = { calendar: '양력', gender: '남', hour: 12, minute: 0 } as const;

  it('2월 31일은 예외 — Date 가 조용히 3월로 굴리면 네 기둥이 전부 틀린다', () => {
    expect(() => buildChart({ ...base, year: 2000, month: 2, day: 31 })).toThrow();
  });

  it('4월 31일도 예외', () => {
    expect(() => buildChart({ ...base, year: 2001, month: 4, day: 31 })).toThrow();
  });

  it('평년 2월 29일은 예외, 윤년 2월 29일은 통과', () => {
    expect(() => buildChart({ ...base, year: 2001, month: 2, day: 29 })).toThrow();
    expect(() => buildChart({ ...base, year: 2000, month: 2, day: 29 })).not.toThrow();
  });

  it('1900년은 윤년이 아니다 (그레고리력 100년 규칙)', () => {
    expect(() => buildChart({ ...base, year: 1900, month: 2, day: 29 })).toThrow();
  });
});
