import { shouldFollowFreshLocation } from "./followLocation";

const 시청 = { latitude: 37.5665, longitude: 126.978 };
const 시청옆 = { latitude: 37.5675, longitude: 126.978 }; // 약 110m
const 강남 = { latitude: 37.498, longitude: 127.0276 };

it("멀리 이동했으면 새 위치로 옮긴다", () => {
  expect(shouldFollowFreshLocation(시청, 강남, null)).toBe(true);
  expect(shouldFollowFreshLocation(시청, 강남, 시청옆)).toBe(true);
});

it("거의 같은 자리면 지도를 흔들지 않는다", () => {
  expect(shouldFollowFreshLocation(시청, 시청옆, 시청)).toBe(false);
});

it("유저가 이미 다른 동네를 보고 있으면 그대로 둔다", () => {
  expect(shouldFollowFreshLocation(시청, 강남, { latitude: 35.1796, longitude: 129.0756 })).toBe(false);
});
