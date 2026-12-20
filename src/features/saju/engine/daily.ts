/**
 * 하루 채점 — 길일·흉일.
 *
 * 달력과 푸시 알림이 같은 채점기를 봐야 한다. 둘이 따로 계산하면
 * "달력엔 좋은 날인데 알림은 조심하라고 한다"는 사고가 반드시 난다.
 *
 * 이 모듈은 하루를 점수와 근거로만 환원한다. 알림 문구를 만드는 일은
 * 근거의 kind 를 받아 해석 계층이 한다.
 */
import {
  DEFAULT_OPTIONS,
  pillarsAt,
  solarToLunar,
  type Chart,
  type ChartOptions,
} from './chart';
import { analyzeElements, type ElementProfile } from './elements';
import {
  BRANCHES,
  BRANCH_ELEMENT,
  STEMS,
  STEM_ELEMENT,
  type Element,
  type Pillar,
} from './ganzhi';
import { currentMajorLuck } from './luck';
import { findRelations, RELATION_POLARITY } from './relations';
import { KUIGANG, NOBLEMAN, TRIPLE_GROUP, WHITE_TIGER, YANG_BLADE } from './shensha';
import { TEN_GOD_GROUP, tenGod, type TenGod } from './tenGods';
import { twelveStage, type TwelveStage } from './twelveStages';
import { civilToEpoch } from './time';

export type DayGrade = '길일' | '보통' | '흉일';

export type DayReasonKind =
  | '용신일' | '기신일'
  | '천간합' | '지지합' | '일지충' | '일지형' | '일지원진'
  | '천을귀인일' | '도화일' | '역마일'
  | '화개일' | '양인일' | '백호일' | '괴강일'
  | `십신:${TenGod}`
  | `운성:${TwelveStage}`;

/** 중립은 점수를 움직이지 않는다. 달력에 맥락으로만 보여줄 근거들이다. */
export type DayPolarity = '긍정' | '부정' | '중립';

export type DayReason = {
  kind: DayReasonKind;
  polarity: DayPolarity;
  weight: number;
  /** 알림 한 줄로 그대로 쓸 수 있는 짧은 문구 */
  hint: string;
};

/** 그 날 바뀌는 운. 달력에 표시할 만큼 드문 날이다(대운 10년, 세운 1년에 한 번). */
export type LuckChange = '대운' | '세운';

export type DayFortune = {
  /** KST 기준 날짜 */
  date: { year: number; month: number; day: number };
  /** 음력 날짜. 손없는날 판정의 근거이기도 해서 같이 들고 다닌다. */
  lunar: { month: number; day: number; isLeapMonth: boolean };
  /**
   * 손없는날 — 음력 끝자리가 9, 0 인 날(9·10·19·20·29·30).
   * 손(귀신)이 하늘로 올라가 동서남북 어디에도 없다는 날이라 이사·개업에 쓴다.
   */
  sonEobsNeun: boolean;
  /** 대운/세운이 이 날 바뀌면 그 종류. 아니면 null. */
  luckChange: LuckChange | null;
  /** 그 날 정오(KST)의 절대 시각. 하루를 대표하는 시점으로 쓴다. */
  epochMs: number;
  pillar: Pillar;
  /** 0~100. 50 이 평범한 날이다. */
  score: number;
  grade: DayGrade;
  reasons: DayReason[];
};

/**
 * 근거별 문구. 어휘가 열대여섯 개로 닫혀 있어 문장 조각 DB로 뺄 만큼 크지 않다.
 * 조각 DB는 다섯 블록짜리 긴 해석문을 위한 것이고, 이건 알림 한 줄이다.
 *
 * **두 가지를 지킨다.**
 *
 * ① 문구마다 **상태 + 행동**이다. "사람이 꼬이는 날. 좋게도 나쁘게도" 처럼
 * 상태만 말하고 끝나면 읽고 나서 오늘 뭘 하라는 건지 알 수 없다. 근거를 앞에
 * 두는 건 우리 축이니 그대로 두고, 뒤에 할 일을 붙인다.
 *
 * ② 종류마다 **두 개씩**이다. 하나뿐이면 같은 사유가 걸릴 때마다 알림이 평생
 * 같은 문장으로 온다 — 흉일은 일지충(16점)이, 길일은 천을귀인(10점)이 거의
 * 항상 대표 근거라 체감이 크다. 용신·기신 문구를 오행별로 둘씩 둔 것과 같은
 * 이유이고, 어느 쪽이 나올지는 그날 일진으로 정해 재현성을 깨지 않는다.
 *
 * 용신일·기신일이 여기 없는 이유: 호출부가 `FAVOR_HINTS`/`HOSTILE_HINTS` 를
 * 항상 넘겨서 이 표를 보지 않는다. 안 쓰는 칸을 남겨두면 고칠 때 헷갈린다.
 */
const HINTS: Record<string, string[]> = {
  천간합: [
    '마음이 맞는 사람과 말이 통하는 날. 어려운 부탁을 오늘 꺼내자',
    '뜻이 맞아떨어지는 날. 미뤄둔 대화를 오늘 하자',
    '말이 곱게 들어가는 날. 사과할 일이 있으면 오늘 하자',
    '손이 맞는 날. 혼자 끌던 일에 사람을 붙이자',
    '설득이 먹히는 날. 설명을 미루지 말고 자리를 만들자',
    '서로 한 발씩 물러서는 날. 틀어진 사이를 오늘 풀자',
  ],
  지지합: [
    '사람과 일이 순하게 풀리는 날. 같이 할 일을 오늘로 당기자',
    '엉킨 데가 느슨해지는 날. 막혀 있던 건을 다시 꺼내자',
    '길이 이어지는 날. 중간에 끊긴 연락을 다시 넣자',
    '맞물려 돌아가는 날. 여럿이 걸린 일을 오늘 맞추자',
    '힘을 합치기 좋은 날. 혼자 하던 몫을 나누자',
    '아귀가 맞는 날. 미뤄둔 계약과 약속을 매듭짓자',
  ],
  일지충: [
    '부딪히기 쉬운 날. 이동과 다툼을 피하고 급한 결정은 미루자',
    '흔들리는 날. 먼 길과 큰 약속은 다음으로 넘기자',
    '자리가 들썩이는 날. 옮기고 바꾸는 결정을 오늘 하지 말자',
    '부러지기 쉬운 날. 세게 말하면 그대로 깨진다',
    '예정이 틀어지는 날. 여유를 크게 잡고 움직이자',
    '몸이 상하기 쉬운 날. 무리한 일정과 운전을 줄이자',
  ],
  일지형: [
    '서류·절차에서 걸리기 쉬운 날. 보내기 전에 한 번 더 확인하자',
    '트집이 잡히는 날. 계약과 제출은 하루 미루자',
    '꼬투리가 생기는 날. 말보다 기록을 남기자',
    '잔말이 많아지는 날. 조건을 명확히 적어두자',
    '어긋나기 쉬운 날. 구두 약속으로 끝내지 말자',
    '안에서 곪는 날. 참지 말고 중간에 한 번 확인하자',
  ],
  일지원진: [
    '이유 없이 껄끄러운 날. 예민한 대화는 미루자',
    '괜히 거슬리는 날. 사람을 덜 만나고 혼자 할 일을 하자',
    '말끝이 밉게 나가는 날. 답장을 바로 하지 말자',
    '사소한 데서 틀어지는 날. 농담을 줄이자',
    '속이 불편한 날. 오늘 결론 낼 일은 내일로 넘기자',
    '맞는 말도 밉게 들리는 날. 충고는 삼키자',
  ],
  천을귀인일: [
    '도와줄 사람이 나타나는 날. 막힌 일을 먼저 털어놓자',
    '윗사람 덕을 보는 날. 부탁하거나 조언을 구하자',
    '귀인이 비치는 날. 혼자 앓지 말고 아는 사람에게 물어보자',
    '길이 열리는 날. 거절당했던 곳에 다시 문을 두드리자',
    '뜻밖의 손이 들어오는 날. 어려운 자리에 나가 보자',
    '말만 꺼내도 풀리는 날. 미뤄둔 부탁을 오늘 하자',
  ],
  도화일: [
    '사람이 꼬이는 날. 좋게도 나쁘게도 되니 처신을 분명히 하자',
    '눈에 띄는 날. 나설 자리엔 나서고 말은 아끼자',
    '시선이 모이는 날. 차림새를 갖추고 나가자',
    '호감이 오가는 날. 선을 먼저 긋고 가깝게 지내자',
    '분위기에 휩쓸리기 쉬운 날. 술자리 약속은 짧게 잡자',
    '인기가 붙는 날. 부탁이 몰리니 거절할 것은 빨리 거절하자',
  ],
  역마일: [
    '움직임이 많은 날. 멀리 갈 일은 오늘 묶어서 끝내자',
    '이동과 연락이 잦은 날. 일정을 몰아 잡고 여유를 두자',
    '길 위에 있는 날. 짐은 가볍게, 시간은 넉넉히 잡자',
    '자리에 붙어 있기 어려운 날. 밖에서 할 일을 먼저 하자',
    '소식이 오가는 날. 미뤄둔 연락을 오늘 돌리자',
    '바뀌는 일이 생기는 날. 계획을 한 겹 더 준비해 두자',
  ],
  화개일: [
    '혼자 있고 싶어지는 날. 사람 약속 대신 미뤄둔 공부를 하자',
    '생각이 깊어지는 날. 결론보다 정리에 시간을 쓰자',
    '한 발 물러서게 되는 날. 묵은 자료와 기록을 들춰보자',
    '조용한 데서 잘 풀리는 날. 번잡한 자리는 피하자',
    '옛것이 눈에 들어오는 날. 덮어둔 일을 다시 꺼내보자',
    '안으로 모이는 날. 벌이지 말고 다듬자',
  ],
  양인일: [
    '힘이 세게 들어가는 날. 밀어붙이되 선은 넘지 말자',
    '욱하기 쉬운 날. 말과 운전을 특히 조심하자',
    '칼날이 서는 날. 단칼에 자르면 나중에 되돌리기 어렵다',
    '승부욕이 오르는 날. 이겨도 될 일에만 걸자',
    '과하게 나가기 쉬운 날. 한 번에 다 끝내려 들지 말자',
    '기운이 넘치는 날. 몸 쓰는 일로 풀어내자',
  ],
  백호일: [
    '갑작스러운 일이 생기기 쉬운 날. 서두르는 걸음을 줄이자',
    '피를 보기 쉬운 날. 칼·불·운전을 조심하자',
    '세게 부딪히는 날. 몸을 쓰는 일은 한 템포 늦추자',
    '결단이 서는 날. 미루던 일을 끊되 사람은 상하지 않게 하자',
    '사고가 스치는 날. 늦더라도 안전한 길로 가자',
    '강하게 몰아붙이는 날. 몸부터 챙기고 나서자',
  ],
  괴강일: [
    '극단으로 기우는 날. 크게 되든 크게 엎어지든 중간이 없다',
    '고집이 단단해지는 날. 한 번은 남의 말을 들어보자',
    '카리스마가 서는 날. 앞에 나설 일이 있으면 오늘 하자',
    '판을 뒤집고 싶어지는 날. 되돌릴 수 없는 결정은 하루 미루자',
    '기세가 센 날. 밀어붙일 곳과 물러설 곳을 먼저 나누자',
    '모 아니면 도인 날. 가진 것을 전부 걸지는 말자',
  ],
};

/**
 * 십신 문구는 유리할 때와 불리할 때가 다르다.
 *
 * 같은 겁재라도 신약한 사주엔 도움이고 신강한 사주엔 돈이 새는 자리다.
 * 문구가 하나뿐이면 길일 근거에 "돈 나갈 일이 생기기 쉬운 날" 이 긍정 표시로
 * 붙어 앞뒤가 맞지 않는다.
 */
const TEN_GOD_HINTS: Record<TenGod, { 긍정: string[]; 부정: string[] }> = {
  비견: {
    긍정: [
      '혼자 밀어붙이기 좋은 날. 남의 손을 기다리지 말고 먼저 시작하자',
      '내 힘으로 서는 날. 미뤄둔 일을 직접 처리하자',
      '어깨를 겯는 날. 같은 처지의 사람과 손잡자',
    ],
    부정: [
      '고집이 세지는 날. 남의 말도 들어보자',
      '경쟁이 붙는 날. 이기려 들지 말고 내 몫만 챙기자',
      '나눠 가질 일이 생기는 날. 몫을 먼저 정해두자',
    ],
  },
  겁재: {
    긍정: [
      '사람 손을 빌려 일이 풀리는 날. 혼자 끌지 말고 도움을 청하자',
      '등 떠밀려 나아가는 날. 망설이던 일을 오늘 시작하자',
      '기세가 붙는 날. 함께 할 사람을 먼저 구하자',
    ],
    부정: [
      '돈 나갈 일이 생기기 쉬운 날. 지갑 여는 결정을 미루자',
      '빼앗기기 쉬운 날. 돈과 공을 남에게 맡기지 말자',
      '충동이 앞서는 날. 큰 지출은 하루 재워두자',
    ],
  },
  식신: {
    긍정: [
      '여유가 생기는 날. 먹고 쉬기 좋다',
      '손에서 술술 나오는 날. 만들고 쓰는 일을 하자',
      '속이 편한 날. 사람을 불러 밥을 먹자',
    ],
    부정: [
      '늘어지기 쉬운 날. 할 일부터 끝내자',
      '편한 쪽으로 기우는 날. 미루던 일을 먼저 치우자',
      '입이 가벼워지는 날. 먹는 것도 말도 조금 줄이자',
    ],
  },
  상관: {
    긍정: [
      '재주가 드러나는 날. 보여주기 좋다',
      '막힌 말이 터지는 날. 발표와 제안을 오늘 하자',
      '아이디어가 도는 날. 떠오른 것을 적어두자',
    ],
    부정: [
      '말실수를 주의할 날. 하고 싶은 말을 한 번 삼키자',
      '윗사람과 부딪히는 날. 옳아도 세게 말하지 말자',
      '튀고 싶어지는 날. 규칙을 건드리는 결정은 미루자',
    ],
  },
  편재: {
    긍정: [
      '기회가 스치는 날. 재지 말고 오늘 안에 잡자',
      '돈 될 자리가 보이는 날. 발로 뛰어 알아보자',
      '사람과 돈이 같이 도는 날. 소개 자리에 나가 보자',
    ],
    부정: [
      '욕심이 앞서는 날. 큰돈은 미루자',
      '한 번에 벌려는 마음이 드는 날. 걸지 말고 지켜보자',
      '씀씀이가 커지는 날. 오늘 결제는 내일로 넘기자',
    ],
  },
  정재: {
    긍정: [
      '차곡차곡 쌓기 좋은 날. 미뤄둔 정산과 기록을 끝내자',
      '들어올 것이 들어오는 날. 받을 돈을 오늘 챙기자',
      '살림이 정리되는 날. 계좌와 장부를 들여다보자',
    ],
    부정: [
      '셈이 빡빡해지는 날. 무리한 약속은 말자',
      '아끼려다 놓치는 날. 쓸 데는 쓰자',
      '숫자에 매이는 날. 사람 일을 돈으로만 보지 말자',
    ],
  },
  편관: {
    긍정: [
      '밀어붙일 힘이 생기는 날. 미룬 일을 끝내자',
      '뚫고 나가는 날. 어려운 상대에게 먼저 연락하자',
      '책임이 힘이 되는 날. 맡겨진 일을 정면으로 받자',
    ],
    부정: [
      '갑작스러운 압박이 올 수 있는 날. 급한 일부터 먼저 치우자',
      '위에서 누르는 날. 받아치지 말고 기한만 받아두자',
      '쫓기는 날. 일을 더 받지 말자',
    ],
  },
  정관: {
    긍정: [
      '공적인 일이 잘 풀리는 날. 신청·제출을 오늘 하자',
      '격식이 통하는 날. 윗사람에게 정식으로 올리자',
      '자리가 잡히는 날. 맡을 일을 분명히 하자',
    ],
    부정: [
      '규칙에 발이 묶이는 날. 절차를 먼저 확인하자',
      '체면에 끌려가는 날. 못 할 일은 못 한다고 하자',
      '위아래가 깐깐해지는 날. 말보다 서류를 갖추자',
    ],
  },
  편인: {
    긍정: [
      '생각이 깊어지는 날. 혼자 정리하기 좋다',
      '남다른 수가 보이는 날. 평소와 다른 길을 재보자',
      '직감이 서는 날. 떠오른 것을 흘리지 말자',
    ],
    부정: [
      '생각이 많아지는 날. 결정은 미루자',
      '의심이 드는 날. 혼자 결론 내지 말고 물어보자',
      '시작이 늦어지는 날. 일단 작게라도 손을 대자',
    ],
  },
  정인: {
    긍정: [
      '배우고 정리하기 좋은 날. 밀린 공부와 서류를 오늘 보자',
      '보살핌이 들어오는 날. 어려운 일을 윗사람에게 말하자',
      '머리가 트이는 날. 어려운 자료를 오늘 붙들자',
    ],
    부정: [
      '남에게 기대기 쉬운 날. 내 손으로 해보자',
      '준비만 길어지는 날. 완벽하지 않아도 내보내자',
      '편한 자리에 머무는 날. 한 걸음만 밖으로 나가자',
    ],
  },
};

/**
 * 용신일·기신일 문구를 오행별로 나눈다.
 *
 * 이 둘은 점수가 가장 커서 headlineReason 이 거의 항상 이걸 고른다. 문구가
 * 하나씩이면 길일은 매번 "기운이 나를 돕는 날", 흉일은 매번 "기운이 나와
 * 어긋나는 날"이 되어 알림도 달력도 같은 말만 한다.
 */
// 오행마다 두 개씩 — 한 사람의 용신은 고정이라 문구가 하나뿐이면 그 사람에게는
// 길일 알림이 평생 한 문장으로만 온다. 어느 문구가 나올지는 그날 일진으로 정해
// 같은 날짜를 다시 봐도 문구가 바뀌지 않는다(재현성).
const FAVOR_HINTS: Record<Element, string[]> = {
  목: [
    '뻗어나가는 기운이 붙는 날. 새로 시작하거나 사람을 만나기 좋다',
    '새싹이 트는 기운. 세워둔 계획을 실행에 옮기기 좋다',
    '위로 자라는 기운. 배우고 넓히는 일에 손을 대자',
    '길이 트이는 기운. 연락처를 열고 먼저 말을 걸자',
  ],
  화: [
    '드러내는 기운이 붙는 날. 발표하고 알리기 좋다',
    '열기가 오르는 기운. 사람 앞에 나서기 좋다',
    '환하게 비추는 기운. 숨겨둔 것을 내보이기 좋다',
    '불이 붙는 기운. 미루던 일에 시동을 걸자',
  ],
  토: [
    '자리를 잡는 기운이 붙는 날. 매듭짓고 정리하기 좋다',
    '중심이 잡히는 기운. 미뤄온 일을 결론짓기 좋다',
    '바닥이 단단해지는 기운. 기초부터 다시 손보자',
    '품는 기운. 사람 사이를 중재하기 좋다',
  ],
  금: [
    '끊고 맺는 기운이 붙는 날. 결정을 미루지 않아도 된다',
    '군더더기를 쳐내는 기운. 손절하거나 마무리 짓기 좋다',
    '날을 세우는 기운. 기준을 분명히 밝히기 좋다',
    '거두는 기운. 벌여둔 것을 오늘 정리하자',
  ],
  수: [
    '머리가 맑은 날. 배우고 생각을 정리하기 좋다',
    '유연해지는 기운. 막힌 곳을 돌아가는 길이 보인다',
    '깊어지는 기운. 어려운 자료를 오늘 붙들자',
    '흘러가는 기운. 고집을 내려놓으면 일이 돈다',
  ],
};

const HOSTILE_HINTS: Record<Element, string[]> = {
  목: [
    '벌여놓기 쉬운 날. 새로 손대지 말고 하던 것만 하자',
    '욕심이 가지를 뻗는 날. 일을 더 벌이면 감당 못 한다',
    '여기저기 손이 가는 날. 하나만 골라 끝내자',
    '자라기만 하고 여물지 않는 날. 마무리에 힘을 쓰자',
  ],
  화: [
    '들뜨기 쉬운 날. 큰소리치거나 질러놓지 말자',
    '불이 튀는 날. 감정적으로 치받지 말자',
    '달아오르는 날. 결정을 식혀서 내일 하자',
    '눈에 띄려다 데는 날. 앞에 나서는 일을 줄이자',
  ],
  토: [
    '답답하게 막히는 날. 무리해서 밀어붙이지 말자',
    '한자리에 눌러앉는 날. 고집부리면 발이 묶인다',
    '진창에 빠지는 날. 질질 끌던 일을 오늘 끊자',
    '무거워지는 날. 짐을 더 받지 말자',
  ],
  금: [
    '날이 서는 날. 말이 칼처럼 나가니 한 번 삼키자',
    '날카로워지는 날. 관계를 끊듯 말하지 말자',
    '잘라내고 싶어지는 날. 되돌릴 수 없는 결정은 미루자',
    '차갑게 식는 날. 사람 일을 규칙으로만 보지 말자',
  ],
  수: [
    '생각이 가라앉는 날. 혼자 결론 내지 말고 미루자',
    '물이 고이는 날. 결정을 피하면 더 꼬인다',
    '밑으로 흐르는 날. 기운이 처지니 일을 적게 잡자',
    '안개가 끼는 날. 확실한 것만 손대자',
  ],
};

/**
 * 십이운성 문구 — 내 일간이 오늘 지지에서 어느 단계에 있는가.
 *
 * 만세력 화면은 이미 제왕·장생을 보여주는데 하루 풀이는 **한 글자도 쓰지
 * 않고 있었다**(`docs/research/2026-12-20-reading-quality-vs-jeomsin.md` 6절).
 * 엔진이 아는 것을 말하지 않는 자리가 여기였다.
 *
 * `STAGE_MEANING` 을 그대로 쓰지 않는 이유: 저쪽은 **그 단계가 무엇인지**를
 * 설명하는 사전 문구고(만세력 화면용), 여기 필요한 건 **오늘 뭘 하라는** 말이다.
 */
const STAGE_HINTS: Record<TwelveStage, string[]> = {
  장생: [
    '새로 트는 자리에 선 날. 처음 해보는 일에 손대기 좋다',
    '시작이 가벼운 날. 미루던 첫 걸음을 오늘 떼자',
  ],
  목욕: [
    '들뜨고 흔들리는 자리. 큰 결정은 하루 재워두자',
    '마음이 오락가락하는 날. 남의 말에 바로 흔들리지 말자',
  ],
  관대: [
    '모양이 잡히는 자리. 갖춰 입고 사람 앞에 서기 좋다',
    '격을 세우는 날. 이름 걸 일을 오늘 하자',
  ],
  건록: [
    '제 몫을 버는 자리. 맡은 일을 똑바로 해내면 된다',
    '자리가 단단한 날. 벌여둔 일을 혼자 힘으로 끌고 가자',
  ],
  제왕: [
    '기운이 가장 센 자리. 밀어붙일 일이 있으면 오늘이다',
    '정점에 선 날. 다만 더 올라갈 곳이 없으니 욕심은 접자',
  ],
  쇠: [
    '한풀 꺾이는 자리. 새로 벌이지 말고 추스르자',
    '힘이 한 칸 내려온 날. 일을 덜어내자',
  ],
  병: [
    '힘이 빠지는 자리. 무리하면 몸이 먼저 탈 난다',
    '쉬어 가야 하는 날. 일정을 줄이고 잠을 챙기자',
  ],
  사: [
    '멈추는 자리. 새로 벌이기보다 정리하자',
    '손을 떼는 날. 끝난 일은 끝났다고 인정하자',
  ],
  묘: [
    '거두어 넣는 자리. 밖으로 나서지 말고 안으로 쌓자',
    '덮어두는 날. 나서지 말고 기록과 자료를 챙기자',
  ],
  절: [
    '끊기는 자리. 가장 낮지만 여기서 바닥을 친다',
    '비우는 날. 붙들고 있던 것을 놓으면 길이 보인다',
  ],
  태: [
    '다시 잉태되는 자리. 조용히 계획을 세우기 좋다',
    '싹이 드는 날. 아직 보여주지 말고 품고 있자',
  ],
  양: [
    '뱃속에서 자라는 자리. 나갈 준비를 해두자',
    '채우는 날. 배우고 모으는 일에 시간을 쓰자',
  ],
};

/**
 * 같은 근거라도 일진에 따라 문구를 돌린다. 날짜가 같으면 결과도 같다.
 *
 * **천간이나 지지 한쪽만 보면 안 된다.** 근거마다 고정되는 쪽이 다르다 —
 * 천을귀인·도화·역마는 지지로 정해지고(그 지지에 붙는 천간 다섯 개는 홀짝이
 * 전부 같다), 천간합은 상대 천간이 아예 하나로 정해진다. 한쪽만 쓰면 그쪽이
 * 고정된 근거가 1년 내내 같은 문구만 낸다(실제로 그랬다 — 아래 테스트).
 *
 * 간지 결합 규칙상 두 인덱스의 홀짝은 항상 같으니 **합은 언제나 짝수**다.
 * 2로 나누면 0~29 의 번호가 되고, 천간만 고정돼도 지지만 고정돼도 그 번호는
 * 한 칸씩 움직인다.
 */
function pickHint(hints: string[], pillar: Pillar): string {
  const n = (STEMS.indexOf(pillar.stem) + BRANCHES.indexOf(pillar.branch)) / 2;
  return hints[n % hints.length];
}

/** 일진 십신이 이 사주에 유리한가. 신약하면 돕는 쪽, 신강하면 덜어내는 쪽이 좋다. */
function tenGodPolarity(profile: ElementProfile, god: TenGod): '긍정' | '부정' {
  const helpful =
    profile.strength === '신약' || profile.strength === '극신약'
      ? ['비겁', '인성']
      : ['식상', '재성', '관성'];

  return helpful.includes(TEN_GOD_GROUP[god]) ? '긍정' : '부정';
}

/**
 * 하루 말투를 더 긴 기간 말투로 바꾼다. 문구가 전부 하루용으로 쓰여 있다.
 *
 * **`날` 만 바꿔서는 모자란다.** 일곱 문구에 `오늘` 이 박혀 있어서, 달 칸에
 * "공적인 일이 잘 풀리는 달. 신청·제출을 오늘 하자" 가 뜨고 열 해 칸에
 * "기회가 스치는 때. 재지 말고 오늘 안에 잡자" 가 뜬다. 열 해 안에 "오늘"은 없다.
 *
 * **`날` 을 전부 바꾸면 안 된다.** "날이 서는 날"(칼날)이 깨지고 "날카로워지는"도
 * 깨진다. 앞에 공백이 있는 `날` 만 하루를 뜻한다 — 위 45개 문구를 전부 훑어 확인했다.
 *
 * `오늘` 은 조사 없이 혼자 서는 말이라 단순 치환이 안 된다("신청·제출을 이달
 * 하자"). 앞뒤를 보고 세 갈래로 바꾼다.
 */
const PERIOD_WORDS = {
  달: { day: '달', inside: '이달 안에', toward: '이달로', bare: '이달에' },
  때: { day: '때', inside: '그 안에', toward: '그때로', bare: '그때' },
} as const;

export type Period = keyof typeof PERIOD_WORDS;

export function toPeriodWording(text: string, period: Period): string {
  const w = PERIOD_WORDS[period];
  return text
    .replace(/ 날(?=[.\s]|$)/g, ` ${w.day}`)
    .replace(/오늘 안에/g, w.inside)
    .replace(/오늘로/g, w.toward)
    .replace(/오늘/g, w.bare);
}

/**
 * 등급 경계.
 *
 * 3,658일 표본으로 실측해서 정했다: 이 값이면 길일 13.5%, 흉일 14.5%로
 * 한 달에 각각 나흘쯤 나온다. 길일 쪽이 50에서 더 멀리 있는 이유는
 * 긍정 근거의 종류가 더 많아 대칭으로 두면 길일이 남발되기 때문이다.
 */
export const GRADE_THRESHOLD = { good: 70, bad: 36 } as const;

/**
 * 기둥 하나를 원국에 대고 채점한다. **하루와 한 달이 같은 코드를 쓴다.**
 *
 * 원래 `dayFortune` 안에 있던 것을 들어냈다. 신년운세의 달 성격도 같은 판정이
 * 필요한데, 두 벌로 두면 "달력은 좋은 날이라는데 그 달 설명은 나쁘다"가 된다 —
 * P6.5 에서 달력과 알림을 한 채점기로 묶은 것과 같은 이유다.
 *
 * `pillar` 에 일진을 주면 하루, 월건을 주면 한 달이다. 문구는 하루 말투로
 * 되어 있으니 달에 쓸 때는 호출부가 바꿔 쓴다(`src/engine/newYear.ts`).
 */
export function pillarVerdict(
  chart: Chart,
  pillar: Pillar,
  profile: ElementProfile,
): { reasons: DayReason[]; score: number } {
  // 같은 종류가 두 번 걸리면 더 센 쪽만 남긴다. 을경 천간합과 진유 육합이
  // 같은 날 함께 성립할 때 하나로 두 번 세지 않기 위해서다.
  const byKind = new Map<DayReasonKind, DayReason>();
  const add = (kind: DayReasonKind, polarity: DayPolarity, weight: number, hint?: string) => {
    const existing = byKind.get(kind);
    if (existing && existing.weight >= weight) return;
    const table = HINTS[kind];
    byKind.set(kind, {
      kind,
      polarity,
      weight,
      hint: hint ?? (table ? pickHint(table, pillar) : ''),
    });
  };

  // 1. 오늘의 오행이 용신인가 기신인가.
  // 희신은 용신을 거들 뿐이라 절반만 친다. 같이 8점을 주면 다섯 오행 중 둘이
  // 만점이 되어 길일이 남발된다.
  const dayElements = [STEM_ELEMENT[pillar.stem], BRANCH_ELEMENT[pillar.branch]];
  const favorScore = dayElements.reduce(
    (sum, e) => sum + (e === profile.favorable ? 8 : e === profile.helper ? 4 : 0),
    0,
  );
  const hostileScore = dayElements.filter((e) => e === profile.hostile).length * 8;

  if (favorScore > 0) add('용신일', '긍정', favorScore, pickHint(FAVOR_HINTS[profile.favorable], pillar));
  if (hostileScore > 0) add('기신일', '부정', hostileScore, pickHint(HOSTILE_HINTS[profile.hostile], pillar));

  // 2. 일진이 원국의 일주를 건드리는가. 일지는 본인 자리라 가장 크게 본다.
  for (const relation of findRelations([
    { label: '일', pillar: chart.day },
    { label: '오늘', pillar },
  ])) {
    const polarity = RELATION_POLARITY[relation.kind] === '화합' ? '긍정' : '부정';
    switch (relation.kind) {
      case '충': add('일지충', polarity, 16); break;
      case '원진': add('일지원진', polarity, 12); break;
      case '삼형': case '상형': add('일지형', polarity, 10); break;
      case '천간합': add('천간합', polarity, 6); break;
      case '육합': case '삼합': case '반합':
        add('지지합', polarity, 10); break;
      default: break;
    }
  }

  // 3. 오늘 일간이 내게 무엇인가
  const god = tenGod(chart.dayMaster, pillar.stem);
  const godPolarity = tenGodPolarity(profile, god);
  add(`십신:${god}`, godPolarity, 6, pickHint(TEN_GOD_HINTS[god][godPolarity], pillar));

  // 4. 신살 — 오늘 지지가 내 귀인·도화·역마·화개·양인 자리인가, 간지 자체가 백호·괴강인가
  const shensha = dailyShenSha(chart, pillar);
  for (const item of shensha) add(item.kind, item.polarity, item.weight);

  // 5. 십이운성 — 내 일간이 오늘 지지에서 어느 단계에 있는가.
  //
  // **매일 걸린다.** 그래서 가중치를 가장 낮게(1) 두고 중립으로 넣는다. 점수를
  // 움직이면 3,658일로 맞춘 길일 13.5% / 흉일 14.5% 가 통째로 어긋나고,
  // 중립이라 headlineReason 이 알림 대표로 고르지도 않는다. 화면에서 하루를
  // 설명하는 **문장 한 줄을 매일 보태는 것**이 목적이다.
  const stage = twelveStage(chart.dayMaster, pillar.branch);
  add(`운성:${stage}`, '중립', 1, pickHint(STAGE_HINTS[stage], pillar));

  const reasons = [...byKind.values()].sort((a, b) => b.weight - a.weight);
  const score = Math.max(
    0,
    Math.min(
      100,
      50 +
        reasons.reduce(
          (sum, r) => sum + (r.polarity === '긍정' ? r.weight : r.polarity === '부정' ? -r.weight : 0),
          0,
        ),
    ),
  );

  return { reasons, score };
}

/**
 * 하루 채점.
 *
 * ponytail: 가중치는 관행적인 수치다. 실사용 피드백으로 "흉일이 너무 자주 뜬다"
 * 같은 불만이 나오면 GRADE_THRESHOLD 와 pillarVerdict 의 숫자들만 조정하면 된다.
 */
export function dayFortune(
  chart: Chart,
  date: { year: number; month: number; day: number },
  options: ChartOptions = DEFAULT_OPTIONS,
): DayFortune {
  // 하루를 대표하는 시점은 정오다. 자시 경계에서 날짜가 흔들리지 않는다.
  const epochMs = civilToEpoch({ ...date, hour: 12, minute: 0 });
  const pillars = pillarsAt(epochMs, options);
  const pillar = pillars.day;
  const profile = analyzeElements(chart);
  const { reasons, score } = pillarVerdict(chart, pillar, profile);

  const lunar = solarToLunar(date.year, date.month, date.day);

  return {
    date,
    lunar: { month: lunar.month, day: lunar.day, isLeapMonth: lunar.isLeapMonth },
    sonEobsNeun: lunar.day % 10 === 9 || lunar.day % 10 === 0,
    luckChange: luckChangeAt(chart, epochMs, pillars.year, options),
    epochMs,
    pillar,
    score,
    grade: score >= GRADE_THRESHOLD.good ? '길일' : score <= GRADE_THRESHOLD.bad ? '흉일' : '보통',
    reasons,
  };
}

/**
 * 이 날 대운이나 세운이 바뀌는가.
 *
 * 전날과 비교해서 판정한다 — "올해 대운이 바뀐다"가 아니라 "이 날 바뀐다"를
 * 달력 한 칸에 찍어야 하기 때문이다. 세운은 입춘에, 대운은 대운수가 가리키는
 * 생일 근처에 바뀐다. 대운이 먼저다(10년에 한 번이라 더 드물다).
 */
function luckChangeAt(
  chart: Chart,
  epochMs: number,
  yearPillar: Pillar,
  options: ChartOptions,
): LuckChange | null {
  const yesterday = epochMs - 86_400_000;
  if (currentMajorLuck(chart, epochMs).startAge !== currentMajorLuck(chart, yesterday).startAge) {
    return '대운';
  }
  const before = pillarsAt(yesterday, options).year;
  if (before.stem !== yearPillar.stem || before.branch !== yearPillar.branch) return '세운';
  return null;
}

function dailyShenSha(
  chart: Chart,
  pillar: Pillar,
): { kind: DayReasonKind; polarity: DayPolarity; weight: number }[] {
  const out: { kind: DayReasonKind; polarity: DayPolarity; weight: number }[] = [];

  if (NOBLEMAN[chart.dayMaster].includes(pillar.branch)) {
    out.push({ kind: '천을귀인일', polarity: '긍정', weight: 10 });
  }

  const group = TRIPLE_GROUP.find(
    (g) => g.members.includes(chart.year.branch) || g.members.includes(chart.day.branch),
  );
  // 도화·역마·화개는 좋게도 나쁘게도 나온다. 점수를 올리지 않고 맥락으로만 보여준다.
  if (group?.peach === pillar.branch) out.push({ kind: '도화일', polarity: '중립', weight: 3 });
  if (group?.travel === pillar.branch) out.push({ kind: '역마일', polarity: '중립', weight: 2 });
  if (group?.canopy === pillar.branch) out.push({ kind: '화개일', polarity: '중립', weight: 2 });

  // 양인·백호·괴강도 **중립**이다. 뜻만 보면 흉에 가깝지만 점수에 넣는 순간
  // 3,658일로 맞춰둔 등급 분포가 어긋난다. 숫자는 그대로 두고 말만 보탠다.
  if (YANG_BLADE[chart.dayMaster] === pillar.branch) {
    out.push({ kind: '양인일', polarity: '중립', weight: 3 });
  }
  // 백호·괴강은 그날 간지 자체에 붙는다. 사주와 무관하게 모두에게 같은 날이다 —
  // 손없는날과 같은 성격이라 맥락으로만 쓴다.
  const ganzhi = `${pillar.stem}${pillar.branch}`;
  if (WHITE_TIGER.includes(ganzhi)) out.push({ kind: '백호일', polarity: '중립', weight: 2 });
  if (KUIGANG.includes(ganzhi)) out.push({ kind: '괴강일', polarity: '중립', weight: 2 });

  return out;
}

/** 한 달치. 달력 화면이 이걸 그대로 받는다. */
export function monthFortunes(
  chart: Chart,
  year: number,
  month: number,
  options: ChartOptions = DEFAULT_OPTIONS,
): DayFortune[] {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: lastDay }, (_, i) =>
    dayFortune(chart, { year, month, day: i + 1 }, options),
  );
}

/** 오늘부터 N일치. 알림 예약이 이걸 받는다. */
export function upcomingFortunes(
  chart: Chart,
  from: { year: number; month: number; day: number },
  days: number,
  options: ChartOptions = DEFAULT_OPTIONS,
): DayFortune[] {
  const start = Date.UTC(from.year, from.month - 1, from.day);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(start + i * 86_400_000);
    return dayFortune(
      chart,
      { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() },
      options,
    );
  });
}

/**
 * 알림을 걸 만한 날만 추린다.
 *
 * 매일 알림을 보내면 알림 자체가 소음이 되어 꺼진다. 눈에 띄는 날만 골라야
 * "이 앱은 필요할 때만 말을 건다"는 인상이 남는다.
 *
 * 길일과 흉일을 반씩 섞는다. 좋은 날만 알리면 덕담 앱이 되고, 조심하라는
 * 알림이야말로 사람이 앱을 다시 여는 이유가 된다.
 */
export function pickNotableDays(fortunes: DayFortune[], limit = 8): DayFortune[] {
  const byImpact = (a: DayFortune, b: DayFortune) =>
    Math.abs(b.score - 50) - Math.abs(a.score - 50);

  const bad = fortunes.filter((f) => f.grade === '흉일').sort(byImpact);
  const good = fortunes.filter((f) => f.grade === '길일').sort(byImpact);

  const half = Math.ceil(limit / 2);
  // 한쪽이 모자라면 남는 자리를 다른 쪽이 채운다.
  const badTake = Math.min(bad.length, Math.max(half, limit - good.length));
  const picked = [...bad.slice(0, badTake), ...good.slice(0, limit - badTake)];

  return picked.sort((a, b) => a.epochMs - b.epochMs);
}

/** 그 날을 한 줄로 설명할 가장 센 근거. 알림 본문에 쓴다. */
export function headlineReason(fortune: DayFortune): DayReason | null {
  const wanted: DayPolarity = fortune.grade === '흉일' ? '부정' : '긍정';
  const candidates = fortune.reasons.filter((r) => r.polarity === wanted && r.hint);
  if (candidates.length === 0) return null;

  return candidates.reduce((a, b) => (a.weight >= b.weight ? a : b));
}

/** 대운이 바뀌는 해 — 인생의 흐름이 바뀌는 시점이라 따로 알려줄 가치가 있다. */
export function majorLuckChangesAt(chart: Chart, epochMs: number): boolean {
  const current = currentMajorLuck(chart, epochMs);
  const oneYearAgo = currentMajorLuck(chart, epochMs - 365 * 86_400_000);
  return current.startAge !== oneYearAgo.startAge;
}
