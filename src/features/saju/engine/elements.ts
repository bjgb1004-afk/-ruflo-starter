/**
 * 오행 세력과 신강·신약, 용신 판정.
 *
 * 해석의 방향을 정하는 단계다. 같은 사건도 신강한 사람에게는 "밀어붙여라",
 * 신약한 사람에게는 "혼자 지지 마라"로 갈린다.
 */
import type { Chart } from './chart';
import {
  GENERATES,
  HIDDEN_STEMS,
  OVERCOMES,
  STEM_ELEMENT,
  type Element,
  type Pillar,
} from './ganzhi';
import { elementOfGroup, groupOfElement, type TenGodGroup } from './tenGods';

export const ELEMENTS: Element[] = ['목', '화', '토', '금', '수'];

/**
 * 오행 한 줄 뜻. 만세력 화면이 "목화토금수가 뭔데요"에 답하는 데 쓴다.
 *
 * 말은 `daily.ts` 의 길일 문구(FAVOR_HINTS)에서 그대로 가져왔다 — 달력에서는
 * "뻗어나가는 기운"이라 해놓고 만세력에서는 다른 말을 쓰면 같은 글자를 두
 * 화면이 다르게 설명하는 꼴이 된다.
 */
export const ELEMENT_MEANING: Record<Element, string> = {
  목: '뻗어나감 · 시작',
  화: '드러냄 · 표현',
  토: '자리 잡음 · 매듭',
  금: '끊고 맺음 · 결단',
  수: '생각 · 배움',
};

/**
 * 오행에 딸린 색·방위·수. **전통 대응표 그대로다 — 우리가 고른 것이 없다.**
 *
 * 색과 방위는 오방색(五方色), 수는 하도(河圖)의 생성수다. 점신은 이걸
 * `행운의 색 / 행운의 숫자 / 행운의 방향` 세 칸으로 내는데, 우리는 용신이
 * 이미 계산돼 있으니 표 하나만 있으면 같은 칸이 선다.
 */
export const ELEMENT_COLOR: Record<Element, string> = {
  목: '청색·초록',
  화: '적색',
  토: '황색',
  금: '백색',
  수: '흑색·남색',
};

export const ELEMENT_DIRECTION: Record<Element, string> = {
  목: '동쪽',
  화: '남쪽',
  토: '중앙',
  금: '서쪽',
  수: '북쪽',
};

/** 하도 생성수. 수1·6 화2·7 목3·8 금4·9 토5·10 */
export const ELEMENT_NUMBERS: Record<Element, [number, number]> = {
  목: [3, 8],
  화: [2, 7],
  토: [5, 10],
  금: [4, 9],
  수: [1, 6],
};

export type Lucky = {
  /** 어느 오행에서 나왔는지. 화면이 근거를 밝힐 때 쓴다. */
  element: Element;
  color: string;
  direction: string;
  numbers: [number, number];
};

/**
 * 그 사람의 행운 셋. **용신(가장 필요한 오행)에서 나온다.**
 *
 * 가장 많은 오행이 아니라 **모자란 오행**이다 — 많은 쪽을 더 채우면 치우침이
 * 심해진다. 만세력 화면이 "개수가 많다고 좋은 것이 아닙니다" 라고 말하는 것과
 * 같은 이야기라, 두 화면이 어긋나지 않는다.
 */
export function luckyOf(profile: ElementProfile): Lucky {
  const element = profile.favorable;
  return {
    element,
    color: ELEMENT_COLOR[element],
    direction: ELEMENT_DIRECTION[element],
    numbers: ELEMENT_NUMBERS[element],
  };
}

export type Strength = '극신약' | '신약' | '중화' | '신강' | '극신강';

export type ElementProfile = {
  /** 오행별 세력 점수 */
  scores: Record<Element, number>;
  /** 합이 1이 되도록 정규화한 비율 */
  ratios: Record<Element, number>;
  /** 십신 그룹별 세력 */
  groupScores: Record<TenGodGroup, number>;
  strength: Strength;
  /** 일간을 돕는 세력의 비중 (0~1) */
  supportRatio: number;
  /** 용신 — 이 사주에 가장 필요한 오행 */
  favorable: Element;
  /** 희신 — 용신을 생해주는 오행 */
  helper: Element;
  /** 기신 — 용신을 극하는 오행 */
  hostile: Element;
  /** 원국에 아예 없는 오행 */
  missing: Element[];
};

/**
 * 자리별 가중치.
 * 월지가 가장 무겁다. 태어난 계절이 일간의 힘을 가장 크게 좌우한다는 게
 * 명리의 기본 전제(득령)이기 때문이다. 그 다음이 일지(득지).
 */
const BRANCH_WEIGHT = { year: 1.0, month: 2.0, day: 1.5, hour: 1.0 } as const;
const STEM_POINTS = 10;
const BRANCH_POINTS = 12;

function addScore(scores: Record<Element, number>, element: Element, amount: number): void {
  scores[element] += amount;
}

/**
 * 오행 세력 산출.
 *
 * ponytail: 가중치(천간 10, 지지 12, 월지 2배)는 유파마다 다른 관행적 수치다.
 * 절대값이 아니라 상대 비교에만 쓰이므로 이 정도로 충분하다. 실사용 피드백으로
 * 신강·신약 판정이 체감과 어긋나면 여기 숫자만 조정하면 된다.
 */
export function elementScores(chart: Chart): Record<Element, number> {
  const scores: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };

  const stems: Pillar[] = [chart.year, chart.month, chart.day];
  if (chart.hour) stems.push(chart.hour);
  for (const pillar of stems) {
    addScore(scores, STEM_ELEMENT[pillar.stem], STEM_POINTS);
  }

  const branches: { pillar: Pillar; weight: number }[] = [
    { pillar: chart.year, weight: BRANCH_WEIGHT.year },
    { pillar: chart.month, weight: BRANCH_WEIGHT.month },
    { pillar: chart.day, weight: BRANCH_WEIGHT.day },
  ];
  if (chart.hour) branches.push({ pillar: chart.hour, weight: BRANCH_WEIGHT.hour });

  for (const { pillar, weight } of branches) {
    // 지지 하나가 가진 힘을 지장간의 일수 비율대로 나눈다.
    const hidden = HIDDEN_STEMS[pillar.branch];
    const totalDays = hidden.reduce((sum, h) => sum + h.days, 0);
    for (const h of hidden) {
      addScore(scores, STEM_ELEMENT[h.stem], (BRANCH_POINTS * weight * h.days) / totalDays);
    }
  }

  return scores;
}

function classifyStrength(supportRatio: number): Strength {
  if (supportRatio < 0.3) return '극신약';
  if (supportRatio < 0.44) return '신약';
  if (supportRatio <= 0.56) return '중화';
  if (supportRatio <= 0.7) return '신강';
  return '극신강';
}

/**
 * 억부용신 — 넘치면 덜어내고 모자라면 채운다.
 *
 * ponytail: 조후용신(계절 한난조습)과 병약용신은 넣지 않았다. 억부만으로도
 * 해석문 분기는 충분히 갈리고, 세 방식을 섞으면 판정 근거를 설명하기 어려워진다.
 * 해석 품질이 여기서 막히면 조후를 먼저 추가한다.
 */
function pickFavorable(
  chart: Chart,
  strength: Strength,
  groupScores: Record<TenGodGroup, number>,
): Element {
  const needsSupport = strength === '극신약' || strength === '신약';
  const candidates: TenGodGroup[] = needsSupport
    ? ['인성', '비겁']
    : ['관성', '식상', '재성'];

  if (strength === '중화') {
    // 균형이 잡혔으면 가장 비어 있는 곳을 채운다.
    const scores = elementScores(chart);
    return ELEMENTS.reduce((weakest, e) => (scores[e] < scores[weakest] ? e : weakest), ELEMENTS[0]);
  }

  // 원국에 뿌리가 없는 오행은 용신 노릇을 못한다. 후보 중 실제 세력이 가장 큰 것을 고른다.
  const best = candidates.reduce((a, b) => (groupScores[a] >= groupScores[b] ? a : b));
  return elementOfGroup(chart.dayMaster, best);
}

export function analyzeElements(chart: Chart): ElementProfile {
  const scores = elementScores(chart);
  const total = ELEMENTS.reduce((sum, e) => sum + scores[e], 0);

  const ratios = Object.fromEntries(
    ELEMENTS.map((e) => [e, total === 0 ? 0 : scores[e] / total]),
  ) as Record<Element, number>;

  const groupScores: Record<TenGodGroup, number> = {
    비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0,
  };
  for (const element of ELEMENTS) {
    groupScores[groupOfElement(chart.dayMaster, element)] += scores[element];
  }

  const support = groupScores.비겁 + groupScores.인성;
  const supportRatio = total === 0 ? 0 : support / total;
  const strength = classifyStrength(supportRatio);
  const favorable = pickFavorable(chart, strength, groupScores);

  const helper = (Object.keys(GENERATES) as Element[]).find((e) => GENERATES[e] === favorable)!;
  const hostile = (Object.keys(OVERCOMES) as Element[]).find((e) => OVERCOMES[e] === favorable)!;

  return {
    scores,
    ratios,
    groupScores,
    strength,
    supportRatio,
    favorable,
    helper,
    hostile,
    missing: ELEMENTS.filter((e) => scores[e] === 0),
  };
}
