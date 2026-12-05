const EARTH_RADIUS_M = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * 두 좌표 사이의 거리(미터). 하버사인 공식.
 *
 * 지금까지 거리는 전부 서버가 계산해 줬다(`nearby_stores` RPC의 `distance_m`). 홈의
 * "내 주변 N장"은 1등 배출점 10~16곳만 보면 되는데, 그걸 위해 유저 위치를 서버로 보내고
 * 반경 안 수백 곳을 받아오는 건 낭비다. 점 몇 개는 폰에서 재는 게 싸고, 위치가 기기 밖으로
 * 나가지 않는다.
 */
export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}
