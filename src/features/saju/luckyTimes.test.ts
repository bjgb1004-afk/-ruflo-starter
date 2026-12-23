import type { BirthInput } from "./engine/chart";
import { pillarsAt } from "./engine/chart";
import { dayFortune } from "./engine/daily";
import { civilToEpoch } from "./engine/time";
import { bestBuyDay, bestHours, buyDays, openHours, shopHours } from "./luckyTimes";
import { chartOf } from "./sajuNumbers";

const birth: BirthInput = { calendar: "양력", year: 1988, month: 5, day: 17, hour: 9, minute: 30, gender: "남" };
const chart = chartOf(birth);

describe("buyDays", () => {
  it("수요일이면 토요일까지 나흘", () => {
    // 2026-12-23은 수요일이다
    const days = buyDays(chart, "2026-12-23");
    expect(days.map((d) => d.weekday)).toEqual(["수", "목", "금", "토"]);
    expect(days.map((d) => d.dayOfMonth)).toEqual([23, 24, 25, 26]);
    expect(days[0].isToday).toBe(true);
    expect(days[3].isToday).toBe(false);
  });

  it("일요일이면 이레, 해를 넘겨도 날짜가 맞다", () => {
    const days = buyDays(chart, "2026-12-27");
    expect(days).toHaveLength(7);
    expect(days[6].dateKey).toBe("2027-01-02");
    expect(days[6].weekday).toBe("토");
  });

  it("토요일은 추첨 전이면 오늘 하루, 추첨 뒤면 다음 토요일까지다", () => {
    expect(buyDays(chart, "2026-12-26")).toHaveLength(1);
    expect(buyDays(chart, "2026-12-26", true)).toHaveLength(8);
  });

  it("점수가 그날 화면의 점수와 같다", () => {
    for (const d of buyDays(chart, "2026-12-27")) {
      const [year, month, day] = d.dateKey.split("-").map(Number);
      const f = dayFortune(chart, { year, month, day });
      expect([d.score, d.grade]).toEqual([f.score, f.grade]);
    }
  });

  it("가장 높은 날을 고르고, 같으면 빠른 날이다", () => {
    const days = buyDays(chart, "2026-12-27");
    const best = bestBuyDay(days);
    expect(best.score).toBe(Math.max(...days.map((d) => d.score)));
    expect(best).toBe(days.find((d) => d.score === best.score));
  });
});

describe("shopHours", () => {
  it("한 해 내내 시간표에 적힌 시진과 실제 계산한 시진이 같다", () => {
    // 진태양시 보정(약 -32분 ± 균시차)으로 옆 시진에 넘어가면 이름과 점수가 어긋난다.
    const names = ["묘", "진", "사", "오", "미", "신", "유", "술", "해"];
    for (let month = 1; month <= 12; month += 1) {
      for (const day of [1, 11, 21]) {
        const got = [6, 8, 10, 12, 14, 16, 18, 20, 22].map(
          (hour) => pillarsAt(civilToEpoch({ year: 2026, month, day, hour, minute: 30 })).hour.branch,
        );
        expect(got).toEqual(names);
      }
    }
  });

  it("아홉 시간대를 주고, 추천은 점수가 높은 순이다", () => {
    const hours = shopHours(chart, "2026-12-23");
    expect(hours).toHaveLength(9);
    const [first, second] = bestHours(hours);
    expect(first.score).toBe(Math.max(...hours.map((h) => h.score)));
    expect(first.score).toBeGreaterThanOrEqual(second.score);
  });
});

describe("openHours", () => {
  const hours = shopHours(chart, "2026-12-26");

  it("이미 지난 시간은 뺀다", () => {
    expect(openHours(hours, "수", "21:05").map((h) => h.name)).toEqual(["술시", "해시"]);
    expect(openHours(hours, "수", "23:40")).toEqual([]);
    expect(openHours(hours, "수", null)).toHaveLength(9);
  });

  it("토요일은 판매가 일찍 끝나 저녁 시간을 뺀다", () => {
    expect(openHours(hours, "토", null).map((h) => h.name)).toEqual(["묘시", "진시", "사시", "오시", "미시", "신시", "유시"]);
  });
});
