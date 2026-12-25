import { act, render } from "@testing-library/react-native";
import { reportError } from "@/lib/errorLog";
import { AdBanner } from "./AdBanner";

jest.mock("./config", () => ({ BANNER_UNIT_ID: "real-unit", shouldShowAds: () => true }));
jest.mock("@/lib/errorLog", () => ({ reportError: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
const mockBanner = jest.fn((_props: { unitId: string; onAdFailedToLoad: (e: unknown) => void }) => null);
jest.mock(
  "react-native-google-mobile-ads",
  () => ({
    MobileAds: () => ({ initialize: async () => {} }),
    BannerAd: (props: never) => mockBanner(props),
    BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: "ANCHORED_ADAPTIVE_BANNER" },
    TestIds: { ADAPTIVE_BANNER: "google-test-unit" },
  }),
  { virtual: true },
);

const lastProps = () => mockBanner.mock.calls[mockBanner.mock.calls.length - 1][0];

it("관리자에게는 구글 시험용 배너를, 유저에게는 진짜 배너를 띄운다", async () => {
  render(<AdBanner testAd />);
  await act(async () => {});
  expect(lastProps().unitId).toBe("google-test-unit");
  render(<AdBanner />);
  await act(async () => {});
  expect(lastProps().unitId).toBe("real-unit");
});

it("띄울 광고가 없거나 인터넷이 끊긴 것은 안 남기고, 진짜 고장은 한 번만 남긴다", async () => {
  render(<AdBanner />);
  await act(async () => {});
  const fail = lastProps().onAdFailedToLoad;
  fail({ code: "googleMobileAds/error-code-no-fill", message: "" });
  fail({ code: "googleMobileAds/error-code-network-error", message: "" });
  expect(reportError).not.toHaveBeenCalled();
  fail({ code: "googleMobileAds/error-code-invalid-request", message: "bad unit" });
  fail({ code: "googleMobileAds/error-code-invalid-request", message: "bad unit" });
  expect(reportError).toHaveBeenCalledTimes(1);
  expect(reportError).toHaveBeenCalledWith(expect.any(Error), "ads:banner-failed");
});
