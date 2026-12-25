// 내 사주 번호의 "좋은 방향"을 지도에 부채꼴로 칠하기 위한 계산. 실제 좌표로 그리므로
// 지도를 손가락으로 돌려도 부채꼴이 같이 돌아 늘 진짜 방위를 가리킨다.

/** 북쪽에서 시계 방향으로 잰 각도. "중앙"은 방위가 없어 여기 없다. */
const BEARING: Record<string, number> = { 북쪽: 0, 동쪽: 90, 남쪽: 180, 서쪽: 270 };

const METERS_PER_DEGREE = 111_320;

export interface LatLng {
  latitude: number;
  longitude: number;
}

/** origin에서 그 방향으로 좌우 45도씩 펼친 부채꼴의 꼭짓점들. 방위가 없으면 null. */
export function directionSector(origin: LatLng, direction: string, radiusM: number): LatLng[] | null {
  const bearing = BEARING[direction];
  if (bearing === undefined) return null;
  const metersPerLng = METERS_PER_DEGREE * Math.cos((origin.latitude * Math.PI) / 180);
  const arc: LatLng[] = [];
  for (let deg = bearing - 45; deg <= bearing + 45; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    arc.push({
      latitude: origin.latitude + (radiusM * Math.cos(rad)) / METERS_PER_DEGREE,
      longitude: origin.longitude + (radiusM * Math.sin(rad)) / metersPerLng,
    });
  }
  return [origin, ...arc];
}
