import { render } from "@testing-library/react-native";
import { WinningCard, isMatched } from "./WinningCard";
import type { MyLottoTicket } from "@/features/mylotto/useMyLottoTickets";

jest.mock("@/features/draws/api/drawHistoryApi", () => ({}));

const ticket = { drawNo: 1256, rank: 5, numbers: [4, 10, 11, 15, 40, 42], prizeAmount: 5000 } as MyLottoTicket;
const draw = { winning_numbers: [9, 10, 15, 21, 23, 40], bonus_number: 28 };

it("공유 그림에 글자가 빠지지 않게, 카드가 자식을 품은 채로 남는다", () => {
  const { toJSON, getByText } = render(<WinningCard ticket={ticket} draw={draw} />);
  expect(toJSON()).toMatchObject({ props: { collapsable: false } });
  expect(getByText("5등 당첨")).toBeTruthy();
  expect(getByText("5,000원")).toBeTruthy();
});

it("맞은 번호만 색칠하고, 보너스는 2등일 때만 맞은 것으로 본다", () => {
  expect(ticket.numbers.filter((n) => isMatched(n, ticket, draw))).toEqual([10, 15, 40]);
  expect(isMatched(28, { ...ticket, rank: 2 }, draw)).toBe(true);
  expect(isMatched(28, { ...ticket, rank: 3 }, draw)).toBe(false);
});
