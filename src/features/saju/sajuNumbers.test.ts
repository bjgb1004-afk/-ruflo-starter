import { passesCommonFilters } from "@/features/generator/geniusGenerator";
import type { BirthInput } from "./engine/chart";
import {
  ELEMENT_OF_NUMBER,
  SAJU_MODES,
  birthKeyOf,
  chartOf,
  drawSajuGames,
  drawSajuNumbers,
  numbersOfBranch,
  numbersOfElement,
  optionsKeyOf,
  type SajuMode,
  type SajuOptions,
} from "./sajuNumbers";

const 사람A: BirthInput = { calendar: "양력", year: 1988, month: 5, day: 17, hour: 9, minute: 30, gender: "남" };
const 사람B: BirthInput = { calendar: "양력", year: 1995, month: 11, day: 3, gender: "여" }; // 시간 모름
const 오늘 = "2026-12-20";
const GOLDEN = [[11, 16, 26, 34, 36, 42], [5, 8, 9, 20, 26, 41], [1, 6, 7, 19, 29, 41]];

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

describe("뽑기 방식", () => {
  const 짝: SajuOptions = { partner: chartOf(사람B), partnerKey: birthKeyOf(사람B) };
  const games = (options: SajuOptions, count = 5, dateKey = 오늘) =>
    drawSajuGames(chartOf(사람A), dateKey, birthKeyOf(사람A), count, options);

  it("오늘의 기운은 방식이 하나뿐이던 때와 같은 번호다", () => {
    // 2026-12-23 이전 엔진으로 뽑아 박아둔 값. 바뀌면 유저가 아침에 본 번호가 저녁에 달라진다.
    expect(optionsKeyOf()).toBe("");
    expect(games({}, 3).map((g) => g.numbers)).toEqual(GOLDEN);
  });

  it("여섯 방식 모두 올바른 번호와 근거를 준다", () => {
    for (const { id } of SAJU_MODES) {
      for (const g of games({ ...짝, mode: id })) {
        expect(passesCommonFilters(g.numbers)).toBe(true);
        expect(g.reason.length).toBeGreaterThan(0);
        expect(g.picks.map((p) => p.number)).toEqual(g.numbers);
      }
    }
  });

  it("방식이 다르면 번호도 다르다", () => {
    const first = SAJU_MODES.map(({ id }) => games({ ...짝, mode: id }, 1)[0].numbers.join(","));
    expect(new Set(first).size).toBe(SAJU_MODES.length);
  });

  it("방식마다 내세운 근거의 번호가 실제로 더 많이 나온다", () => {
    // 이름만 다른 무작위가 아니라는 증거. 근거가 붙은 번호의 비율을 45칸 중 차지하는
    // 비율과 견준다.
    const mainWhy: Record<SajuMode, string[]> = {
      today: ["필요한 기운"],
      wealth: ["재물"],
      noble: ["귀인 양", "귀인 소", "귀인 쥐", "귀인 원숭이", "귀인 돼지", "귀인 닭", "귀인 뱀", "귀인 토끼", "귀인 호랑이", "귀인 말"],
      fill: ["부족한 기운"],
      luck: ["대운", "세운"],
      match: ["나에게 필요", "상대에게 필요"],
    };
    for (const { id } of SAJU_MODES) {
      const picks = games({ ...짝, mode: id }, 200).flatMap((g) => g.picks);
      const hit = picks.filter((p) => p.why.some((w) => mainWhy[id].includes(w)));
      const pool = new Set(hit.map((p) => p.number)).size / 45;
      expect(hit.length / picks.length).toBeGreaterThan(pool * 1.15);
    }
  });

  it("더 뽑아도 앞의 게임은 그대로고, 같은 조합이 겹치지 않는다", () => {
    const five = games({ mode: "wealth" }, 5).map((g) => g.numbers.join(","));
    const ten = games({ mode: "wealth" }, 10).map((g) => g.numbers.join(","));
    expect(ten.slice(0, 5)).toEqual(five);
    expect(new Set(ten).size).toBe(10);
  });

  it("궁합은 상대가 있어야 하고, 상대가 바뀌면 번호가 바뀐다", () => {
    expect(() => games({ mode: "match" })).toThrow();
    const 다른짝 = { ...사람B, day: 4 };
    expect(games({ mode: "match", ...짝 }, 1)[0].numbers).not.toEqual(
      games({ mode: "match", partner: chartOf(다른짝), partnerKey: birthKeyOf(다른짝) }, 1)[0].numbers,
    );
  });
});

describe("넣을 번호·뺄 번호", () => {
  const games = (options: SajuOptions, count = 30) =>
    drawSajuGames(chartOf(사람A), 오늘, birthKeyOf(사람A), count, options);

  it("넣을 번호는 모든 게임에 들어가고, 뺄 번호는 한 번도 안 나온다", () => {
    const exclude = [2, 7, 12, 17, 22, 27, 32, 37, 42];
    for (const g of games({ include: [3, 24], exclude })) {
      expect(g.numbers).toEqual(expect.arrayContaining([3, 24]));
      expect(g.numbers.some((n) => exclude.includes(n))).toBe(false);
      expect(g.picks.find((p) => p.number === 3)!.why).toEqual(["직접 고름"]);
    }
  });

  it("연속 번호를 골라 공통 필터를 못 넘겨도 멈추지 않고 고른 대로 준다", () => {
    for (const g of games({ include: [1, 2, 3] }, 3)) {
      expect(g.numbers.slice(0, 3)).toEqual([1, 2, 3]);
      expect(new Set(g.numbers).size).toBe(6);
    }
  });

  it("같은 번호가 양쪽에 있으면 넣는 쪽을 따른다", () => {
    expect(games({ include: [5], exclude: [5] }, 1)[0].numbers).toContain(5);
  });

  it("고른 순서는 결과에 영향이 없다", () => {
    expect(optionsKeyOf({ include: [9, 3] })).toBe(optionsKeyOf({ include: [3, 9] }));
  });
});

describe("띠 번호 표", () => {
  it("열두 띠가 1~45를 빠짐없이 나눠 갖는다", () => {
    expect(numbersOfBranch("자")).toEqual([1, 13, 25, 37]);
    expect(numbersOfBranch("해")).toEqual([12, 24, 36]);
  });
});
