import {
  BIRTH_PLACES,
  DEFAULT_LONGITUDE,
  civilToEpoch,
  dstOffsetMinutes,
  epochToUtcWallClock,
  nearestBirthPlace,
  standardOffsetMinutes,
  trueSolarEpoch,
} from './time';

const KST = 9 * 3_600_000;

/** epoch 를 KST 벽시계 문자열로. 테스트 가독성용. */
function kst(epochMs: number): string {
  const w = epochToUtcWallClock(epochMs + KST);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${w.year}-${p(w.month)}-${p(w.day)} ${p(w.hour)}:${p(w.minute)}:${p(w.second)}`;
}

describe('한국 표준시 이력', () => {
  it('1912년 이전은 UTC+8:30', () => {
    expect(standardOffsetMinutes({ year: 1910, month: 6, day: 1, hour: 0, minute: 0 })).toBe(510);
  });

  it('1912~1954-03-20 은 UTC+9', () => {
    expect(standardOffsetMinutes({ year: 1930, month: 1, day: 1, hour: 0, minute: 0 })).toBe(540);
    expect(standardOffsetMinutes({ year: 1954, month: 3, day: 20, hour: 0, minute: 0 })).toBe(540);
  });

  it('1954-03-21~1961-08-09 은 UTC+8:30 — 이 구간을 빠뜨리면 시주가 30분 밀린다', () => {
    expect(standardOffsetMinutes({ year: 1954, month: 3, day: 21, hour: 0, minute: 0 })).toBe(510);
    expect(standardOffsetMinutes({ year: 1958, month: 7, day: 1, hour: 0, minute: 0 })).toBe(510);
    expect(standardOffsetMinutes({ year: 1961, month: 8, day: 9, hour: 0, minute: 0 })).toBe(510);
  });

  it('1961-08-10 부터 현재까지 UTC+9', () => {
    expect(standardOffsetMinutes({ year: 1961, month: 8, day: 10, hour: 0, minute: 0 })).toBe(540);
    expect(standardOffsetMinutes({ year: 2026, month: 9, day: 14, hour: 0, minute: 0 })).toBe(540);
  });
});

describe('서머타임', () => {
  it('1987~1988 시행 구간을 잡아낸다', () => {
    expect(dstOffsetMinutes({ year: 1987, month: 8, day: 1, hour: 0, minute: 0 })).toBe(60);
    expect(dstOffsetMinutes({ year: 1988, month: 7, day: 15, hour: 0, minute: 0 })).toBe(60);
  });

  it('시행 구간 경계를 정확히 가른다', () => {
    expect(dstOffsetMinutes({ year: 1987, month: 5, day: 9, hour: 0, minute: 0 })).toBe(0);
    expect(dstOffsetMinutes({ year: 1987, month: 5, day: 10, hour: 0, minute: 0 })).toBe(60);
    expect(dstOffsetMinutes({ year: 1987, month: 10, day: 10, hour: 0, minute: 0 })).toBe(60);
    expect(dstOffsetMinutes({ year: 1987, month: 10, day: 11, hour: 0, minute: 0 })).toBe(0);
  });

  it('1950년대 구간도 잡아낸다', () => {
    expect(dstOffsetMinutes({ year: 1957, month: 7, day: 1, hour: 0, minute: 0 })).toBe(60);
    expect(dstOffsetMinutes({ year: 1962, month: 7, day: 1, hour: 0, minute: 0 })).toBe(0);
  });
});

describe('벽시계 → 절대 시각', () => {
  it('현재 표준시(UTC+9)를 되돌린다', () => {
    const epoch = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });
    expect(epoch).toBe(Date.UTC(2026, 8, 14, 12, 0, 0) - 540 * 60_000);
  });

  it('서머타임 + 표준시를 함께 되돌린다 (1988년 여름 = UTC+10)', () => {
    const epoch = civilToEpoch({ year: 1988, month: 7, day: 1, hour: 12, minute: 0 });
    expect(epoch).toBe(Date.UTC(1988, 6, 1, 12, 0, 0) - 600 * 60_000);
  });

  it('1958년은 UTC+8:30 + 서머타임 = UTC+9:30', () => {
    const epoch = civilToEpoch({ year: 1958, month: 7, day: 1, hour: 12, minute: 0 });
    expect(epoch).toBe(Date.UTC(1958, 6, 1, 12, 0, 0) - 570 * 60_000);
  });

  it('시스템 시간대와 무관하게 같은 값을 낸다', () => {
    // Date.UTC 만 쓰므로 로컬 시간대 설정이 결과에 섞이지 않는다.
    expect(kst(civilToEpoch({ year: 2000, month: 1, day: 1, hour: 9, minute: 30 })))
      .toBe('2000-01-01 09:30:00');
  });
});

describe('진태양시', () => {
  it('서울 정오는 진태양시로 약 32분 이르다', () => {
    const epoch = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });
    const apparent = trueSolarEpoch(epoch, { longitude: 126.978, applyEquationOfTime: false });
    const w = epochToUtcWallClock(apparent);

    expect(w.hour).toBe(11);
    expect(w.minute).toBe(27);
    expect(w.second).toBe(54); // 126.978 * 4분 = 507.912분 = UTC+8:27:54.7
  });

  it('경도가 동쪽일수록 진태양시가 늦다', () => {
    const epoch = civilToEpoch({ year: 2026, month: 9, day: 14, hour: 12, minute: 0 });
    const seoul = trueSolarEpoch(epoch, { longitude: 126.978, applyEquationOfTime: false });
    const busan = trueSolarEpoch(epoch, { longitude: 129.075, applyEquationOfTime: false });

    expect(busan).toBeGreaterThan(seoul);
    expect(Math.round((busan - seoul) / 60_000)).toBe(8); // 2.097도 * 4분
  });

  it('균시차는 ±17분 안에 머문다', () => {
    for (let day = 0; day < 365; day += 7) {
      const epoch = Date.UTC(2026, 0, 1) + day * 86_400_000;
      const withEot = trueSolarEpoch(epoch, { longitude: 0, applyEquationOfTime: true });
      const withoutEot = trueSolarEpoch(epoch, { longitude: 0, applyEquationOfTime: false });
      const diffMinutes = (withEot - withoutEot) / 60_000;

      expect(Math.abs(diffMinutes)).toBeLessThan(17);
    }
  });
});

describe('출생지 목록', () => {
  it('전국 시·군이 모두 들어 있다 — 문경에서 태어난 사람이 고를 자리가 있어야 한다', () => {
    expect(BIRTH_PLACES.find((p) => p.name === '경북 문경시')).toBeDefined();
    expect(BIRTH_PLACES.length).toBeGreaterThan(150);
  });

  it('경도가 한반도 범위 안이고 이름이 겹치지 않는다', () => {
    for (const place of BIRTH_PLACES) {
      expect(place.longitude).toBeGreaterThan(125);
      expect(place.longitude).toBeLessThan(132);
    }
    expect(new Set(BIRTH_PLACES.map((p) => p.name)).size).toBe(BIRTH_PLACES.length);
  });

  it('같은 이름의 군을 시도로 구분한다 — 고성군은 강원과 경남에 둘 다 있다', () => {
    expect(BIRTH_PLACES.filter((p) => p.name.endsWith('고성군')).length).toBe(2);
  });

  it('저장된 경도로 지역을 되찾는다. 정확히 같지 않아도 가장 가까운 곳을 고른다', () => {
    // v3 이전 기록에는 지역 이름이 없다. 그때 쓰던 경도로 근처를 채워주는 용도라
    // 정확한 복원은 보장하지 않는다 — 시·군이 0.03도 간격으로 겹쳐 있다.
    expect(nearestBirthPlace(DEFAULT_LONGITUDE)).toBe('서울');
    expect(nearestBirthPlace(128.15)).toBe('경북 문경시');
    expect(nearestBirthPlace(129.075)).toBe('부산'); // 옛 부산 값
  });
});
