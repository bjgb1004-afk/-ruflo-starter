import { canReloadAfterDownload, canReloadOnReturn } from "./otaReload";

it("막 켠 홈 화면에서만 바로 다시 띄운다", () => {
  expect(canReloadAfterDownload(3_000, "/")).toBe(true);
  expect(canReloadAfterDownload(20_000, "/")).toBe(false);
  expect(canReloadAfterDownload(3_000, "/scan")).toBe(false);
});

it("잠깐 나갔다 온 것(광고, 다른 앱 확인)으로는 다시 띄우지 않는다", () => {
  expect(canReloadOnReturn(60_000)).toBe(false);
  expect(canReloadOnReturn(10 * 60_000)).toBe(true);
});
