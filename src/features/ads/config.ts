// 광고를 띄울지 말지를 정하는 한 곳.
//
// SDK(react-native-google-mobile-ads)는 네이티브라 빌드에 심어야 하지만, "지금 광고를
// 보여줄까"는 JS다. 그래서 빌드 없이 `eas update` 한 번으로 켜고 끈다.
//
// 코드에 박은 상수가 아니라 환경변수로 읽는다. 상수였을 때는 켜보려면 코드를 고쳐야 했고,
// 그 상태로 프로덕션에 배포가 한 번만 섞여도 유저 폰에 광고가 나가버린다. 환경변수면
// preview(내 폰)만 켜두고 production은 끈 채로 둘 수 있다 - 두 채널에 같은 코드를 올려도
// 각자 자기 값을 쓴다.
//
// 켜는 시점: 하루 활성 유저 100명. 그 전엔 들어올 돈이 사실상 0인데 첫인상만 깎인다
// (docs/ads-and-next-build.md의 계산 표 참고).

import Constants from "expo-constants";

/**
 * 광고를 띄울지. EAS 환경변수 `EXPO_PUBLIC_ADS_ENABLED`를 "true"로 두면 켜진다.
 * 없으면 꺼진 것으로 본다 - 실수로 켜지는 쪽보다 실수로 꺼지는 쪽이 안전하다.
 */
export const ADS_ENABLED: boolean = Constants.expoConfig?.extra?.adsEnabled === true;

/**
 * 실제 광고 유닛 ID. AdMob 콘솔에서 만들어 .env(EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID)에 넣는다.
 * 비어 있으면 광고를 그리지 않는다 - 잘못된 ID로 요청하면 AdMob이 계정에 경고를 준다.
 *
 * 시험용으로는 구글이 주는 공개 ID를 쓴다(계정 승인 전에도 항상 광고가 채워진다):
 *   ca-app-pub-3940256099942544/6300978111
 */
export const BANNER_UNIT_ID: string | undefined =
  Constants.expoConfig?.extra?.admobBannerUnitId || undefined;

/**
 * 보상형 광고(유저가 직접 눌러서 보고 번호를 더 뽑는) 유닛 ID.
 * 비어 있으면 보상형 광고 기능 자체가 없는 것으로 보고, 뽑기를 전부 공짜로 돌린다.
 */
export const REWARDED_UNIT_ID: string | undefined =
  Constants.expoConfig?.extra?.admobRewardedUnitId || undefined;

/** 광고를 그릴 조건. 둘 중 하나라도 없으면 화면에서 자리마저 차지하지 않는다. */
export function shouldShowAds(): boolean {
  return ADS_ENABLED && Boolean(BANNER_UNIT_ID);
}

/**
 * 보상형 광고(뽑기 전에 광고 한 편)를 쓸지. 배너와 **따로** 켠다 - 스위치가 하나였을 때는
 * 배너만 켜려 해도 보상형이 같이 붙어서, 켜는 순간 "다시 뽑기"가 광고를 요구하게 됐다.
 * 없으면 꺼진 것으로 본다(배너처럼 실수로 켜지는 쪽보다 꺼지는 쪽이 안전하다).
 */
export const ADS_REWARDED_ENABLED: boolean = Constants.expoConfig?.extra?.adsRewardedEnabled === true;

/**
 * 보상형 광고를 요구해도 되는 빌드인지. 꺼져 있거나 유닛 ID가 없으면 false -
 * 그때는 광고를 못 보니 뽑기를 막아선 안 된다(막으면 기능이 사라진 것처럼 보인다).
 */
export function shouldGateWithRewardedAd(): boolean {
  return ADS_ENABLED && ADS_REWARDED_ENABLED && Boolean(REWARDED_UNIT_ID);
}

/**
 * 보상형 광고를 다는 화면. 2026-12-25에 내 사주 번호와 내 번호 리포트 두 곳만 먼저 켰다 -
 * 나머지는 코드가 붙어 있으니 true로만 바꾸면 된다.
 * 로또 추첨기는 여기 없다. 한 게임마다 누르는 화면이라 걸면 누를 때마다 광고가 된다.
 */
export const REWARDED_PLACES = { saju: true, report: true, generator: false, exclude: false } as const;
export type RewardedPlace = keyof typeof REWARDED_PLACES;

/** 이 화면에서 보상형 광고를 요구할지. */
export function needsRewardedAd(place: RewardedPlace): boolean {
  return REWARDED_PLACES[place] && shouldGateWithRewardedAd();
}
