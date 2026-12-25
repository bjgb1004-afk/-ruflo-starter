import { distanceMeters } from "@/utils/distance";
import { directionSector } from "./directionSector";

const 시청 = { latitude: 37.5665, longitude: 126.978 };

it.each([
  ["북쪽", 1, 0],
  ["남쪽", -1, 0],
  ["동쪽", 0, 1],
  ["서쪽", 0, -1],
])("%s 부채꼴의 한가운데가 그 방위에 있다", (direction, lat, lng) => {
  const points = directionSector(시청, direction, 3000)!;
  const mid = points[1 + (points.length - 2) / 2];
  const sign = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Math.sign(n));
  expect([sign(mid.latitude - 시청.latitude), sign(mid.longitude - 시청.longitude)]).toEqual([lat, lng]);
  for (const p of points.slice(1)) {
    const d = distanceMeters(시청.latitude, 시청.longitude, p.latitude, p.longitude);
    expect(Math.abs(d - 3000)).toBeLessThan(30);
  }
});

it("중앙은 방위가 없어 칠하지 않는다", () => {
  expect(directionSector(시청, "중앙", 3000)).toBeNull();
});
