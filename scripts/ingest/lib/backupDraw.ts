// 미러(smok95/lotto)가 늦을 때 쓰는 예비 출처: pyony.com 회차 페이지.
//
// 왜: 당첨번호를 한 곳에서만 받아서, 그곳이 안 올리면 앱 전체가 "추첨 전"에 멈추고 결과
// 알림도 안 나갔다. 1256회(2026-12-26)에 미러가 평소(20:43~20:59)와 달리 21:30까지 비어
// 있었고, 이 페이지에는 번호와 1~5등 당첨금이 이미 다 있었다.
//
// 사람이 보는 페이지를 읽는 것이라, 모양이 조금이라도 다르면 추측하지 않고 null을 준다.
// 틀린 번호가 저장되면 모든 유저에게 틀린 당첨 알림이 간다.
import type { DrawPrizes, NormalizedDraw } from "./mirrorDraw";

const toNumber = (s: string) => Number(s.replace(/,/g, ""));

export function parseBackupDraw(html: string, drwNo: number): NormalizedDraw | null {
  // 지난 회차 페이지에는 최신 회차 요약도 같이 있다 - 찾는 회차의 제목부터 등수 표까지만 본다.
  const heading = html.match(new RegExp(`(?<!\\d)${drwNo}회\\s*\\((\\d{4})년\\s*(\\d{1,2})월\\s*(\\d{1,2})일\\s*추첨\\)`));
  if (!heading) return null;
  const section = html.slice(heading.index);
  const ballArea = section.split("<table")[0];
  const drwNoDate = `${heading[1]}-${heading[2].padStart(2, "0")}-${heading[3].padStart(2, "0")}`;

  const balls = [...ballArea.matchAll(/numberCircle[^>]*>\s*<strong>\s*(\d{1,2})\s*<\/strong>/g)].map((m) => Number(m[1]));
  if (balls.length !== 7 || new Set(balls).size !== 7 || balls.some((n) => n < 1 || n > 45)) return null;

  return { drwNo, drwNoDate, numbers: balls.slice(0, 6), bnusNo: balls[6], prizes: parsePrizes(section) };
}

/** 1~5등이 전부 있을 때만 배당으로 인정한다. 하나라도 비면 "아직 집계 중". */
function parsePrizes(html: string): DrawPrizes | null {
  const rows = [1, 2, 3, 4, 5].map((rank) => {
    const m = html.match(
      new RegExp(`<th[^>]*>\\s*${rank}등\\s*</th>\\s*<td[^>]*>\\s*([\\d,]+)\\s*</td>\\s*<td[^>]*>\\s*(?:<a[^>]*>)?\\s*([\\d,]+)`),
    );
    return m ? { winners: toNumber(m[1]), prize: toNumber(m[2]) } : null;
  });
  // 집계 전에 0으로 채워 보여주는 경우를 진짜 금액으로 받지 않는다. 1등만 당첨자 0명이 가능하다.
  if (rows.some((r, i) => !r || (r.prize <= 0 && !(i === 0 && r.winners === 0)))) return null;

  const [first, second, third, fourth, fifth] = rows as { winners: number; prize: number }[];
  return {
    firstPrizeAmountPerWin: first.prize,
    firstPrizeWinnerCount: first.winners,
    firstPrizeTotalAmount: first.prize * first.winners,
    secondPrizeAmountPerWin: second.prize,
    secondPrizeWinnerCount: second.winners,
    thirdPrizeAmountPerWin: third.prize,
    thirdPrizeWinnerCount: third.winners,
    fourthPrizeWinnerCount: fourth.winners,
    fifthPrizeWinnerCount: fifth.winners,
    // 이 페이지엔 총판매액이 없다. 모르는 값을 지어내지 않고 비워 둔다.
    totalSalesAmount: null,
  };
}

/**
 * 이미 추첨한 진짜 결과인지. 이 사이트는 다음 회차 페이지를 추첨 전부터 열어 두고, 날짜만
 * 다음 주로 바꾼 채 **지난 회차 번호를 그대로** 보여준다(2026-12-27 새벽, 1257회가 1256회
 * 번호로 저장된 사고). 날짜만 보면 추첨 직후 아직 안 바뀐 페이지에 또 속으므로 번호도 견준다.
 */
export function isDrawnResult(
  draw: NormalizedDraw,
  previous: { numbers: readonly number[]; bonus: number } | null,
  now: number = Date.now(),
): boolean {
  if (!(Date.parse(`${draw.drwNoDate}T20:35:00+09:00`) <= now)) return false;
  // 견줄 지난 회차를 모르면 믿지 않는다. 늦는 것이 틀린 것보다 낫다.
  if (!previous) return false;
  const key = (numbers: readonly number[], bonus: number) => [...[...numbers].sort((a, b) => a - b), bonus].join();
  return key(draw.numbers, draw.bnusNo) !== key(previous.numbers, previous.bonus);
}

/** 예비 출처라 실패해도 조용히 null이다 - 다음 시도에서 다시 본다. */
export async function fetchBackupDraw(drwNo: number): Promise<NormalizedDraw | null> {
  try {
    const res = await fetch(`https://pyony.com/lotto/rounds/${drwNo}/`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LottoMapEnrichBot/1.0; +personal-project)" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return parseBackupDraw(await res.text(), drwNo);
  } catch {
    return null;
  }
}
