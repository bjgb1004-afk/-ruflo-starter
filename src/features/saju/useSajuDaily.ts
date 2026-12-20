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

export interface SajuDailyState {
  /**
   * 이 상태가 **어느 날 · 누구 것**인지. `"2026-12-20|양력|1988-5-17|…"` 꼴로,
   * 날짜(KST)와 생일을 합쳐 호출부가 만든다.
   *
   * **생일이 들어가야 한다.** 날짜만 보면 생일을 고친 뒤에도 회수가 남아서, 새 사주로
   * 들어가자마자 번호가 여러 개 한꺼번에 뜬다(2026-12-21 실기기에서 나온 버그 -
   * "시간을 넣고 다시 했는데 바로 번호 2개가 나온다"). 생일이 바뀌면 다른 사주이므로
   * 회수도 집계한 개수도 처음부터다.
   */
  scopeKey: string;
  /** 오늘 뽑은 회수. 0이 처음이다(= 조합 1개). */
  nth: number;
  /** 오늘 집계로 보낸 조합 개수. */
  recordedCount: number;
  /** 지금 상태를 읽는다. 날짜나 생일이 바뀌었으면 비우고 처음 값을 준다. */
  today: (scopeKey: string) => { nth: number; recordedCount: number };
  /** 다시 뽑기. 회수를 하나 올리고 올라간 값을 준다. */
  redraw: (scopeKey: string) => number;
  /**
   * `count`개까지 보냈다고 표시하고, **이번에 새로 보내야 할 개수**를 준다.
   * 이미 그만큼 보냈으면 0이다(= 보내지 말 것).
   */
  markRecorded: (scopeKey: string, count: number) => number;
}

export const useSajuDaily = create<SajuDailyState>()(
  persist(
    (set, get) => ({
      scopeKey: "",
      nth: 0,
      recordedCount: 0,

      today: (scopeKey) => {
        const s = get();
        if (s.scopeKey !== scopeKey) return { nth: 0, recordedCount: 0 };
        return { nth: s.nth, recordedCount: s.recordedCount };
      },

      redraw: (scopeKey) => {
        const s = get();
        // 날짜나 생일이 바뀌었으면 앞의 회수도 보낸 개수도 이어받지 않는다.
        const same = s.scopeKey === scopeKey;
        const nth = same ? s.nth + 1 : 1;
        set({ scopeKey, nth, recordedCount: same ? s.recordedCount : 0 });
        return nth;
      },

      markRecorded: (scopeKey, count) => {
        const s = get();
        const same = s.scopeKey === scopeKey;
        const already = same ? s.recordedCount : 0;
        const fresh = count - already;
        if (fresh <= 0) return 0;
        set({ scopeKey, nth: same ? s.nth : 0, recordedCount: count });
        return fresh;
      },
    }),
    {
      name: "saju-daily",
      storage: createJSONStorage(() => AsyncStorage),
      // 2: dateKey(날짜만) → scopeKey(날짜+생일). 옛 값을 그대로 두면 안 쓰는 dateKey가
      // 남으므로 버린다 - 버려도 잃는 건 "오늘 몇 번 뽑았나"뿐이다.
      version: 2,
    },
  ),
);
