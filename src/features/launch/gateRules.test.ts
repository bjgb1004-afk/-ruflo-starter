import { consumeGateSkip, launchDrawLabel, skipGateOnce } from "./gateRules";

it.each([
  ["2026-12-26T10:00:00+09:00", "1256회 · 오늘 밤 추첨"],
  ["2026-12-26T00:30:00+09:00", "1256회 · 오늘 밤 추첨"], // UTC로는 아직 금요일
  ["2026-12-25T23:30:00+09:00", "1256회 · 내일 추첨"],
  ["2026-12-23T12:00:00+09:00", "1256회 · 추첨까지 3일"],
  ["2026-12-26T21:00:00+09:00", "1257회 · 추첨까지 7일"], // 추첨이 끝났으면 다음 회차
])("%s → %s", (now, label) => {
  expect(launchDrawLabel(new Date(now))).toBe(label);
});

it("업데이트 적용으로 다시 뜰 때 딱 한 번만 건너뛴다", async () => {
  expect(await consumeGateSkip()).toBe(false);
  await skipGateOnce();
  expect(await consumeGateSkip()).toBe(true);
  expect(await consumeGateSkip()).toBe(false);
});
