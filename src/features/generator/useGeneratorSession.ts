import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BandGame } from "./bandGenerator";

// 생성기 화면이 기억해야 하는 것 두 가지. 둘 다 화면 안 상태로 두면 분석법을 바꾸거나
// 화면을 나갔다 오는 순간 사라진다.
//
//  1. 더 뽑은 게임 - 광고를 보고 뽑은 게임이 칩 한 번 눌렀다고 없어지면 안 된다.
//     **앱을 껐다 켜면 비운다**(폰에 저장하지 않는다). 계속 쌓아두면 열 때마다 수십 게임이 뜬다.
//  2. 집계로 보낸 개수 - 생성기는 같은 회차에 늘 같은 번호를 보여주므로, 안 기억하면 화면을
//     열 때마다 같은 5게임을 새로 나간 번호로 또 센다(2026-12-25). 이건 폰에 저장한다.
//
// scope는 `${회차}|${코너}` 또는 `${날짜}|band`. 회차·날짜가 바뀌면 자연히 새 칸을 쓴다.

/** 저장분이 끝없이 커지지 않게 최근 것만 남긴다. 한 회차에 쓰는 칸은 많아야 12개쯤이다. */
const KEEP_SCOPES = 24;

export interface GeneratorSessionState {
  rounds: Record<string, number>;
  bandExtra: Record<string, BandGame[]>;
  recorded: Record<string, number>;
  addRound: (scope: string) => void;
  addBandGames: (scope: string, games: BandGame[]) => void;
  /** count개까지 보냈다고 적고, 이번에 새로 보내야 할 개수를 준다. 0이면 보내지 말 것. */
  markRecorded: (scope: string, count: number) => number;
}

export const useGeneratorSession = create<GeneratorSessionState>()(
  persist(
    (set, get) => ({
      rounds: {},
      bandExtra: {},
      recorded: {},

      addRound: (scope) => set({ rounds: { ...get().rounds, [scope]: (get().rounds[scope] ?? 0) + 1 } }),

      addBandGames: (scope, games) =>
        set({ bandExtra: { ...get().bandExtra, [scope]: [...(get().bandExtra[scope] ?? []), ...games] } }),

      markRecorded: (scope, count) => {
        const { [scope]: before = 0, ...rest } = get().recorded;
        const fresh = count - before;
        if (fresh <= 0) return 0;
        const kept = Object.entries(rest).slice(-(KEEP_SCOPES - 1));
        set({ recorded: { ...Object.fromEntries(kept), [scope]: count } });
        return fresh;
      },
    }),
    {
      name: "generator-session",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      partialize: (s) => ({ recorded: s.recorded }) as GeneratorSessionState,
    },
  ),
);
