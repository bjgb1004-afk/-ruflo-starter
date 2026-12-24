// 추첨기 한 판의 움직임을 재생 전에 전부 계산해 둔다.
//
// 재생하면서 계산하면 공 45개 × 초당 60번을 JS가 감당해야 해서 느린 폰에서 끊긴다. 미리 계산한
// 자리표를 Animated(네이티브 드라이버)에 넘기면 재생은 JS가 아니라 폰의 그리기 쪽이 맡는다.
//
// 순서는 우리나라 로또 6/45 추첨 방송을 따른다: 투입구에 줄 세운 공을 둥근 통에 쏟고 → 아래에서
// 바람을 불어 섞고 → 통 둘레를 도는 고리가 꼭대기에서 공을 하나씩 잡아 → S자 진열대로 굴려
// 보낸다. 여섯 개가 나온 뒤 마지막 하나가 보너스다.
//
// 공정성: 여기서는 공에 번호가 없다. 몇 번째 공이 나오는지만 정해지고, 번호는 화면이 1~45를
// 무작위로 섞어 붙인다. 그래서 움직임이 어떻게 나오든 번호는 똑같은 확률로 뽑힌다.

export const STAGE = { width: 320, height: 454 } as const;
export const DRUM = { x: 160, y: 206, r: 112 } as const;
export const BALL_R = 12;
/** 투입구에 있을 때와 진열대에 섰을 때의 공 반지름. */
export const LOADER_R = 9;
export const SHELF_R = 17;
export const BALL_COUNT = 45;
/** 번호 6개 + 보너스 1개. */
export const PICK_COUNT = 7;
/** 고리의 홈이 도는 반지름(통 중심에서). */
export const POCKET_AT = DRUM.r + 15;
export const POCKETS = 4;

const KEYS_PER_SEC = 20;
const SUBSTEPS = 4;
const DT = 1 / (KEYS_PER_SEC * SUBSTEPS);

const POUR_FROM = 0.25;
const POUR_FOR = 1.15;
/** 투입구 제자리에서 통 입구까지 떨어지는 시간. */
const DROP = 0.4;
export const AIR_FROM = 1.35;
const FIRST_CATCH = 3.2;
const CATCH_EVERY = 1.25;
/** 고리가 도는 속도(도/초). 홈 4개가 번갈아 꼭대기에 오는 시각이 잡는 시각이다. */
export const RING_SPEED = 360 / POCKETS / CATCH_EVERY;
/** 공이 떠올라 홈에 들어가기까지. */
const LIFT = 0.28;
/** 꼭대기에서 왼쪽으로 이만큼(도) 돌면 진열대로 내려놓는다. */
const LET_GO = 125;
const RIDE = LET_GO / RING_SPEED;
const SLIDE = 1.35;
const TAIL = 0.5;

const GRAVITY = 900;
const MAX_SPEED = 540;
const TOP_Y = -(DRUM.r - BALL_R);

/** 시간에 따른 값 하나. 사이는 직선으로 잇는다. */
export interface Curve {
  t: number[];
  v: number[];
}

export interface BallTrack {
  x: Curve;
  y: Curve;
  /** 굴러간 각도(도). 진열대에 서면 0이라 번호가 바로 선다. */
  turn: Curve;
  scale: Curve;
}

export interface MachinePlan {
  tracks: BallTrack[];
  /** 나온 순서대로 공 자리 번호. 앞의 6개가 번호, 마지막이 보너스다. */
  picks: number[];
  /** 각 공이 진열대에 도착하는 시각(초). */
  arrivals: number[];
  duration: number;
}

type Point = { x: number; y: number };

/** 투입구 자리. 15개씩 세 줄. */
export function loaderSpot(i: number): Point {
  return { x: 160 + ((i % 15) - 7) * 19.4, y: 15 + Math.floor(i / 15) * 18.6 };
}

/** 진열대에서 order번째 공이 서는 자리. 보너스는 한 칸 띄운다. */
export const shelfX = (order: number) => (order < 6 ? 34 + order * 36 : 262);

/** S자 진열대에서 공 중심이 지나는 길. 화면도 이 점들로 관을 그린다. */
const SHELF_END = { x: 264, y: 417 };
const shelfY = (x: number) => SHELF_END.y + (SHELF_END.x - x) * 0.022;
const bezier = (a: Point, b: Point, c: Point, d: Point, u: number): Point => {
  const w = 1 - u;
  const f = (k: "x" | "y") => w ** 3 * a[k] + 3 * w * w * u * b[k] + 3 * w * u * u * c[k] + u ** 3 * d[k];
  return { x: f("x"), y: f("y") };
};
const LETGO_AT: Point = pocketSpot(LET_GO);
export const SLIDE_PATH: readonly Point[] = [
  ...Array.from({ length: 13 }, (_, i) => bezier(LETGO_AT, { x: 26, y: 306 }, { x: 14, y: 354 }, { x: 60, y: 357 }, i / 12)),
  ...Array.from({ length: 13 }, (_, i) => bezier({ x: 262, y: 368 }, { x: 312, y: 370 }, { x: 312, y: 416 }, SHELF_END, i / 12)),
  { x: 20, y: shelfY(20) },
];

/** 고리 홈의 자리. 꼭대기에서 왼쪽으로 deg만큼 돌았을 때. */
function pocketSpot(deg: number): Point {
  const a = (deg * Math.PI) / 180;
  return { x: DRUM.x - POCKET_AT * Math.sin(a), y: DRUM.y - POCKET_AT * Math.cos(a) };
}

/** 길을 따라 처음부터 d만큼 간 자리. */
function along(d: number): Point {
  let left = d;
  for (let i = 1; i < SLIDE_PATH.length; i++) {
    const a = SLIDE_PATH[i - 1];
    const b = SLIDE_PATH[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return SLIDE_PATH[SLIDE_PATH.length - 1];
}
/** 진열대 끝(왼쪽)까지의 길이에서 거꾸로 재면 자리마다 멈출 거리가 나온다. */
const PATH_LENGTH = SLIDE_PATH.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - SLIDE_PATH[i].x, p.y - SLIDE_PATH[i].y), 0);
const stopAt = (order: number) =>
  PATH_LENGTH - Math.hypot(shelfX(order) - 20, shelfY(shelfX(order)) - shelfY(20));

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** 한 번에 끝까지 계산한다. */
export function createMachinePlan(random: () => number): MachinePlan {
  const work = planSteps(random);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/**
 * 화면이 멈칫하지 않게 조금씩 나눠 계산한다. 한 판 계산이 느린 폰에서는 반 초쯤 걸려서,
 * 한 번에 하면 그동안 버튼이 안 눌린다. 돌려받은 함수를 부르면 그만둔다.
 */
export function prepareMachinePlan(random: () => number, onReady: (plan: MachinePlan) => void): () => void {
  const work = planSteps(random);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    const until = Date.now() + 8;
    while (Date.now() < until) {
      const step = work.next();
      if (step.done) return onReady(step.value);
    }
    timer = setTimeout(run, 0);
  };
  timer = setTimeout(run, 0);
  return () => clearTimeout(timer);
}

function* planSteps(random: () => number): Generator<void, MachinePlan> {
  const n = BALL_COUNT;
  const px = new Array<number>(n).fill(0);
  const py = new Array<number>(n).fill(0);
  const vx = new Array<number>(n).fill(0);
  const vy = new Array<number>(n).fill(0);
  const turn = new Array<number>(n).fill(0);
  /** 통 안에 있는 공. collide가 가로 순서로 정렬해 쓴다. */
  const line: number[] = [];

  // 투입구 아랫줄, 가운데부터 먼저 빠진다.
  const pourOrder = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => Math.floor(b / 15) - Math.floor(a / 15) || Math.abs((a % 15) - 7) - Math.abs((b % 15) - 7),
  );
  const pourAt = new Array<number>(n);
  pourOrder.forEach((ball, i) => (pourAt[ball] = POUR_FROM + (POUR_FOR * i) / n));
  const entryX = Array.from({ length: n }, () => (random() - 0.5) * 26);
  const entered = new Array<boolean>(n).fill(false);

  const lastCatch = FIRST_CATCH + CATCH_EVERY * (PICK_COUNT - 1);
  const keyCount = Math.ceil((lastCatch + RIDE + SLIDE + TAIL) * KEYS_PER_SEC);
  const times: number[] = [];
  const raw = Array.from({ length: n }, () => ({ x: [] as number[], y: [] as number[], turn: [] as number[], scale: [] as number[] }));
  const picks: number[] = [];
  const caught: { ball: number; at: number; x: number; y: number }[] = [];
  const isOut = new Array<boolean>(n).fill(false);

  let swirl = random() < 0.5 ? 1 : -1;
  let swirlUntil = AIR_FROM + 0.8;

  for (let key = 0; key <= keyCount; key++) {
    yield;
    const now = key / KEYS_PER_SEC;
    times.push(now);

    for (let i = 0; i < n; i++) {
      if (isOut[i]) continue;
      const r = raw[i];
      if (entered[i]) {
        r.x.push(DRUM.x + px[i]);
        r.y.push(DRUM.y + py[i]);
        r.turn.push(turn[i]);
        r.scale.push(1);
        continue;
      }
      // 투입구에서 가운데 입구로 모여 떨어진다.
      const p = clamp01((now - pourAt[i]) / DROP);
      const from = loaderSpot(i);
      const side = 1 - (1 - Math.min(1, p * 1.5)) ** 2;
      r.x.push(from.x + (DRUM.x + entryX[i] - from.x) * side);
      r.y.push(from.y + (DRUM.y + TOP_Y - from.y) * p ** 1.8);
      r.turn.push(turn[i]);
      r.scale.push(LOADER_R / BALL_R + (1 - LOADER_R / BALL_R) * p);
      if (p >= 1) {
        entered[i] = true;
        px[i] = entryX[i];
        py[i] = TOP_Y;
        vx[i] = (random() - 0.5) * 260;
        vy[i] = 260 + random() * 120;
        line.push(i);
      }
    }

    // 홈이 꼭대기에 왔다. 가장 가까이 떠 있는 공이 잡힌다.
    if (picks.length < PICK_COUNT && now >= FIRST_CATCH + CATCH_EVERY * picks.length - 1e-9) {
      let best = -1;
      let bestD = Infinity;
      for (const i of line) {
        const d = px[i] ** 2 + (py[i] - TOP_Y) ** 2;
        if (d < bestD) [best, bestD] = [i, d];
      }
      isOut[best] = true;
      line.splice(line.indexOf(best), 1);
      picks.push(best);
      caught.push({ ball: best, at: now, x: DRUM.x + px[best], y: DRUM.y + py[best] });
    }

    const air = now < lastCatch + 0.1 ? clamp01((now - AIR_FROM) / 0.4) : 0;
    if (now > swirlUntil) {
      swirl = Math.max(-1.3, Math.min(1.3, -swirl * (0.6 + random() * 0.8)));
      swirlUntil = now + 0.5 + random() * 0.7;
    }

    for (let s = 0; s < SUBSTEPS; s++) {
      for (const i of line) {
        let ax = 0;
        let ay = GRAVITY;
        if (air > 0) {
          // 바닥 가운데서 위로 부는 바람 + 통을 따라 도는 바람 + 잔바람.
          const jet = Math.max(0, 1 - Math.abs(px[i]) / 54) * (0.4 + 0.6 * clamp01((py[i] + DRUM.r) / (2 * DRUM.r)));
          ay -= air * 4300 * jet;
          ax += air * swirl * 600 * (-py[i] / DRUM.r) + air * (random() - 0.5) * 2600;
          ay += air * swirl * 600 * (px[i] / DRUM.r) + air * (random() - 0.5) * 2600;
        } else {
          // 바람이 없을 때는 빨리 가라앉게 한다. 안 그러면 마지막 장면에서 공이 뜬 채로 멈춘다.
          vx[i] *= 0.982;
        }
        vx[i] += ax * DT;
        vy[i] += ay * DT;
        const speed = Math.hypot(vx[i], vy[i]);
        if (speed > MAX_SPEED) {
          vx[i] *= MAX_SPEED / speed;
          vy[i] *= MAX_SPEED / speed;
        }
        px[i] += vx[i] * DT;
        py[i] += vy[i] * DT;
        turn[i] += ((vx[i] * DT) / BALL_R) * 40;
      }
      const bounce = air > 0 ? 0.75 : 0.25;
      for (let pass = air > 0 ? 1 : 0; pass < 2; pass++) {
        collide(line, px, py, vx, vy, bounce);
        for (const i of line) keepIn(px, py, vx, vy, i, bounce);
      }
    }
  }

  const arrivals = caught.map((c, order) => {
    const r = raw[c.ball];
    const from = r.x.length;
    const stop = stopAt(order);
    const spin: number[] = [];
    let prev: Point = { x: c.x, y: c.y };
    for (let k = from; k < times.length; k++) {
      const u = times[k] - c.at;
      let at: Point;
      let scale = 1;
      let da: number;
      if (u < RIDE) {
        // 홈에 들어가 고리와 함께 돈다. 공도 고리를 따라 같이 기운다.
        const pocket = pocketSpot(u * RING_SPEED);
        const p = clamp01(u / LIFT) ** 1.3;
        at = { x: c.x + (pocket.x - c.x) * p, y: c.y + (pocket.y - c.y) * p };
        da = -RING_SPEED / KEYS_PER_SEC;
      } else {
        const p = clamp01((u - RIDE) / SLIDE);
        // 굴러 내려가며 빨라졌다가 앞 공에 닿기 전에 느려진다.
        const eased = p < 0.5 ? 0.55 * (p / 0.5) ** 1.35 : 0.55 + 0.45 * (1 - (1 - (p - 0.5) / 0.5) ** 1.65);
        const d = stop * eased;
        at = along(d);
        scale = 1 + (SHELF_R / BALL_R - 1) * clamp01((d / stop - 0.45) / 0.3);
        const step = Math.hypot(at.x - prev.x, at.y - prev.y) * (at.x >= prev.x ? 1 : -1);
        da = (step / (BALL_R * scale)) * (180 / Math.PI);
      }
      r.x.push(at.x);
      r.y.push(at.y);
      r.scale.push(scale);
      spin.push(da);
      prev = at;
    }
    // 굴러간 만큼 돌리되, 끝에서 번호가 똑바로 서도록 전체 각도를 통째로 민다.
    let angle = r.turn[from - 1];
    for (const a of spin) r.turn.push((angle += a));
    r.turn = r.turn.map((a) => a - angle);
    return c.at + RIDE + SLIDE;
  });

  const tracks: BallTrack[] = [];
  for (const r of raw) {
    yield;
    tracks.push({
      x: thin(times, r.x, 0.4),
      y: thin(times, r.y, 0.4),
      turn: thin(times, r.turn, 5),
      scale: thin(times, r.scale, 0.01),
    });
  }

  return {
    tracks,
    picks,
    arrivals,
    duration: times[times.length - 1],
  };
}

/**
 * 직선으로 이어도 tolerance 안에 드는 점은 버린다. 폰에 넘기는 숫자가 절반 아래로 줄어
 * 시작할 때 덜 멈칫한다.
 */
export function thin(times: readonly number[], values: readonly number[], tolerance: number): Curve {
  const t = [times[0]];
  const v = [values[0]];
  let a = 0;
  const last = values.length - 1;
  while (a < last) {
    let b = a + 1;
    while (b < last && b - a < 24 && fits(times, values, a, b + 1, tolerance)) b++;
    t.push(times[b]);
    v.push(values[b]);
    a = b;
  }
  return { t, v };
}

function fits(times: readonly number[], values: readonly number[], a: number, b: number, tolerance: number): boolean {
  for (let k = a + 1; k < b; k++) {
    const p = (times[k] - times[a]) / (times[b] - times[a]);
    if (Math.abs(values[a] + (values[b] - values[a]) * p - values[k]) > tolerance) return false;
  }
  return true;
}

/** 어느 시각의 값. 재생과 같은 셈이다. */
export function valueAt(c: Curve, time: number): number {
  let i = 1;
  while (i < c.t.length - 1 && c.t[i] < time) i++;
  const p = clamp01((time - c.t[i - 1]) / (c.t[i] - c.t[i - 1]));
  return c.v[i - 1] + (c.v[i] - c.v[i - 1]) * p;
}

/** 화면이 고리를 돌릴 각도. 첫 공을 잡는 순간 홈 하나가 꼭대기에 오게 맞춘다. */
export const ringAngle = (time: number) => -(time - FIRST_CATCH) * RING_SPEED;

/**
 * 공끼리 부딪치게 한다. 가로 순서로 줄을 세워 두고 가까운 이웃만 본다 - 모든 짝을 다 보면
 * 느린 폰에서 한 판 계산에 반 초가 걸린다. 순서는 한 걸음에 거의 안 바뀌어 다시 세우는 값이 싸다.
 */
function collide(line: number[], px: number[], py: number[], vx: number[], vy: number[], bounce: number) {
  const min = BALL_R * 2;
  for (let a = 1; a < line.length; a++) {
    const ball = line[a];
    let b = a - 1;
    while (b >= 0 && px[line[b]] > px[ball]) {
      line[b + 1] = line[b];
      b--;
    }
    line[b + 1] = ball;
  }
  for (let a = 0; a < line.length; a++) {
    const i = line[a];
    for (let b = a + 1; b < line.length; b++) {
      const j = line[b];
      const dx = px[j] - px[i];
      // 밀려나면서 순서가 조금 어긋날 수 있어 한 뼘 여유를 두고 끊는다.
      if (dx > min + 6) break;
      if (dx > min || dx < -min) continue;
      const dy = py[j] - py[i];
      if (dy > min || dy < -min) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      px[i] -= nx * push;
      py[i] -= ny * push;
      px[j] += nx * push;
      py[j] += ny * push;
      const rel = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
      if (rel >= 0) continue;
      const imp = (-(1 + bounce) * rel) / 2;
      vx[i] -= imp * nx;
      vy[i] -= imp * ny;
      vx[j] += imp * nx;
      vy[j] += imp * ny;
    }
  }
}

function keepIn(px: number[], py: number[], vx: number[], vy: number[], i: number, bounce: number) {
  const max = DRUM.r - BALL_R;
  const d = Math.hypot(px[i], py[i]);
  if (d <= max) return;
  const nx = px[i] / d;
  const ny = py[i] / d;
  px[i] = nx * max;
  py[i] = ny * max;
  const out = vx[i] * nx + vy[i] * ny;
  if (out > 0) {
    vx[i] -= (1 + bounce) * out * nx;
    vy[i] -= (1 + bounce) * out * ny;
  }
}

/** 1~45를 무작위로 섞어 공에 붙인다(Fisher-Yates). */
export function shuffledLabels(random: () => number): number[] {
  const a = Array.from({ length: BALL_COUNT }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
