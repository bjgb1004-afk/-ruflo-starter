import { ADMIN_EMAILS } from "@/constants/config";
import { useAuth } from "@/features/auth/useAuth";
import { reportError } from "@/lib/errorLog";
import { REWARDED_UNIT_ID, shouldGateWithRewardedAd } from "./config";

// 보상형 광고 한 편을 띄우고, 유저가 끝까지 봤는지 알려준다.
//
// 네이티브 모듈을 파일 맨 위에서 import하지 않는다 - SDK가 없는 빌드에서는 그 한 줄로 앱이
// 통째로 죽는다(AdBanner.tsx와 같은 이유).
//
// 세 갈래를 구별한다.
//  - earned      끝까지 봤다
//  - dismissed   광고는 떴는데 중간에 닫았다. 보상을 주지 않는다
//  - unavailable 광고를 못 띄웠다(재고 없음·오프라인). 유저 잘못이 아니니 부르는 쪽이 그냥 준다
// 예전에는 뒤의 둘을 합쳐서, 바로 닫아도 "보여드릴 광고가 없어서"라며 번호를 줬다.

export type RewardedAdResult = "earned" | "dismissed" | "unavailable";

/** 구글이 공개한 보상형 시험 ID. 내 폰에서 진짜 광고를 보면 부정 트래픽으로 잡힌다. */
export const REWARDED_TEST_UNIT_ID = "ca-app-pub-3940256099942544/5224354917";

// 광고를 **불러오는 데** 이보다 오래 걸리면 포기한다. 유저는 버튼을 누르고 기다리는 중이다.
// 광고가 뜬 뒤에는 이 시계를 반드시 멈춘다 - 안 멈추면 30초짜리 광고를 끝까지 봐도 8초에
// "실패"로 끝나 보상이 사라진다(2026-12-25에 테스트로 확인).
const LOAD_TIMEOUT_MS = 8_000;

/** testUnitId를 주면 광고 스위치와 상관없이 그 ID로 띄운다. 관리자 화면의 시험 버튼만 쓴다. */
export async function showRewardedAd(testUnitId?: string): Promise<RewardedAdResult> {
  // 관리자에게는 진짜 광고를 띄우지 않는다. 내 앱 광고를 내가 보면 부정 트래픽으로 잡힌다.
  // 화면은 유저와 똑같이 두고(잠금·버튼 문구 확인용) 광고만 건너뛰어 끝까지 본 것으로 친다.
  const email = useAuth.getState().user?.email;
  if (!testUnitId && email && ADMIN_EMAILS.includes(email)) return "earned";

  const unitId = testUnitId ?? (shouldGateWithRewardedAd() ? REWARDED_UNIT_ID : undefined);
  if (!unitId) return "unavailable";

  let mod: typeof import("react-native-google-mobile-ads");
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require("react-native-google-mobile-ads");
    await mod.MobileAds().initialize();
  } catch (err) {
    // SDK가 빌드에 없거나 초기화 실패. 광고 없이 넘어간다.
    reportError(err, "ads:rewarded-unavailable");
    return "unavailable";
  }

  return new Promise<RewardedAdResult>((resolve) => {
    const ad = mod.RewardedAd.createForAdRequest(unitId);
    let earned = false;
    let settled = false;

    const finish = (result: RewardedAdResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ad.removeAllListeners();
      resolve(result);
    };

    const timer = setTimeout(() => finish("unavailable"), LOAD_TIMEOUT_MS);

    ad.addAdEventListener(mod.RewardedAdEventType.LOADED, () => {
      if (settled) return;
      clearTimeout(timer);
      ad.show().catch((err: unknown) => {
        reportError(err, "ads:rewarded-show-failed");
        finish("unavailable");
      });
    });
    // 보상은 광고를 끝까지 본 순간에 뜬다. 창이 닫힐 때 이 값으로 판정한다.
    ad.addAdEventListener(mod.RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    ad.addAdEventListener(mod.AdEventType.CLOSED, () => finish(earned ? "earned" : "dismissed"));
    // 보상을 이미 받은 뒤의 오류로 보상을 뺏지 않는다.
    ad.addAdEventListener(mod.AdEventType.ERROR, () => finish(earned ? "earned" : "unavailable"));

    ad.load();
  });
}
