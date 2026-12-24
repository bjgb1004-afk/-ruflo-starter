import {
  BALL_COUNT, BALL_R, DRUM, PICK_COUNT, SHELF_R, STAGE,
  createMachinePlan, loaderSpot, prepareMachinePlan, ringAngle, shelfX, shuffledLabels, thin, valueAt,
} from "./machinePlan";

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const steps = (duration: number) => Array.from({ length: Math.floor(duration * 20) + 1 }, (_, i) => i / 20);

describe("createMachinePlan", () => {
  const plans = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => createMachinePlan(seeded(s)));

  it("번호 6개와 보너스 1개, 서로 다른 공 7개가 나온다", () => {
    for (const p of plans) expect(new Set(p.picks).size).toBe(PICK_COUNT);
  });

  it("자리표가 처음부터 끝까지 이어지고 시각이 늘기만 한다", () => {
    for (const p of plans) {
      expect(p.tracks).toHaveLength(BALL_COUNT);
      for (const track of p.tracks)
        for (const c of [track.x, track.y, track.turn, track.scale]) {
          expect(c.t.length).toBeGreaterThanOrEqual(2);
          expect(c.t[0]).toBe(0);
          expect(c.t.at(-1)).toBe(p.duration);
          expect(c.t.every((t, i) => i === 0 || t > c.t[i - 1])).toBe(true);
          expect(c.v.every(Number.isFinite)).toBe(true);
        }
    }
  });

  it("처음에는 투입구에 줄 서 있다", () => {
    plans[0].tracks.forEach((t, i) => {
      expect(t.x.v[0]).toBeCloseTo(loaderSpot(i).x, 5);
      expect(t.y.v[0]).toBeCloseTo(loaderSpot(i).y, 5);
    });
  });

  it("안 나온 공은 통에 들어간 뒤 끝까지 통 안에 있다", () => {
    for (const p of plans) {
      const out = new Set(p.picks);
      p.tracks.forEach((t, i) => {
        if (out.has(i)) return;
        for (const now of steps(p.duration)) {
          if (now < 2) continue;
          const d = Math.hypot(valueAt(t.x, now) - DRUM.x, valueAt(t.y, now) - DRUM.y);
          if (d > DRUM.r - BALL_R + 0.8) throw new Error(`공 ${i}이 ${now}초에 통 밖 ${d}`);
        }
      });
    }
  });

  it("나온 공은 순서대로 진열대 제자리에 똑바로 선다", () => {
    for (const p of plans) {
      p.picks.forEach((ball, order) => {
        const t = p.tracks[ball];
        expect(Math.abs(t.x.v.at(-1)! - shelfX(order))).toBeLessThan(0.5);
        expect(t.turn.v.at(-1)).toBeCloseTo(0, 5);
        expect(t.scale.v.at(-1)! * BALL_R).toBeCloseTo(SHELF_R, 1);
        expect(p.arrivals[order]).toBeLessThan(p.duration);
      });
      expect([...p.arrivals].sort((a, b) => a - b)).toEqual(p.arrivals);
    }
  });

  it("공이 화면 밖으로 나가지 않고, 한 걸음에 순간이동하지 않는다", () => {
    for (const p of plans)
      for (const t of p.tracks) {
        expect(Math.min(...t.x.v)).toBeGreaterThan(8);
        expect(Math.max(...t.x.v)).toBeLessThan(STAGE.width - 8);
        expect(Math.max(...t.y.v)).toBeLessThan(STAGE.height - 8);
        let jump = 0;
        for (const now of steps(p.duration).slice(1))
          jump = Math.max(jump, Math.hypot(valueAt(t.x, now) - valueAt(t.x, now - 0.05), valueAt(t.y, now) - valueAt(t.y, now - 0.05)));
        expect(jump).toBeLessThan(62);
      }
  });

  it("굴러오는 공이 앞에 선 공을 뚫고 지나가지 않는다", () => {
    for (const p of plans)
      for (let k = 1; k < p.picks.length; k++) {
        const a = p.tracks[p.picks[k - 1]];
        const b = p.tracks[p.picks[k]];
        for (const now of steps(p.duration)) {
          if (now < p.arrivals[k] - 1.2) continue;
          const d = Math.hypot(valueAt(a.x, now) - valueAt(b.x, now), valueAt(a.y, now) - valueAt(b.y, now));
          expect(d).toBeGreaterThan(BALL_R * 2 - 2);
        }
      }
  });

  it("끝날 때 통 안의 공은 가라앉아 있다", () => {
    for (const p of plans) {
      const moving = p.tracks.filter(
        (t) => Math.hypot(valueAt(t.x, p.duration) - valueAt(t.x, p.duration - 0.1), valueAt(t.y, p.duration) - valueAt(t.y, p.duration - 0.1)) > 5,
      );
      expect(moving.length).toBeLessThanOrEqual(2);
    }
  });

  it("공을 잡는 순간마다 고리의 홈 하나가 꼭대기에 있다", () => {
    for (let k = 0; k < PICK_COUNT; k++) {
      const quarter = ringAngle(3.2 + 1.25 * k) / 90;
      expect(quarter - Math.round(quarter)).toBeCloseTo(0, 6);
    }
  });
});

describe("prepareMachinePlan", () => {
  it("나눠 계산해도 한 번에 계산한 것과 같다", async () => {
    const plan = await new Promise((done) => prepareMachinePlan(seeded(5), done));
    expect(plan).toEqual(createMachinePlan(seeded(5)));
  });

  it("그만두면 결과를 주지 않는다", async () => {
    const ready = jest.fn();
    prepareMachinePlan(seeded(5), ready)();
    await new Promise((r) => setTimeout(r, 50));
    expect(ready).not.toHaveBeenCalled();
  });
});

describe("thin", () => {
  it("버린 점도 허용 오차 안에서 되살아난다", () => {
    const t = steps(5);
    const v = t.map((x) => Math.sin(x * 3) * 40);
    const c = thin(t, v, 0.4);
    expect(c.t.length).toBeLessThan(t.length);
    t.forEach((x, i) => expect(Math.abs(valueAt(c, x) - v[i])).toBeLessThanOrEqual(0.4 + 1e-9));
  });
});

describe("shuffledLabels", () => {
  it("1~45가 한 번씩 들어 있다", () => {
    expect([...shuffledLabels(seeded(3))].sort((a, b) => a - b)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
  });

  it("뽑힌 번호가 어느 한쪽으로 쏠리지 않는다", () => {
    const random = seeded(9);
    const picks = createMachinePlan(random).picks.slice(0, 6);
    const seen = new Array<number>(46).fill(0);
    const rounds = 6000;
    for (let i = 0; i < rounds; i++) {
      const labels = shuffledLabels(random);
      for (const b of picks) seen[labels[b]]++;
    }
    const expected = (rounds * 6) / 45;
    for (let n = 1; n <= 45; n++) expect(Math.abs(seen[n] - expected) / expected).toBeLessThan(0.15);
  });
});
