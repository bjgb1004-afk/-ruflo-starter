// FCM과 같은 google-services.json을 쓴다 - 별도 설정값이 없어 조용히 꺼질 일이 없다
// (DSN/앱 ID가 없으면 꺼지는 Sentry·AdMob과 다른 점).
//
// Firebase 네이티브 모듈을 최상위 import가 아니라 호출 시점 require로 가져온다.
// 이 모듈은 2026-10-13에 들어갔으므로 그 이전 껍데기(versionCode 2 이하)에는 없다 -
// 최상위에서 불러오면 그 폰에서 번들 로드 자체가 실패해 앱이 즉사한다. 구버전 껍데기에
// 갇힌 유저에게 "스토어에서 업데이트" 안내를 보내려면 같은 번들이 양쪽에서 다 떠야 한다
// (src/features/appUpdate/ 참고). 부품이 없으면 집계만 조용히 건너뛴다.
type FirebaseAnalytics = typeof import("@react-native-firebase/analytics");

function loadAnalytics(): FirebaseAnalytics | null {
  try {
    return require("@react-native-firebase/analytics") as FirebaseAnalytics;
  } catch {
    return null;
  }
}

export function logScreenView(screenName: string) {
  const fb = loadAnalytics();
  if (!fb) return;
  fb.logScreenView(fb.getAnalytics(), {
    screen_name: screenName,
    screen_class: screenName,
  }).catch(() => {});
}

export function logAppOpen() {
  const fb = loadAnalytics();
  if (!fb) return;
  fb.logAppOpen(fb.getAnalytics()).catch(() => {});
}

/**
 * 직접 정한 이름의 이벤트 하나. 표준 이벤트(app_open 등)에 우리 쪽 파라미터를 얹는 건
 * 안 된다 - Firebase 표준 보고서가 정해진 파라미터만 읽어서, 회차 같은 값은 이렇게
 * 따로 심어야 보인다.
 *
 * 이름은 소문자·밑줄만 쓴다(Firebase 규칙). 로또 번호나 기기 식별자는 넣지 않는다 -
 * 무엇을 몇 번 했는지만 센다(recordGeneratedTickets.ts와 같은 경계).
 */
export function logEvent(name: string, params?: Record<string, string | number>) {
  const fb = loadAnalytics();
  if (!fb) return;
  // 커스텀 이벤트 오버로드는 Promise가 아니라 void를 돌려준다(표준 이벤트용
  // logScreenView/logAppOpen과 다른 점) - .catch를 걸 수 없어 try로 감싼다.
  // 집계가 실패해도 화면은 멀쩡해야 한다.
  try {
    fb.logEvent(fb.getAnalytics(), name, params);
  } catch {
    /* 집계 실패는 조용히 넘긴다 */
  }
}
