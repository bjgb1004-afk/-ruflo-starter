/**
 * 신살(神殺) — 특정 조합에 붙는 이름표.
 *
 * 수백 가지가 전해지지만 일곱 개만 쓴다. 신살을 늘려도 해석의 결이 굵어지지 않고
 * "이것도 있고 저것도 있다"는 나열만 늘어난다. 사용자가 체감하는 것은
 * 자주 맞아떨어지는 소수의 신살이다.
 */
import type { Branch, Pillar, Stem } from './ganzhi';
import { pillarText } from './ganzhi';

export type ShenShaName =
  | '천을귀인' | '도화' | '역마' | '화개' | '양인' | '백호' | '괴강';

export type ShenSha = {
  name: ShenShaName;
  /** 어느 자리에 붙었는가 */
  labels: string[];
  meaning: string;
};

export const SHENSHA_MEANING: Record<ShenShaName, string> = {
  천을귀인: '막힐 때 도와주는 사람이 나타난다',
  도화: '사람을 끄는 매력. 이성 문제로도 나타난다',
  역마: '이동·출장·이사·해외. 한자리에 오래 있기 어렵다',
  화개: '고독을 견디는 힘. 예술·종교·연구와 맞는다',
  양인: '밀어붙이는 힘이 세다. 지나치면 다친다',
  백호: '갑작스러운 사고나 수술. 반대로 결단력으로도 쓰인다',
  괴강: '극단적으로 강한 기질. 크게 되거나 크게 꺾인다',
};

/** 천을귀인 — 일간이 정한다. */
export const NOBLEMAN: Record<Stem, Branch[]> = {
  갑: ['축', '미'], 무: ['축', '미'], 경: ['축', '미'],
  을: ['자', '신'], 기: ['자', '신'],
  병: ['해', '유'], 정: ['해', '유'],
  임: ['사', '묘'], 계: ['사', '묘'],
  신: ['인', '오'],
};

/** 도화·역마·화개는 삼합국이 정한다. 년지 또는 일지를 기준으로 본다. */
export const TRIPLE_GROUP: { members: Branch[]; peach: Branch; travel: Branch; canopy: Branch }[] = [
  { members: ['신', '자', '진'], peach: '유', travel: '인', canopy: '진' },
  { members: ['인', '오', '술'], peach: '묘', travel: '신', canopy: '술' },
  { members: ['사', '유', '축'], peach: '오', travel: '해', canopy: '축' },
  { members: ['해', '묘', '미'], peach: '자', travel: '사', canopy: '미' },
];

/**
 * 양인 — 양간에만 붙는다.
 * 음간에도 붙인다는 유파가 있으나 힘이 약해 해석에서 잘 안 쓰이므로 뺐다.
 */
export const YANG_BLADE: Partial<Record<Stem, Branch>> = {
  갑: '묘', 병: '오', 무: '오', 경: '유', 임: '자',
};

/** 백호대살 — 특정 간지 자체에 붙는다. */
export const WHITE_TIGER = ['갑진', '을미', '병술', '정축', '무진', '임술', '계축'];

/** 괴강 — 일주에 있을 때 특히 강하게 본다. */
export const KUIGANG = ['경진', '경술', '임진', '임술', '무술'];

export type ShenShaInput = {
  year: Pillar;
  month: Pillar;
  day: Pillar;
  hour: Pillar | null;
  dayMaster: Stem;
};

export function findShenSha(chart: ShenShaInput): ShenSha[] {
  const positions: { label: string; pillar: Pillar }[] = [
    { label: '년', pillar: chart.year },
    { label: '월', pillar: chart.month },
    { label: '일', pillar: chart.day },
  ];
  if (chart.hour) positions.push({ label: '시', pillar: chart.hour });

  const found: ShenSha[] = [];
  const add = (name: ShenShaName, labels: string[]) => {
    if (labels.length === 0) return;
    found.push({ name, labels, meaning: SHENSHA_MEANING[name] });
  };

  const labelsWhere = (predicate: (p: Pillar) => boolean) =>
    positions.filter((p) => predicate(p.pillar)).map((p) => p.label);

  add('천을귀인', labelsWhere((p) => NOBLEMAN[chart.dayMaster].includes(p.branch)));

  // 도화·역마·화개는 년지 기준과 일지 기준을 모두 본다. 둘 중 하나만 걸려도 인정한다.
  const anchors = [chart.year.branch, chart.day.branch];
  const groups = TRIPLE_GROUP.filter((g) => anchors.some((a) => g.members.includes(a)));
  const peaches = new Set(groups.map((g) => g.peach));
  const travels = new Set(groups.map((g) => g.travel));
  const canopies = new Set(groups.map((g) => g.canopy));

  add('도화', labelsWhere((p) => peaches.has(p.branch)));
  add('역마', labelsWhere((p) => travels.has(p.branch)));
  add('화개', labelsWhere((p) => canopies.has(p.branch)));

  const blade = YANG_BLADE[chart.dayMaster];
  if (blade) add('양인', labelsWhere((p) => p.branch === blade));

  add('백호', labelsWhere((p) => WHITE_TIGER.includes(pillarText(p))));
  add('괴강', labelsWhere((p) => KUIGANG.includes(pillarText(p))));

  return found;
}
