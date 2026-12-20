import { buildChart, type BirthInput } from './chart';
import {
  GRADE_THRESHOLD,
  dayFortune,
  headlineReason,
  toPeriodWording,
  majorLuckChangesAt,
  monthFortunes,
  pickNotableDays,
  upcomingFortunes,
} from './daily';
import { pillarText } from './ganzhi';
import { civilToEpoch } from './time';

const PERSON: BirthInput = {
  calendar: '양력', year: 1990, month: 5, day: 20, hour: 14, minute: 30, gender: '남',
};

describe('하루 채점', () => {
  it('일진이 그 날의 실제 간지와 같다', () => {
    const chart = buildChart(PERSON);
    const today = dayFortune(chart, { year: 2026, month: 9, day: 14 });

    // 2026-09-14 는 신묘일.
    expect(pillarText(today.pillar)).toBe('신묘');
  });

  it('점수가 0~100 안에 있고 등급이 임계값과 맞는다', () => {
    const chart = buildChart(PERSON);

    for (const day of monthFortunes(chart, 2026, 9)) {
      expect(day.score).toBeGreaterThanOrEqual(0);
      expect(day.score).toBeLessThanOrEqual(100);

      if (day.grade === '길일') expect(day.score).toBeGreaterThanOrEqual(GRADE_THRESHOLD.good);
      if (day.grade === '흉일') expect(day.score).toBeLessThanOrEqual(GRADE_THRESHOLD.bad);
      if (day.grade === '보통') {
        expect(day.score).toBeGreaterThan(GRADE_THRESHOLD.bad);
        expect(day.score).toBeLessThan(GRADE_THRESHOLD.good);
      }
    }
  });

  it('모든 근거에 알림에 쓸 문구가 붙어 있다', () => {
    const chart = buildChart(PERSON);

    for (const day of monthFortunes(chart, 2026, 9)) {
      for (const reason of day.reasons) {
        expect(reason.hint.length).toBeGreaterThan(0);
        expect(reason.weight).toBeGreaterThan(0);
        expect(['긍정', '부정', '중립']).toContain(reason.polarity);
      }
    }
  });

  it('일지를 충하는 날은 흉일 쪽으로 기운다', () => {
    const chart = buildChart(PERSON); // 일지 유
    const days = monthFortunes(chart, 2026, 9);

    // 유를 충하는 것은 묘.
    const clashDays = days.filter((d) => d.pillar.branch === '묘');
    const calmDays = days.filter((d) => d.pillar.branch !== '묘');

    expect(clashDays.length).toBeGreaterThan(0);
    for (const day of clashDays) {
      expect(day.reasons.some((r) => r.kind === '일지충')).toBe(true);
    }

    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(mean(clashDays.map((d) => d.score))).toBeLessThan(mean(calmDays.map((d) => d.score)));
  });

  it('같은 날을 두 번 채점해도 같은 결과다', () => {
    const chart = buildChart(PERSON);
    const first = dayFortune(chart, { year: 2026, month: 9, day: 14 });
    const second = dayFortune(chart, { year: 2026, month: 9, day: 14 });

    expect(first).toEqual(second);
  });

  it('사람이 다르면 같은 날도 다르게 나온다', () => {
    const a = buildChart(PERSON);
    const b = buildChart({ ...PERSON, year: 1975, month: 12, day: 2, hour: 5 });
    const date = { year: 2026, month: 9, day: 14 };

    expect(dayFortune(a, date).score).not.toBe(dayFortune(b, date).score);
  });
});

describe('달력', () => {
  it('그 달의 날수만큼 나온다', () => {
    const chart = buildChart(PERSON);

    expect(monthFortunes(chart, 2026, 9)).toHaveLength(30);
    expect(monthFortunes(chart, 2026, 2)).toHaveLength(28);
    expect(monthFortunes(chart, 2028, 2)).toHaveLength(29); // 윤년
    expect(monthFortunes(chart, 2026, 12)).toHaveLength(31);
  });

  it('한 달 안에 길일과 흉일이 모두 나타난다 — 전부 보통이면 달력이 무의미하다', () => {
    const chart = buildChart(PERSON);
    const grades = new Set(monthFortunes(chart, 2026, 9).map((d) => d.grade));

    expect(grades.size).toBeGreaterThan(1);
  });

  it('여러 사람 여러 달에서 길일·흉일 비율이 극단으로 치우치지 않는다', () => {
    let seed = 17;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    let total = 0;
    let notable = 0;

    for (let i = 0; i < 40; i += 1) {
      const chart = buildChart({
        calendar: '양력',
        year: 1950 + Math.floor(rand() * 70),
        month: 1 + Math.floor(rand() * 12),
        day: 1 + Math.floor(rand() * 28),
        hour: Math.floor(rand() * 24),
        minute: 0,
        gender: rand() < 0.5 ? '남' : '여',
      });

      for (const day of monthFortunes(chart, 2026, 1 + Math.floor(rand() * 12))) {
        total += 1;
        if (day.grade !== '보통') notable += 1;
      }
    }

    const ratio = notable / total;
    // 특별한 날이 하나도 없으면 심심하고, 전부 특별하면 신뢰를 잃는다.
    expect(ratio).toBeGreaterThan(0.05);
    expect(ratio).toBeLessThan(0.7);
  });
});

describe('알림 예약용 추출', () => {
  it('오늘부터 N일치를 날짜 순으로 낸다', () => {
    const chart = buildChart(PERSON);
    const days = upcomingFortunes(chart, { year: 2026, month: 9, day: 14 }, 30);

    expect(days).toHaveLength(30);
    expect(days[0].date).toEqual({ year: 2026, month: 9, day: 14 });
    expect(days[29].date).toEqual({ year: 2026, month: 10, day: 13 });

    for (let i = 1; i < days.length; i += 1) {
      expect(days[i].epochMs).toBeGreaterThan(days[i - 1].epochMs);
    }
  });

  it('눈에 띄는 날만 추리고 날짜 순으로 돌려준다', () => {
    const chart = buildChart(PERSON);
    const days = upcomingFortunes(chart, { year: 2026, month: 9, day: 14 }, 30);
    const picked = pickNotableDays(days, 8);

    expect(picked.length).toBeGreaterThan(0);
    expect(picked.length).toBeLessThanOrEqual(8);
    expect(picked.every((d) => d.grade !== '보통')).toBe(true);

    for (let i = 1; i < picked.length; i += 1) {
      expect(picked[i].epochMs).toBeGreaterThan(picked[i - 1].epochMs);
    }
  });

  it('알림 본문이 될 대표 근거를 고른다', () => {
    const chart = buildChart(PERSON);
    const picked = pickNotableDays(upcomingFortunes(chart, { year: 2026, month: 9, day: 14 }, 60));

    for (const day of picked) {
      const headline = headlineReason(day);
      expect(headline).not.toBeNull();
      expect(headline!.hint.length).toBeGreaterThan(0);
      // 흉일이면 조심하라는 쪽 근거를, 길일이면 좋은 쪽 근거를 대표로 뽑아야 한다.
      expect(headline!.polarity).toBe(day.grade === '흉일' ? '부정' : '긍정');
    }
  });
});

describe('등급 분포', () => {
  it('길일도 흉일도 흔하지 않아야 한다 — 흔하면 특별한 날이 아니게 된다', () => {
    let seed = 17;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    let good = 0;
    let bad = 0;
    let total = 0;

    for (let i = 0; i < 60; i += 1) {
      const chart = buildChart({
        calendar: '양력',
        year: 1950 + Math.floor(rand() * 70),
        month: 1 + Math.floor(rand() * 12),
        day: 1 + Math.floor(rand() * 28),
        hour: Math.floor(rand() * 24),
        minute: 0,
        gender: rand() < 0.5 ? '남' : '여',
      });

      for (const day of monthFortunes(chart, 2026, 1 + Math.floor(rand() * 12))) {
        total += 1;
        if (day.grade === '길일') good += 1;
        if (day.grade === '흉일') bad += 1;
      }
    }

    // 실측 기준값은 길일 13.5% / 흉일 14.5%. 한 달에 각각 나흘꼴이다.
    // 이 범위를 벗어나면 가중치를 건드렸다는 뜻이고, 달력의 체감이 달라진다.
    expect(good / total).toBeGreaterThan(0.07);
    expect(good / total).toBeLessThan(0.22);
    expect(bad / total).toBeGreaterThan(0.07);
    expect(bad / total).toBeLessThan(0.22);
  });

  /**
   * 맥락용 근거(도화·역마·화개·양인·백호·괴강·십이운성)는 **말만 보탠다.**
   * 점수에 들어가는 순간 위 분포가 통째로 어긋나므로, 종류를 열거하는 대신
   * 점수를 근거에서 다시 세어 중립이 0 인지 직접 확인한다.
   */
  it('중립 근거는 점수를 움직이지 않는다', () => {
    const chart = buildChart(PERSON);
    const days = monthFortunes(chart, 2026, 9);
    const neutral = days.flatMap((d) => d.reasons).filter((r) => r.polarity === '중립');
    expect(neutral.length).toBeGreaterThan(0);

    for (const d of days) {
      const sum = d.reasons.reduce(
        (acc, r) => acc + (r.polarity === '긍정' ? r.weight : r.polarity === '부정' ? -r.weight : 0),
        0,
      );
      expect(d.score).toBe(Math.max(0, Math.min(100, 50 + sum)));
    }
  });

  /** 십이운성은 매일 걸린다 — 하루도 빠짐없이 문장 한 줄이 더 붙어야 한다. */
  it('십이운성 근거가 매일 붙는다', () => {
    const chart = buildChart(PERSON);
    for (const d of monthFortunes(chart, 2026, 9)) {
      const stage = d.reasons.filter((r) => r.kind.startsWith('운성:'));
      expect(stage).toHaveLength(1);
      expect(stage[0].hint.length).toBeGreaterThan(10);
    }
  });
});

describe('대운 교체 시점', () => {
  it('대운이 바뀌는 해를 짚어낸다', () => {
    const chart = buildChart(PERSON);
    let changes = 0;

    for (let year = 1991; year <= 2060; year += 1) {
      if (majorLuckChangesAt(chart, civilToEpoch({ year, month: 6, day: 1, hour: 12, minute: 0 }))) {
        changes += 1;
      }
    }

    // 70년이면 대운이 일곱 번 바뀐다.
    expect(changes).toBeGreaterThanOrEqual(6);
    expect(changes).toBeLessThanOrEqual(8);
  });
});

describe('근거 문구', () => {
  it('길일 문구가 전부 같지 않다', () => {
    // 용신일/기신일이 거의 항상 가중치 1위라, 문구가 종류당 하나뿐이던 때는
    // 길일 알림이 매번 "기운이 나를 돕는 날" 하나로 나왔다.
    const people: BirthInput[] = [
      PERSON,
      { calendar: '양력', year: 1984, month: 2, day: 3, hour: 9, minute: 0, gender: '여' },
      { calendar: '양력', year: 1997, month: 11, day: 21, hour: 22, minute: 10, gender: '남' },
      { calendar: '양력', year: 2001, month: 7, day: 8, hour: 5, minute: 40, gender: '여' },
      { calendar: '양력', year: 1975, month: 12, day: 30, hour: 17, minute: 0, gender: '남' },
    ];

    const hints = new Set<string>();
    for (const p of people) {
      for (const f of monthFortunes(buildChart(p), 2026, 10)) {
        if (f.grade !== '길일') continue;
        const hint = headlineReason(f)?.hint;
        if (hint) hints.add(hint);
      }
    }
    expect(hints.size).toBeGreaterThan(1);
  });

  it('용신 문구가 일진에 따라 돌아간다', () => {
    const chart = buildChart(PERSON);
    const favorable = monthFortunes(chart, 2026, 10)
      .flatMap((f) => f.reasons.filter((r) => r.kind === '용신일'))
      .map((r) => r.hint);

    // 한 사람의 용신 오행은 하나지만, 오행별 문구 자체가 종류별 기본 문구면 안 되고
    // 그 오행 안에서도 일진에 따라 문구가 둘 다 나와야 한 달 내내 반복되지 않는다.
    expect(favorable.length).toBeGreaterThan(0);
    expect(favorable).not.toContain('기운이 나를 돕는 날. 미뤄둔 일을 꺼내기 좋다');
    expect(new Set(favorable).size).toBeGreaterThan(1);
  });

  it('모든 근거에 문구가 붙어 있다', () => {
    // jest는 expect에 설명을 못 붙인다(vitest와 다른 점). 어긋난 것을 모아서 비교해야
    // 실패했을 때 어느 근거가 빈 문구였는지 그대로 보인다.
    const missing: string[] = [];
    for (const f of monthFortunes(buildChart(PERSON), 2026, 10)) {
      for (const r of f.reasons) if (!r.hint) missing.push(r.kind);
    }
    expect(missing).toEqual([]);
  });

  it('모든 문구가 상태로 끝나지 않고 행동까지 말한다', () => {
    // "사람이 꼬이는 날. 좋게도 나쁘게도" 처럼 상태만 말하고 끝나면 읽고 나서
    // 오늘 뭘 하라는 건지 알 수 없다. 두 가지를 본다 — 근거 뒤에 둘째 토막이
    // 붙어 있는가, 그 토막이 '좋게도 나쁘게도' 식으로 끊기지 않고 문장으로
    // 끝나는가(`-다` / `-자`). 행동인지까지는 정규식이 판정할 수 없다.
    const stateOnly: string[] = [];
    for (let month = 1; month <= 12; month += 1) {
      for (const f of monthFortunes(buildChart(PERSON), 2026, month)) {
        for (const r of f.reasons) {
          if (!/[.] .*(다|자)$/.test(r.hint)) stateOnly.push(`${r.kind}: "${r.hint}"`);
        }
      }
    }
    expect(stateOnly).toEqual([]);
  });

  it('같은 종류의 근거도 일진에 따라 문구가 돌아간다', () => {
    // 알림은 가중치 1위 근거의 문구를 그대로 쓴다. 종류당 문구가 하나면
    // 같은 사유가 걸릴 때마다 평생 같은 문장이 간다.
    const byKind = new Map<string, Set<string>>();
    for (let month = 1; month <= 12; month += 1) {
      for (const f of monthFortunes(buildChart(PERSON), 2026, month)) {
        for (const r of f.reasons) {
          if (!byKind.has(r.kind)) byKind.set(r.kind, new Set());
          byKind.get(r.kind)!.add(r.hint);
        }
      }
    }

    // 십신 문구만 종류당 하나다 — 긍정/부정이 이미 갈려 있고 열 종류가 돌아간다.
    const singleHint: string[] = [];
    for (const [kind, hints] of byKind) {
      if (kind.startsWith('십신:')) continue;
      if (hints.size <= 1) singleHint.push(`${kind}: 문구가 ${hints.size}개뿐`);
    }
    expect(singleHint).toEqual([]);
  });
});

describe('달력에 표시할 것들', () => {
  const chart = buildChart({
    calendar: '양력', year: 1983, month: 10, day: 11, hour: 12, minute: 0, gender: '남',
  });

  it('음력 날짜가 붙는다', () => {
    const [first] = monthFortunes(chart, 2026, 9);
    expect(first.lunar).toEqual({ month: 7, day: 20, isLeapMonth: false });
  });

  it('손없는날은 음력 끝자리가 9, 0 인 날뿐이다', () => {
    const days = monthFortunes(chart, 2026, 9);
    expect(days.filter((d) => d.sonEobsNeun).map((d) => d.date.day)).toEqual([1, 10, 19, 20, 29, 30]);
    for (const d of days) {
      expect(d.sonEobsNeun).toBe(d.lunar.day % 10 === 9 || d.lunar.day % 10 === 0);
    }
  });

  it('세운은 입춘에 바뀐다', () => {
    const feb = monthFortunes(chart, 2027, 2);
    expect(feb.filter((d) => d.luckChange === '세운').map((d) => d.date.day)).toEqual([4]);
  });

  it('대운은 대운수가 가리키는 날 하루만 바뀐다', () => {
    // 1983.10.11 생, 대운수 1 → 11세·21세·31세… 생일에 바뀐다.
    const oct = monthFortunes(chart, 2024, 10);
    expect(oct.filter((d) => d.luckChange === '대운').map((d) => d.date.day)).toEqual([11]);
    // 전달에는 없다 — 한 해 내내 참이 되면 달력이 온통 전환일이 된다.
    expect(monthFortunes(chart, 2024, 9).some((d) => d.luckChange)).toBe(false);
  });
});

/**
 * 하루 문구를 달·열 해로 옮기는 변환. 한 글자만 바꾸면 "칼날"이 깨지고,
 * `오늘` 을 두면 열 해 칸에 "오늘 안에 잡자" 가 뜬다.
 */
describe('toPeriodWording', () => {
  it('하루를 뜻하는 날만 바꾼다 — 칼날은 건드리지 않는다', () => {
    expect(toPeriodWording('날이 서는 날. 말이 칼처럼 나간다', '달')).toBe(
      '날이 서는 달. 말이 칼처럼 나간다',
    );
    expect(toPeriodWording('날카로워지는 날', '때')).toBe('날카로워지는 때');
  });

  it('오늘을 기간에 맞는 말로 바꾼다', () => {
    expect(toPeriodWording('재지 말고 오늘 안에 잡자', '달')).toBe('재지 말고 이달 안에 잡자');
    expect(toPeriodWording('재지 말고 오늘 안에 잡자', '때')).toBe('재지 말고 그 안에 잡자');
    expect(toPeriodWording('신청·제출을 오늘 하자', '달')).toBe('신청·제출을 이달에 하자');
    expect(toPeriodWording('같이 할 일을 오늘로 당기자', '때')).toBe('같이 할 일을 그때로 당기자');
  });

  /** 문구표에 오늘이 박힌 것이 일곱이다. 하나라도 남으면 화면에 그대로 뜬다. */
  it('바꾼 뒤에는 오늘이 남지 않는다', () => {
    for (const period of ['달', '때'] as const) {
      expect(toPeriodWording('멀리 갈 일은 오늘 묶어서 끝내자', period)).not.toContain('오늘');
    }
  });
});
