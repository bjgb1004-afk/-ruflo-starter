import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { logEvent } from "@/lib/analytics";
import { MENU_ITEMS, type MenuItem } from "./menuItems";

interface HomeMenuState {
  /** 홈에 띄운 메뉴의 key. 기본은 유저가 고를 수 있기 전부터 있던 두 개다. */
  keys: readonly string[];
  toggle: (key: string) => void;
}

/** 홈 카드로 무엇을 띄울지. 이 폰에만 저장한다. */
export const useHomeMenu = create<HomeMenuState>()(
  persist(
    (set, get) => ({
      keys: ["map", "generator"],
      toggle: (key) => {
        const on = !get().keys.includes(key);
        set({ keys: on ? [...get().keys, key] : get().keys.filter((k) => k !== key) });
        logEvent("home_menu_change", { key, on: on ? "on" : "off" });
      },
    }),
    { name: "home-menu", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** 더보기와 같은 순서로 보여준다. 나중에 없어진 메뉴의 key가 남아 있어도 그냥 빠진다. */
export function homeMenuItems(keys: readonly string[]): MenuItem[] {
  return MENU_ITEMS.filter((m) => keys.includes(m.key));
}
