import { distanceMeters } from "./distance";

const 서울시청 = [37.5665, 126.978] as const;
const 부산시청 = [35.1796, 129.0756] as const;

describe("distanceMeters", () => {
  it("같은 자리면 0이다", () => {
    expect(distanceMeters(...서울시청, ...서울시청)).toBe(0);
  });

  // 아는 답으로 검산한다. 위도 1도는 어디서나 약 111.2km다.
  it("위도 1도 차이는 약 111km다", () => {
    const d = distanceMeters(37, 127, 38, 127);
    expect(d).toBeGreaterThan(111_000);
    expect(d).toBeLessThan(111_400);
  });

  // 서울~부산 직선거리는 325km 안팎으로 알려져 있다.
  it("서울시청에서 부산시청까지 약 325km다", () => {
    const km = distanceMeters(...서울시청, ...부산시청) / 1000;
    expect(km).toBeGreaterThan(320);
    expect(km).toBeLessThan(330);
  });

  it("어느 쪽을 먼저 넣어도 같다", () => {
    const a = distanceMeters(...서울시청, ...부산시청);
    const b = distanceMeters(...부산시청, ...서울시청);
    expect(a).toBeCloseTo(b, 6);
  });

  // 홈에서 쓰는 판정이 이 범위다 - 5km 경계가 어긋나면 "내 주변 N장"이 틀린다.
  it("5km 판정에 쓸 만큼 가까운 거리도 맞는다", () => {
    // 위도 0.01도 ≈ 1.11km
    const d = distanceMeters(37.5, 127, 37.51, 127);
    expect(d).toBeGreaterThan(1_100);
    expect(d).toBeLessThan(1_120);
  });
});
