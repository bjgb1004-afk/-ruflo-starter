import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

// 하루치 상태. **날짜(KST)가 바뀌면 통째로 초기화된다.**
//
// 두 가지를 같이 들고 있다. 둘 다 날짜가 바뀌면 같이 리셋돼야 해서 한곳에 둔다.
//
//  1. `nth` - 오늘 몇 번째로 뽑았는가. 번호 씨앗에 들어가므로 이 값이 있어야
//     "다시 뽑기"가 다른 조합을 낸다. 앱을 껐다 켜도 오늘 보던 번호가 유지된다.
//  2. `recordedCount` - 오늘 성적표 집계로 **몇 개까지** 보냈는가. 다른 코너는 "뽑기"
//     버튼을 눌러야 올라가지만 사주 번호는 **열면 바로 보인다**. 막지 않으면 하루에 앱을
//     세 번 열면 같은 번호가 세 번 쌓인다.
//
//     개수로 세는 이유: 다시 뽑아 나온 **새 번호는 다른 코너처럼 세야 한다**(화면에 나온
//     번호를 전부 센다는 성적표 규칙). 참/거짓으로 두면 첫 번호만 세고 다시 뽑은 건
//     영영 안 센다. BandSection의 `recordedCountRef`와 같은 방식인데, 그건 ref라 앱을
//     껐다 켜면 0으로 돌아간다 - 매일 자동으로 뜨는 이 코너에서는 그러면 또 쌓인다.
//
// `useDrawCredits`와 모양이 비슷하지만 그건 **회차** 기준이고 이건 **날짜** 기준이다
// (사주 번호는 매일 바뀌고 회차는 주 1회 바뀐다).
//
// 2026-12-23: 뽑기 방식이 여러 가지로 늘면서 열쇠 하나로는 모자라게 됐다. 하나만 들고
// 있으면 재물 → 귀인 → 재물로 오갈 때마다 회수가 사라지고 같은 번호가 집계에 또 쌓인다.
// 그래서 열쇠별로 따로 들고, 날짜가 지난 것만 버린다.

interface Scope {
  /** 오늘 뽑은 회수. 0이 처음이다(= 조합 1개). */
  nth: number;
  /** 오늘 집계로 보낸 조합 개수. */
  recordedCount: number;
}

const EMPTY: Scope = { nth: 0, recordedCount: 0 };

export interface SajuDailyState {
  /**
   * 열쇠별 상태. 열쇠는 `"2026-12-20|양력|1988-5-17|…"` 꼴로 **날짜(KST)로 시작하고**
   * 생일과 뽑기 방식을 이어 붙인다. 호출부가 만든다.
   *
   * **생일이 들어가야 한다.** 날짜만 보면 생일을 고친 뒤에도 회수가 남아서, 새 사주로
   * 들어가자마자 번호가 여러 개 한꺼번에 뜬다(2026-12-21 실기기에서 나온 버그 -
   * "시간을 넣고 다시 했는데 바로 번호 2개가 나온다").
   */
  scopes: Record<string, Scope>;
  /** 광고를 보고 아직 안 열린 방식까지 미리 연 날짜(KST). 그날이 지나면 다시 잠긴다. */
  unlockedDay: string;
  unlockDay: (dateKey: string) => void;
  /** 지금 상태를 읽는다. 처음 보는 열쇠면 처음 값을 준다. */
  today: (scopeKey: string) => Scope;
  /** 다시 뽑기. 회수를 하나 올리고 올라간 값을 준다. */
  redraw: (scopeKey: string) => number;
  /**
   * `count`개까지 보냈다고 표시하고, **이번에 새로 보내야 할 개수**를 준다.
   * 이미 그만큼 보냈으면 0이다(= 보내지 말 것).
   */
  markRecorded: (scopeKey: string, count: number) => number;
}

/** 같은 날짜의 열쇠만 남긴다. 안 버리면 날마다 쌓여 저장분이 끝없이 커진다. */
function keepSameDay(scopes: Record<string, Scope>, scopeKey: string): Record<string, Scope> {
  const day = scopeKey.slice(0, 10);
  return Object.fromEntries(Object.entries(scopes).filter(([key]) => key.startsWith(day)));
}

export const useSajuDaily = create<SajuDailyState>()(
  persist(
    (set, get) => ({
      scopes: {},
      unlockedDay: "",
      unlockDay: (dateKey) => set({ unlockedDay: dateKey }),

      today: (scopeKey) => get().scopes[scopeKey] ?? EMPTY,

      redraw: (scopeKey) => {
        const current = get().today(scopeKey);
        const nth = current.nth + 1;
        set({ scopes: { ...keepSameDay(get().scopes, scopeKey), [scopeKey]: { ...current, nth } } });
        return nth;
      },

      markRecorded: (scopeKey, count) => {
        const current = get().today(scopeKey);
        const fresh = count - current.recordedCount;
        if (fresh <= 0) return 0;
        set({
          scopes: {
            ...keepSameDay(get().scopes, scopeKey),
            [scopeKey]: { ...current, recordedCount: count },
          },
        });
        return fresh;
      },
    }),
    {
      name: "saju-daily",
      storage: createJSONStorage(() => AsyncStorage),
      // 2: dateKey(날짜만) → scopeKey(날짜+생일). 3: 열쇠 하나 → 열쇠별 묶음.
      // 옛 값은 버린다 - 잃는 건 "오늘 몇 번 뽑았나"뿐이다.
      version: 3,
      migrate: () => ({ scopes: {} }) as unknown as SajuDailyState,
      partialize: (s) => ({ scopes: s.scopes, unlockedDay: s.unlockedDay }) as SajuDailyState,
    },
  ),
);
