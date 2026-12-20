import { passesCommonFilters } from "@/features/generator/geniusGenerator";
import type { BirthInput } from "./engine/chart";
import {
  ELEMENT_OF_NUMBER,
  birthKeyOf,
  chartOf,
  drawSajuNumbers,
  numbersOfElement,
} from "./sajuNumbers";

const 사람A: BirthInput = { calendar: "양력", year: 1988, month: 5, day: 17, hour: 9, minute: 30, gender: "남" };
const 사람B: BirthInput = { calendar: "양력", year: 1995, month: 11, day: 3, gender: "여" }; // 시간 모름
const 오늘 = "2026-12-20";

function draw(birth: BirthInput, dateKey = 오늘, nth = 0) {
  return drawSajuNumbers(chartOf(birth), dateKey, birthKeyOf(birth), nth);
}

describe("오행 번호 표", () => {
  it("1~45를 다섯 오행에 9개씩 고르게 나눈다", () => {
    // 45 = 5 × 9. 한 오행이라도 개수가 다르면 그 기운을 받은 사람만 손해를 본다.
    for (const e of ["목", "화", "토", "금", "수"] as const) {
      expect(numbersOfElement(e)).toHaveLength(9);
    }
    expect(Object.keys(ELEMENT_OF_NUMBER)).toHaveLength(45);
  });

  it("하도 생성수 그대로다 - 수1·6 화2·7 목3·8 금4·9 토5·10", () => {
    expect(ELEMENT_OF_NUMBER[1]).toBe("수");
    expect(ELEMENT_OF_NUMBER[16]).toBe("수");
    expect(ELEMENT_OF_NUMBER[7]).toBe("화");
    expect(ELEMENT_OF_NUMBER[38]).toBe("목");
    expect(ELEMENT_OF_NUMBER[24]).toBe("금");
    expect(ELEMENT_OF_NUMBER[45]).toBe("토");
    expect(ELEMENT_OF_NUMBER[30]).toBe("토"); // 끝자리 0 은 10 과 같은 자리
  });
});

describe("번호 모양", () => {
  it("1~45에서 중복 없이 여섯 개를 오름차순으로 준다", () => {
    const { numbers } = draw(사람A);
    expect(numbers).toHaveLength(6);
    expect(new Set(numbers).size).toBe(6);
    expect(numbers.every((n) => n >= 1 && n <= 45)).toBe(true);
    expect([...numbers].sort((a, b) => a - b)).toEqual(numbers);
  });

  it("다른 코너와 같은 공통 필터를 통과한다", () => {
    // 합 100~175, 홀짝 쏠림 제외, 연속 3개 제외. 사주 코너만 다른 모양이 나오면
    // "여기만 이상한 번호를 준다"가 된다.
    for (let d = 1; d <= 28; d += 1) {
      const dateKey = `2026-12-${String(d).padStart(2, "0")}`;
      expect(passesCommonFilters(draw(사람A, dateKey).numbers)).toBe(true);
      expect(passesCommonFilters(draw(사람B, dateKey).numbers)).toBe(true);
    }
  });
});

describe("씨앗", () => {
  it("같은 사람·같은 날·같은 회수면 같은 번호다", () => {
    // 앱을 껐다 켜도 오늘 내 번호가 바뀌면 안 된다.
    expect(draw(사람A).numbers).toEqual(draw(사람A).numbers);
  });

  it("사람이 다르면 번호가 다르다", () => {
    // 이게 깨지면 "일진만 쓴" 것이다 - 일진은 그날 모두에게 같아서 전원 같은 번호가 된다.
    expect(draw(사람A).numbers).not.toEqual(draw(사람B).numbers);
  });

  it("날이 다르면 번호가 다르다", () => {
    // 매일 올 이유가 여기서 나온다. 같으면 하루 보고 끝이다.
    expect(draw(사람A, "2026-12-20").numbers).not.toEqual(draw(사람A, "2026-12-21").numbers);
  });

  it("다시 뽑으면 다른 조합이 나온다", () => {
    expect(draw(사람A, 오늘, 0).numbers).not.toEqual(draw(사람A, 오늘, 1).numbers);
  });

  it("한 달 내내 같은 번호가 반복되지 않는다", () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 28; d += 1) {
      seen.add(draw(사람A, `2026-12-${String(d).padStart(2, "0")}`).numbers.join(","));
    }
    // 28일 중 적어도 25일은 서로 달라야 한다(우연한 충돌 몇 개는 허용).
    expect(seen.size).toBeGreaterThanOrEqual(25);
  });
});

describe("근거", () => {
  it("태어난 시간을 몰라도 번호와 근거가 나온다", () => {
    // 시간을 모르는 사람이 많다. 엔진이 세 기둥으로 보고, 화면은 빈칸 없이 떠야 한다.
    const result = draw(사람B);
    expect(result.numbers).toHaveLength(6);
    expect(result.reason.length).toBeGreaterThan(0);
    expect(result.dayPillar).toHaveLength(2); // "갑자" 꼴
  });

  it("점수와 등급이 서로 맞는다", () => {
    for (let d = 1; d <= 28; d += 1) {
      const { score, grade } = draw(사람A, `2026-12-${String(d).padStart(2, "0")}`);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
      if (grade === "길일") expect(score).toBeGreaterThanOrEqual(70);
      if (grade === "흉일") expect(score).toBeLessThanOrEqual(36);
    }
  });

  it("같은 날이라도 사람에 따라 길흉이 갈린다", () => {
    // 같은 일진이 들어와도 "나에게 무엇이냐"가 달라서 점수가 갈린다. 전원 같은 점수면
    // 원국을 안 쓰고 일진만 본 것이다.
    const scoresA: number[] = [];
    const scoresB: number[] = [];
    for (let d = 1; d <= 28; d += 1) {
      const dateKey = `2026-12-${String(d).padStart(2, "0")}`;
      scoresA.push(draw(사람A, dateKey).score);
      scoresB.push(draw(사람B, dateKey).score);
    }
    expect(scoresA).not.toEqual(scoresB);
  });
});
