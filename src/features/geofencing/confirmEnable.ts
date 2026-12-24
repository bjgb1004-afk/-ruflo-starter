import { Alert } from "react-native";

/**
 * 명당알림을 켜기 전에 왜 백그라운드 위치가 필요한지 먼저 알린다(구글 플레이 정책: OS 권한
 * 창보다 앞서 앱 화면에서 분명히 알려야 한다). 판매점 상세·명당 랭킹·앱 설정이 같이 쓴다.
 */
export function confirmEnableGeofence(enable: () => void): void {
  Alert.alert(
    "백그라운드 위치 접근 안내",
    "명당알림을 켜면, 선택한 로또 판매점 근처에 도착했을 때 앱이 백그라운드 상태여도 방문 알림을 보내드리기 위해 백그라운드 위치 정보에 접근합니다. 선택한 판매점 위치만 사용하며, 언제든 앱 설정에서 끌 수 있습니다.",
    [
      { text: "취소", style: "cancel" },
      { text: "허용", onPress: enable },
    ],
  );
}
