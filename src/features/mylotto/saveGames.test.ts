import { Alert } from "react-native";
import { maybeRequestReview } from "@/lib/storeReview";
import { saveGamesToVault } from "./saveGames";
import { getResultPushState, registerResultPushSubscription } from "./pushSubscription";
import { useMyLottoTickets } from "./useMyLottoTickets";

jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("@/lib/errorLog", () => ({ reportError: jest.fn() }));
jest.mock("@/lib/storeReview", () => ({ maybeRequestReview: jest.fn(async () => {}) }));
jest.mock("./drawReminders", () => ({ scheduleDrawReminder: jest.fn(async () => {}) }));
jest.mock("./pushSubscription", () => ({
  getResultPushState: jest.fn(),
  registerResultPushSubscription: jest.fn(async () => {}),
}));

const pushState = getResultPushState as jest.MockedFunction<typeof getResultPushState>;
const register = registerResultPushSubscription as jest.MockedFunction<typeof registerResultPushSubscription>;
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

const input = { drawNo: 1256, games: [[1, 2, 3, 4, 5, 6]], source: "generator-band", purchased: false };

beforeEach(() => {
  useMyLottoTickets.setState({ tickets: {} });
  alert.mockClear();
  register.mockClear();
});

it("알림이 켜져 있으면 알림으로 알려준다고 말한다", async () => {
  pushState.mockResolvedValue("on");
  await saveGamesToVault(input);
  expect(alert.mock.calls[0][1]).toContain("알림으로 알려드려요");
});

it("알림을 끈 사람에게 알림을 약속하지 않는다", async () => {
  pushState.mockResolvedValue("off");
  await saveGamesToVault(input);
  expect(alert.mock.calls[0][1]).not.toContain("알림");
});

it("권한을 아직 안 물어봤으면 저장 완료 창을 겹쳐 띄우지 않는다", async () => {
  pushState.mockResolvedValue("ask");
  await saveGamesToVault(input);
  expect(alert).not.toHaveBeenCalled();
  expect(register).toHaveBeenCalledTimes(1);
  expect(Object.keys(useMyLottoTickets.getState().tickets)).toHaveLength(1);
});

it("이미 있는 번호면 저장했다고 하지 않고 알림도 다시 걸지 않는다", async () => {
  pushState.mockResolvedValue("on");
  await saveGamesToVault(input);
  register.mockClear();
  await saveGamesToVault(input);
  expect(alert.mock.calls[1][0]).toBe("이미 보관함에 있어요");
  expect(register).not.toHaveBeenCalled();
});

it("저장 완료 창을 닫은 뒤에 별점을 묻는다", async () => {
  pushState.mockResolvedValue("on");
  await saveGamesToVault(input);
  expect(maybeRequestReview).not.toHaveBeenCalled();
  alert.mock.calls[0][2]?.[0].onPress?.();
  expect(maybeRequestReview).toHaveBeenCalledTimes(1);
});
