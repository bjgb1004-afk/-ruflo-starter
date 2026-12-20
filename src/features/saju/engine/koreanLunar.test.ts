import { Solar } from 'lunar-typescript';
import { koreanLunarToSolar, solarToKoreanLunar } from './koreanLunar';

/**
 * 한국 음력.
 *
 * 우리가 쓰는 `lunar-typescript` 는 중국 역법이라 삭(朔) 시각을 중국 표준시(UTC+9가
 * 아니라 +8)로 판정한다. 삭이 밤 11시~자정 사이에 들면 한국에선 이미 다음 날이므로
 * 초하루가 하루 밀린다. 2026년만 해도 열두 달 중 한 달이 이 경우다.
 *
 * 이 차이는 사주에서 치명적이다 — 음력으로 생일을 입력한 사람의 양력 날짜가 하루
 * 틀리면 **일주(日柱)가 통째로 다른 간지가 된다.**
 */
describe('한국 음력 변환', () => {
  /**
   * 한국천문연구원 공표 기준 2026년 각 달 초하루. 출처 2곳에서 교차 확인했다.
   * 음 9월 초하루가 중국 역법과 하루 다르다(삭이 중국시각 10/10 23:50 = 한국시각 10/11 00:50).
   */
  const KASI_2026_FIRST_DAYS: [number, string][] = [
    [1, '2026-02-17'],
    [2, '2026-03-19'],
    [3, '2026-04-17'],
    [4, '2026-05-17'],
    [5, '2026-06-15'],
    [6, '2026-07-14'],
    [7, '2026-08-13'],
    [8, '2026-09-11'],
    [9, '2026-10-11'],
    [10, '2026-11-09'],
    [11, '2026-12-09'],
    [12, '2027-01-08'],
  ];

  for (const [month, solar] of KASI_2026_FIRST_DAYS) {
    it(`2026년 음력 ${month}월 1일은 양력 ${solar}`, () => {
      const got = koreanLunarToSolar({ year: 2026, month, day: 1, isLeapMonth: false });
      const text = `${got.year}-${String(got.month).padStart(2, '0')}-${String(got.day).padStart(2, '0')}`;
      expect(text).toBe(solar);
    });
  }

  /**
   * 중국 역법으로는 음력 7월 4일이지만 한국 음력으로는 7월 3일이다.
   * 이 한 칸 차이가 토정비결 하괘를 바꿨고, 사주에서는 일주를 바꾼다.
   */
  it('양력 1995-07-30 은 한국 음력 7월 3일이다 (중국 역법은 7월 4일)', () => {
    expect(solarToKoreanLunar(1995, 7, 30)).toMatchObject({ year: 1995, month: 7, day: 3 });
  });

  it('양력 2026-10-10 은 아직 음력 8월 30일이다 (중국 역법은 벌써 9월 1일)', () => {
    expect(solarToKoreanLunar(2026, 10, 10)).toMatchObject({ year: 2026, month: 8, day: 30 });
  });

  it('양력 2026-10-11 이 음력 9월 1일이다', () => {
    expect(solarToKoreanLunar(2026, 10, 11)).toMatchObject({ year: 2026, month: 9, day: 1 });
  });

  /** 윤달이 사라지거나 생기면 안 된다. 1976년은 윤8월이 있었다. */
  it('윤달을 유지한다 — 1976년 윤8월', () => {
    const plain = koreanLunarToSolar({ year: 1976, month: 8, day: 1, isLeapMonth: false });
    const leap = koreanLunarToSolar({ year: 1976, month: 8, day: 1, isLeapMonth: true });
    expect(leap).not.toEqual(plain);
    expect(solarToKoreanLunar(leap.year, leap.month, leap.day)).toMatchObject({
      month: 8,
      day: 1,
      isLeapMonth: true,
    });
  });

  /**
   * 양력 → 음력 → 양력으로 돌아오면 제자리여야 한다. 하루라도 어긋나면
   * 두 함수가 서로 다른 달력을 보고 있다는 뜻이다.
   */
  it('양력 → 음력 → 양력 왕복이 제자리로 돌아온다', () => {
    const start = Solar.fromYmd(1950, 1, 1).getJulianDay();
    for (let i = 0; i < 30_000; i += 37) {
      const s = Solar.fromJulianDay(start + i);
      const lunar = solarToKoreanLunar(s.getYear(), s.getMonth(), s.getDay());
      const back = koreanLunarToSolar(lunar);
      expect(`${back.year}-${back.month}-${back.day}`).toBe(
        `${s.getYear()}-${s.getMonth()}-${s.getDay()}`,
      );
    }
  });

  it('음력 날짜는 1~30 범위를 벗어나지 않는다', () => {
    const start = Solar.fromYmd(1930, 1, 1).getJulianDay();
    for (let i = 0; i < 40_000; i += 53) {
      const s = Solar.fromJulianDay(start + i);
      const lunar = solarToKoreanLunar(s.getYear(), s.getMonth(), s.getDay());
      expect(lunar.day).toBeGreaterThanOrEqual(1);
      expect(lunar.day).toBeLessThanOrEqual(30);
      expect(lunar.month).toBeGreaterThanOrEqual(1);
      expect(lunar.month).toBeLessThanOrEqual(12);
    }
  });
});

/**
 * 윤달 자리.
 *
 * 윤달은 "중기(中氣)가 하나도 안 든 달"이다. 그런데 그 판정이 날짜 비교라서, 삭이나
 * 중기 중 하나라도 한국 시각에서 하루 밀리면 **윤달이 통째로 다른 달로 옮겨간다.**
 * 1900~2100 사이에 그런 해가 셋 있다(2012·2017·2099).
 */
describe('윤달이 붙는 자리', () => {
  /**
   * 한국천문연구원 공표: 2012년 윤3월은 양력 4/21~5/20.
   * **중국 달력은 이 해를 윤4월로 본다.** 이게 갈리는 대표 사례다.
   */
  it('2012년 윤달은 3월이다 (중국은 4월)', () => {
    expect(solarToKoreanLunar(2012, 4, 21)).toMatchObject({ month: 3, day: 1, isLeapMonth: true });
    expect(solarToKoreanLunar(2012, 5, 20)).toMatchObject({ month: 3, day: 30, isLeapMonth: true });
  });

  /** 한국천문연구원 공표: 2017년 윤5월은 양력 6/24~7/22. 중국은 윤6월. */
  it('2017년 윤달은 5월이다 (중국은 6월)', () => {
    expect(solarToKoreanLunar(2017, 6, 24)).toMatchObject({ month: 5, day: 1, isLeapMonth: true });
    expect(solarToKoreanLunar(2017, 7, 22)).toMatchObject({ month: 5, day: 29, isLeapMonth: true });
  });

  /** 공표된 윤달 목록이 그대로 있어야 한다 — 고치다가 없애버리면 안 된다. */
  const KNOWN_LEAPS: [number, number][] = [
    [2004, 2],
    [2012, 3],
    [2020, 4],
    [2028, 5],
    [2036, 6],
    [2044, 7],
    [2052, 8],
  ];

  for (const [year, month] of KNOWN_LEAPS) {
    it(`${year}년에는 윤${month}월이 있다`, () => {
      expect(() => koreanLunarToSolar({ year, month, day: 1, isLeapMonth: true })).not.toThrow();
    });
  }

  /** 한 해에 윤달이 둘일 수는 없다. 자리를 옮기다 복제하면 여기서 걸린다. */
  it('한 해에 윤달은 많아야 하나다 (1900~2100)', () => {
    for (let year = 1900; year <= 2100; year += 1) {
      let count = 0;
      for (let month = 1; month <= 12; month += 1) {
        try {
          koreanLunarToSolar({ year, month, day: 1, isLeapMonth: true });
          count += 1;
        } catch {
          // 그 달에 윤달이 없으면 정상이다
        }
      }
      expect(count).toBeLessThanOrEqual(1);
    }
  });

  /**
   * 1959년 이전은 라이브러리가 천문 공식이 아니라 **당시 실제로 반포된 역법을 적은
   * 역사 표**를 쓴다. 그 구간에 공식 값을 들이대면 역사와 어긋나므로 손대지 않는다.
   * 1914·1916·1920년에 각각 그런 달이 하나씩 있다 — 날짜가 깨지지 않는지만 본다.
   */
  it('역사 표 구간(1910~1925)도 왕복이 맞는다', () => {
    const start = Solar.fromYmd(1910, 1, 1).getJulianDay();
    for (let i = 0; i < 5800; i += 11) {
      const s = Solar.fromJulianDay(start + i);
      const lunar = solarToKoreanLunar(s.getYear(), s.getMonth(), s.getDay());
      const back = koreanLunarToSolar(lunar);
      expect(`${back.year}-${back.month}-${back.day}`).toBe(
        `${s.getYear()}-${s.getMonth()}-${s.getDay()}`,
      );
    }
  });
});
