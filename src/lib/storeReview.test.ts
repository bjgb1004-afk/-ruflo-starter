import AsyncStorage from "@react-native-async-storage/async-storage";
import { maybeRequestReview, trackPlayForReview } from "./storeReview";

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

describe("maybeRequestReview", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it("물어본 적이 없으면 묻는다", async () => {
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  it("방금 물어봤으면 또 묻지 않는다", async () => {
    await AsyncStorage.setItem(REQUESTED_KEY, String(Date.now()));
    await maybeRequestReview();
    expect(mockRequestReview).not.toHaveBeenCalled();
  });

  // 구글이 조용히 아무것도 안 띄워도 우리는 알 수 없다. 영구 차단이면 헛방 한 번에 끝이다.
  it("물어본 지 오래됐으면 다시 묻는다", async () => {
    await AsyncStorage.setItem(REQUESTED_KEY, String(Date.now() - 40 * DAY));
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  // 예전 코드는 시각 대신 "1"을 적었다. 그 사람들도 한 번 더 기회를 받아야 한다.
  it('예전 "1" 표시를 가진 사람도 다시 묻는다', async () => {
    await AsyncStorage.setItem(REQUESTED_KEY, "1");
    await maybeRequestReview();
    expect(mockRequestReview).toHaveBeenCalled();
  });

  it("물어본 뒤에는 시각을 남긴다", async () => {
    await maybeRequestReview();
    const saved = Number(await AsyncStorage.getItem(REQUESTED_KEY));
    expect(Date.now() - saved).toBeLessThan(5000);
  });
});

describe("trackPlayForReview", () => {
  const flush = () => new Promise((r) => setTimeout(r, 20));
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    trackPlayForReview("/", 0);
  });

  it("번호 화면에서 30초 넘게 놀다 홈으로 오면 묻는다 - 노는 중에는 안 묻는다", async () => {
    trackPlayForReview("/more/generator", 1_000);
    trackPlayForReview("/more", 40_000);
    await flush();
    expect(mockRequestReview).not.toHaveBeenCalled();
    trackPlayForReview("/", 41_000);
    await flush();
    expect(mockRequestReview).toHaveBeenCalledTimes(1);
  });

  it("잠깐 들렀거나 다른 화면에만 있었으면 묻지 않는다", async () => {
    trackPlayForReview("/more/generator", 1_000);
    trackPlayForReview("/", 5_000);
    trackPlayForReview("/scan", 6_000);
    trackPlayForReview("/", 90_000);
    await flush();
    expect(mockRequestReview).not.toHaveBeenCalled();
  });
});
