import { isStillInFrame, type LastScan } from "./repeatScan";

it("같은 용지를 계속 비추는 동안은 아무리 오래여도 한 번만 처리한다", () => {
  let last: LastScan | null = null;
  let handled = 0;
  for (let now = 0; now < 30_000; now += 200) {
    if (!isStillInFrame(last, "A", now)) handled += 1;
    last = { data: "A", lastSeenAt: now };
  }
  expect(handled).toBe(1);
});

it("다른 용지는 바로 읽는다", () => {
  expect(isStillInFrame({ data: "A", lastSeenAt: 1000 }, "B", 1100)).toBe(false);
});

it("치웠다가 다시 비추면 새로 읽는다", () => {
  expect(isStillInFrame({ data: "A", lastSeenAt: 1000 }, "A", 4000)).toBe(false);
});
