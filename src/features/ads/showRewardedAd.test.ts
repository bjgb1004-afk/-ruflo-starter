jest.mock("./config", () => ({ REWARDED_UNIT_ID: "unit", shouldGateWithRewardedAd: () => true }));
jest.mock("@/lib/errorLog", () => ({ reportError: jest.fn() }));
jest.mock("@/constants/config", () => ({ ADMIN_EMAILS: ["admin@example.com"] }));
let mockEmail: string | undefined;
jest.mock("@/features/auth/useAuth", () => ({ useAuth: { getState: () => ({ user: { email: mockEmail } }) } }));

const mockListeners: Record<string, () => void> = {};
const mockShow = jest.fn(async () => {});
jest.mock(
  "react-native-google-mobile-ads",
  () => ({
    MobileAds: () => ({ initialize: async () => {} }),
    RewardedAdEventType: { LOADED: "loaded", EARNED_REWARD: "earned" },
    AdEventType: { CLOSED: "closed", ERROR: "error" },
    RewardedAd: {
      createForAdRequest: () => ({
        addAdEventListener: (event: string, fn: () => void) => {
          mockListeners[event] = fn;
        },
        removeAllListeners: () => Object.keys(mockListeners).forEach((k) => delete mockListeners[k]),
        load: () => {},
        show: mockShow,
      }),
    },
  }),
  { virtual: true },
);

import { showRewardedAd, type RewardedAdResult } from "./showRewardedAd";

const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

function start() {
  const state: { result: RewardedAdResult | null } = { result: null };
  showRewardedAd().then((r) => {
    state.result = r;
  });
  return state;
}

beforeEach(() => {
  mockEmail = undefined;
  jest.useFakeTimers();
  mockShow.mockClear();
});
afterEach(() => jest.useRealTimers());

it("관리자에게는 광고 없이 보상만 준다. 시험 광고는 그대로 띄운다", async () => {
  mockEmail = "admin@example.com";
  const state = start();
  await wait(0);
  expect(state.result).toBe("earned");
  expect(mockListeners.loaded).toBeUndefined(); // 광고를 부르지도 않았다

  showRewardedAd("test-unit");
  await wait(0);
  expect(mockListeners.loaded).toBeDefined();
});

it("8초보다 긴 광고도 끝까지 보면 보상을 준다", async () => {
  const state = start();
  await wait(2_000);
  mockListeners.loaded();
  await wait(30_000);
  expect(state.result).toBeNull(); // 보는 중에 실패로 끝나면 안 된다
  mockListeners.earned();
  mockListeners.closed();
  await wait(0);
  expect(state.result).toBe("earned");
});

it("중간에 닫으면 광고가 없던 것과 구별한다", async () => {
  const state = start();
  await wait(1_000);
  mockListeners.loaded();
  await wait(3_000);
  mockListeners.closed();
  await wait(0);
  expect(state.result).toBe("dismissed");
});

it("8초 안에 못 불러오면 포기하고, 뒤늦게 온 광고는 띄우지 않는다", async () => {
  const state = start();
  await wait(0);
  const lateLoaded = mockListeners.loaded;
  await wait(8_100);
  expect(state.result).toBe("unavailable");
  lateLoaded();
  expect(mockShow).not.toHaveBeenCalled();
});

it("불러오기 오류는 unavailable", async () => {
  const state = start();
  await wait(500);
  mockListeners.error();
  await wait(0);
  expect(state.result).toBe("unavailable");
});
