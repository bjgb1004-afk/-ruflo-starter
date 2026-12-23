import { seededRng, type Rng } from "@/features/generator/bandGenerator";
import { passesCommonFilters } from "@/features/generator/geniusGenerator";
import { buildChart, pillarsAt, type BirthInput, type Chart } from "./engine/chart";
import { dayFortune, headlineReason, type DayFortune, type DayGrade } from "./engine/daily";
import { ELEMENTS, analyzeElements, type ElementProfile } from "./engine/elements";
import {
  BRANCHES,
  BRANCH_ANIMAL,
  BRANCH_ELEMENT,
  ELEMENT_HANJA,
  GENERATES,
  STEM_ELEMENT,
  pillarText,
  type Branch,
  type Element,
} from "./engine/ganzhi";
import { currentMajorLuck } from "./engine/luck";
import { NOBLEMAN } from "./engine/shensha";
import { elementOfGroup } from "./engine/tenGods";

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

/**
 * 무엇을 근거로 뽑을지. 2026-12-23에 하나(오늘의 기운)에서 여섯으로 늘렸다.
 * 여섯 다 이미 있던 사주 계산에서 나온다 - 이름만 다른 무작위를 만들지 않는다.
 */
export type SajuMode = "today" | "wealth" | "noble" | "fill" | "luck" | "match";

export const SAJU_MODES: readonly { id: SajuMode; label: string; sub: string }[] = [
  { id: "today", label: "오늘의 기운", sub: "내게 필요한 기운과 오늘 일진" },
  { id: "wealth", label: "재물운", sub: "내 사주에서 돈을 뜻하는 기운" },
  { id: "noble", label: "귀인", sub: "나를 돕는 천을귀인 띠의 자리" },
  { id: "fill", label: "부족한 기운", sub: "내 사주에 가장 적은 오행 채우기" },
  { id: "luck", label: "올해 운", sub: "지금 대운과 올해 세운의 기운" },
  { id: "match", label: "궁합", sub: "두 사람에게 필요한 기운을 같이" },
];

export interface SajuOptions {
  mode?: SajuMode;
  /** 궁합 상대의 원국. mode가 match일 때만 쓴다. */
  partner?: Chart | null;
  /** 상대 생일의 씨앗 문자열(birthKeyOf). 상대가 바뀌면 번호도 바뀌어야 한다. */
  partnerKey?: string;
  /** 꼭 넣을 번호. */
  include?: readonly number[];
  /** 뺄 번호. */
  exclude?: readonly number[];
}

/** 넣을 번호를 다 고르게 하면 뽑을 게 없다. 두 자리는 사주가 고른다. */
export const MAX_INCLUDE = 4;
/** 많이 빼면 기운과 상관없이 남은 번호만 나온다. */
export const MAX_EXCLUDE = 20;

export interface SajuPick {
  number: number;
  element: Element;
  /** 이 번호를 더 잘 뽑히게 한 근거들. 비어 있으면 근거 없이 섞인 번호다. */
  why: string[];
}

export interface SajuDraw {
  /** 6개, 오름차순 */
  numbers: number[];
  /** 번호별 풀이. numbers와 같은 순서다. */
  picks: SajuPick[];
  /** 용신 - 이 사람에게 가장 필요한 오행. 번호를 고른 주된 근거다. */
  favorable: Element;
  /** 오늘 일진. "갑자" 꼴 */
  dayPillar: string;
  /** 0~100. 50이 평범한 날이다. */
  score: number;
  grade: DayGrade;
  /** 화면에 그대로 띄울 한 줄. 고른 방식의 근거다. */
  reason: string;
}

/**
 * 가중치. **0을 주지 않는다** - 기신 오행을 아예 빼면 45개 중 9개가 영영 안 나와
 * 번호가 한쪽으로 심하게 쏠린다. 덜 나오게만 한다(유저가 직접 뺀 번호만 0이다).
 */
const WEIGHT = { main: 4, helper: 2, dayElement: 2, branch: 6, base: 1 } as const;

/** 재시도 상한. 가중치가 쏠린 추출이라 공통 필터를 못 넘기는 경우가 있다. */
const MAX_TRIES = 200;

/** 번호를 더 잘 뽑히게 하는 근거 하나. */
interface Boost {
  matches: (n: number) => boolean;
  amount: number;
  why: string;
}

const elementBoost = (element: Element, amount: number, why: string): Boost => ({
  matches: (n) => ELEMENT_OF_NUMBER[n] === element,
  amount,
  why,
});

/** 그 오행을 낳는 오행. 물이 나무를 키우니 목의 어머니는 수다. */
const motherOf = (element: Element): Element =>
  (Object.keys(GENERATES) as Element[]).find((e) => GENERATES[e] === element)!;

/**
 * 띠(지지)에 딸린 번호. 자1·축2 … 해12를 45까지 돌린다(자 = 1·13·25·37).
 * 오행 표로는 귀인을 못 담는다 - 귀인 띠 둘이 서로 다른 오행인 경우가 많다.
 */
export function numbersOfBranch(branch: Branch): number[] {
  const out: number[] = [];
  for (let n = BRANCHES.indexOf(branch) + 1; n <= 45; n += 12) out.push(n);
  return out;
}

const withHanja = (e: Element) => `${e}(${ELEMENT_HANJA[e]})`;

/** 방식별 근거와 화면에 띄울 한 줄. */
function basisOf(
  chart: Chart,
  fortune: DayFortune,
  profile: ElementProfile,
  options: SajuOptions,
): { boosts: Boost[]; reason: string } {
  // 그날 일진의 천간·지지 오행. 둘 다 같은 오행이면 두 번 더해져 그날 색이 진해진다.
  // 어느 방식이든 들어간다 - 빼면 날이 바뀌어도 근거가 그대로라 매일 올 이유가 없다.
  const day = [STEM_ELEMENT[fortune.pillar.stem], BRANCH_ELEMENT[fortune.pillar.branch]].map((e) =>
    elementBoost(e, WEIGHT.dayElement, "오늘 일진"),
  );

  switch (options.mode ?? "today") {
    case "wealth": {
      const money = elementOfGroup(chart.dayMaster, "재성");
      const source = motherOf(money);
      return {
        boosts: [
          elementBoost(money, WEIGHT.main, "재물"),
          elementBoost(source, WEIGHT.helper, "재물을 키움"),
          ...day,
        ],
        reason: `내 사주에서 재물을 뜻하는 기운은 ${withHanja(money)}예요. 그 번호와, 재물을 키우는 ${withHanja(source)} 번호를 더 담았어요`,
      };
    }
    case "noble": {
      const branches = NOBLEMAN[chart.dayMaster];
      return {
        boosts: [
          ...branches.map((b) => {
            const own = new Set(numbersOfBranch(b));
            return { matches: (n: number) => own.has(n), amount: WEIGHT.branch, why: `귀인 ${BRANCH_ANIMAL[b]}` };
          }),
          ...day,
        ],
        reason: `나를 돕는 천을귀인 띠: ${branches.map((b) => `${BRANCH_ANIMAL[b]}(${b})`).join(", ")}. 열두 띠 순서로 그 자리에 오는 번호를 더 담았어요`,
      };
    }
    case "fill": {
      const weakest = ELEMENTS.reduce((a, b) => (profile.scores[b] < profile.scores[a] ? b : a));
      const share = Math.round(profile.ratios[weakest] * 100);
      return {
        boosts: [
          elementBoost(weakest, WEIGHT.main, "부족한 기운"),
          elementBoost(motherOf(weakest), WEIGHT.helper, "채워주는 기운"),
          ...day,
        ],
        reason:
          share === 0
            ? `내 사주에는 ${withHanja(weakest)} 기운이 없어요. 그 번호를 더 담아 채웠어요`
            : `내 사주에서 ${withHanja(weakest)} 기운이 ${share}%로 가장 적어요. 그 번호를 더 담아 채웠어요`,
      };
    }
    case "luck": {
      const major = currentMajorLuck(chart, fortune.epochMs).pillar;
      const year = pillarsAt(fortune.epochMs).year;
      return {
        boosts: [
          elementBoost(STEM_ELEMENT[major.stem], WEIGHT.helper, "대운"),
          elementBoost(BRANCH_ELEMENT[major.branch], WEIGHT.helper, "대운"),
          elementBoost(STEM_ELEMENT[year.stem], WEIGHT.helper, "세운"),
          elementBoost(BRANCH_ELEMENT[year.branch], WEIGHT.helper, "세운"),
          ...day,
        ],
        reason: `지금 내 대운은 ${pillarText(major)} 대운, 올해는 ${pillarText(year)}년이에요. 두 운에 든 기운의 번호를 더 담았어요`,
      };
    }
    case "match": {
      if (!options.partner) throw new Error("궁합 번호에는 상대 사주가 필요하다");
      const theirs = analyzeElements(options.partner).favorable;
      return {
        boosts: [
          elementBoost(profile.favorable, WEIGHT.main, "나에게 필요"),
          elementBoost(theirs, WEIGHT.main, "상대에게 필요"),
          ...day,
        ],
        reason:
          theirs === profile.favorable
            ? `두 사람 다 ${withHanja(theirs)} 기운이 필요해요. 그 번호를 훨씬 더 담았어요`
            : `나는 ${withHanja(profile.favorable)}, 상대는 ${withHanja(theirs)} 기운이 필요해요. 두 기운의 번호를 같이 담았어요`,
      };
    }
    default:
      return {
        boosts: [
          elementBoost(profile.favorable, WEIGHT.main, "필요한 기운"),
          elementBoost(profile.helper, WEIGHT.helper, "돕는 기운"),
          ...day,
        ],
        // 근거가 없는 날도 있다(평범한 날). 그때는 용신을 그대로 말한다 - 번호를 그 기운에서
        // 골랐으니 거짓이 아니다.
        reason: headlineReason(fortune)?.hint ?? `${profile.favorable} 기운이 당신에게 필요한 날이에요`,
      };
  }
}

function weightsFor(boosts: readonly Boost[], include: readonly number[], exclude: readonly number[]): number[] {
  // index 0 은 안 쓴다(번호가 1부터라 1~45를 그대로 인덱스로 쓴다).
  const w = new Array<number>(46).fill(0);
  for (let n = 1; n <= 45; n += 1) {
    // 넣기로 한 번호는 이미 자리가 있으니 추첨통에서 뺀다.
    if (include.includes(n) || exclude.includes(n)) continue;
    w[n] = boosts.reduce<number>((sum, b) => sum + (b.matches(n) ? b.amount : 0), WEIGHT.base);
  }
  return w;
}

/** 넣기로 한 번호에 이어 가중치대로 6개까지 중복 없이 뽑는다. */
function drawOnce(weights: readonly number[], include: readonly number[], rng: Rng): number[] {
  const remaining = weights.slice();
  const picked = [...include];

  while (picked.length < 6) {
    let total = 0;
    for (let n = 1; n <= 45; n += 1) total += remaining[n];

    let point = rng() * total;
    for (let n = 1; n <= 45; n += 1) {
      if (remaining[n] === 0) continue; // 뺀 번호가 0점에 걸려 뽑히지 않게 한다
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
 * 뽑기 방식과 조건을 씨앗에 붙일 꼬리표로 만든다. **아무것도 안 고르면 빈 문자열이다** -
 * 그래야 "오늘의 기운" 번호가 방식이 하나뿐이던 때와 똑같이 나온다.
 */
export function optionsKeyOf(options: SajuOptions = {}): string {
  const mode = options.mode ?? "today";
  const list = (numbers?: readonly number[]) => [...(numbers ?? [])].sort((a, b) => a - b).join(",");
  const include = list(options.include);
  const exclude = list(options.exclude);
  return [
    mode === "today" ? "" : `|${mode}`,
    mode === "match" ? `|${options.partnerKey ?? ""}` : "",
    include ? `|+${include}` : "",
    exclude ? `|-${exclude}` : "",
  ].join("");
}

/**
 * 그날 그 사람의 번호를 `count`게임. 앞에서부터 몇 번째인지가 씨앗에 들어가므로, 더 뽑아도
 * 앞의 게임은 그대로고 다시 열면 같은 조합이 나온다.
 */
export function drawSajuGames(
  chart: Chart,
  dateKey: string,
  birthKey: string,
  count: number,
  options: SajuOptions = {},
): SajuDraw[] {
  const include = [...new Set(options.include ?? [])].slice(0, MAX_INCLUDE);
  const exclude = [...new Set(options.exclude ?? [])].filter((n) => !include.includes(n)).slice(0, MAX_EXCLUDE);

  const [year, month, day] = dateKey.split("-").map(Number);
  const fortune = dayFortune(chart, { year, month, day });
  const profile = analyzeElements(chart);
  const { boosts, reason } = basisOf(chart, fortune, profile, options);
  const weights = weightsFor(boosts, include, exclude);
  const optionsKey = optionsKeyOf({ ...options, include, exclude });

  const seen = new Set<string>();
  return Array.from({ length: count }, (_, nth) => {
    const rng = seededRng(`saju|${dateKey}|${birthKey}${optionsKey}|${nth}`);
    let numbers = drawOnce(weights, include, rng);
    // 넣을 번호를 1·2·3처럼 고르면 공통 필터는 끝까지 못 넘는다. 그때는 유저가 고른 쪽을
    // 따르고 마지막 조합을 준다. 앞에서 이미 나온 조합도 다시 뽑는다.
    for (
      let i = 0;
      i < MAX_TRIES && (!passesCommonFilters(numbers) || seen.has(numbers.join(",")));
      i += 1
    ) {
      numbers = drawOnce(weights, include, rng);
    }
    seen.add(numbers.join(","));

    return {
      numbers,
      picks: numbers.map((n) => ({
        number: n,
        element: ELEMENT_OF_NUMBER[n],
        why: include.includes(n)
          ? ["직접 고름"]
          : [...new Set(boosts.filter((b) => b.matches(n)).map((b) => b.why))],
      })),
      favorable: profile.favorable,
      dayPillar: pillarText(fortune.pillar),
      score: fortune.score,
      grade: fortune.grade,
      reason,
    };
  });
}

/** 한 게임만. `nth`는 "오늘 몇 번째로 뽑은 조합인가"다. */
export function drawSajuNumbers(
  chart: Chart,
  dateKey: string,
  birthKey: string,
  nth = 0,
  options: SajuOptions = {},
): SajuDraw {
  return drawSajuGames(chart, dateKey, birthKey, nth + 1, options)[nth];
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
