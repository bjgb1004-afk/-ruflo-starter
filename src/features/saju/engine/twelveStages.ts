/**
 * 십이운성(十二運星) — 천간이 지지를 만났을 때 기운이 인생의 어느 단계인가.
 *
 * 장생(태어남)에서 시작해 제왕(절정)을 지나 절(끊김)까지 갔다가 다시 태어나는
 * 한 바퀴다. 같은 甲(큰 나무)이라도 제왕 자리에 있으면 한창 뻗는 나무고 절
 * 자리에 있으면 말라가는 나무다 — 글자만 봐서는 안 보이는 강약을 알려준다.
 *
 * **유파 선택: 양포태법(陽胞胎法).** 음간을 같은 오행의 양간과 똑같이 본다.
 * 음간을 거꾸로 돌리는 음포태법도 있고 결과가 다르게 나오므로, 화면에 어느 법을
 * 썼는지 반드시 밝혀야 한다. 양포태법이 실무에서 더 널리 쓰인다.
 *
 * 양포태법을 택한 덕분에 120칸 표가 필요 없다 — 모든 천간이 자기 오행의 장생
 * 자리에서 순행하므로 오행 5개의 시작점만 있으면 나머지는 나눗셈이다.
 *
 * 신강·신약 판정은 `elements.ts` 가 득령·득지·득세로 따로 한다. 십이운성은 그
 * 판정을 대체하지 않고, 화면에서 "이 자리의 기운이 센가"와 "대운이 올라가는
 * 중인가"를 보여주는 데 쓴다.
 */
import { BRANCHES, STEM_ELEMENT, type Branch, type Element, type Stem } from './ganzhi';

export const TWELVE_STAGES = [
  '장생', '목욕', '관대', '건록', '제왕', '쇠', '병', '사', '묘', '절', '태', '양',
] as const;

export type TwelveStage = (typeof TWELVE_STAGES)[number];

/** 타임라인에 화살표로 그리기 위한 거친 묶음. 한자를 못 읽어도 방향은 읽힌다. */
export type StageTrend = '상승' | '절정' | '하강' | '바닥' | '준비';

export const STAGE_TREND: Record<TwelveStage, StageTrend> = {
  장생: '상승', 목욕: '상승', 관대: '상승', 건록: '상승',
  제왕: '절정',
  쇠: '하강', 병: '하강', 사: '하강',
  묘: '바닥', 절: '바닥',
  태: '준비', 양: '준비',
};

export const STAGE_HANJA: Record<TwelveStage, string> = {
  장생: '長生', 목욕: '沐浴', 관대: '冠帶', 건록: '建祿', 제왕: '帝旺', 쇠: '衰',
  병: '病', 사: '死', 묘: '墓', 절: '絶', 태: '胎', 양: '養',
};

/** 한 줄 설명. 전문용어를 쓰지 않고 사람의 한평생에 빗대 쓴다. */
export const STAGE_MEANING: Record<TwelveStage, string> = {
  장생: '태어나는 때. 새로 시작할 힘이 붙는다',
  목욕: '갓 태어나 씻기는 때. 들뜨고 흔들린다',
  관대: '옷을 갖춰 입는 때. 모양이 잡힌다',
  건록: '제 몫을 벌기 시작하는 때. 자리가 잡힌다',
  제왕: '기운이 가장 센 때. 밀어붙이면 된다',
  쇠: '한풀 꺾이는 때. 벌여놓은 것을 추스른다',
  병: '힘이 빠지는 때. 무리하면 탈이 난다',
  사: '멈추는 때. 새로 벌이기보다 정리한다',
  묘: '거두어 넣는 때. 밖이 아니라 안으로 쌓인다',
  절: '끊기는 때. 가장 낮지만 여기서 바닥을 친다',
  태: '다시 잉태되는 때. 조용히 싹이 든다',
  양: '뱃속에서 자라는 때. 나갈 준비를 한다',
};

/**
 * 오행별 장생 자리.
 * 토는 화를 따른다(火土同法) — 토를 따로 두는 유파도 있으나 양포태법에서는
 * 화와 같이 보는 쪽이 통례다.
 */
const LIFE_BRANCH: Record<Element, Branch> = {
  목: '해', 화: '인', 토: '인', 금: '사', 수: '신',
};

/** 천간이 그 지지에서 몇 번째 단계인가. */
export function twelveStage(stem: Stem, branch: Branch): TwelveStage {
  const start = BRANCHES.indexOf(LIFE_BRANCH[STEM_ELEMENT[stem]]);
  const offset = (BRANCHES.indexOf(branch) - start + 12) % 12;
  return TWELVE_STAGES[offset];
}
