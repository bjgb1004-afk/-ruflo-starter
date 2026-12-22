# 이번 주 번호 리포트 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 보관함에 있는 내 번호를 회차 통계에 겹쳐 읽어주는 리포트 화면을 만들고, 요일을 고를 수 있는 주간 알림으로 다시 불러온다.

**Architecture:** 집계는 `src/features/report/weeklyReport.ts` 순수 함수 하나로 모은다(회차 + 내 게임 → 리포트 데이터). 화면(`app/(app)/more/report.tsx`)과 알림(`reportReminder.ts`)이 같은 함수를 쓴다 — 알림 문구에 박을 숫자와 화면에 뜨는 숫자가 갈라지지 않게 하기 위해서다. 회차 데이터는 기존 `getDrawsForBacktest()`(폰 저장·증분 수신 포함)를, 내 번호는 기존 `useMyLottoTickets`를 그대로 쓴다.

**Tech Stack:** TypeScript, React Native (Expo, expo-router), zustand + AsyncStorage persist, @tanstack/react-query, expo-notifications, jest(jest-expo)

**Spec:** `docs/superpowers/specs/2026-12-22-weekly-number-report-design.md`

## Global Constraints

- **네이티브 의존성을 추가하지 않는다.** 새 패키지 설치 금지. 이 기능은 OTA로만 나가야 하고 `runtimeVersion`(`app.config.ts`)을 건드리지 않는다.
- **예측으로 읽히는 문구를 쓰지 않는다.** "나올 때가 됐다", "비었다", "유리하다", "불리하다" 금지. 사실 서술만 — `41~45에서는 고른 적이 없어요`는 되고 `41~45가 비었어요`는 안 된다.
- **고지문("통계 참고용이며 당첨 확률을 높여주지 않습니다")을 이 화면에 넣지 않는다.** 생성기·사주 화면의 것은 건드리지 않는다.
- **구간 분포를 실제 회차 통계와 나란히 놓지 않는다.** 1~10은 번호가 10개, 41~45는 5개라 비교 자체가 거짓 읽기를 만든다. 내 분포만 보여준다.
- **"번호 N개가 나왔다"에는 반드시 단위를 붙인다** — `당첨번호 6개 중 네가 고른 적 있는 번호는 N개`. 게임 단위 당첨(5등)으로 오해되면 안 된다.
- **관리자에게만 보인다.** 더보기 메뉴와 앱 설정의 알림 줄 양쪽을 `isAdmin`으로 가린다. `adminOnly` 필드를 되살리지 않는다.
- **색·여백은 `src/constants/theme.ts`의 `colors`/`spacing`/`radius`/`cardShadow`만 쓴다.** 화면에 색 코드를 직접 적지 않는다.
- **글자 크기는 `src/utils/responsive.ts`의 `useResponsive`/`getResponsiveFontSize`를 쓴다** (기존 `more/` 화면들과 같게).
- **테스트는 순수 함수만.** 이 저장소에 컴포넌트 테스트는 없다(`*.test.tsx` 0개). UI는 `npm run typecheck`와 실기기 확인으로 검증한다.
- 테스트 실행: `npx jest <경로>`. 타입체크: `npm run typecheck`.

---

### Task 1: 집계 순수함수

**Files:**
- Create: `src/features/report/weeklyReport.ts`
- Test: `src/features/report/weeklyReport.test.ts`

**Interfaces:**
- Consumes: `LottoDraw` (`src/features/backtest/types.ts`) — `{ round, numbers, bonus?, drawDate?, prizePerWin? }`
- Produces:
  - `buildWeeklyReport(draws: readonly LottoDraw[], games: readonly (readonly number[])[]): WeeklyReport | null`
  - 타입 `WeeklyReport`, `ColdNumber`, `SectorCount`
  - 상수 `RECENT_WINDOW = 10`

- [ ] **Step 1: 실패하는 테스트 작성**

`src/features/report/weeklyReport.test.ts`:

```ts
import { buildWeeklyReport } from "./weeklyReport";
import type { LottoDraw } from "@/features/backtest/types";

const draw = (round: number, numbers: number[]): LottoDraw => ({ round, numbers, bonus: 7 });

// 손으로 셀 수 있는 작은 묶음. 회차 3개뿐이라 "최근 10회"는 전체 3회가 된다.
const DRAWS: LottoDraw[] = [
  draw(1, [1, 2, 3, 4, 5, 6]),
  draw(2, [1, 2, 3, 4, 5, 7]),
  draw(3, [10, 11, 12, 13, 14, 15]),
];
const GAMES = [[1, 2, 3, 40, 41, 42]];

describe("buildWeeklyReport", () => {
  it("회차가 없으면 null - 보여줄 게 없다", () => {
    expect(buildWeeklyReport([], GAMES)).toBeNull();
  });

  it("지난 회차 당첨번호 중 내가 고른 적 있는 번호만 센다", () => {
    const r = buildWeeklyReport(DRAWS, [[10, 12, 30, 31, 32, 33]])!;
    expect(r.lastRound).toBe(3);
    expect(r.lastDrawMatched).toEqual([10, 12]);
  });

  it("보너스 번호는 세지 않는다", () => {
    // 보너스가 7인데 내 번호에 7이 있어도 맞은 것으로 치지 않는다.
    const r = buildWeeklyReport(DRAWS, [[7, 20, 21, 22, 23, 24]])!;
    expect(r.lastDrawMatched).toEqual([]);
  });

  it("최근 10회에 한 번도 안 나온 내 번호를 오름차순으로 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 1,2,3은 1·2회차에 나왔다. 40,41,42는 세 회차 모두에 없다.
    expect(r.missingRecently).toEqual([40, 41, 42]);
  });

  it("오래 안 나온 내 번호 2개를 경과 회차와 함께 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 40·41·42는 한 번도 안 나왔으므로 회차 수(3)로 친다. 동률이면 작은 번호 먼저.
    expect(r.coldest).toEqual([
      { number: 40, roundsSince: 3, myCount: 1 },
      { number: 41, roundsSince: 3, myCount: 1 },
    ]);
  });

  it("같은 번호를 여러 게임에 넣었으면 그 횟수를 센다", () => {
    // 40은 한 번도 안 나왔고(3회째), 6은 1회차가 마지막(2회째), 1~5는 2회차가 마지막(1회째).
    // 그래서 정렬 결과가 40 → 6 순이 되어 myCount를 확인할 수 있다.
    // (20~29로 채우면 그것들도 "한 번도 안 나온 번호"라 동률이 되고, 동률일 때는 작은
    //  번호가 먼저이므로 40이 맨 앞에 오지 않는다.)
    const r = buildWeeklyReport(DRAWS, [
      [40, 1, 2, 3, 4, 5],
      [40, 1, 2, 3, 4, 6],
    ])!;
    expect(r.coldest).toEqual([
      { number: 40, roundsSince: 3, myCount: 2 },
      { number: 6, roundsSince: 2, myCount: 1 },
    ]);
  });

  it("홀짝은 내 번호와 최근 10회 당첨번호를 따로 센다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 내 번호 6개 중 짝수는 2,40,42 = 3개
    expect(r.myEvenRatio).toBeCloseTo(3 / 6);
    // 세 회차 당첨번호 18개 중 짝수는 2,4,6 / 2,4 / 10,12,14 = 8개
    expect(r.drawEvenRatio).toBeCloseTo(8 / 18);
  });

  it("구간은 다섯 칸 전부, 0개인 칸도 준다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    expect(r.sectors).toEqual([
      { label: "1~10", count: 3 },
      { label: "11~20", count: 0 },
      { label: "21~30", count: 0 },
      { label: "31~40", count: 1 },
      { label: "41~45", count: 2 },
    ]);
  });

  it("연속번호는 내 게임 수와 회차 수를 따로 센다", () => {
    const r = buildWeeklyReport(DRAWS, GAMES)!;
    // 내 게임 [1,2,3,40,41,42]에는 1-2-3과 41-42가 있다
    expect(r.consecutiveGames).toBe(1);
    expect(r.totalGames).toBe(1);
    // 세 회차 모두 연속이 있다
    expect(r.consecutiveDraws).toBe(3);
    expect(r.recentDraws).toBe(3);
  });

  it("연속이 없는 게임은 안 센다", () => {
    const r = buildWeeklyReport(DRAWS, [[1, 3, 5, 7, 9, 11]])!;
    expect(r.consecutiveGames).toBe(0);
  });

  it("게임이 하나도 없어도 전체 통계는 준다 - 빈 화면용", () => {
    const r = buildWeeklyReport(DRAWS, [])!;
    expect(r.totalGames).toBe(0);
    expect(r.totalNumbers).toBe(0);
    expect(r.lastDrawMatched).toEqual([]);
    expect(r.missingRecently).toEqual([]);
    expect(r.coldest).toEqual([]);
    // 최근 10회 많이 나온 번호 상위 5: 1,2,3,4,5가 각 2회, 나머지는 1회
    expect(r.hotRecently).toEqual([1, 2, 3, 4, 5]);
    // 전체 기준 가장 오래 안 나온 번호 상위 5 - 한 번도 안 나온 번호는 회차 수(3)
    expect(r.coldestOverall).toEqual([
      { number: 8, roundsSince: 3, myCount: 0 },
      { number: 9, roundsSince: 3, myCount: 0 },
      { number: 16, roundsSince: 3, myCount: 0 },
      { number: 17, roundsSince: 3, myCount: 0 },
      { number: 18, roundsSince: 3, myCount: 0 },
    ]);
  });

  it("고른 번호 개수는 중복을 포함해 센다", () => {
    const r = buildWeeklyReport(DRAWS, [
      [1, 2, 3, 4, 5, 6],
      [1, 2, 3, 4, 5, 7],
    ])!;
    expect(r.totalGames).toBe(2);
    expect(r.totalNumbers).toBe(12);
  });
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx jest src/features/report/weeklyReport.test.ts`
Expected: FAIL — `Cannot find module './weeklyReport'`

- [ ] **Step 3: 구현**

`src/features/report/weeklyReport.ts`:

```ts
import type { LottoDraw } from "@/features/backtest/types";

// 보관함에 있는 내 번호를 회차 통계에 겹쳐 읽는다. 화면과 주간 알림이 같은 함수를 쓴다 -
// 따로 계산하면 알림에 박힌 숫자와 화면에 뜨는 숫자가 갈라진다.
//
// 이 파일은 예측하지 않는다. 과거에 무엇이 있었는지만 센다. 문구에서도 마찬가지다 -
// 설계서(2026-12-22-weekly-number-report-design.md)의 "정직성은 문구로 지킨다" 참고.

const MAX_NUMBER = 45;
/** "최근"을 몇 회차로 볼지. 미출현·홀짝·연속 비교에 쓴다. */
export const RECENT_WINDOW = 10;
/** 오래 안 나온 번호를 몇 개까지 보여줄지. 내 번호 기준. */
const COLDEST_COUNT = 2;
/** 보관함이 빈 사람에게 보여줄 전체 통계의 개수. */
const OVERALL_COUNT = 5;

const SECTORS: readonly { label: string; from: number; to: number }[] = [
  { label: "1~10", from: 1, to: 10 },
  { label: "11~20", from: 11, to: 20 },
  { label: "21~30", from: 21, to: 30 },
  { label: "31~40", from: 31, to: 40 },
  { label: "41~45", from: 41, to: 45 },
];

export interface ColdNumber {
  number: number;
  /** 마지막 출현 이후 지난 회차 수. 전체 회차 기준이다. */
  roundsSince: number;
  /** 내 게임들에 몇 번 들어있는지(중복 포함). */
  myCount: number;
}

export interface SectorCount {
  label: string;
  count: number;
}

export interface WeeklyReport {
  /** 집계에 쓴 마지막 회차. 화면의 "N회까지 반영"에 쓴다. */
  lastRound: number;
  /** 내 게임 수. */
  totalGames: number;
  /** 내가 고른 번호 개수(중복 포함). */
  totalNumbers: number;
  /** 마지막 회차 당첨번호 6개 중 내가 고른 적 있는 번호. 보너스는 안 센다. */
  lastDrawMatched: number[];
  /** 최근 RECENT_WINDOW회에 한 번도 안 나온 내 번호(오름차순). */
  missingRecently: number[];
  /** 오래 안 나온 내 번호 상위 COLDEST_COUNT개. */
  coldest: ColdNumber[];
  /** 내 번호의 짝수 비율 0~1. 번호가 없으면 0. */
  myEvenRatio: number;
  /** 최근 RECENT_WINDOW회 당첨번호의 짝수 비율 0~1. */
  drawEvenRatio: number;
  sectors: SectorCount[];
  /** 연속된 두 수가 하나라도 있는 내 게임 수. */
  consecutiveGames: number;
  /** 최근 구간에서 연속이 있었던 회차 수. */
  consecutiveDraws: number;
  /** 최근 구간의 실제 회차 수. 회차가 10개보다 적으면 그만큼이다. */
  recentDraws: number;
  /** 최근 구간에 많이 나온 번호 상위 OVERALL_COUNT개. 보관함이 빈 화면에 쓴다. */
  hotRecently: number[];
  /** 전체 기준 가장 오래 안 나온 번호 상위 OVERALL_COUNT개. 보관함이 빈 화면에 쓴다. */
  coldestOverall: ColdNumber[];
}

/** 번호별 "마지막 출현 이후 지난 회차 수". 한 번도 안 나온 번호는 전체 회차 수로 친다. */
function roundsSinceLastSeen(draws: readonly LottoDraw[]): Map<number, number> {
  const lastSeenIndex = new Map<number, number>();
  draws.forEach((d, i) => {
    for (const n of d.numbers) lastSeenIndex.set(n, i);
  });

  const out = new Map<number, number>();
  for (let n = 1; n <= MAX_NUMBER; n++) {
    const i = lastSeenIndex.get(n);
    out.set(n, i === undefined ? draws.length : draws.length - 1 - i);
  }
  return out;
}

/** 정렬한 번호에 이웃한 두 수가 하나라도 있으면 true. */
function hasConsecutive(numbers: readonly number[]): boolean {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted.some((n, i) => i > 0 && n - sorted[i - 1] === 1);
}

function countEven(numbers: readonly number[]): number {
  return numbers.filter((n) => n % 2 === 0).length;
}

/** roundsSince가 큰 순, 동률이면 번호가 작은 순. */
function byColdest(a: ColdNumber, b: ColdNumber): number {
  return b.roundsSince - a.roundsSince || a.number - b.number;
}

/**
 * 회차와 내 게임들로 리포트를 만든다. 회차가 하나도 없으면 null - 그때는 보여줄 게 없다.
 * 게임이 없는 것은 null이 아니다. 보관함이 빈 사람에게도 전체 통계는 보여주기 때문이다.
 */
export function buildWeeklyReport(
  draws: readonly LottoDraw[],
  games: readonly (readonly number[])[],
): WeeklyReport | null {
  if (draws.length === 0) return null;

  const recent = draws.slice(-RECENT_WINDOW);
  const last = draws[draws.length - 1];

  // 중복을 포함해 센다 - 같은 번호를 여러 게임에 넣은 것도 성향이다.
  const myNumbers = games.flat();
  const myCounts = new Map<number, number>();
  for (const n of myNumbers) myCounts.set(n, (myCounts.get(n) ?? 0) + 1);
  const myUnique = [...myCounts.keys()].sort((a, b) => a - b);

  const recentDrawNumbers = recent.flatMap((d) => d.numbers);
  const recentNumbers = new Set(recentDrawNumbers);
  const since = roundsSinceLastSeen(draws);
  const cold = (n: number): ColdNumber => ({
    number: n,
    roundsSince: since.get(n) ?? draws.length,
    myCount: myCounts.get(n) ?? 0,
  });

  const recentFrequency = new Map<number, number>();
  for (const d of recent) {
    for (const n of d.numbers) recentFrequency.set(n, (recentFrequency.get(n) ?? 0) + 1);
  }

  return {
    lastRound: last.round,
    totalGames: games.length,
    totalNumbers: myNumbers.length,
    lastDrawMatched: last.numbers.filter((n) => myCounts.has(n)).sort((a, b) => a - b),
    missingRecently: myUnique.filter((n) => !recentNumbers.has(n)),
    coldest: myUnique.map(cold).sort(byColdest).slice(0, COLDEST_COUNT),
    myEvenRatio: myNumbers.length === 0 ? 0 : countEven(myNumbers) / myNumbers.length,
    // 회차당 6개라고 믿지 않고 실제 개수로 나눈다 - 데이터가 깨진 회차가 하나 섞여도
    // 비율이 조용히 틀어지지 않는다.
    drawEvenRatio: countEven(recentDrawNumbers) / recentDrawNumbers.length,
    sectors: SECTORS.map((s) => ({
      label: s.label,
      count: myNumbers.filter((n) => n >= s.from && n <= s.to).length,
    })),
    consecutiveGames: games.filter(hasConsecutive).length,
    consecutiveDraws: recent.filter((d) => hasConsecutive(d.numbers)).length,
    recentDraws: recent.length,
    hotRecently: [...recentFrequency.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, OVERALL_COUNT)
      .map(([n]) => n),
    coldestOverall: Array.from({ length: MAX_NUMBER }, (_, i) => cold(i + 1))
      .sort(byColdest)
      .slice(0, OVERALL_COUNT),
  };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx jest src/features/report/weeklyReport.test.ts`
Expected: PASS (12 tests)

- [ ] **Step 5: 타입체크**

Run: `npm run typecheck`
Expected: 에러 없음

- [ ] **Step 6: 커밋**

```bash
git add src/features/report/weeklyReport.ts src/features/report/weeklyReport.test.ts
git commit -m "내 번호를 회차 통계에 겹쳐 읽는 집계를 더한다"
```

---

### Task 2: 리포트 화면 + 더보기 메뉴

**Files:**
- Create: `app/(app)/more/report.tsx`
- Modify: `app/(app)/more/_layout.tsx` (화면 등록)
- Modify: `app/(app)/more/index.tsx:46-53` (관리자 메뉴에 한 줄)

**Interfaces:**
- Consumes: `buildWeeklyReport`, `WeeklyReport`, `RECENT_WINDOW` (Task 1), `getDrawsForBacktest()` (`src/features/backtest/api/backtestDrawsApi.ts`), `useMyLottoTickets` (`src/features/mylotto/useMyLottoTickets.ts`), `upcomingDrawNo()` (`src/features/generator/geniusGenerator.ts`), `LottoBall` (`src/components/LottoBall.tsx`)
- Produces: 라우트 `/more/report`

- [ ] **Step 1: `more/_layout.tsx` 확인 후 화면 등록**

먼저 파일을 읽어 기존 `Stack.Screen` 적는 방식을 그대로 따른다. **등록을 빼먹으면 화면이 안 뜬다**(`project_spitto_home_exposure`에서 겪은 실수). 기존 항목과 같은 모양으로 한 줄 추가:

```tsx
<Stack.Screen name="report" options={{ title: "내 번호 리포트" }} />
```

- [ ] **Step 2: 화면 작성**

`app/(app)/more/report.tsx`:

```tsx
import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { LottoBall } from "@/components/LottoBall";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useResponsive, getResponsiveFontSize } from "@/utils/responsive";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { buildWeeklyReport, RECENT_WINDOW, type WeeklyReport } from "@/features/report/weeklyReport";

// 보관함에 있는 내 번호를 이번 주 회차 통계에 겹쳐 읽어주는 화면. 읽기만 한다 - 고를 것도
// 조절할 것도 없다. 2026-11-18에 지운 "번호 분석실"과 같은 통계를 쓰지만 성격이 반대다
// (그쪽은 유저가 가중치를 돌려 번호를 추리는 작업대였다).
//
// **맨 위 "지난 회차 소식" 칸이 이 화면의 심장이다.** 매주 100% 바뀌고 100% 내 얘기라
// 다시 올 이유가 거기서 나온다. 아래 성향 다섯 칸은 몇 주에 걸쳐 천천히 변한다.
//
// 고지문("통계 참고용…")을 일부러 안 넣었다. 그건 예측성 문구를 써놓고 아래에서 변명하는
// 장치인데, 여기서는 예측으로 읽히는 말을 아예 안 쓴다("비었다"·"나올 때가 됐다" 금지).
// 구간 분포를 실제 회차 통계와 나란히 놓지 않는 것도 같은 이유다 - 41~45는 번호가 5개뿐이라
// 원래 적게 나오는데, 비교해 보여주면 "불리하다"는 거짓 읽기를 만든다.
export default function ReportScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const drawNo = useMemo(() => upcomingDrawNo(), []);
  const tickets = useMyLottoTickets((s) => s.tickets);

  const { data: draws, isLoading, error } = useQuery({
    queryKey: ["backtest", "draws"],
    queryFn: getDrawsForBacktest,
    staleTime: 60 * 60 * 1000,
  });

  // 산 것과 저장만 한 것을 구분하지 않는다 - 주제가 "내가 고른 번호의 성향"이라 섞어도
  // 거짓이 되지 않는다(수익률 화면은 다르다, mylotto/stats.ts 참고).
  const games = useMemo(() => Object.values(tickets).map((t) => t.numbers), [tickets]);
  const report = useMemo(() => (draws ? buildWeeklyReport(draws, games) : null), [draws, games]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: getResponsiveFontSize(20, breakpoint) }]}>
          {drawNo}회 내 번호 리포트
        </Text>
        {report && (
          <Text style={styles.subtitle}>
            {report.totalGames > 0
              ? `보관함 ${report.totalGames}게임 · 고른 번호 ${report.totalNumbers}개 기준 · ${report.lastRound}회까지 반영`
              : `${report.lastRound}회까지 반영`}
          </Text>
        )}
      </View>

      {isLoading && <ActivityIndicator style={styles.spinner} color={colors.primary} />}
      {error != null && (
        <Text style={styles.notice}>회차 정보를 불러오지 못했어요. 잠시 뒤 다시 열어주세요.</Text>
      )}
      {report && report.totalGames === 0 && (
        <EmptyVault
          report={report}
          onGenerate={() => router.push("/more/generator")}
          onScan={() => router.push("/scan")}
        />
      )}
      {report && report.totalGames > 0 && (
        <>
          <LastDrawCard report={report} onOpenVault={() => router.push("/mylotto")} />
          <HabitsCard report={report} />
          <Pressable
            style={styles.cta}
            onPress={() => router.push("/more/generator")}
            accessibilityRole="button"
          >
            <Text style={styles.ctaText}>이번 주 번호 뽑으러 가기</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** 매주 바뀌는 유일한 칸. 그래서 맨 위다. */
function LastDrawCard({ report, onOpenVault }: { report: WeeklyReport; onOpenVault: () => void }) {
  const matched = report.lastDrawMatched;
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>지난 회차 소식</Text>
      {/* "번호 N개"라고만 쓰면 한 게임에서 N개 맞은 당첨(5등)으로 오해한다. 단위를 문장에
          박고, 게임별 실제 결과는 바로 아래 보관함 링크로 보낸다. */}
      <Text style={styles.lead}>
        {report.lastRound}회 당첨번호 6개 중 네가 고른 적 있는 번호는 {matched.length}개였어요
      </Text>
      {matched.length > 0 && (
        <View style={styles.balls}>
          {matched.map((n) => (
            <LottoBall key={n} number={n} size="small" />
          ))}
        </View>
      )}
      <Pressable onPress={onOpenVault} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.link}>게임별 당첨 결과는 보관함에서 확인 ›</Text>
      </Pressable>
    </View>
  );
}

function HabitsCard({ report }: { report: WeeklyReport }) {
  const maxSector = Math.max(...report.sectors.map((s) => s.count), 1);
  const pct = (v: number) => Math.round(v * 100);
  const emptySectors = report.sectors.filter((s) => s.count === 0);

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>네 번호 성향</Text>

      <Text style={styles.rowLabel}>최근 {RECENT_WINDOW}회에 안 나온 번호</Text>
      {report.missingRecently.length > 0 ? (
        <>
          <Text style={styles.rowValue}>네 번호 중 {report.missingRecently.length}개</Text>
          <View style={styles.balls}>
            {report.missingRecently.slice(0, 8).map((n) => (
              <LottoBall key={n} number={n} size="xs" />
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.rowValue}>
          네 번호는 전부 최근 {RECENT_WINDOW}회 안에 나온 적이 있어요
        </Text>
      )}

      {report.coldest.length > 0 && (
        <>
          <Text style={styles.rowLabel}>오래 안 나온 번호 (전체 회차 기준)</Text>
          <Text style={styles.rowValue}>
            {report.coldest.map((c) => `${c.number}번 ${c.roundsSince}회째`).join(" · ")}
          </Text>
          <Text style={styles.rowNote}>
            네 번호에 각각 {report.coldest.map((c) => `${c.myCount}번`).join(", ")} 들어있어요
          </Text>
        </>
      )}

      <Text style={styles.rowLabel}>홀짝</Text>
      <Text style={styles.rowValue}>
        너 짝 {pct(report.myEvenRatio)}% : 홀 {100 - pct(report.myEvenRatio)}%
      </Text>
      <Text style={styles.rowNote}>
        최근 {report.recentDraws}회 실제 짝 {pct(report.drawEvenRatio)}% : 홀{" "}
        {100 - pct(report.drawEvenRatio)}%
      </Text>

      {/* 실제 회차 통계와 나란히 놓지 않는다 - 구간마다 번호 개수가 달라(41~45는 5개)
          비교 자체가 거짓 읽기를 만든다. 내 분포만 보여준다. */}
      <Text style={styles.rowLabel}>구간</Text>
      {report.sectors.map((s) => (
        <View key={s.label} style={styles.sectorRow}>
          <Text style={styles.sectorLabel}>{s.label}</Text>
          <View style={[styles.bar, { flex: Math.max(s.count / maxSector, 0.01) }]} />
          <Text style={styles.sectorCount}>{s.count}개</Text>
        </View>
      ))}
      {emptySectors.length > 0 && (
        <Text style={styles.rowNote}>
          {emptySectors.map((s) => s.label).join(", ")}에서는 고른 적이 없어요
        </Text>
      )}

      <Text style={styles.rowLabel}>연속 번호</Text>
      <Text style={styles.rowValue}>
        {report.totalGames}게임 중 {report.consecutiveGames}게임에 연속 번호
      </Text>
      <Text style={styles.rowNote}>
        최근 {report.recentDraws}회 중 연속이 나온 회차는 {report.consecutiveDraws}번이에요
      </Text>
    </View>
  );
}

/** 보관함이 빈 사람. 성향 칸이 빌 수밖에 없어 그 자리를 저장 유도로 쓴다. */
function EmptyVault({
  report,
  onGenerate,
  onScan,
}: {
  report: WeeklyReport;
  onGenerate: () => void;
  onScan: () => void;
}) {
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>아직 저장한 번호가 없어요</Text>
        <Text style={styles.lead}>번호를 저장하면 매주 네 번호로 리포트를 만들어드려요</Text>
        <View style={styles.buttonRow}>
          <Pressable style={styles.cta} onPress={onGenerate} accessibilityRole="button">
            <Text style={styles.ctaText}>번호 뽑으러 가기</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={onScan} accessibilityRole="button">
            <Text style={styles.secondaryText}>QR 찍기</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>그동안은 전체 통계만</Text>
        <Text style={styles.rowLabel}>최근 {report.recentDraws}회에 많이 나온 번호</Text>
        <View style={styles.balls}>
          {report.hotRecently.map((n) => (
            <LottoBall key={n} number={n} size="small" />
          ))}
        </View>
        <Text style={styles.rowLabel}>오래 안 나온 번호 (전체 회차 기준)</Text>
        <Text style={styles.rowValue}>
          {report.coldestOverall.map((c) => `${c.number}번 ${c.roundsSince}회째`).join(" · ")}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs },
  title: { fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  spinner: { marginTop: spacing.xl },
  notice: { fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  cardLabel: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textPrimary, marginTop: spacing.xs },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: spacing.xs },
  link: { fontSize: 12, color: colors.primary, fontWeight: "600", marginTop: spacing.xs },
  rowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  rowValue: { fontSize: 14, lineHeight: 21, color: colors.textPrimary },
  rowNote: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
  sectorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 2 },
  sectorLabel: { width: 52, fontSize: 12, color: colors.textSecondary },
  bar: { height: 10, borderRadius: radius.sm, backgroundColor: colors.primary },
  sectorCount: { width: 40, fontSize: 12, color: colors.textSecondary, textAlign: "right" },
  buttonRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  cta: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  ctaText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  secondary: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
  },
  secondaryText: { fontSize: 14, fontWeight: "700", color: colors.primary },
});
```

- [ ] **Step 3: 더보기 메뉴에 한 줄 (관리자에게만)**

`app/(app)/more/index.tsx`의 `menuItems` useMemo 안, 관리자 분기에서 사주 바로 다음 줄에 넣는다. 일반 유저 목록(`MENU_ITEMS`)은 건드리지 않는다:

```tsx
      { key: "report", emoji: "📈", label: "내 번호 리포트", sub: "내 번호 × 회차 통계 (관리자)", href: "/more/report" as Href },
```

- [ ] **Step 4: 타입체크**

Run: `npm run typecheck`
Expected: 에러 없음

- [ ] **Step 5: 실기기 확인**

관리자 계정으로 더보기 → "내 번호 리포트". 확인할 것 세 가지:
1. 보관함에 번호가 있는 상태에서 여섯 칸이 전부 숫자와 함께 뜨는가
2. 보관함이 빈 상태(새로 깐 기기 등)에서 저장 유도 칸 + 전체 통계가 뜨는가
3. 화면 어디에도 "비었어요", "나올 때가 됐어요" 같은 문구가 없는가

- [ ] **Step 6: 커밋**

```bash
git add "app/(app)/more/report.tsx" "app/(app)/more/_layout.tsx" "app/(app)/more/index.tsx"
git commit -m "내 번호 리포트 화면을 관리자에게만 연다"
```

---

### Task 3: 요일을 고를 수 있는 주간 알림

**Files:**
- Create: `src/features/report/reportReminder.ts`
- Modify: `src/features/notifications/useNotificationSettings.ts` (필드 2개 + setter 2개)
- Modify: `src/features/notifications/notificationRoute.ts:11-25` (`BY_TYPE`에 1줄)
- Modify: `src/features/notifications/notificationRoute.test.ts` (1줄 테스트)
- Modify: `app/(app)/more/settings.tsx` (스위치 + 요일 칩, 관리자에게만)
- Modify: `app/_layout.tsx:124-128` (앱 시작 시 예약 1줄)

**Interfaces:**
- Consumes: `buildWeeklyReport`, `RECENT_WINDOW` (Task 1), 라우트 `/more/report` (Task 2), `nextWeekdayAt(weekday, hour, from)` (`src/lib/nextWeekdayAt.ts`), `getDrawsForBacktest()`, `useMyLottoTickets`, `useNotificationSettings`
- Produces:
  - `scheduleReportWeeklyReminder(): Promise<void>`
  - `cancelReportWeeklyReminder(): Promise<void>`
  - 설정 필드 `reportWeekly: boolean`, `reportWeekday: number`, setter `setReportWeekly`, `setReportWeekday`

- [ ] **Step 1: 알림 경로 테스트 먼저 (실패 확인용)**

`src/features/notifications/notificationRoute.test.ts`의 기존 `describe` 안에 추가:

```ts
  it("리포트 주간 알림은 리포트 화면으로 간다", () => {
    expect(notificationRoute({ type: "report-weekly" })).toBe("/more/report");
  });
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx jest src/features/notifications/notificationRoute.test.ts`
Expected: FAIL — `null`을 받음(모르는 type)

- [ ] **Step 3: 경로 한 줄 추가**

`src/features/notifications/notificationRoute.ts`의 `BY_TYPE`에:

```ts
  "report-weekly": "/more/report",
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npx jest src/features/notifications/notificationRoute.test.ts`
Expected: PASS

- [ ] **Step 5: 설정 스토어에 스위치와 요일 추가**

`src/features/notifications/useNotificationSettings.ts`의 `NotificationSettingsState`에:

```ts
  /**
   * 내 번호 리포트 주간 알림. **기본 false다.** 전에 없던 새 알림이라 false가 아무것도
   * 멈추지 않고, true로 두면 기존 사용자 전원에게 동의 없이 주 1회 알림이 새로 생긴다
   * (weeklyDrawReminder와 같은 이유).
   */
  reportWeekly: boolean;
  /**
   * 그 알림을 받을 요일(0=일~6=토). 기존 주간 알림 둘은 요일이 코드에 박혀 있지만 이건
   * 유저가 고른다. 기본 목요일(4) - 주말에 사러 가기 전이고 금·토·일은 이미 다른 알림이
   * 차 있다(스피또 금요일, 추첨 토요일, 명당랭킹 일요일).
   */
  reportWeekday: number;
  setReportWeekly: (v: boolean) => void;
  setReportWeekday: (v: number) => void;
```

초기값과 setter(기존 것들 옆에):

```ts
      reportWeekly: false,
      reportWeekday: 4,
      setReportWeekly: (v) => set({ reportWeekly: v }),
      setReportWeekday: (v) => set({ reportWeekday: v }),
```

- [ ] **Step 6: 예약 모듈 작성**

`src/features/report/reportReminder.ts`:

```ts
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { nextWeekdayAt } from "@/lib/nextWeekdayAt";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { buildWeeklyReport, RECENT_WINDOW } from "./weeklyReport";

// 내 번호 리포트 주간 알림. 기존 주간 알림 둘(스피또 금요일, 명당랭킹 일요일)과 같은
// 방식이되 **요일만 유저가 고른다.**
//
// 왜 앱 열 때마다 다시 예약하나: 문구에 그 시점 숫자를 박아야 열어본다. 반복(WEEKLY)
// 트리거를 쓰면 예약한 순간의 숫자가 그대로 굳어 다음 주에 틀린 말이 된다.
// identifier를 고정해 두므로 여러 번 열어도 예약이 쌓이지 않고 마지막 것이 덮어쓴다
// (drawReminders에서 같은 알림이 8개 동시 발송된 사고로 세운 규칙이다).
//
// 시각을 저녁 7시로 못박은 이유: 시각까지 고르게 하려면 시간 선택기(네이티브 부품)가
// 필요해져 이 기능이 OTA로 못 나간다.

const REMINDER_ID = "report-weekly";
const CHANNEL_ID = "report-weekly";
const NOTIFY_HOUR = 19;

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "내 번호 리포트 알림",
    // 추첨 알림(HIGH)보다 한 단계 낮춘다. 급한 소식이 아니라 주간 정보다.
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
}

/**
 * 고른 요일 저녁 7시 알림을 지금 데이터로 다시 예약한다. 앱 시작 시 한 번 호출한다.
 *
 * 알림 권한을 새로 요청하지 않는다 - 이미 허용한 사람에게만 간다.
 * 보관함이 비어 있으면 예약하지 않는다 - "리포트 보러 오세요" 같은 숫자 없는 알림은
 * 무시당한다(스피또·명당랭킹이 같은 이유로 조건을 건다).
 */
export async function scheduleReportWeeklyReminder(): Promise<void> {
  const { reportWeekly, reportWeekday } = useNotificationSettings.getState();
  if (!reportWeekly) return;

  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  const games = Object.values(useMyLottoTickets.getState().tickets).map((t) => t.numbers);
  if (games.length === 0) return;

  const report = buildWeeklyReport(await getDrawsForBacktest(), games);
  if (!report) return;

  // 지난 회차에 겹친 번호가 있으면 그 얘기가 제일 내 얘기다. 없으면 0을 들이밀지 않고
  // 다른 숫자를 쓴다 - 어느 쪽이든 문구에 숫자가 들어간다.
  const body =
    report.lastDrawMatched.length > 0
      ? `네가 고른 번호 중 ${report.lastDrawMatched.length}개가 ${report.lastRound}회에 나왔어요.`
      : `네 번호 중 ${report.missingRecently.length}개가 최근 ${RECENT_WINDOW}회에 안 나왔어요.`;

  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: "📈 이번 주 내 번호 리포트",
      body,
      sound: true,
      data: { type: "report-weekly" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: nextWeekdayAt(reportWeekday, NOTIFY_HOUR, new Date()),
      // 안드로이드 알림채널은 trigger에 적는다. content에 적으면 예약 자체가 실패한다
      // (타입스크립트가 스프레드의 여분 속성을 검사하지 않아 컴파일은 통과한다).
      ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
    },
  });
}

/** 끄거나 요일을 바꿀 때. 안 지우면 바꾸기 전 요일 예약이 그대로 울린다. */
export async function cancelReportWeeklyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
}
```

- [ ] **Step 7: 앱 시작 시 예약**

`app/_layout.tsx`. import를 기존 알림 import들 옆에:

```tsx
import { scheduleReportWeeklyReminder } from "@/features/report/reportReminder";
```

`scheduleRankingWeeklyReminder(...)` 줄 바로 아래에:

```tsx
    scheduleReportWeeklyReminder().catch((err) => reportError(err, "report-weekly-reminder"));
```

- [ ] **Step 8: 설정 화면에 스위치 + 요일 칩 (관리자에게만)**

`app/(app)/more/settings.tsx`. 이미 `user`와 `ADMIN_EMAILS`를 읽고 있으므로 그걸 그대로 쓴다. import 추가:

```tsx
import {
  cancelReportWeeklyReminder,
  scheduleReportWeeklyReminder,
} from "@/features/report/reportReminder";
```

스토어 구독과 핸들러를 다른 핸들러들 옆에:

```tsx
  const reportWeekly = useNotificationSettings((s) => s.reportWeekly);
  const setReportWeekly = useNotificationSettings((s) => s.setReportWeekly);
  const reportWeekday = useNotificationSettings((s) => s.reportWeekday);
  const setReportWeekday = useNotificationSettings((s) => s.setReportWeekday);

  const isAdmin = !!user?.email && ADMIN_EMAILS.includes(user.email);

  const handleToggleReportWeekly = useCallback(
    (v: boolean) => {
      setReportWeekly(v);
      if (v) scheduleReportWeeklyReminder().catch(() => {});
      else cancelReportWeeklyReminder();
    },
    [setReportWeekly],
  );

  // 요일을 바꾸면 먼저 지우고 다시 건다 - 안 지우면 바꾸기 전 요일 예약이 그대로 남아 운다.
  const handleChangeReportWeekday = useCallback(
    async (day: number) => {
      setReportWeekday(day);
      await cancelReportWeeklyReminder();
      scheduleReportWeeklyReminder().catch(() => {});
    },
    [setReportWeekday],
  );
```

"명당 랭킹 알림" 줄 바로 다음에(같은 `알림` 섹션 안):

```tsx
        {/* 리포트 화면이 아직 관리자에게만 보인다 - 못 들어가는 화면의 알림 스위치가
            보이면 켠 사람에게 알림만 가고 열 수가 없다. 화면을 공개할 때 이 조건을 푼다. */}
        {isAdmin && (
          <>
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextGroup}>
                <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
                  내 번호 리포트 알림
                </Text>
                <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
                  고른 요일 저녁 7시, 내 번호와 이번 주 통계를 알려드려요
                </Text>
              </View>
              <Switch value={reportWeekly} onValueChange={handleToggleReportWeekly} />
            </View>
            {reportWeekly && (
              <View style={styles.weekdayRow}>
                {["일", "월", "화", "수", "목", "금", "토"].map((label, day) => (
                  <Pressable
                    key={label}
                    style={[styles.weekdayChip, reportWeekday === day && styles.weekdayChipOn]}
                    onPress={() => handleChangeReportWeekday(day)}
                    accessibilityRole="button"
                  >
                    <Text style={reportWeekday === day ? styles.weekdayTextOn : styles.weekdayText}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
```

스타일 추가(기존 `StyleSheet.create` 안):

```tsx
  weekdayRow: { flexDirection: "row", gap: 6, marginHorizontal: 16, marginTop: 8 },
  weekdayChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#f9f9f9",
    alignItems: "center",
  },
  weekdayChipOn: { backgroundColor: colors.primary },
  weekdayText: { fontSize: 13, fontWeight: "600", color: "#666" },
  weekdayTextOn: { fontSize: 13, fontWeight: "700", color: "#fff" },
```

- [ ] **Step 9: 전체 테스트와 타입체크**

Run: `npx jest src/features/report src/features/notifications`
Expected: PASS

Run: `npm run typecheck`
Expected: 에러 없음

- [ ] **Step 10: 실기기 확인**

관리자 계정, 보관함에 번호가 있는 상태로:
1. 앱 설정 → "내 번호 리포트 알림"을 켠다 → 요일 칩 7개가 뜨고 목요일이 선택돼 있다
2. 요일을 오늘로 바꾼다(지금이 저녁 7시 전이어야 오늘로 잡힌다)
3. 예약을 확인한다 — 임시 로그나 관리자 화면으로:
   `(await Notifications.getAllScheduledNotificationsAsync()).find(n => n.identifier === "report-weekly")`
   → `trigger.date`가 고른 요일 19:00인지, `content.body`에 숫자가 박혀 있는지
4. 스위치를 끄면 그 예약이 사라지는지(같은 방법으로 확인)
5. 보관함이 빈 기기에서는 예약이 안 잡히는지

- [ ] **Step 11: 커밋**

```bash
git add src/features/report/reportReminder.ts src/features/notifications app/_layout.tsx "app/(app)/more/settings.tsx"
git commit -m "리포트 주간 알림을 더하고 받을 요일을 고르게 한다"
```

---

## 배포

세 작업이 전부 끝나고 실기기 확인까지 되면 OTA로 내보낸다. 네이티브 부품을 안 건드렸으므로
`runtimeVersion`은 그대로다.

```bash
npm run ota -- "내 번호 리포트 화면과 주간 알림을 더한다 (관리자 전용)"
```

이 명령이 `--branch main --environment production`을 다 박아서 쏘고, 쏜 뒤 전달 검증까지
한다(`CLAUDE.md`의 "OTA 배포" 절 참고). 끝나면 `npx eas channel:view production`으로
채널에 걸렸는지 한 번 더 본다.
