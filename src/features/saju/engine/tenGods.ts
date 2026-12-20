/**
 * 십신(十神) — 일간에서 본 다른 글자의 역할.
 *
 * 해석문이 "재물", "직장", "어머니", "경쟁자" 같은 현실 언어로 내려오는 통로다.
 * 오행 관계(같다/생한다/극한다) × 음양(같다/다르다) 의 곱으로 열 가지가 나온다.
 */
import {
  GENERATES,
  OVERCOMES,
  STEM_ELEMENT,
  stemPolarity,
  HIDDEN_STEMS,
  type Branch,
  type Element,
  type Stem,
} from './ganzhi';

export const TEN_GODS = [
  '비견', '겁재', '식신', '상관', '편재',
  '정재', '편관', '정관', '편인', '정인',
] as const;

export type TenGod = (typeof TEN_GODS)[number];

/** 십신을 다섯 갈래로 묶은 것. 강약 판정과 해석 분류에 쓴다. */
export type TenGodGroup = '비겁' | '식상' | '재성' | '관성' | '인성';

/**
 * 십신 묶음이 현실에서 가리키는 분야. **한 곳에만 적는다.**
 *
 * 신년운세 분야 칸과 만세력 대운 칸이 같은 것을 다른 말로 부르면("대인운" 과
 * "사람") 같은 앱 안에서 용어가 갈라진다. 화면마다 꼬리말만 붙여 쓴다.
 */
export const TEN_GOD_GROUP_LABEL: Record<TenGodGroup, string> = {
  재성: '금전',
  관성: '일·직장',
  비겁: '대인',
  인성: '공부·문서',
  식상: '표현',
};

export const TEN_GOD_GROUP: Record<TenGod, TenGodGroup> = {
  비견: '비겁', 겁재: '비겁',
  식신: '식상', 상관: '식상',
  편재: '재성', 정재: '재성',
  편관: '관성', 정관: '관성',
  편인: '인성', 정인: '인성',
};

/** 십신이 일상 언어로 무엇을 가리키는가. 해석문 생성에서 참조한다. */
export const TEN_GOD_MEANING: Record<TenGod, string> = {
  비견: '동료·경쟁자·자립',
  겁재: '동업·나눔·손실',
  식신: '표현·여유·먹을 복',
  상관: '재능·반항·구설',
  편재: '유동 자금·기회·활동 무대',
  정재: '고정 수입·성실·배우자(남)',
  편관: '압박·책임·갑작스러운 일',
  정관: '직장·규율·명예·배우자(여)',
  편인: '비주류 학문·직관·눈치',
  정인: '배움·문서·어머니·보호',
};

export function tenGod(dayMaster: Stem, other: Stem): TenGod {
  const mine = STEM_ELEMENT[dayMaster];
  const theirs = STEM_ELEMENT[other];
  const samePolarity = stemPolarity(dayMaster) === stemPolarity(other);

  if (theirs === mine) return samePolarity ? '비견' : '겁재';
  if (GENERATES[mine] === theirs) return samePolarity ? '식신' : '상관';
  if (OVERCOMES[mine] === theirs) return samePolarity ? '편재' : '정재';
  if (OVERCOMES[theirs] === mine) return samePolarity ? '편관' : '정관';
  if (GENERATES[theirs] === mine) return samePolarity ? '편인' : '정인';

  throw new Error(`십신 판정 실패: ${dayMaster} vs ${other}`);
}

/** 지지의 십신. 정기(正氣, 지장간 마지막)를 대표로 삼는 통례를 따른다. */
export function branchTenGod(dayMaster: Stem, branch: Branch): TenGod {
  const hidden = HIDDEN_STEMS[branch];
  return tenGod(dayMaster, hidden[hidden.length - 1].stem);
}

/** 지지 안의 모든 지장간에 대한 십신. 세력 계산에 쓴다. */
export function hiddenTenGods(dayMaster: Stem, branch: Branch): { god: TenGod; days: number }[] {
  return HIDDEN_STEMS[branch].map((h) => ({ god: tenGod(dayMaster, h.stem), days: h.days }));
}

/** 일간에서 본 각 오행의 역할. 용신을 오행으로 말할 때 필요하다. */
export function groupOfElement(dayMaster: Stem, element: Element): TenGodGroup {
  const mine = STEM_ELEMENT[dayMaster];

  if (element === mine) return '비겁';
  if (GENERATES[mine] === element) return '식상';
  if (OVERCOMES[mine] === element) return '재성';
  if (OVERCOMES[element] === mine) return '관성';
  return '인성';
}

/** 역방향: 일간 기준으로 어떤 오행이 그 역할을 맡는가. */
export function elementOfGroup(dayMaster: Stem, group: TenGodGroup): Element {
  const mine = STEM_ELEMENT[dayMaster];

  switch (group) {
    case '비겁': return mine;
    case '식상': return GENERATES[mine];
    case '재성': return OVERCOMES[mine];
    case '관성': return (Object.keys(OVERCOMES) as Element[]).find((e) => OVERCOMES[e] === mine)!;
    case '인성': return (Object.keys(GENERATES) as Element[]).find((e) => GENERATES[e] === mine)!;
  }
}
