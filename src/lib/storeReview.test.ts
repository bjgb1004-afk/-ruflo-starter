import AsyncStorage from "@react-native-async-storage/async-storage";
import { maybeRequestReview, recordLaunch } from "./storeReview";

// jest.mock 공장은 호이스팅돼서 바깥 변수를 못 쓴다 - 이름이 `mock`으로 시작할 때만 예외다.
const mockRequestReview = jest.fn().mockResolvedValue(undefined);
jest.mock(
  "expo-store-review",
  () => ({
    isAvailableAsync: jest.fn().mockResolvedValue(true),
    requestReview: mockRequestReview,
  }),
  { virtual: true },
);

jest.mock("./errorLog", () => ({ reportError: jest.fn() }));

const DAY = 1000 * 60 * 60 * 24;
const REQUESTED_KEY = "store-review:requested";
const FIRST_LAUNCH_AT_KEY = "store-review:first-launch-at";

/** 실행 3회 + 설치 10일 경과 = 다른 조건은 전부 통과한 상태로 만든다. */
async function meetBaseConditions() {
  await recordLaunch();
  await recordLaunch();
  await recordLaunch();
  await AsyncStorage.setItem(FIRST_LAUNCH_AT_KEY, String(Date.now() - 10 * DAY));
}

describe("maybeRequestReview", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it("조건을 다 채우면 묻는다", async () => {
    await meetBaseConditions();
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  it("실행 횟수가 모자라면 묻지 않는다", async () => {
    await recordLaunch();
    await AsyncStorage.setItem(FIRST_LAUNCH_AT_KEY, String(Date.now() - 10 * DAY));
    await maybeRequestReview();
    expect(mockRequestReview).not.toHaveBeenCalled();
  });

  it("설치한 지 얼마 안 됐으면 묻지 않는다", async () => {
    await meetBaseConditions();
    await AsyncStorage.setItem(FIRST_LAUNCH_AT_KEY, String(Date.now() - 1 * DAY));
    await maybeRequestReview();
    expect(mockRequestReview).not.toHaveBeenCalled();
  });

  it("방금 물어봤으면 또 묻지 않는다", async () => {
    await meetBaseConditions();
    await AsyncStorage.setItem(REQUESTED_KEY, String(Date.now()));
    await maybeRequestReview();
    expect(mockRequestReview).not.toHaveBeenCalled();
  });

  // 구글이 조용히 아무것도 안 띄워도 우리는 알 수 없다. 영구 차단이면 헛방 한 번에 끝이다.
  it("물어본 지 오래됐으면 다시 묻는다", async () => {
    await meetBaseConditions();
    await AsyncStorage.setItem(REQUESTED_KEY, String(Date.now() - 40 * DAY));
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  // 예전 코드는 시각 대신 "1"을 적었다. 그 사람들도 한 번 더 기회를 받아야 한다.
  it('예전 "1" 표시를 가진 사람도 다시 묻는다', async () => {
    await meetBaseConditions();
    await AsyncStorage.setItem(REQUESTED_KEY, "1");
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  it("물어본 뒤에는 시각을 남긴다", async () => {
    await meetBaseConditions();
    await maybeRequestReview();
    const saved = Number(await AsyncStorage.getItem(REQUESTED_KEY));
    expect(Date.now() - saved).toBeLessThan(5000);
  });
});
