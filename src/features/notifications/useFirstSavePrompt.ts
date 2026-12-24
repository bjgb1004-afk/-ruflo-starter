import { create } from "zustand";

/**
 * "번호를 저장했어요, 결과를 알려드릴까요?" 창을 다른 곳에서 열 수 있게 하는 신호.
 *
 * 전에는 처음 저장하는 순간 창 세 개가 겹쳤다 - "저장했어요" 알림, 폰의 권한 창, 앱의 안내 창
 * (2026-12-25). 이제 권한을 아직 안 물어본 사람에게는 안내 창 하나만 뜨고, 거기서 "받기"를
 * 눌러야 폰의 권한 창이 뜬다.
 */
export const useFirstSavePrompt = create<{ asked: number; ask: () => void }>()((set, get) => ({
  asked: 0,
  ask: () => set({ asked: get().asked + 1 }),
}));
