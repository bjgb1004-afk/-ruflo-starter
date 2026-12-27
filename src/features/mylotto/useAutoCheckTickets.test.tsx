import { AppState } from "react-native";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { getDrawByNo } from "@/features/draws/api/drawHistoryApi";
import { maybeRequestReview } from "@/lib/storeReview";
import { useAutoCheckTickets } from "./useAutoCheckTickets";
import { useMyLottoTickets, type MyLottoTicket } from "./useMyLottoTickets";

jest.mock("@/features/draws/api/drawHistoryApi", () => ({ getDrawByNo: jest.fn() }));
jest.mock("./winNotification", () => ({ notifyWins: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("@/lib/errorLog", () => ({ reportError: jest.fn() }));
jest.mock("@/lib/storeReview", () => ({ maybeRequestReview: jest.fn() }));

const mockGetDrawByNo = getDrawByNo as jest.MockedFunction<typeof getDrawByNo>;
const mockMaybeRequestReview = maybeRequestReview as jest.MockedFunction<typeof maybeRequestReview>;

const ticket: MyLottoTicket = {
  id: "t1",
  drawNo: 1253,
  savedAt: "2026-12-05T10:00:00.000Z",
  numbers: [1, 2, 3, 40, 41, 42], // 당첨번호와 3개 일치 = 5등
  purchaseType: "자동",
  checked: false,
  rank: null,
  prizeAmount: 0,
  purchased: true,
};

const draw1253 = {
  draw_no: 1253,
  draw_date: "2026-12-05",
  winning_numbers: [1, 2, 3, 4, 5, 6],
  bonus_number: 7,
  first_prize_winner_count: 10,
  first_prize_amount_per_win: 2_000_000_000,
  second_prize_amount_per_win: 50_000_000,
  second_prize_winner_count: 60,
  third_prize_amount_per_win: 1_500_000,
  third_prize_winner_count: 2_000,
  fourth_prize_winner_count: 100_000,
  fifth_prize_winner_count: 1_500_000,
  first_prize_store_ids: [],
};

describe("useAutoCheckTickets", () => {
  // jest-expo의 AppState 목은 구독 객체를 돌려주지 않아 정리(remove) 단계에서 터진다.
  // 포그라운드 복귀를 테스트에서 직접 흉내 내야 하므로 어차피 가로채야 한다.
  let listeners: ((state: string) => void)[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
    listeners = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _event: string,
      cb: (state: string) => void,
    ) => {
      listeners.push(cb);
      return { remove: jest.fn() };
    }) as never);
    useMyLottoTickets.setState({ tickets: { t1: ticket } });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const returnToForeground = () =>
    act(async () => {
      for (const cb of listeners) cb("active");
    });

  // 2026-12-05 1253회에 실제로 난 버그. 이 훅은 루트 레이아웃에 한 번 마운트돼 unmount되지
  // 않으므로, 추첨 전에 한 번 헛돈 뒤 다시 돌 계기가 없으면 홈이 "결과를 맞춰보고 있어요"에
  // 영구히 멈춘다. 앱을 강제종료해야 풀렸다.
  it("추첨 전에 헛돌았어도 앱으로 돌아오면 다시 대조한다", async () => {
    mockGetDrawByNo.mockResolvedValue(null); // 아직 추첨 전
    renderHook(() => useAutoCheckTickets());
    await waitFor(() => expect(mockGetDrawByNo).toHaveBeenCalledTimes(1));
    expect(useMyLottoTickets.getState().tickets.t1!.checked).toBe(false);

    // 추첨이 끝나 결과가 들어왔다. 티켓은 그대로이므로 포그라운드 복귀만이 계기다.
    mockGetDrawByNo.mockResolvedValue(draw1253);
    await returnToForeground();

    await waitFor(() => {
      const t = useMyLottoTickets.getState().tickets.t1!;
      expect(t.checked).toBe(true);
      expect(t.rank).toBe(5);
    });
  });

  it("결과가 있으면 첫 실행에서 바로 대조한다", async () => {
    mockGetDrawByNo.mockResolvedValue(draw1253);
    renderHook(() => useAutoCheckTickets());

    await waitFor(() => {
      const t = useMyLottoTickets.getState().tickets.t1!;
      expect(t.checked).toBe(true);
      expect(t.prizeAmount).toBeGreaterThan(0);
    });
  });

  // 홈이 당첨을 띄워주는 순간이 이 앱에서 제일 기분 좋은 지점이라 별점을 여기서 묻는다.
  it("당첨을 찾으면 별점을 묻는다", async () => {
    mockGetDrawByNo.mockResolvedValue(draw1253);
    renderHook(() => useAutoCheckTickets());

    await waitFor(() => expect(mockMaybeRequestReview).toHaveBeenCalled());
  });

  it("낙첨이면 별점을 묻지 않는다", async () => {
    // 떨어진 직후에 별점을 조르면 낮은 별을 받는다. 별점이 0개인 앱이라 하나가 치명적이다.
    useMyLottoTickets.setState({
      tickets: { t1: { ...ticket, numbers: [10, 11, 13, 14, 15, 17] } }, // 한 개도 안 맞음
    });
    mockGetDrawByNo.mockResolvedValue(draw1253);
    renderHook(() => useAutoCheckTickets());

    await waitFor(() => expect(useMyLottoTickets.getState().tickets.t1!.checked).toBe(true));
    expect(mockMaybeRequestReview).not.toHaveBeenCalled();
  });

  it("추첨일이 아직 안 된 결과는 서버에 있어도 믿지 않는다", async () => {
    mockGetDrawByNo.mockResolvedValue({ ...draw1253, draw_date: "2999-01-02" });
    renderHook(() => useAutoCheckTickets());

    await waitFor(() => expect(mockGetDrawByNo).toHaveBeenCalled());
    await act(async () => {});
    expect(useMyLottoTickets.getState().tickets.t1!.checked).toBe(false);
  });
});
