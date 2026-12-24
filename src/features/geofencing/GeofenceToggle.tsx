import { View, Text, Switch, StyleSheet, ActivityIndicator } from "react-native";
import { colors } from "@/constants/theme";
import { confirmEnableGeofence } from "./confirmEnable";
import { useGeofencing } from "./useGeofencing";

export function GeofenceToggle() {
  const { status, errorMessage, selectedCount, enable, disable } = useGeofencing();

  // 판매점 상세의 🔔 아이콘에서 선택 즉시 disclosure+권한요청까지 처리되므로(app/store/[id].tsx),
  // 여기 스위치는 그때 "취소"를 눌렀거나 나중에 다시 켜고 싶을 때 쓰는 보조 경로다.
  // Google Play 정책: OS 위치 권한 팝업이 뜨기 전에, 왜 백그라운드 위치가 필요한지
  // 앱 자체 화면에서 먼저 명확히 알려야 한다(prominent disclosure).
  const handleToggle = (value: boolean) => {
    if (!value) {
      disable();
      return;
    }
    confirmEnableGeofence(enable);
  };

  const subtitle =
    status === "error" && errorMessage
      ? errorMessage
      : selectedCount === 0
        ? "판매점 상세에서 🔕 아이콘을 눌러 알림 받을 판매점을 선택하세요"
        : `선택한 판매점 ${selectedCount}개 근처에 가면 알려드려요`;

  return (
    <View style={styles.container}>
      <View style={styles.textGroup}>
        <Text style={styles.title}>🔔 명당 도착 알림</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      {status === "loading" ? (
        <ActivityIndicator />
      ) : (
        <Switch
          value={status === "enabled"}
          onValueChange={handleToggle}
          disabled={selectedCount === 0 && status !== "enabled"}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    gap: 12,
  },
  textGroup: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 12, color: colors.textSecondary },
});
