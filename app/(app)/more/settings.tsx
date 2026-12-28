import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Switch,
  AppState,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useAuth } from "@/features/auth/useAuth";
import { openUpdatePopup } from "@/features/notices/useUpdatePopup";
import { openPlayStore } from "@/features/appUpdate/updateGate";
import { GeofenceToggle } from "@/features/geofencing/GeofenceToggle";
import {
  cancelAllDrawReminders,
  cancelWeeklyDrawReminder,
  scheduleWeeklyDrawReminder,
} from "@/features/mylotto/drawReminders";
import { unsubscribeResultPush } from "@/features/mylotto/pushSubscription";
import { useScanSettings } from "@/features/mylotto/useScanSettings";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { cancelSpittoWeeklyReminder } from "@/features/spitto/weeklyReminder";
import { cancelRankingWeeklyReminder } from "@/features/stores/rankingWeeklyReminder";
import {
  cancelReportWeeklyReminder,
  scheduleReportWeeklyReminder,
} from "@/features/report/reportReminder";
import { MorningHourPicker } from "@/features/saju/components/MorningHourPicker";
import { setSajuMorningOn } from "@/features/saju/sajuMorning";
import { useBirthProfile } from "@/features/saju/useBirthProfile";
import { ADMIN_EMAILS, PRIVACY_POLICY_URL, TERMS_OF_SERVICE_URL } from "@/constants/config";
import { colors } from "@/constants/theme";
import { logEvent } from "@/lib/analytics";
import { useResponsive, getResponsiveSpacing, getResponsiveFontSize } from "@/utils/responsive";

const SECRET_TAP_COUNT = 5;
// 이 시간 안에 연속으로 눌러야 카운트가 이어진다 - 하루 종일 산발적으로 누른 게 우연히
// 쌓이는 것을 방지한다.
const SECRET_TAP_WINDOW_MS = 2000;

export default function SettingsScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const user = useAuth((s) => s.user);
  const signIn = useAuth((s) => s.signIn);
  const signUp = useAuth((s) => s.signUp);
  const autoCapture = useScanSettings((s) => s.autoCapture);
  const setAutoCapture = useScanSettings((s) => s.setAutoCapture);
  const spittoWeekly = useNotificationSettings((s) => s.spittoWeekly);
  const setSpittoWeekly = useNotificationSettings((s) => s.setSpittoWeekly);
  const rankingWeekly = useNotificationSettings((s) => s.rankingWeekly);
  const setRankingWeekly = useNotificationSettings((s) => s.setRankingWeekly);
  const reportWeekly = useNotificationSettings((s) => s.reportWeekly);
  const setReportWeekly = useNotificationSettings((s) => s.setReportWeekly);
  const reportWeekday = useNotificationSettings((s) => s.reportWeekday);
  const setReportWeekday = useNotificationSettings((s) => s.setReportWeekday);
  const sajuMorning = useNotificationSettings((s) => s.sajuMorning);
  const drawAlerts = useNotificationSettings((s) => s.drawAlerts);
  const setDrawAlerts = useNotificationSettings((s) => s.setDrawAlerts);
  const weeklyDrawReminder = useNotificationSettings((s) => s.weeklyDrawReminder);
  const setWeeklyDrawReminder = useNotificationSettings((s) => s.setWeeklyDrawReminder);
  const setShowPermissionCard = useNotificationSettings((s) => s.setShowPermissionCard);

  // OS 알림 권한이 없으면 아래 스위치를 아무리 켜도 한 통도 안 간다 - 전에는 그 사실이
  // 이 화면 어디에도 없어서 "켜 놨는데 안 와요"가 됐다.
  const [osGranted, setOsGranted] = useState<boolean | null>(null);
  const refreshPermission = useCallback(() => {
    Notifications.getPermissionsAsync()
      .then(({ granted }) => setOsGranted(granted))
      .catch(() => setOsGranted(null));
  }, []);
  useEffect(refreshPermission, [refreshPermission]);
  // 시스템 설정에서 켜고 돌아오는 경로가 있어 포그라운드 복귀 때 다시 읽는다.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const requestOsPermission = useCallback(async () => {
    const { status } = await Notifications.requestPermissionsAsync();
    const ok = status === "granted";
    logEvent("notification_permission", { result: ok ? "granted" : "denied", source: "settings" });
    setOsGranted(ok);
    if (ok) {
      // 허용했으면 홈 카드는 더 띄울 이유가 없다.
      setShowPermissionCard(false);
      scheduleWeeklyDrawReminder().catch(() => {});
    } else {
      // 안드로이드는 두 번 거절당하면 앱에서 다시 못 묻는다 - 그때는 OS 설정이 유일한 길이다.
      Linking.openSettings().catch(() => {});
    }
  }, [setShowPermissionCard]);

  // 끌 때 예약을 같이 걷어내야 "껐는데 또 온다"가 안 생긴다. 주간 알림은 반복 예약이라
  // 특히 그렇다 - 안 지우면 영원히 운다.
  const handleToggleWeeklyDrawReminder = useCallback(
    (v: boolean) => {
      setWeeklyDrawReminder(v);
      if (v) scheduleWeeklyDrawReminder().catch(() => {});
      else cancelWeeklyDrawReminder();
    },
    [setWeeklyDrawReminder],
  );

  const handleToggleSpittoWeekly = useCallback(
    (v: boolean) => {
      setSpittoWeekly(v);
      if (!v) cancelSpittoWeeklyReminder();
    },
    [setSpittoWeekly],
  );

  // 끌 때는 앞으로 안 보내는 것만으로 부족하다 - 이미 예약된 로컬 알림과 서버에 등록된
  // 구독을 같이 걷어내야 "껐는데 또 왔다"가 안 생긴다.
  const handleToggleDrawAlerts = useCallback(
    (v: boolean) => {
      setDrawAlerts(v);
      if (!v) {
        cancelAllDrawReminders();
        unsubscribeResultPush();
      }
    },
    [setDrawAlerts],
  );

  const handleToggleRankingWeekly = useCallback(
    (v: boolean) => {
      setRankingWeekly(v);
      if (!v) cancelRankingWeeklyReminder();
    },
    [setRankingWeekly],
  );

  // 리포트 알림만 켤 때도 예약을 건다 - 다른 주간 알림과 달리 요일이 유저 값이라,
  // 켜 놓고 앱을 안 닫으면 이번 주 것이 안 잡힌 채로 지나간다.
  const handleToggleReportWeekly = useCallback(
    (v: boolean) => {
      setReportWeekly(v);
      if (v) scheduleReportWeeklyReminder().catch(() => {});
      else cancelReportWeeklyReminder();
    },
    [setReportWeekly],
  );

  // 생일이 없으면 보낼 사주가 없다. 켜진 척하지 않고 생일을 넣는 화면으로 보낸다.
  const handleToggleSajuMorning = useCallback(
    async (v: boolean) => {
      if (v && !useBirthProfile.getState().birth) {
        router.push("/more/saju");
        return;
      }
      await setSajuMorningOn(v, "settings").catch(() => {});
      refreshPermission();
    },
    [router, refreshPermission],
  );

  // 요일을 바꾸면 먼저 지우고 다시 건다 - 안 지우면 바꾸기 전 요일 예약이 그대로 남아 운다.
  const handleChangeReportWeekday = useCallback(
    async (day: number) => {
      setReportWeekday(day);
      await cancelReportWeeklyReminder();
      scheduleReportWeeklyReminder().catch(() => {});
    },
    [setReportWeekday],
  );

  // 카운트는 useState로 둬서 로직을 명시적으로 추적 가능하게 하고, 매 탭마다 setTimeout으로
  // 리셋 타이머를 다시 예약한다 - 2초 안에 다음 탭이 없으면 자동으로 0으로 되돌아간다.
  // (setTapCount의 prev 클로저에서 사용되므로 필요)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [tapCount, setTapCount] = useState(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [masterKeyModalOpen, setMasterKeyModalOpen] = useState(false);
  const [masterKey, setMasterKey] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);


  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);


  // 앱 버전 텍스트를 짧은 시간 안에 5번 연속 누르면 관리자 전용 비밀번호 입력창을 띄운다.
  // 일반 사용자에게는 로그인/회원가입 진입점 자체가 보이지 않는다.
  const handleVersionTap = useCallback(() => {
    setTapCount((prev) => {
      const next = prev + 1;
      if (next >= SECRET_TAP_COUNT) {
        setAuthError(null);
        setMasterKey("");
        setMasterKeyModalOpen(true);
        return 0;
      }
      return next;
    });

    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setTapCount(0);
    }, SECRET_TAP_WINDOW_MS);
  }, []);

  const handleMasterKeySubmit = useCallback(async () => {
    if (!masterKey) return;
    setSubmitting(true);
    setAuthError(null);
    // "Master Key"는 별도의 하드코딩된 비밀이 아니라 관리자 본인 Supabase 계정의 실제
    // 비밀번호다 - 서버(Supabase Auth + is_admin() RLS)가 실제로 검증하도록 하기 위함이며,
    // 클라이언트에만 존재하는 비밀번호 비교는 번들을 열어보면 그대로 노출되어 안전하지 않다.
    const { error: signInError } = await signIn(ADMIN_EMAILS[0], masterKey);

    if (!signInError) {
      setSubmitting(false);
      setMasterKeyModalOpen(false);
      setMasterKey("");
      router.push("/admin");
      return;
    }

    // 로그인 실패 - "비밀번호가 틀림"과 "계정이 아직 없음(최초 1회)"을 Supabase 로그인 에러
    // 메시지만으로는 구분할 수 없다(보안상 일부러 같은 메시지를 준다). signUp을 시도해보면
    // 확실히 구분된다: 이미 가입된 이메일이면 signUp이 실패(=원래도 계정 있었음, 비번이 틀림),
    // 처음 보는 이메일이면 signUp이 성공(=계정을 이번에 새로 만듦, 최초 부트스트랩).
    const { error: signUpError } = await signUp(ADMIN_EMAILS[0], masterKey);

    if (signUpError) {
      setSubmitting(false);
      // "이미 가입된 이메일" 계열 오류일 때만 "비밀번호 틀림"으로 안내한다. 그 외(가입 시도
      // 자체가 막힌 경우 - 이메일 전송 한도 초과, 비밀번호 형식 등)는 원인을 그대로 보여줘야
      // "비밀번호가 맞는데도 계속 틀렸다고 나온다"는 혼란을 막을 수 있다.
      const isAlreadyRegistered = /already registered|already exists|already in use/i.test(signUpError);
      setAuthError(isAlreadyRegistered ? "비밀번호가 올바르지 않습니다." : signUpError);
      setTapCount(0);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      return;
    }

    // 계정이 방금 새로 만들어졌다. 이메일 인증이 꺼져있는 프로젝트라면 가입과 동시에 로그인
    // 가능하므로 바로 재시도해본다 - 켜져있다면 아래 재로그인이 실패하고 안내 문구를 보여준다.
    const { error: retrySignInError } = await signIn(ADMIN_EMAILS[0], masterKey);
    setSubmitting(false);

    if (!retrySignInError) {
      setMasterKeyModalOpen(false);
      setMasterKey("");
      router.push("/admin");
      return;
    }

    setAuthError("계정이 생성됐어요. 이메일의 인증 링크를 확인한 뒤 다시 시도해 주세요.");
    setTapCount(0);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, [masterKey, signIn, signUp, router]);

  const appVersion = Constants.expoConfig?.version ?? "0.0.0";

  return (
    // 항목이 늘면서 한 화면을 넘은 지 오래인데 스크롤이 없어서, 맨 아래 "별점 남기기"와 약관이
    // 화면 밖에 있었다(2026-12-25). 항목을 더할 때 View로 되돌리지 말 것.
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom }}>
      {/* 알림 설정 */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { fontSize: getResponsiveFontSize(13, breakpoint) }]}>
          알림
        </Text>
        {/* 아래 스위치들은 OS 권한이 없으면 전부 무용지물이다 - 그 사실을 맨 위에
            한 줄로 알리고, 누르면 그 자리에서 권한을 묻는다(이미 두 번 거절한 기기는
            OS 설정으로 보낸다). 권한이 있으면 아무것도 안 뜬다. */}
        {osGranted === false && (
          <Pressable style={styles.permissionBanner} onPress={requestOsPermission}>
            <Text style={[styles.permissionTitle, { fontSize: getResponsiveFontSize(13, breakpoint) }]}>
              알림이 꺼져 있어요
            </Text>
            <Text style={[styles.permissionBody, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              휴대폰 설정에서 이 앱의 알림이 꺼져 있어 아래를 켜도 알림이 가지 않아요. 눌러서 켜기
            </Text>
          </Pressable>
        )}
        <GeofenceToggle />
        {/* 보관함 번호에 딸린 알림 두 종류(추첨 시각 로컬 알림 + 추첨 후 결과 푸시)를 한
            스위치로 묶는다 - 유저 눈에는 둘 다 "내가 저장한 번호 때문에 오는 알림"이다.
            끄면 이미 예약·등록된 것까지 걷어낸다(handleToggleDrawAlerts). 다시 켜도 그
            전에 저장해둔 번호는 소급 등록하지 않아서, 그 경계를 안내문에 적는다. */}
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              저장한 번호 추첨 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              보관함에 저장한 번호의 추첨 시각과 당첨 결과를 알려드려요. 다시 켠 뒤 저장한 번호부터
              적용돼요
            </Text>
          </View>
          <Switch value={drawAlerts} onValueChange={handleToggleDrawAlerts} />
        </View>
        {/* 위 스위치는 "보관함에 저장한 내 번호" 알림이라 번호가 없으면 아무것도 안 온다.
            이건 번호가 없어도 매주 오는 알림이라 따로 둔다 - 한 스위치로 묶으면 둘 중
            하나만 원하는 사람이 둘 다 꺼야 한다. */}
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              매주 추첨일 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              저장한 번호가 없어도 매주 토요일 오후 5시, 판매 마감(저녁 8시) 전에 알려드려요
            </Text>
          </View>
          <Switch value={weeklyDrawReminder} onValueChange={handleToggleWeeklyDrawReminder} />
        </View>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              스피또 주간 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              매주 금요일, 1등 잔여 현황을 알려드려요
            </Text>
          </View>
          <Switch value={spittoWeekly} onValueChange={handleToggleSpittoWeekly} />
        </View>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              명당 랭킹 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              매주 일요일, 즐겨찾기한 매장의 순위를 알려드려요
            </Text>
          </View>
          <Switch value={rankingWeekly} onValueChange={handleToggleRankingWeekly} />
        </View>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              내 번호 리포트 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              고른 요일 저녁 7시, 내 번호와 이번 주 통계를 알려드려요
            </Text>
          </View>
          <Switch value={reportWeekly} onValueChange={handleToggleReportWeekly} />
        </View>
        {reportWeekly && (
          <View style={styles.weekdayRow}>
            {["일", "월", "화", "수", "목", "금", "토"].map((label, day) => (
              <Pressable
                key={label}
                style={[styles.weekdayChip, reportWeekday === day && styles.weekdayChipOn]}
                onPress={() => handleChangeReportWeekday(day)}
                accessibilityRole="button"
              >
                <Text style={reportWeekday === day ? styles.weekdayTextOn : styles.weekdayText}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              아침 사주 알림
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              월~금 아침 고른 시각에 오늘 내 사주를 알려드려요. 생일을 먼저 넣어야 해요
            </Text>
          </View>
          <Switch value={sajuMorning} onValueChange={handleToggleSajuMorning} />
        </View>
        <MorningHourPicker />
      </View>

      {/* 스캔 설정 */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { fontSize: getResponsiveFontSize(13, breakpoint) }]}>
          QR 스캔
        </Text>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextGroup}>
            <Text style={[styles.toggleTitle, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              연속촬영
            </Text>
            <Text style={[styles.toggleSubtitle, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
              켜면 QR을 비추는 즉시 저장, 끄면 매번 확인 후 저장해요
            </Text>
          </View>
          <Switch value={autoCapture} onValueChange={setAutoCapture} />
        </View>
      </View>

      {/* 관리자 빠른 진입 - settings.tsx에서만 보임 */}
      {user?.email && ADMIN_EMAILS.includes(user.email) && (
        <View style={styles.section}>
          <Pressable style={styles.linkRow} onPress={() => router.push("/admin")}>
            <Text style={[styles.linkRowText, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
              👨‍💼 관리자 대시보드
            </Text>
          </Pressable>
        </View>
      )}

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { fontSize: getResponsiveFontSize(13, breakpoint) }]}>
          정보
        </Text>
        {/* 팝업 안 스위치로 자동 띄우기를 끈 사람이 다시 볼 수 있는 유일한 길이다.
            이 줄을 지우면 끈 뒤에 되돌릴 방법이 없어진다. */}
        <Pressable style={styles.linkRow} onPress={openUpdatePopup}>
          <Text style={[styles.linkRowText, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
            📢 업데이트 소식 다시 보기
          </Text>
        </Pressable>
        {/* 스토어 평점이 아직 표시되지 않는다(표시 임계값 미달) - 몇 개만 더 받으면 별점이
            뜨고, 그때부터 스토어 노출 전체의 설치 전환율이 같이 올라간다. 유저가 직접 눌러
            스토어 페이지로 가는 길이므로 정책상 문제없다. 평점을 조건으로 걸러 보여주거나
            보상을 주지 않는다(그 쪽이 정책 위반). 진짜 인앱 리뷰 팝업은 네이티브 부품이
            필요해 다음 빌드로 미뤘다 - tasks/in-app-review.md 참고. */}
        <Pressable style={styles.linkRow} onPress={() => openPlayStore("settings-rate-app")}>
          <Text style={[styles.linkRowText, { fontSize: getResponsiveFontSize(14, breakpoint) }]}>
            ⭐ 별점 남기기
          </Text>
        </Pressable>
        <Pressable
          style={styles.linkRow}
          onPress={() => WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL)}
        >
          <Text style={styles.linkRowText}>개인정보처리방침</Text>
        </Pressable>
        <Pressable
          style={styles.linkRow}
          onPress={() => WebBrowser.openBrowserAsync(TERMS_OF_SERVICE_URL)}
        >
          <Text style={styles.linkRowText}>이용약관</Text>
        </Pressable>
      </View>

      <View style={styles.footer}>
        <Pressable onPress={handleVersionTap} hitSlop={12}>
          <Text style={styles.versionText}>v{appVersion}</Text>
        </Pressable>
      </View>

      <Modal
        visible={masterKeyModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMasterKeyModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={styles.modalBackdropTouchable} onPress={() => setMasterKeyModalOpen(false)} />
          <View style={[styles.modalCard, { padding: getResponsiveSpacing(20, breakpoint) }]}>
            <Text style={[styles.modalTitle, { fontSize: getResponsiveFontSize(16, breakpoint) }]}>
              관리자 인증
            </Text>
            <TextInput
              style={[styles.modalInput, { fontSize: getResponsiveFontSize(15, breakpoint) }]}
              placeholder="비밀번호"
              placeholderTextColor="#999"
              value={masterKey}
              onChangeText={(text) => {
                setMasterKey(text);
                if (authError) setAuthError(null);
              }}
              secureTextEntry
              autoFocus
              onSubmitEditing={handleMasterKeySubmit}
            />
            {authError && (
              <Text style={[styles.modalErrorText, { fontSize: getResponsiveFontSize(12, breakpoint) }]}>
                {authError}
              </Text>
            )}
            <Pressable
              style={[styles.modalSubmitButton, submitting && styles.modalSubmitButtonDisabled]}
              onPress={handleMasterKeySubmit}
              disabled={submitting}
            >
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalSubmitButtonText}>확인</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  section: { marginBottom: 24 },
  sectionTitle: {
    fontWeight: "600",
    color: colors.textSecondary,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  linkRow: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderRadius: 10,
  },
  linkRowText: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    gap: 12,
  },
  permissionBanner: {
    gap: 3,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  permissionTitle: { fontWeight: "800", color: colors.textPrimary },
  permissionBody: { color: colors.textSecondary, lineHeight: 17 },
  weekdayRow: { flexDirection: "row", gap: 6, marginHorizontal: 16, marginTop: 8 },
  weekdayChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
  weekdayChipOn: { backgroundColor: colors.primary },
  weekdayText: { fontSize: 13, fontWeight: "600", color: "#666" },
  weekdayTextOn: { fontSize: 13, fontWeight: "700", color: "#fff" },
  toggleTextGroup: { flex: 1, gap: 2 },
  toggleTitle: { fontWeight: "700", color: colors.textPrimary },
  toggleSubtitle: { color: colors.textSecondary },
  footer: { alignItems: "center", paddingVertical: 32 },
  versionText: { fontSize: 12, color: colors.textMuted },
  modalBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  modalBackdropTouchable: { ...StyleSheet.absoluteFillObject },
  modalCard: {
    width: 280,
    backgroundColor: "#fff",
    borderRadius: 12,
    gap: 12,
  },
  modalTitle: { fontWeight: "700", color: "#000", textAlign: "center" },
  modalDescription: { color: "#666", textAlign: "center", lineHeight: 19 },
  modalErrorText: { color: "#FF3B30", textAlign: "center" },
  modalInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#000",
  },
  modalSubmitButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalSubmitButtonDisabled: { opacity: 0.6 },
  modalSubmitButtonText: { color: "#fff", fontWeight: "600" },
});
