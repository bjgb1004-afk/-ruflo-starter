import { chosenGames } from "./useGamePicks";

const games = [
  [1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12],
  [13, 14, 15, 16, 17, 18],
];

it("아무것도 안 고르면 전부 저장한다", () => {
  expect(chosenGames(games, new Set())).toEqual(games);
});

it("고른 게임만 저장한다", () => {
  expect(chosenGames(games, new Set(["7,8,9,10,11,12"]))).toEqual([games[1]]);
});

it("이미 사라진 게임만 골라둔 상태면 안 고른 것으로 본다", () => {
  expect(chosenGames(games, new Set(["40,41,42,43,44,45"]))).toEqual(games);
});
