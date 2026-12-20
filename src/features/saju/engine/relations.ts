/**
 * 합·충·형·파·해 — 글자끼리의 작용.
 *
 * 원국 안에서만 보는 게 아니라 대운·세운이 들어왔을 때 무엇을 건드리는지 봐야 하므로,
 * 입력을 "이름표 붙은 글자 목록"으로 받는다. 원국 4주든, 원국+대운+세운 6주든 같은 함수로 본다.
 */
import {
  type Branch,
  type Element,
  type Pillar,
  type Stem,
} from './ganzhi';

export type RelationKind =
  | '천간합' | '천간충'
  | '육합' | '삼합' | '반합' | '방합'
  | '충' | '삼형' | '상형' | '자형' | '파' | '해' | '원진';

/** 관계가 좋은 쪽인지 부딪히는 쪽인지. 해석문 분기에 쓴다. */
export const RELATION_POLARITY: Record<RelationKind, '화합' | '충돌'> = {
  천간합: '화합', 육합: '화합', 삼합: '화합', 반합: '화합', 방합: '화합',
  천간충: '충돌', 충: '충돌', 삼형: '충돌', 상형: '충돌', 자형: '충돌',
  파: '충돌', 해: '충돌', 원진: '충돌',
};

/**
 * 관계 한 줄 뜻. 만세력 "자세한 표"가 이름만 늘어놓던 자리를 메운다.
 *
 * 이름(충·형·파·해)은 한자어라 글자만 봐서는 아무것도 전해지지 않는다.
 * 유저가 실기기에서 "도대체 뭘 말하는 건지 모르겠다"고 한 자리다.
 */
export const RELATION_MEANING: Record<RelationKind, string> = {
  천간합: '위 글자 둘이 손을 잡는다. 그 자리 기운이 다른 오행으로 묶인다',
  천간충: '위 글자 둘이 정면으로 부딪친다. 마음이 둘로 갈린다',
  육합: '아래 글자 둘이 짝을 이룬다. 두 자리 일이 묶여 같이 움직인다',
  삼합: '아래 글자 셋이 한 덩어리가 된다. 그 오행 쪽 일이 크게 불어난다',
  반합: '삼합에서 한 글자가 빠진 반쪽. 같은 방향이지만 힘은 약하다',
  방합: '같은 계절 글자끼리 모인다. 그 계절 기운이 한쪽으로 몰린다',
  충: '아래 글자 둘이 정면으로 부딪친다. 그 자리가 흔들리고 자리를 옮길 일이 잦다',
  삼형: '글자 셋이 서로 밀친다. 일이 꼬이고 시비·수술·송사 쪽으로 가기 쉽다',
  상형: '글자 둘이 서로 밀친다. 가까운 사이에서 탈이 난다',
  자형: '같은 글자가 겹쳐 스스로를 친다. 제 성질에 제가 다친다',
  파: '짜놓은 것이 깨진다. 벌여둔 일이 중간에 틀어진다',
  해: '모르는 사이에 갉아먹는다. 티 안 나게 서서히 어긋난다',
  원진: '까닭 없이 서로 껄끄럽다. 미워할 이유가 없는데 멀어진다',
};

export type Relation = {
  kind: RelationKind;
  /** 관여한 자리 이름표 — '년' '월' '일' '시' '대운' '세운' 등 */
  labels: string[];
  /** 관여한 글자 */
  chars: string[];
  /** 합으로 만들어지는 오행 (합에만 있음) */
  producedElement?: Element;
};

export type LabeledPillar = { label: string; pillar: Pillar };

const STEM_COMBINATIONS: { pair: [Stem, Stem]; element: Element }[] = [
  { pair: ['갑', '기'], element: '토' },
  { pair: ['을', '경'], element: '금' },
  { pair: ['병', '신'], element: '수' },
  { pair: ['정', '임'], element: '목' },
  { pair: ['무', '계'], element: '화' },
];

/** 천간충 — 무·기는 중앙 토라 충하는 짝이 없다. */
const STEM_CLASHES: [Stem, Stem][] = [
  ['갑', '경'], ['을', '신'], ['병', '임'], ['정', '계'],
];

const SIX_COMBINATIONS: { pair: [Branch, Branch]; element: Element }[] = [
  { pair: ['자', '축'], element: '토' },
  { pair: ['인', '해'], element: '목' },
  { pair: ['묘', '술'], element: '화' },
  { pair: ['진', '유'], element: '금' },
  { pair: ['사', '신'], element: '수' },
  { pair: ['오', '미'], element: '토' },
];

/** 삼합 — 셋이 모두 모이면 삼합, 왕지를 낀 둘만 모이면 반합. */
const TRIPLE_COMBINATIONS: { trio: [Branch, Branch, Branch]; peak: Branch; element: Element }[] = [
  { trio: ['신', '자', '진'], peak: '자', element: '수' },
  { trio: ['해', '묘', '미'], peak: '묘', element: '목' },
  { trio: ['인', '오', '술'], peak: '오', element: '화' },
  { trio: ['사', '유', '축'], peak: '유', element: '금' },
];

/** 방합 — 같은 계절의 세 글자. */
const DIRECTIONAL_COMBINATIONS: { trio: [Branch, Branch, Branch]; element: Element }[] = [
  { trio: ['인', '묘', '진'], element: '목' },
  { trio: ['사', '오', '미'], element: '화' },
  { trio: ['신', '유', '술'], element: '금' },
  { trio: ['해', '자', '축'], element: '수' },
];

const BRANCH_CLASHES: [Branch, Branch][] = [
  ['자', '오'], ['축', '미'], ['인', '신'], ['묘', '유'], ['진', '술'], ['사', '해'],
];

const TRIPLE_PUNISHMENTS: [Branch, Branch, Branch][] = [
  ['인', '사', '신'],
  ['축', '술', '미'],
];

const MUTUAL_PUNISHMENTS: [Branch, Branch][] = [['자', '묘']];
const SELF_PUNISHMENTS: Branch[] = ['진', '오', '유', '해'];

const DESTRUCTIONS: [Branch, Branch][] = [
  ['자', '유'], ['축', '진'], ['인', '해'], ['묘', '오'], ['사', '신'], ['미', '술'],
];

const HARMS: [Branch, Branch][] = [
  ['자', '미'], ['축', '오'], ['인', '사'], ['묘', '진'], ['신', '해'], ['유', '술'],
];

/** 원진 — 이유 없이 껄끄러운 사이. 궁합에서 특히 많이 본다. */
const RESENTMENTS: [Branch, Branch][] = [
  ['자', '미'], ['축', '오'], ['인', '유'], ['묘', '신'], ['진', '해'], ['사', '술'],
];

function pairsOf<T>(items: T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) out.push([items[i], items[j]]);
  }
  return out;
}

function matches(pair: [string, string], a: string, b: string): boolean {
  return (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
}

export function findStemRelations(pillars: LabeledPillar[]): Relation[] {
  const found: Relation[] = [];

  for (const [x, y] of pairsOf(pillars)) {
    const a = x.pillar.stem;
    const b = y.pillar.stem;

    const combo = STEM_COMBINATIONS.find((c) => matches(c.pair, a, b));
    if (combo) {
      found.push({
        kind: '천간합',
        labels: [x.label, y.label],
        chars: [a, b],
        producedElement: combo.element,
      });
    }

    if (STEM_CLASHES.some((c) => matches(c, a, b))) {
      found.push({ kind: '천간충', labels: [x.label, y.label], chars: [a, b] });
    }
  }

  return found;
}

export function findBranchRelations(pillars: LabeledPillar[]): Relation[] {
  const found: Relation[] = [];
  const branches = pillars.map((p) => p.pillar.branch);
  const labelOf = (branch: Branch, used: Set<number>) => {
    const index = pillars.findIndex((p, i) => p.pillar.branch === branch && !used.has(i));
    if (index >= 0) used.add(index);
    return index >= 0 ? pillars[index].label : '';
  };

  // 삼합·방합은 셋이 모이는 것부터 본다. 셋이 모이면 그 안의 반합은 따로 세지 않는다.
  const claimedByTriple = new Set<Branch>();

  for (const { trio, element } of TRIPLE_COMBINATIONS) {
    if (trio.every((b) => branches.includes(b))) {
      const used = new Set<number>();
      found.push({
        kind: '삼합',
        labels: trio.map((b) => labelOf(b, used)),
        chars: [...trio],
        producedElement: element,
      });
      trio.forEach((b) => claimedByTriple.add(b));
    }
  }

  for (const { trio, element } of DIRECTIONAL_COMBINATIONS) {
    if (trio.every((b) => branches.includes(b))) {
      const used = new Set<number>();
      found.push({
        kind: '방합',
        labels: trio.map((b) => labelOf(b, used)),
        chars: [...trio],
        producedElement: element,
      });
    }
  }

  // 반합 — 왕지(자·묘·오·유)를 포함한 두 글자만 인정한다. 왕지가 빠지면 힘이 없다.
  for (const { trio, peak, element } of TRIPLE_COMBINATIONS) {
    if (trio.every((b) => claimedByTriple.has(b))) continue;
    if (!branches.includes(peak)) continue;

    for (const other of trio.filter((b) => b !== peak)) {
      if (!branches.includes(other)) continue;
      const used = new Set<number>();
      found.push({
        kind: '반합',
        labels: [labelOf(peak, used), labelOf(other, used)],
        chars: [peak, other],
        producedElement: element,
      });
    }
  }

  for (const [x, y] of pairsOf(pillars)) {
    const a = x.pillar.branch;
    const b = y.pillar.branch;
    const labels = [x.label, y.label];
    const chars = [a, b];

    const six = SIX_COMBINATIONS.find((c) => matches(c.pair, a, b));
    if (six) found.push({ kind: '육합', labels, chars, producedElement: six.element });
    if (BRANCH_CLASHES.some((c) => matches(c, a, b))) found.push({ kind: '충', labels, chars });
    if (MUTUAL_PUNISHMENTS.some((c) => matches(c, a, b))) found.push({ kind: '상형', labels, chars });
    if (a === b && SELF_PUNISHMENTS.includes(a)) found.push({ kind: '자형', labels, chars });
    if (DESTRUCTIONS.some((c) => matches(c, a, b))) found.push({ kind: '파', labels, chars });
    if (HARMS.some((c) => matches(c, a, b))) found.push({ kind: '해', labels, chars });
    if (RESENTMENTS.some((c) => matches(c, a, b))) found.push({ kind: '원진', labels, chars });
  }

  for (const trio of TRIPLE_PUNISHMENTS) {
    if (trio.every((b) => branches.includes(b))) {
      const used = new Set<number>();
      found.push({ kind: '삼형', labels: trio.map((b) => labelOf(b, used)), chars: [...trio] });
    }
  }

  return found;
}

export function findRelations(pillars: LabeledPillar[]): Relation[] {
  return [...findStemRelations(pillars), ...findBranchRelations(pillars)];
}

/** 원국 4주를 이름표 붙은 목록으로. 시주를 모르면 세 개만 나온다. */
export function chartPillars(chart: {
  year: Pillar; month: Pillar; day: Pillar; hour: Pillar | null;
}): LabeledPillar[] {
  const list: LabeledPillar[] = [
    { label: '년', pillar: chart.year },
    { label: '월', pillar: chart.month },
    { label: '일', pillar: chart.day },
  ];
  if (chart.hour) list.push({ label: '시', pillar: chart.hour });
  return list;
}
