import { buildChart } from './chart';
import { BRANCHES, STEMS, type Branch, type Pillar, type Stem } from './ganzhi';
import {
  RELATION_POLARITY,
  chartPillars,
  findBranchRelations,
  findRelations,
  findStemRelations,
  type LabeledPillar,
} from './relations';
import { findShenSha } from './shensha';

/** 지지만 바꿔 끼운 가짜 기둥. 관계 규칙만 따로 시험한다. */
function branchOnly(branches: Branch[]): LabeledPillar[] {
  return branches.map((branch, i) => ({
    label: ['년', '월', '일', '시'][i] ?? `기타${i}`,
    pillar: { stem: '갑' as Stem, branch } as Pillar,
  }));
}

function stemOnly(stems: Stem[]): LabeledPillar[] {
  return stems.map((stem, i) => ({
    label: ['년', '월', '일', '시'][i] ?? `기타${i}`,
    pillar: { stem, branch: '자' as Branch } as Pillar,
  }));
}

function kinds(relations: { kind: string }[]): string[] {
  return relations.map((r) => r.kind);
}

describe('천간 관계', () => {
  it('천간합 다섯 쌍을 찾는다', () => {
    const pairs: [Stem, Stem, string][] = [
      ['갑', '기', '토'], ['을', '경', '금'], ['병', '신', '수'],
      ['정', '임', '목'], ['무', '계', '화'],
    ];

    for (const [a, b, element] of pairs) {
      const found = findStemRelations(stemOnly([a, b]));
      expect(found).toHaveLength(1);
      expect(found[0].kind).toBe('천간합');
      expect(found[0].producedElement).toBe(element);
    }
  });

  it('천간충 네 쌍을 찾고 무·기에는 충이 없다', () => {
    for (const [a, b] of [['갑', '경'], ['을', '신'], ['병', '임'], ['정', '계']] as [Stem, Stem][]) {
      expect(kinds(findStemRelations(stemOnly([a, b])))).toContain('천간충');
    }
    expect(kinds(findStemRelations(stemOnly(['무', '기'])))).not.toContain('천간충');
  });

  it('순서를 바꿔도 같은 결과다', () => {
    expect(kinds(findStemRelations(stemOnly(['기', '갑'])))).toEqual(
      kinds(findStemRelations(stemOnly(['갑', '기']))),
    );
  });
});

describe('지지 관계', () => {
  it('육합 여섯 쌍', () => {
    const pairs: [Branch, Branch][] = [
      ['자', '축'], ['인', '해'], ['묘', '술'], ['진', '유'], ['사', '신'], ['오', '미'],
    ];
    for (const pair of pairs) {
      expect(kinds(findBranchRelations(branchOnly(pair)))).toContain('육합');
    }
  });

  it('충 여섯 쌍은 모두 정반대 지지다', () => {
    const pairs: [Branch, Branch][] = [
      ['자', '오'], ['축', '미'], ['인', '신'], ['묘', '유'], ['진', '술'], ['사', '해'],
    ];
    for (const [a, b] of pairs) {
      expect(kinds(findBranchRelations(branchOnly([a, b])))).toContain('충');
      // 충하는 지지는 여섯 칸 떨어져 있다.
      expect(Math.abs(BRANCHES.indexOf(a) - BRANCHES.indexOf(b))).toBe(6);
    }
  });

  it('삼합이 모이면 삼합으로 잡고 반합으로 중복 계산하지 않는다', () => {
    const found = findBranchRelations(branchOnly(['신', '자', '진']));
    const triple = found.filter((r) => r.kind === '삼합');
    const half = found.filter((r) => r.kind === '반합');

    expect(triple).toHaveLength(1);
    expect(triple[0].producedElement).toBe('수');
    expect(half).toHaveLength(0);
  });

  it('왕지를 낀 두 글자만 반합이다', () => {
    // 자(왕지) + 신 = 반합
    expect(kinds(findBranchRelations(branchOnly(['신', '자'])))).toContain('반합');
    // 신 + 진 = 왕지가 없으니 반합 아님
    expect(kinds(findBranchRelations(branchOnly(['신', '진'])))).not.toContain('반합');
  });

  it('방합은 같은 계절 세 글자다', () => {
    const found = findBranchRelations(branchOnly(['인', '묘', '진']));
    const directional = found.filter((r) => r.kind === '방합');

    expect(directional).toHaveLength(1);
    expect(directional[0].producedElement).toBe('목');
  });

  it('삼형과 자형', () => {
    expect(kinds(findBranchRelations(branchOnly(['인', '사', '신'])))).toContain('삼형');
    expect(kinds(findBranchRelations(branchOnly(['축', '술', '미'])))).toContain('삼형');
    expect(kinds(findBranchRelations(branchOnly(['자', '묘'])))).toContain('상형');
    expect(kinds(findBranchRelations(branchOnly(['진', '진'])))).toContain('자형');
    expect(kinds(findBranchRelations(branchOnly(['자', '자'])))).not.toContain('자형');
  });

  it('원진 여섯 쌍', () => {
    const pairs: [Branch, Branch][] = [
      ['자', '미'], ['축', '오'], ['인', '유'], ['묘', '신'], ['진', '해'], ['사', '술'],
    ];
    for (const pair of pairs) {
      expect(kinds(findBranchRelations(branchOnly(pair)))).toContain('원진');
    }
  });

  it('모든 관계 종류에 화합·충돌 분류가 붙어 있다', () => {
    let seed = 3;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    const seen = new Set<string>();
    for (let i = 0; i < 3000; i += 1) {
      const pillars = branchOnly(
        Array.from({ length: 4 }, () => BRANCHES[Math.floor(rand() * 12)]),
      );
      for (const relation of findBranchRelations(pillars)) {
        seen.add(relation.kind);
        expect(RELATION_POLARITY[relation.kind]).toBeTruthy();
      }
    }

    // 무작위 표본이면 웬만한 관계는 다 나온다.
    expect(seen.size).toBeGreaterThanOrEqual(9);
  });
});

describe('원국 전체 관계', () => {
  it('실제 사주에서 예외 없이 돈다', () => {
    let seed = 11;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };

    for (let i = 0; i < 500; i += 1) {
      const chart = buildChart({
        calendar: '양력',
        year: 1940 + Math.floor(rand() * 110),
        month: 1 + Math.floor(rand() * 12),
        day: 1 + Math.floor(rand() * 28),
        hour: Math.floor(rand() * 24),
        minute: 0,
        gender: '남',
      });

      for (const relation of findRelations(chartPillars(chart))) {
        expect(relation.labels.every((l) => l.length > 0)).toBe(true);
        expect(relation.chars.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('시간을 모르면 세 기둥만 본다', () => {
    const chart = buildChart({ calendar: '양력', year: 1990, month: 5, day: 20, gender: '남' });
    expect(chartPillars(chart)).toHaveLength(3);
    for (const relation of findRelations(chartPillars(chart))) {
      expect(relation.labels).not.toContain('시');
    }
  });
});

describe('신살', () => {
  it('천을귀인은 일간이 정한다', () => {
    const chart = {
      year: { stem: '갑', branch: '축' } as Pillar,
      month: { stem: '갑', branch: '자' } as Pillar,
      day: { stem: '갑', branch: '자' } as Pillar,
      hour: null,
      dayMaster: '갑' as Stem,
    };
    const found = findShenSha(chart);
    expect(found.find((s) => s.name === '천을귀인')?.labels).toEqual(['년']);
  });

  it('양인은 양간에만 붙는다', () => {
    const withBlade = findShenSha({
      year: { stem: '갑', branch: '묘' } as Pillar,
      month: { stem: '갑', branch: '자' } as Pillar,
      day: { stem: '갑', branch: '자' } as Pillar,
      hour: null,
      dayMaster: '갑',
    });
    expect(withBlade.some((s) => s.name === '양인')).toBe(true);

    const yinDay = findShenSha({
      year: { stem: '을', branch: '묘' } as Pillar,
      month: { stem: '을', branch: '자' } as Pillar,
      day: { stem: '을', branch: '자' } as Pillar,
      hour: null,
      dayMaster: '을',
    });
    expect(yinDay.some((s) => s.name === '양인')).toBe(false);
  });

  it('괴강은 해당 간지 자체에 붙는다', () => {
    const found = findShenSha({
      year: { stem: '갑', branch: '자' } as Pillar,
      month: { stem: '갑', branch: '자' } as Pillar,
      day: { stem: '경', branch: '진' } as Pillar,
      hour: null,
      dayMaster: '경',
    });
    expect(found.find((s) => s.name === '괴강')?.labels).toEqual(['일']);
  });

  it('모든 일간에서 예외 없이 돈다', () => {
    for (const stem of STEMS) {
      for (const branch of BRANCHES) {
        const found = findShenSha({
          year: { stem, branch } as Pillar,
          month: { stem, branch } as Pillar,
          day: { stem, branch } as Pillar,
          hour: { stem, branch } as Pillar,
          dayMaster: stem,
        });
        for (const s of found) expect(s.meaning.length).toBeGreaterThan(0);
      }
    }
  });
});
