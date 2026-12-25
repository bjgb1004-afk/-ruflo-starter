import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import { needsRewardedAd, type RewardedPlace } from "@/features/ads/config";
import { needsAdForDraw, requestDraw } from "./requestDraw";
import { useDrawCredits } from "./useDrawCredits";

// "더 뽑기" 버튼 하나의 광고 처리. 생성기·사주·제외 뽑기가 같이 쓴다 - 화면마다 따로 적으면
// 문구와 규칙이 갈라진다(제외 뽑기에는 광고 규칙이 아예 빠져 있었다).

export function useDrawGate(place: RewardedPlace, creditKey: string | null, drawNo: number, unit: string) {
  const gated = needsRewardedAd(place);
  const credits = useDrawCredits();
  const [drawing, setDrawing] = useState(false);
  const [, rerender] = useState(0);

  // 5분이 끝나는 순간 버튼 글자를 다시 그린다. 안 그러면 "5게임 더 뽑기"라고 적힌 버튼을
  // 눌렀는데 예고 없이 광고가 뜬다(AdMob 정책은 매번 미리 알리라고 한다).
  useEffect(() => {
    const left = credits.passUntil - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => rerender((n) => n + 1), left + 50);
    return () => clearTimeout(timer);
  }, [credits.passUntil]);

  const needsAd = gated && needsAdForDraw(credits, creditKey, drawNo);

  const draw = useCallback(
    async (onAllowed: () => void) => {
      if (drawing) return;
      if (!gated) {
        onAllowed();
        return;
      }
      // 버튼에는 광고 얘기가 없었는데 방금 5분이 끝난 경우. 글자부터 고치고 다시 누르게 한다.
      if (!needsAd && needsAdForDraw(useDrawCredits.getState(), creditKey, drawNo)) {
        rerender((n) => n + 1);
        return;
      }
      setDrawing(true);
      try {
        const permission = await requestDraw(creditKey, drawNo);
        if (permission === "dismissed") {
          Alert.alert("광고를 끝까지 보지 않았어요", `끝까지 보면 ${unit}을 더 뽑고, 5분 동안 광고 없이 뽑을 수 있어요.`);
          return;
        }
        onAllowed();
        if (permission === "rewarded") {
          Alert.alert(`${unit} 더 뽑았어요`, "앞으로 5분은 광고 없이 마음껏 뽑을 수 있어요.");
        } else if (permission === "ad-unavailable") {
          Alert.alert(`${unit} 더 뽑았어요`, "지금은 보여드릴 광고가 없어서 그냥 드려요.");
        }
      } finally {
        setDrawing(false);
      }
    },
    [drawing, gated, needsAd, creditKey, drawNo, unit],
  );

  const label = drawing ? "잠시만요…" : `${needsAd ? "광고 보고 " : ""}${unit} 더 뽑기`;
  return { drawing, label, draw, needsAd };
}
