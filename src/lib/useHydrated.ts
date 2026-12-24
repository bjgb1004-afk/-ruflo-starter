import { useEffect, useState } from "react";

interface PersistedStore {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
}

/**
 * 폰에 저장해둔 값을 다 읽어왔는지. "이미 보낸 것은 다시 안 보낸다"처럼 저장값을 믿고 하는
 * 일은 이게 true가 된 뒤에 해야 한다 - 읽기 전에는 늘 빈 값이라 매번 처음처럼 보인다.
 */
export function useHydrated(store: PersistedStore): boolean {
  const [hydrated, setHydrated] = useState(() => store.persist.hasHydrated());
  useEffect(() => {
    if (store.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return store.persist.onFinishHydration(() => setHydrated(true));
  }, [store]);
  return hydrated;
}
