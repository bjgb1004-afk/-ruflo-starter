import { useGeneratorSession } from "./useGeneratorSession";

beforeEach(() => useGeneratorSession.setState({ rounds: {}, bandExtra: {}, recorded: {} }));

const s = () => useGeneratorSession.getState();

it("화면을 다시 열어도 같은 게임을 두 번 세지 않는다", () => {
  expect(s().markRecorded("1256|math:euler", 5)).toBe(5);
  expect(s().markRecorded("1256|math:euler", 5)).toBe(0);
  // 더 뽑으면 늘어난 만큼만
  expect(s().markRecorded("1256|math:euler", 10)).toBe(5);
  // 앱을 껐다 켜면 5게임부터 다시 보이지만 이미 센 번호다
  expect(s().markRecorded("1256|math:euler", 5)).toBe(0);
});

it("회차나 코너가 다르면 따로 센다", () => {
  s().markRecorded("1256|math:euler", 5);
  expect(s().markRecorded("1257|math:euler", 5)).toBe(5);
  expect(s().markRecorded("1256|math:pascal", 5)).toBe(5);
});

it("오래된 칸은 버리고 최근 칸은 남긴다", () => {
  for (let i = 0; i < 60; i++) s().markRecorded(`${1000 + i}|band`, 5);
  expect(Object.keys(s().recorded).length).toBeLessThanOrEqual(24);
  expect(s().markRecorded("1059|band", 5)).toBe(0);
});

it("분석법을 오가도 더 뽑은 회수가 남는다", () => {
  s().addRound("1256|math:euler");
  s().addRound("1256|math:pascal");
  s().addRound("1256|math:euler");
  expect(s().rounds["1256|math:euler"]).toBe(2);
  expect(s().rounds["1256|math:pascal"]).toBe(1);
});
