import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

// 리포트 아래쪽 비교표를 광고 한 편으로 여는 것. 어느 회차까지 열었는지만 기억한다.
//
// 뽑기처럼 5분으로 끊지 않는다. 읽는 도중에 표가 다시 잠기면 광고를 봤는데 뺏긴 것이 된다.
// 리포트는 회차마다 바뀌니 다음 회차 리포트가 나올 때 한 번 더 보면 된다.
interface ReportUnlockState {
  drawNo: number;
  unlock: (drawNo: number) => void;
}

export const useReportUnlock = create<ReportUnlockState>()(
  persist((set) => ({ drawNo: 0, unlock: (drawNo) => set({ drawNo }) }), {
    name: "report-unlock",
    storage: createJSONStorage(() => AsyncStorage),
    version: 1,
  }),
);
