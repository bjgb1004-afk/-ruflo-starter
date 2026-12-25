import { distanceMeters } from "@/utils/distance";

export interface LatLng {
  latitude: number;
  longitude: number;
}

/** 이보다 가까우면 같은 자리로 본다. GPS는 가만히 있어도 수십~백 m씩 흔들린다. */
const SAME_PLACE_M = 300;

const apart = (a: LatLng, b: LatLng) => distanceMeters(a.latitude, a.longitude, b.latitude, b.longitude) > SAME_PLACE_M;

/**
 * 기억하던 위치(shown)로 띄운 지도를 새로 잰 위치(fresh)로 옮길지.
 * 유저가 그사이 지도를 다른 데로 옮겼으면(mapCenter) 그대로 둔다 - 보던 자리를 뺏지 않는다.
 */
export function shouldFollowFreshLocation(shown: LatLng, fresh: LatLng, mapCenter: LatLng | null): boolean {
  return apart(shown, fresh) && (mapCenter === null || !apart(mapCenter, shown));
}
