import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { scheduleWeeklyDrawReminder } from "@/features/mylotto/drawReminders";
import { dropWaitingResultPush, flushWaitingResultPush } from "@/features/mylotto/pushSubscription";
import { useFirstSavePrompt } from "@/features/notifications/useFirstSavePrompt";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { shouldShowFirstSavePrompt } from "@/features/notifications/firstSaveTrigger";
import { reportError } from "@/lib/errorLog";
import { logEvent } from "@/lib/analytics";
import { maybeRequestReview } from "@/lib/storeReview";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";

// 번호를 "처음 저장한 순간"에 뜨는 알림 권한 모달. 전에는 보관함이 빈 홈 화면에
// 얹혀 있었는데(NotificationPermissionCard, 2026-12-09 제거) 아직 아무 가치도 못 본
// 시점에 묻는 꼴이라 전환율이 19%로 낮았다(Firebase 실측). 가치를 막 경험한
// "저장 직후"로 트리거 시점만 옮긴다.
//
// 어느 화면에서 저장했는지(QR스캔/생성기/놓친당첨금/직접입력) 안 가린다 - 저장 함수
// (useMyLottoTickets.addTickets)가 한 곳에 몰려 있어 보관함 개수의 0->1 전환만 보면
// 화면마다 따로 손 안 대도 전부 잡힌다. app/_layout.tsx에 한 번만 단다.
//
// 보관함에 이미 번호가 있지만 권한을 안 물어본 사람은 저장할 때 pushSubscription.ts가
// useFirstSavePrompt로 이 창을 연다. 폰의 권한 창은 여기서 "받기"를 누른 뒤에만 뜬다.
export function FirstSaveNotificationPrompt() {
  const ticketCount = useMyLottoTickets((s) => Object.keys(s.tickets).length);
  const showCard = useNotificationSettings((s) => s.showPermissionCard);
  const setShowCard = useNotificationSettings((s) => s.setShowPermissionCard);
  const setWeeklyDrawReminder = useNotificationSettings((s) => s.setWeeklyDrawReminder);

  const [granted, setGranted] = useState<boolean | null>(null);
  const [stage, setStage] = useState<"hidden" | "ask" | "granted" | "declined">("hidden");
  const prevCount = useRef<number | null>(null);
  const asked = useFirstSavePrompt((s) => s.asked);

  const open = useCallback(() => {
    setStage((current) => {
      if (current !== "hidden") return current;
      logEvent("notification_card_shown", { trigger: "first_save" });
      return "ask";
    });
  }, []);

  useEffect(() => {
    if (asked > 0) open();
  }, [asked, open]);

  useEffect(() => {
    let alive = true;
    Notifications.getPermissionsAsync()
      .then(({ granted: g }) => {
        if (alive) setGranted(g);
      })
      .catch((err) => {
        reportError(err, "first-save-prompt-check");
        if (alive) setGranted(true); // 모르면 안 띄우는 쪽으로
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const trigger = shouldShowFirstSavePrompt(prevCount.current, ticketCount);
    prevCount.current = ticketCount;
    if (trigger && showCard && granted === false) open();
  }, [ticketCount, showCard, granted, open]);

  const decline = useCallback(() => {
    setShowCard(false);
    dropWaitingResultPush();
    setStage("declined");
  }, [setShowCard]);

  const enable = useCallback(async () => {
    logEvent("notification_card_click", { trigger: "first_save" });
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      const ok = status === "granted";
      logEvent("notification_permission", { result: ok ? "granted" : "denied", source: "first_save" });

      if (!ok) {
        decline();
        return;
      }

      setWeeklyDrawReminder(true);
      await scheduleWeeklyDrawReminder();
      setGranted(true);
      setStage("granted");
      flushWaitingResultPush().catch((err) => reportError(err, "first-save-prompt-flush"));
    } catch (err) {
      reportError(err, "first-save-prompt-enable");
      decline();
    }
  }, [decline, setWeeklyDrawReminder]);

  const close = useCallback(() => setStage("hidden"), []);

  if (stage === "hidden") return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {stage === "ask" && (
            <>
              <Text style={styles.title}>번호를 저장했어요 🎟️</Text>
              <Text style={styles.body}>당첨번호가 발표되면 알려드릴까요?</Text>
              <View style={styles.row}>
                <Pressable style={styles.button} onPress={enable}>
                  <Text style={styles.buttonText}>추첨 결과 알림 받기</Text>
                </Pressable>
                <Pressable hitSlop={8} onPress={decline}>
                  <Text style={styles.skip}>괜찮아요</Text>
                </Pressable>
              </View>
            </>
          )}

          {stage === "granted" && (
            <>
              <Text style={styles.title}>알림을 켰어요 🔔</Text>
              <Text style={styles.body}>
                저장한 번호의 당첨 결과를 추첨 뒤에 알려드리고, 매주 토요일 오후에도 추첨일을 알려드려요.
              </Text>
              <Pressable
                style={styles.button}
                onPress={() => {
                  close();
                  void maybeRequestReview();
                }}
              >
                <Text style={styles.buttonText}>확인</Text>
              </Pressable>
            </>
          )}

          {stage === "declined" && (
            <>
              <Text style={styles.title}>알겠어요</Text>
              {/* 거절하면 다시 안 조르지만, 되돌릴 길이 있다는 건 알려야 한다 - 안 그러면
                  "영영 못 켜는 줄" 알고 넘어간다. UpdatePopup.tsx의 같은 문구 패턴을 따른다. */}
              <Text style={styles.body}>더보기 › 앱 설정에서 언제든 다시 켤 수 있어요.</Text>
              <Pressable style={styles.button} onPress={close}>
                <Text style={styles.buttonText}>확인</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: spacing.lg },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
    ...cardShadow,
  },
  title: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  body: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: spacing.xs },
  button: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  skip: { fontSize: 12, color: colors.textMuted, fontWeight: "700" },
});
