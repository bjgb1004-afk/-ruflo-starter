import { isDrawnResult, parseBackupDraw } from "./backupDraw";

// 1256회 실측 페이지(2026-12-26 21:27)에서 읽는 부분만 남긴 것.
const ball = (n: number) =>
  `<div class="d-inline-block numberCircle border-danger bg-danger text-light"><strong>${n}</strong></div>\n`;
const row = (rank: number, winners: string, prize: string) => `<tr>
  <th scope="row" class="text-center">${rank}등</th>
  <td class="text-right">${winners}</td>
  <td class="text-right"><a href="/lotto/calculator/?q=1">${prize}</a> 원</td>
</tr>`;
const page = ({ balls = [9, 10, 15, 21, 23, 40, 28], second = "66,169,316" } = {}) => `
<title>로또 1256회 당첨번호</title>
<div><strong>1256회 (2026년 12월 26일 추첨)</strong></div>
${balls.map(ball).join("")}
<table>${row(1, "15", "2,011,547,200")}${row(2, "76", second)}${row(3, "2,980", "1,687,540")}
${row(4, "160,184", "50,000")}${row(5, "2,729,927", "5,000")}
<div>1등 : 당첨번호 <strong>6개</strong> 숫자일치</div>`;

it("번호·보너스·날짜·등수별 금액을 읽는다", () => {
  const draw = parseBackupDraw(page(), 1256)!;
  expect(draw).toMatchObject({ drwNo: 1256, drwNoDate: "2026-12-26", numbers: [9, 10, 15, 21, 23, 40], bnusNo: 28 });
  expect(draw.prizes).toMatchObject({
    firstPrizeWinnerCount: 15,
    firstPrizeAmountPerWin: 2011547200,
    secondPrizeAmountPerWin: 66169316,
    thirdPrizeWinnerCount: 2980,
    fifthPrizeWinnerCount: 2729927,
    totalSalesAmount: null,
  });
});

it("다른 회차 페이지가 오면 버린다", () => {
  expect(parseBackupDraw(page(), 1257)).toBeNull();
});

it.each([
  ["번호가 덜 나왔으면", [9, 10, 15]],
  ["같은 번호가 겹치면", [9, 9, 15, 21, 23, 40, 28]],
  ["1~45 밖이면", [9, 10, 15, 21, 23, 46, 28]],
])("%s 추측하지 않고 버린다", (_, balls) => {
  expect(parseBackupDraw(page({ balls }), 1256)).toBeNull();
});

it("금액이 아직 0이면 번호만 준다", () => {
  const draw = parseBackupDraw(page({ second: "0" }), 1256)!;
  expect(draw.numbers).toHaveLength(6);
  expect(draw.prizes).toBeNull();
});

describe("추첨이 끝난 결과만 믿는다", () => {
  const draw = parseBackupDraw(page(), 1256)!;
  const previous = { numbers: [4, 14, 16, 23, 31, 45], bonus: 27 };
  const at = (iso: string) => Date.parse(iso);

  it("추첨 뒤에 새 번호면 쓴다", () => {
    expect(isDrawnResult(draw, previous, at("2026-12-26T20:50:00+09:00"))).toBe(true);
  });
  it("추첨 전이면 버린다", () => {
    expect(isDrawnResult(draw, previous, at("2026-12-26T20:00:00+09:00"))).toBe(false);
  });
  it("추첨 뒤라도 지난 회차 번호 그대로면 버린다", () => {
    const stale = { numbers: [...draw.numbers], bonus: draw.bnusNo };
    expect(isDrawnResult(draw, stale, at("2026-12-26T20:50:00+09:00"))).toBe(false);
  });
  it("지난 회차를 모르면 버린다", () => {
    expect(isDrawnResult(draw, null, at("2026-12-26T20:50:00+09:00"))).toBe(false);
  });
});
