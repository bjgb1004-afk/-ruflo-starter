import AsyncStorage from "@react-native-async-storage/async-storage";
import { FIRST_DRAW_MS, upcomingDrawNo } from "@/features/generator/geniusGenerator";

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const SKIP_KEY = "launch-gate-skip-once";

const kstDayIndex = (ms: number) => Math.floor((ms + KST_OFFSET_MS) / DAY_MS);

/** 대문 맨 아래 한 줄. 서버를 기다리지 않고 날짜만으로 만든다. */
export function launchDrawLabel(now: Date = new Date()): string {
  const drawNo = upcomingDrawNo(now);
  const days = kstDayIndex(FIRST_DRAW_MS + (drawNo - 1) * 7 * DAY_MS) - kstDayIndex(now.getTime());
  if (days <= 0) return `${drawNo}회 · 오늘 밤 추첨`;
  if (days === 1) return `${drawNo}회 · 내일 추첨`;
  return `${drawNo}회 · 추첨까지 ${days}일`;
}

/** 새 업데이트를 적용하려고 앱을 다시 띄우기 직전에 부른다. 안 그러면 대문이 연달아 두 번 열린다. */
export async function skipGateOnce(): Promise<void> {
  await AsyncStorage.setItem(SKIP_KEY, "1").catch(() => {});
}

export async function consumeGateSkip(): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(SKIP_KEY)) === null) return false;
    await AsyncStorage.removeItem(SKIP_KEY);
    return true;
  } catch {
    return false;
  }
}

// 앱 프로세스마다 한 번. 뒤로가기로 나갔다 돌아오면 루트가 새로 그려져도 JS는 살아 있다.
export const gateState = { played: false };
