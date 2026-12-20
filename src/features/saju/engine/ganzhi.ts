/**
 * 천간·지지 상수와 60갑자 산술.
 *
 * 한글을 표준 표기로 쓴다. 한국 앱이고, 화면·해석문·저장 전부 한글로 흐르는 게
 * 변환 지점을 줄인다. 한자는 표시용으로만 곁들인다.
 */

export const STEMS = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'] as const;
export const BRANCHES = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'] as const;

export type Stem = (typeof STEMS)[number];
export type Branch = (typeof BRANCHES)[number];
export type Element = '목' | '화' | '토' | '금' | '수';
export type Polarity = '양' | '음';

export type Pillar = { stem: Stem; branch: Branch };

export const STEM_HANJA: Record<Stem, string> = {
  갑: '甲', 을: '乙', 병: '丙', 정: '丁', 무: '戊',
  기: '己', 경: '庚', 신: '辛', 임: '壬', 계: '癸',
};

export const BRANCH_HANJA: Record<Branch, string> = {
  자: '子', 축: '丑', 인: '寅', 묘: '卯', 진: '辰', 사: '巳',
  오: '午', 미: '未', 신: '申', 유: '酉', 술: '戌', 해: '亥',
};

export const BRANCH_ANIMAL: Record<Branch, string> = {
  자: '쥐', 축: '소', 인: '호랑이', 묘: '토끼', 진: '용', 사: '뱀',
  오: '말', 미: '양', 신: '원숭이', 유: '닭', 술: '개', 해: '돼지',
};

export const ELEMENT_HANJA: Record<Element, string> = {
  목: '木', 화: '火', 토: '土', 금: '金', 수: '水',
};

export const STEM_ELEMENT: Record<Stem, Element> = {
  갑: '목', 을: '목', 병: '화', 정: '화', 무: '토',
  기: '토', 경: '금', 신: '금', 임: '수', 계: '수',
};

export const BRANCH_ELEMENT: Record<Branch, Element> = {
  자: '수', 축: '토', 인: '목', 묘: '목', 진: '토', 사: '화',
  오: '화', 미: '토', 신: '금', 유: '금', 술: '토', 해: '수',
};

/** 천간·지지 모두 짝수 번째가 양이다. */
export function stemPolarity(stem: Stem): Polarity {
  return STEMS.indexOf(stem) % 2 === 0 ? '양' : '음';
}

export function branchPolarity(branch: Branch): Polarity {
  return BRANCHES.indexOf(branch) % 2 === 0 ? '양' : '음';
}

/** 오행 상생: 목→화→토→금→수→목 */
export const GENERATES: Record<Element, Element> = {
  목: '화', 화: '토', 토: '금', 금: '수', 수: '목',
};

/** 오행 상극: 목→토→수→화→금→목 */
export const OVERCOMES: Record<Element, Element> = {
  목: '토', 토: '수', 수: '화', 화: '금', 금: '목',
};

/**
 * 지장간(支藏干) — 지지 안에 숨은 천간과 그 세력(일수).
 * 오행 강약을 지지까지 포함해 재는 근거가 된다. 여기(餘氣)/중기(中氣)/정기(正氣) 순.
 */
export const HIDDEN_STEMS: Record<Branch, { stem: Stem; days: number }[]> = {
  자: [{ stem: '임', days: 10 }, { stem: '계', days: 20 }],
  축: [{ stem: '계', days: 9 }, { stem: '신', days: 3 }, { stem: '기', days: 18 }],
  인: [{ stem: '무', days: 7 }, { stem: '병', days: 7 }, { stem: '갑', days: 16 }],
  묘: [{ stem: '갑', days: 10 }, { stem: '을', days: 20 }],
  진: [{ stem: '을', days: 9 }, { stem: '계', days: 3 }, { stem: '무', days: 18 }],
  사: [{ stem: '무', days: 7 }, { stem: '경', days: 7 }, { stem: '병', days: 16 }],
  오: [{ stem: '병', days: 10 }, { stem: '기', days: 9 }, { stem: '정', days: 11 }],
  미: [{ stem: '정', days: 9 }, { stem: '을', days: 3 }, { stem: '기', days: 18 }],
  신: [{ stem: '무', days: 7 }, { stem: '임', days: 7 }, { stem: '경', days: 16 }],
  유: [{ stem: '경', days: 10 }, { stem: '신', days: 20 }],
  술: [{ stem: '신', days: 9 }, { stem: '정', days: 3 }, { stem: '무', days: 18 }],
  해: [{ stem: '무', days: 7 }, { stem: '갑', days: 7 }, { stem: '임', days: 16 }],
};

/** 60갑자 순번(0-59) → 간지 */
export function pillarFromSexagenary(index: number): Pillar {
  const i = ((index % 60) + 60) % 60;
  return { stem: STEMS[i % 10], branch: BRANCHES[i % 12] };
}

/** 간지 → 60갑자 순번(0-59) */
export function sexagenaryIndex(pillar: Pillar): number {
  const s = STEMS.indexOf(pillar.stem);
  const b = BRANCHES.indexOf(pillar.branch);
  // 천간은 10주기, 지지는 12주기. 둘을 동시에 만족하는 순번은 60 안에 하나뿐이다.
  for (let i = 0; i < 60; i += 1) {
    if (i % 10 === s && i % 12 === b) return i;
  }
  throw new Error(`존재하지 않는 간지: ${pillar.stem}${pillar.branch}`);
}

export function pillarText(pillar: Pillar): string {
  return `${pillar.stem}${pillar.branch}`;
}

export function pillarHanja(pillar: Pillar): string {
  return `${STEM_HANJA[pillar.stem]}${BRANCH_HANJA[pillar.branch]}`;
}
