import { getDrawsForBacktest } from "./api/backtestDrawsApi";
import { readCachedDraws, writeCachedDraws } from "./drawCache";

const mockRows: unknown[] = [];
jest.mock("@/lib/supabase", () => {
  const chain: Record<string, unknown> = {};
  for (const k of ["from", "select", "gt", "order", "range"]) chain[k] = () => chain;
  chain.returns = async () => ({ data: mockRows, error: null });
  return { supabase: chain };
});

it("서버에서 지운 회차는 폰 저장분에서도 사라진다", async () => {
  const numbers = [9, 10, 15, 21, 23, 40];
  await writeCachedDraws([
    { round: 1256, numbers, bonus: 28, prizePerWin: { 1: 2_011_547_200 } },
    { round: 1257, numbers, bonus: 28, prizePerWin: {} },
  ]);
  expect((await getDrawsForBacktest()).map((d) => d.round)).toEqual([1256]);
  expect((await readCachedDraws())!.map((d) => d.round)).toEqual([1256]);
});
