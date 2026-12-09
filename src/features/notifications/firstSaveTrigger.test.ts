import { shouldShowFirstSavePrompt } from "./firstSaveTrigger";

test("기준점을 아직 못 잡았으면(null) 띄우지 않는다", () => {
  expect(shouldShowFirstSavePrompt(null, 3)).toBe(false);
});

test("0개에서 1개 이상으로 늘면 띄운다", () => {
  expect(shouldShowFirstSavePrompt(0, 1)).toBe(true);
});

test("이미 번호가 있던 상태에서 더 늘면 안 띄운다", () => {
  expect(shouldShowFirstSavePrompt(2, 3)).toBe(false);
});

test("변화가 없으면 안 띄운다", () => {
  expect(shouldShowFirstSavePrompt(0, 0)).toBe(false);
});
