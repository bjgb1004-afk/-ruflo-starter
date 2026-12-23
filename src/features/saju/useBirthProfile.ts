import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BirthInput } from "./engine/chart";

// 생일을 폰에만 저장한다(useDrawCredits·useNotificationSettings와 같은 패턴).
//
// **서버로 보내지 않는다.** 번호 계산이 전부 폰 안에서 끝나므로 보낼 이유가 없고,
// 생년월일은 보내는 순간 개인정보가 된다. 앱을 지우면 같이 사라지는 것도 의도된 것이다
// (보관함 번호·즐겨찾기와 같은 결정).
//
// 태어난 시간은 **모르는 사람이 많다.** 그래서 hour를 선택값으로 둔다 - 엔진이
// 시간이 없으면 세 기둥(년·월·일)으로 알아서 보고, 시주가 필요한 해석만 건너뛴다.

export interface BirthProfileState {
  /** 아직 안 넣었으면 null. 화면은 이때 입력을 권한다. */
  birth: BirthInput | null;
  /** 궁합 번호에 쓸 상대방 생일. 내 생일과 똑같이 이 폰에만 있다. */
  partner: BirthInput | null;
  setBirth: (birth: BirthInput) => void;
  clearBirth: () => void;
  setPartner: (partner: BirthInput) => void;
  clearPartner: () => void;
}

export const useBirthProfile = create<BirthProfileState>()(
  persist(
    (set) => ({
      birth: null,
      partner: null,
      setBirth: (birth) => set({ birth }),
      clearBirth: () => set({ birth: null }),
      setPartner: (partner) => set({ partner }),
      clearPartner: () => set({ partner: null }),
    }),
    {
      name: "birth-profile",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);
