const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("@expo/config-plugins");

// 코드 축소(withAndroidMinify)가 예약 알림의 저장 코드를 지우지 못하게 막는다.
// expo-notifications는 이 규칙을 담은 파일을 갖고 있지만 build.gradle에 consumerProguardFiles가
// 없어 앱에 적용되지 않는다. 그래서 2026-09-18 빌드부터 data를 단 예약 알림이 전부 실패했다.
const RULE = "-keep class expo.modules.notifications.** { *; }";

module.exports = function withNotificationsKeepRule(config) {
  return withDangerousMod(config, [
    "android",
    (config) => {
      const file = path.join(config.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      const current = fs.readFileSync(file, "utf8");
      if (!current.includes(RULE)) fs.writeFileSync(file, `${current.trimEnd()}\n\n${RULE}\n`);
      return config;
    },
  ]);
};
