import { fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReportScreen from "../../../app/(app)/more/report";

const mockPush = jest.fn();
let mockTickets: Record<string, { drawNo: number; numbers: number[] }> = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/features/mylotto/useMyLottoTickets", () => ({
  useMyLottoTickets: (pick: (s: unknown) => unknown) => pick({ tickets: mockTickets }),
}));
jest.mock("@/features/report/components/DetailGate", () => ({ DetailGate: () => null }));
jest.mock("@/features/backtest/api/backtestDrawsApi", () => ({
  getDrawsForBacktest: async () => [{ round: 1, numbers: [1, 2, 3, 4, 5, 6], bonus: 7 }],
}));

const open = async (tickets: typeof mockTickets) => {
  mockTickets = tickets;
  mockPush.mockClear();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><ReportScreen /></QueryClientProvider>);
  // 정해진 시간만 기다리면 컴퓨터가 바쁠 때 실패한다 - 회차가 도착해 문구가 뜰 때까지 기다린다.
  await view.findByText(/1회까지 반영/, {}, { timeout: 4000 });
  return view;
};

it("놓친 당첨금은 실제 성적 다음에 나오고, 다른 번호는 빈 번호판으로 간다", async () => {
  const view = await open({ a: { drawNo: 1, numbers: [1, 2, 3, 10, 11, 12] } });
  const tree = JSON.stringify(view.toJSON());
  expect(tree.indexOf("내 게임 성적")).toBeGreaterThan(-1);
  expect(tree.indexOf("놓친 당첨금")).toBeGreaterThan(tree.indexOf("내 게임 성적"));
  expect(tree.indexOf("놓친 당첨금")).toBeLessThan(tree.indexOf("비교할 기간"));
  fireEvent.press(view.getByText("다른 번호도 넣어보기 ›"));
  expect(mockPush).toHaveBeenCalledWith("/replay");
});

it("보관함이 비어도 번호를 넣어볼 수 있다", async () => {
  const view = await open({});
  fireEvent.press(view.getByText("번호 6개 넣고 놓친 당첨금 보기"));
  expect(mockPush).toHaveBeenCalledWith("/replay");
});
