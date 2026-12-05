import { useEffect, useRef } from "react";
import { getDrawByNo } from "@/features/draws/api/drawHistoryApi";
import { computeWinRank, getPrizeAmount } from "@/features/qr/checkWinnings";
import { reportError } from "@/lib/errorLog";
import { logEvent } from "@/lib/analytics";
import { notifyWins } from "./winNotification";
import type { WinToNotify } from "./winNotificationText";
import { isPurchased, useMyLottoTickets } from "./useMyLottoTickets";

// 보관함 화면을 열 때마다 아직 결과를 확인하지 않은 티켓들을 draw_history와 대조한다.
// 추첨 전 회차는 조회해도 결과가 없어(getDrawByNo가 null 반환) 자연스럽게 건너뛰고,
// 다음 방문 때 다시 시도된다 - 별도 서버 푸시나 스케줄러 없이 순수 클라이언트에서 해결.
export function useAutoCheckTickets() {
  const tickets = useMyLottoTickets((s) => s.tickets);
  const markChecked = useMyLottoTickets((s) => s.markChecked);
  // markChecked가 tickets를 바꾸면서 이 effect의 dep(tickets)도 같이 바뀌어, 방금 시작한
  // 루프가 끝나기도 전에 같은 회차를 또 조회하는 effect가 겹쳐 실행되곤 했다(추첨 직후
  // 여러 티켓이 한꺼번에 checkable해지는 시점에 특히 심함) - 진행 중 플래그로 겹침을 막는다.
  const isCheckingRef = useRef(false);

  useEffect(() => {
    if (isCheckingRef.current) return;
    const unchecked = Object.values(tickets).filter((t) => !t.checked);
    if (unchecked.length === 0) return;

    const uniqueDrawNos = [...new Set(unchecked.map((t) => t.drawNo))];
    isCheckingRef.current = true;

    (async () => {
      // 당첨은 모아서 한 건의 알림으로 보낸다. 한 용지에서 여러 게임이 맞으면 알림이
      // 그만큼 쏟아져 오히려 안 읽힌다(추첨일 알림이 8개 동시 발송된 사고와 같은 종류).
      const wins: WinToNotify[] = [];
      // 실제로 결과를 맞춰본 게임 수. 추첨 전이라 전부 건너뛴 실행과 가르려고 센다.
      let checked = 0;

      for (const drawNo of uniqueDrawNos) {
        let draw;
        try {
          draw = await getDrawByNo(drawNo);
        } catch (err) {
          reportError(err, "mylotto-auto-check");
          continue;
        }
        if (!draw) continue; // 아직 추첨 전 - 다음 방문 때 재시도

        for (const t of unchecked) {
          if (t.drawNo !== drawNo) continue;
          const rank = computeWinRank(t.numbers, draw.winning_numbers, draw.bonus_number);

          // 1~3등은 회차별 변동(파리뮤추얼) 금액이라, 추첨 직후(토 20:35~21:10경)엔 당첨번호만
          // 먼저 채워지고 금액 집계는 아직 null일 수 있다. 이때 markChecked를 호출하면 "1등
          // 당첨 0원"으로 영구 고정돼(checked=true라 다음 방문 때 재검사되지 않음) 되돌릴 수
          // 없으므로, 해당 등수의 금액이 아직 null이면 이번엔 건너뛰고 다음 방문 때 재시도한다.
          const amountByRank: Record<1 | 2 | 3, number | null> = {
            1: draw.first_prize_amount_per_win,
            2: draw.second_prize_amount_per_win,
            3: draw.third_prize_amount_per_win,
          };
          if ((rank === 1 || rank === 2 || rank === 3) && amountByRank[rank] === null) continue;

          const prizeAmount = getPrizeAmount(
            rank,
            draw.first_prize_amount_per_win,
            draw.second_prize_amount_per_win,
            draw.third_prize_amount_per_win,
          );
          markChecked(t.id, rank, prizeAmount);
          checked += 1;
          if (rank !== null) wins.push({ drawNo, rank, prizeAmount, purchased: isPurchased(t) });
        }
      }

      // 티켓은 checked=true로 바뀌어 다음 실행에서 걸러지므로, 같은 당첨으로 두 번
      // 알리는 일은 없다 - 별도의 "알림 보냈음" 표시가 필요하지 않다.
      await notifyWins(wins).catch((err) => reportError(err, "win-alert"));

      // 대조가 실제로 일어난 실행만 센다 - 추첨 전이라 전부 건너뛴 실행까지 세면
      // "결과 확인" 횟수가 그냥 앱을 켠 횟수가 되어버린다.
      if (checked > 0) logEvent("result_check", { checked_count: checked, win_count: wins.length });

      isCheckingRef.current = false;
    })();
  }, [tickets, markChecked]);
}
