import { render } from "@testing-library/react-native";
import { WinningCard } from "./WinningCard";
import type { MyLottoTicket } from "@/features/mylotto/useMyLottoTickets";

it("공유 그림에 글자가 빠지지 않게, 카드가 자식을 품은 채로 남는다", () => {
  const ticket = { drawNo: 1256, rank: 5, numbers: [4, 10, 11, 15, 40, 42], prizeAmount: 5000 } as MyLottoTicket;
  const { toJSON, getByText } = render(<WinningCard ticket={ticket} />);
  expect(toJSON()).toMatchObject({ props: { collapsable: false } });
  expect(getByText("5등 당첨")).toBeTruthy();
  expect(getByText("5,000원")).toBeTruthy();
});
