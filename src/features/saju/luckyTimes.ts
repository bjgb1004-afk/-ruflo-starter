import { pillarsAt, type Chart } from "./engine/chart";
import { GRADE_THRESHOLD, pillarVerdict, upcomingFortunes, type DayFortune, type DayGrade } from "./engine/daily";
import { analyzeElements } from "./engine/elements";
import { pillarText } from "./engine/ganzhi";
import { civilToEpoch } from "./engine/time";

// "이번 주 언제 사러 갈까." 번호가 아니라 **날과 시간**을 고른다(2026-12-23).
//
// 날도 시간도 새 규칙을 만들지 않는다. 오늘 점수를 매기는 채점기(pillarVerdict)에 다른
// 날의 일진, 그날 시진의 간지를 넣을 뿐이라 화면 위쪽 "오늘 N점"과 어긋날 수 없다.

const DAY_MS = 86_400_000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;
const SATURDAY = 6;

export interface BuyDay {
  /** "2026-12-26" */
  dateKey: string;
  /** "토" */
  weekday: string;
  dayOfMonth: number;
  pillar: string;
  score: number;
  grade: DayGrade;
  isToday: boolean;
}

const toUtc = (dateKey: string) => Date.parse(`${dateKey}T00:00:00Z`);

/**
 * 오늘부터 추첨일(토요일)까지. 오늘이 토요일이면 `drawnToday`로 가른다 - 추첨이 끝났으면
 * 다음 주 토요일까지다.
 */
export function buyDays(chart: Chart, todayKey: string, drawnToday = false): BuyDay[] {
  const start = toUtc(todayKey);
  // 요일은 UTC로 읽는다. 시간대를 섞으면 하루 밀린다(tasks/lessons.md 2026-10-25).
  const untilSaturday = (SATURDAY - new Date(start).getUTCDay() + 7) % 7;
  const days = (untilSaturday === 0 && drawnToday ? 7 : untilSaturday) + 1;
  const [year, month, day] = todayKey.split("-").map(Number);

  return upcomingFortunes(chart, { year, month, day }, days).map((f: DayFortune, i) => {
    const at = new Date(start + i * DAY_MS);
    return {
      dateKey: at.toISOString().slice(0, 10),
      weekday: WEEKDAYS[at.getUTCDay()],
      dayOfMonth: at.getUTCDate(),
      pillar: pillarText(f.pillar),
      score: f.score,
      grade: f.grade,
      isToday: i === 0,
    };
  });
}

/** 점수가 가장 높은 날. 같으면 빠른 날이다. */
export function bestBuyDay(days: readonly BuyDay[]): BuyDay {
  return days.reduce((best, d) => (d.score > best.score ? d : best));
}

/**
 * 판매 시간(아침 6시~자정) 안에 드는 시진. 경계는 생일 입력(BirthForm)의 시간표와 같다.
 * 자시·축시·인시는 판매점이 닫혀 있어 뺀다.
 */
const SHOP_HOURS: readonly { hour: number; name: string; range: string }[] = [
  { hour: 6, name: "묘시", range: "05:30~07:29" },
  { hour: 8, name: "진시", range: "07:30~09:29" },
  { hour: 10, name: "사시", range: "09:30~11:29" },
  { hour: 12, name: "오시", range: "11:30~13:29" },
  { hour: 14, name: "미시", range: "13:30~15:29" },
  { hour: 16, name: "신시", range: "15:30~17:29" },
  { hour: 18, name: "유시", range: "17:30~19:29" },
  { hour: 20, name: "술시", range: "19:30~21:29" },
  { hour: 22, name: "해시", range: "21:30~23:29" },
];

export interface LuckyHour {
  name: string;
  range: string;
  score: number;
  grade: DayGrade;
}

/** 그날 시간대별 점수, 이른 시간부터. */
export function shopHours(chart: Chart, dateKey: string): LuckyHour[] {
  const [year, month, day] = dateKey.split("-").map(Number);
  const profile = analyzeElements(chart);
  return SHOP_HOURS.map(({ hour, name, range }) => {
    // 시진의 한가운데(예: 묘시 6:30)로 잰다. 경계로 재면 진태양시 보정에 옆 시진으로 넘어간다.
    const pillar = pillarsAt(civilToEpoch({ year, month, day, hour, minute: 30 })).hour;
    const { score } = pillarVerdict(chart, pillar, profile);
    return {
      name,
      range,
      score,
      grade: score >= GRADE_THRESHOLD.good ? "길일" : score <= GRADE_THRESHOLD.bad ? "흉일" : "보통",
    };
  });
}

/** 추첨일(토요일)은 저녁 8시에 판매가 끝난다. 끝나기 직전에 걸치는 술시부터 뺀다. */
const SATURDAY_CLOSE = "19:30";

/**
 * 아직 살 수 있는 시간만 남긴다. `now`는 "21:05" 꼴의 KST 시각이고, 오늘이 아니면 null이다.
 * 밤 10시에 "오늘 아침 7시가 좋다"고 하지 않기 위해서다.
 */
export function openHours(hours: readonly LuckyHour[], weekday: string, now: string | null): LuckyHour[] {
  return hours.filter((h) => {
    const [start, end] = h.range.split("~");
    if (weekday === "토" && start >= SATURDAY_CLOSE) return false;
    return now === null || end > now;
  });
}

/** 점수가 높은 시간 `count`개. 같으면 이른 시간이 먼저다. */
export function bestHours(hours: readonly LuckyHour[], count = 2): LuckyHour[] {
  return hours
    .map((h, i) => ({ h, i }))
    .sort((a, b) => b.h.score - a.h.score || a.i - b.i)
    .slice(0, count)
    .map(({ h }) => h);
}
