import { useEffect, useState } from "react";
import * as Location from "expo-location";

export interface Coords {
  latitude: number;
  longitude: number;
}

/**
 * **이미 위치 권한을 준 사람의** 위치만 돌려준다. 권한을 묻는 길이 아예 없다.
 *
 * useCurrentLocation과 나누어 둔 이유: 그쪽은 `request()`를 노출하고, 홈에서 그걸 부르면
 * 설명을 보기 전에 OS 권한 창이 먼저 뜬다. 예전에 그렇게 했다가 첫 실행 206명 중 40명이
 * 앱을 지웠다(2026-10-31 점검, useCurrentLocation.ts 주석). 2026-11-28 홈 개편에서도
 * 위치 권한을 일부러 미뤘다. 지금 고치려는 게 바로 그 삭제율이라 홈에서는 묻지 않는다.
 * 권한이 필요하면 유저가 지도로 가고, 거기엔 설명 모달이 이미 있다.
 *
 * 마지막으로 알려진 위치만 쓴다(GPS를 깨우지 않는다). "내 주변에 몇 장" 같은 덤 정보에
 * 매번 위치를 새로 잡아 배터리를 쓸 이유가 없다. 값이 없으면 null이고, 부르는 쪽은
 * 그 줄을 안 그리면 된다.
 */
export function useLocationIfGranted(): Coords | null {
  const [coords, setCoords] = useState<Coords | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { granted } = await Location.getForegroundPermissionsAsync();
        if (!granted || !alive) return;
        const last = await Location.getLastKnownPositionAsync();
        if (!last || !alive) return;
        setCoords({ latitude: last.coords.latitude, longitude: last.coords.longitude });
      } catch {
        // 위치는 덤이다. 실패하면 그 줄만 안 보이면 되고, 홈이 깨지면 안 된다.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return coords;
}
