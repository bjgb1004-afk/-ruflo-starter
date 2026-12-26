import { act, render, waitFor } from "@testing-library/react-native";
import { LaunchGate } from "./LaunchGate";
import { gateState } from "./gateRules";

const mockResponse = jest.fn();
const mockUrl = jest.fn();
jest.mock("expo-notifications", () => ({ getLastNotificationResponse: () => mockResponse() }));
jest.mock("expo-linking", () => ({ getLinkingURL: () => mockUrl() }));
jest.mock("@/lib/errorLog", () => ({ reportError: jest.fn() }));

beforeEach(() => {
  gateState.played = false; // 앱을 새로 켠 상태
  mockResponse.mockReturnValue(null);
  mockUrl.mockReturnValue(null);
});

const settle = (ms: number) => act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));

it("새로 켜면 열리고, 끝나면 스스로 사라진다", async () => {
  const onDone = jest.fn();
  const { queryByText, rerender } = render(<LaunchGate ready={false} onDone={onDone} />);
  await settle(300);
  expect(queryByText("복권명당")).toBeTruthy(); // 뒤 화면이 준비될 때까지 닫혀 있다
  rerender(<LaunchGate ready onDone={onDone} />);
  await waitFor(() => expect(onDone).toHaveBeenCalled(), { timeout: 10_000 });
  expect(queryByText("복권명당")).toBeNull();
}, 15_000);

it.each([
  ["알림을 눌러", () => mockResponse.mockReturnValue({})],
  ["링크로", () => mockUrl.mockReturnValue("lottomap:///map")],
])("%s 들어오면 건너뛴다", async (_, arrive) => {
  arrive();
  const onDone = jest.fn();
  const { toJSON } = render(<LaunchGate ready onDone={onDone} />);
  expect(toJSON()).toBeNull();
  await settle(10);
  expect(onDone).toHaveBeenCalled();
});

it("같은 실행 안에서 화면이 새로 그려져도 다시 열리지 않는다", async () => {
  render(<LaunchGate ready onDone={jest.fn()} />).unmount();
  expect(render(<LaunchGate ready onDone={jest.fn()} />).toJSON()).toBeNull();
  await settle(10);
});
