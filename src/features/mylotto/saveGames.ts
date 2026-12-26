import { Alert, type AlertButton } from "react-native";
import type { GameType } from "@/features/qr/parseLottoQr";
import { reportError } from "@/lib/errorLog";
import { maybeRequestReview } from "@/lib/storeReview";
import { scheduleDrawReminder } from "./drawReminders";
import { getResultPushState, registerResultPushSubscription } from "./pushSubscription";
import { useMyLottoTickets } from "./useMyLottoTickets";

// 번호를 보관함에 넣고, 알림을 걸고, 결과를 알려주는 한 벌. 생성기·사주·제외 뽑기·놓친 당첨금·
// 직접 입력이 같이 쓴다. 다섯 곳에 베껴 있을 때는 한 곳에서만 알림이 빠지는 일이 반복됐다.

export interface SaveGamesInput {
  drawNo: number;
  games: readonly number[][];
  /** 어느 화면에서 저장했는지(집계용). */
  source: string;
  /** 실제로 돈을 내고 산 번호인지. 생성기류는 false다. */
  purchased: boolean;
  purchaseType?: GameType | null;
  /** 저장 완료 창에 "확인" 대신 넣을 버튼. */
  buttons?: AlertButton[];
}

export async function saveGamesToVault({
  drawNo,
  games,
  source,
  purchased,
  purchaseType = null,
  buttons,
}: SaveGamesInput): Promise<void> {
  const added = useMyLottoTickets
    .getState()
    .addTickets(games.map((numbers) => ({ drawNo, numbers: [...numbers], purchaseType, purchased })), source);

  if (added.length === 0) {
    Alert.alert("이미 보관함에 있어요", `${drawNo}회에 같은 번호가 이미 저장돼 있어요.`, buttons);
    return;
  }

  scheduleDrawReminder(drawNo).catch((err) => reportError(err, `${source}-reminder`));
  const push = await getResultPushState();
  registerResultPushSubscription(
    drawNo,
    added.map((numbers) => ({ numbers, type: purchaseType })),
    purchased,
  );
  // 권한을 아직 안 물어본 사람에게는 "번호를 저장했어요"로 시작하는 안내 창이 뜬다. 거기에
  // 저장 완료 창까지 띄우면 두 창이 겹친다.
  if (push === "ask") return;

  Alert.alert(
    "보관함에 저장했어요",
    `${drawNo}회 ${added.length}게임을 넣었어요. ` +
      (push === "on" ? "추첨 후 결과를 알림으로 알려드려요." : "추첨 뒤에 앱을 열면 결과를 볼 수 있어요."),
    // 이 창을 닫은 뒤에 별점을 묻는다. 먼저 부르면 두 창이 겹친다.
    buttons ?? [{ text: "확인", onPress: () => void maybeRequestReview() }],
  );
}
