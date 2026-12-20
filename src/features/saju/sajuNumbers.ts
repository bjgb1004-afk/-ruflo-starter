import { seededRng, type Rng } from "@/features/generator/bandGenerator";
import { passesCommonFilters } from "@/features/generator/geniusGenerator";
import { buildChart, type BirthInput, type Chart } from "./engine/chart";
import { dayFortune, headlineReason, type DayGrade } from "./engine/daily";
import { analyzeElements } from "./engine/elements";
import { BRANCH_ELEMENT, STEM_ELEMENT, pillarText, type Element } from "./engine/ganzhi";

// 사주로 로또 번호를 고르는 순수 모듈(React/Expo 의존 없음).
//
// 다른 코너와 다른 점은 **사람마다 번호가 다르다**는 것이다. 천재들의 한수·번호대 분석은
// 전원이 같은 번호를 보지만, 여기는 생일이 씨앗에 들어간다.
//
// 일진(그날 간지)만 쓰면 안 된다 - 일진은 그날 모두에게 같아서 전원 같은 번호가 나온다.
// 사람마다 다른 건 원국(태어난 순간의 사주)이고, 같은 일진이 들어와도 "그게 나에게
// 무엇이냐"(용신인지 기신인지)가 달라서 번호가 갈린다. 그래서 씨앗은 날짜와 생일 둘 다다.
//
// 어떤 방식도 당첨 확률을 바꾸지 않는다(모든 조합은 똑같이 1/8,145,060). 화면에서는
// "사주로 고른 번호"까지만 말하고 "예측"이라고 하지 않는다 - 다른 코너와 같은 규칙이다.

/**
 * 1~45를 오행으로 나눈 표. **끝자리로 가른다 - 하도(河圖) 생성수 그대로다.**
 * 수1·6 화2·7 목3·8 금4·9 토5·10. 45 = 5 × 9 라 오행마다 정확히 9개씩 떨어진다.
 */
export const ELEMENT_OF_NUMBER: Record<number, Element> = {};
for (let n = 1; n <= 45; n += 1) {
  const last = n % 10;
  ELEMENT_OF_NUMBER[n] =
    last === 1 || last === 6 ? "수"
    : last === 2 || last === 7 ? "화"
    : last === 3 || last === 8 ? "목"
    : last === 4 || last === 9 ? "금"
    : "토"; // 5, 0
}

export function numbersOfElement(element: Element): number[] {
  const out: number[] = [];
  for (let n = 1; n <= 45; n += 1) if (ELEMENT_OF_NUMBER[n] === element) out.push(n);
  return out;
}

export interface SajuDraw {
  /** 6개, 오름차순 */
  numbers: number[];
  /** 용신 - 이 사람에게 가장 필요한 오행. 번호를 고른 주된 근거다. */
  favorable: Element;
  /** 오늘 일진. "갑자" 꼴 */
  dayPillar: string;
  /** 0~100. 50이 평범한 날이다. */
  score: number;
  grade: DayGrade;
  /** 화면에 그대로 띄울 한 줄. 그날 가장 센 근거에서 나온다. */
  reason: string;
}

/**
 * 가중치. **0을 주지 않는다** - 기신 오행을 아예 빼면 45개 중 9개가 영영 안 나와
 * 번호가 한쪽으로 심하게 쏠린다. 덜 나오게만 한다.
 */
const WEIGHT = { favorable: 4, helper: 2, dayElement: 2, base: 1 } as const;

/** 재시도 상한. 가중치가 쏠린 추출이라 공통 필터를 못 넘기는 경우가 있다. */
const MAX_TRIES = 200;

function weightsFor(favorable: Element, helper: Element, dayElements: Element[]): number[] {
  // index 0 은 안 쓴다(번호가 1부터라 1~45를 그대로 인덱스로 쓴다).
  const w = new Array<number>(46).fill(0);
  for (let n = 1; n <= 45; n += 1) {
    const e = ELEMENT_OF_NUMBER[n];
    let weight: number = WEIGHT.base;
    if (e === favorable) weight += WEIGHT.favorable;
    if (e === helper) weight += WEIGHT.helper;
    // 그날 일진의 천간·지지 오행. 둘 다 같은 오행이면 두 번 더해져 그날 색이 진해진다.
    for (const de of dayElements) if (e === de) weight += WEIGHT.dayElement;
    w[n] = weight;
  }
  return w;
}

/** 가중치대로 6개를 중복 없이 뽑는다. */
function drawOnce(weights: readonly number[], rng: Rng): number[] {
  const remaining = weights.slice();
  const picked: number[] = [];

  for (let i = 0; i < 6; i += 1) {
    let total = 0;
    for (let n = 1; n <= 45; n += 1) total += remaining[n];

    let point = rng() * total;
    for (let n = 1; n <= 45; n += 1) {
      point -= remaining[n];
      if (point <= 0) {
        picked.push(n);
        remaining[n] = 0; // 뽑힌 번호는 후보에서 뺀다
        break;
      }
    }
  }

  return picked.sort((a, b) => a - b);
}

/**
 * 그날 그 사람의 번호 한 게임.
 *
 * `nth` 는 "오늘 몇 번째로 뽑은 조합인가"다. 0이 기본이고, 광고를 보고 다시 뽑으면
 * 1, 2… 로 올라간다. 씨앗에 들어가므로 같은 회수를 다시 열면 같은 조합이 나온다 -
 * 날짜·생일·회수가 같으면 결과도 같다.
 */
export function drawSajuNumbers(chart: Chart, dateKey: string, birthKey: string, nth = 0): SajuDraw {
  const [year, month, day] = dateKey.split("-").map(Number);
  const fortune = dayFortune(chart, { year, month, day });
  const profile = analyzeElements(chart);

  const dayElements = [STEM_ELEMENT[fortune.pillar.stem], BRANCH_ELEMENT[fortune.pillar.branch]];
  const weights = weightsFor(profile.favorable, profile.helper, dayElements);

  const rng = seededRng(`saju|${dateKey}|${birthKey}|${nth}`);
  let numbers = drawOnce(weights, rng);
  for (let i = 0; i < MAX_TRIES && !passesCommonFilters(numbers); i += 1) {
    numbers = drawOnce(weights, rng);
  }

  const headline = headlineReason(fortune);

  return {
    numbers,
    favorable: profile.favorable,
    dayPillar: pillarText(fortune.pillar),
    score: fortune.score,
    grade: fortune.grade,
    // 근거가 없는 날도 있다(평범한 날). 그때는 용신을 그대로 말한다 - 번호를 그 기운에서
    // 골랐으니 거짓이 아니다.
    reason: headline?.hint ?? `${profile.favorable} 기운이 당신에게 필요한 날이에요`,
  };
}

/** 생일을 씨앗 문자열로. 같은 사람이면 항상 같아야 한다. */
export function birthKeyOf(birth: BirthInput): string {
  const time = birth.hour === undefined ? "시간모름" : `${birth.hour}:${birth.minute ?? 0}`;
  return `${birth.calendar}|${birth.year}-${birth.month}-${birth.day}|${birth.isLeapMonth ? "윤" : "평"}|${time}|${birth.gender}`;
}

/** 생일에서 원국을 만든다. 화면이 매번 다시 만들지 않게 호출부가 캐시한다. */
export function chartOf(birth: BirthInput): Chart {
  return buildChart(birth);
}
