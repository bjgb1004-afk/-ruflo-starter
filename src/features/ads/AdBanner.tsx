import { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";
import { reportError } from "@/lib/errorLog";
import { BANNER_UNIT_ID, shouldShowAds } from "./config";

// 광고 배너 한 줄. 꺼져 있으면 아무것도 그리지 않는다 - 빈 칸도 안 남긴다.
//
// 네이티브 모듈을 파일 맨 위에서 import하지 않는다. 지금 폰에 깔린 개발빌드처럼 SDK가 없는
// 빌드에서는 그 import 한 줄로 앱이 통째로 죽는다. 광고를 켜기로 한 뒤에야 불러온다.

// SDK가 없는 빌드에서 광고를 켜두면 이 화면을 열 때마다 같은 오류가 쌓인다(관리자 화면의
// "최근 7일 오류"가 그것만으로 덮인다). 빌드 전에 미리 켜두는 게 정상 운영이라 한 번만 남긴다.
let reportedMissing = false;
let reportedFailure = false;

/** 유저 폰에서 배너가 고장 난 것을 관리자 화면에서 알 수 있게 남긴다. 앱을 켤 때마다 한 번만. */
function reportBannerFailure(err: { code?: string; message?: string }) {
  const detail = `${err.code ?? ""} ${err.message ?? ""}`.trim();
  // 띄울 광고가 없거나 유저의 인터넷이 끊긴 것은 고장이 아니다.
  if (reportedFailure || /no-fill|network-error/.test(detail)) return;
  reportedFailure = true;
  reportError(new Error(detail || "unknown"), "ads:banner-failed");
}

/**
 * safeBottom: 화면 맨 아래(탭바가 없는 스택 화면)에 깔 때 켠다. 엣지투엣지라 화면 바닥은
 * 제스처바 밑으로 들어가는데, 그러면 배너가 반쯤 가려진다. 탭바 위에 놓을 때는 탭바가
 * 이미 자기 몫의 여백을 잡으므로 끈다 - 켜면 빈 칸이 두 번 들어간다.
 *
 * testAd: 구글 시험용 배너를 띄운다(관리자). 자리와 동작은 똑같이 볼 수 있고, 내가 보거나
 * 눌러도 부정 트래픽으로 안 잡힌다.
 */
export function AdBanner({ safeBottom = false, testAd = false }: { safeBottom?: boolean; testAd?: boolean } = {}) {
  const insets = useSafeAreaInsets();
  const [Ad, setAd] = useState<{ BannerAd: React.ComponentType<Record<string, unknown>>; size: string; testUnitId: string } | null>(null);

  useEffect(() => {
    if (!shouldShowAds()) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require("react-native-google-mobile-ads");
      // require가 통했다고 광고를 그려선 안 된다. SDK가 빌드에 없으면 여기서 막히고,
      // 있어도 초기화에 실패하면(앱 ID 누락 등) 배너를 그리는 순간 앱이 통째로 죽는다.
      // 초기화가 끝난 뒤에만 그린다 - 실패하면 광고만 없는 멀쩡한 화면이 된다.
      mod
        .MobileAds()
        .initialize()
        .then(() =>
          setAd({
            BannerAd: mod.BannerAd,
            size: mod.BannerAdSize.ANCHORED_ADAPTIVE_BANNER,
            testUnitId: mod.TestIds.ADAPTIVE_BANNER,
          }),
        )
        .catch((err: unknown) => {
          if (!reportedMissing) {
            reportedMissing = true;
            reportError(err, "ads:init-failed");
          }
        });
    } catch (err) {
      // SDK가 없는 빌드다. 광고만 안 뜨고 화면은 그대로 돌아간다.
      if (!reportedMissing) {
        reportedMissing = true;
        reportError(err, "ads:module-missing");
      }
    }
  }, []);

  if (!Ad || !BANNER_UNIT_ID) return null;

  const unitId = testAd ? Ad.testUnitId : BANNER_UNIT_ID;
  return (
    <View style={[styles.container, safeBottom && { paddingBottom: insets.bottom }]}>
      <Ad.BannerAd key={unitId} unitId={unitId} size={Ad.size} onAdFailedToLoad={reportBannerFailure} />
    </View>
  );
}

const styles = StyleSheet.create({
  // 지도처럼 꽉 찬 화면 위에 얹히므로 배경을 깔아준다 - 투명하면 배너 양옆으로 지도가
  // 비쳐 광고가 화면에 떠 있는 것처럼 보인다.
  container: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
