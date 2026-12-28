import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { Stack, usePathname } from "expo-router";
import { SystemBars } from "react-native-edge-to-edge";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryCache, MutationCache, focusManager } from "@tanstack/react-query";
import * as Updates from "expo-updates";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useFonts,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
} from "@expo-google-fonts/space-grotesk";
import { initSentry } from "@/lib/sentry";
import { logAppOpen, logEvent, logScreenView } from "@/lib/analytics";
import { checkForNativeUpdate } from "@/lib/inAppUpdate";
import { trackPlayForReview } from "@/lib/storeReview";
import { reportError } from "@/lib/errorLog";
import { useHydrated } from "@/lib/useHydrated";
import { useFavorites } from "@/features/favorites/useFavorites";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { canReloadAfterDownload, canReloadOnReturn } from "@/lib/otaReload";
import { supabase } from "@/lib/supabase";
import { ADMIN_EMAILS } from "@/constants/config";
import { useAuth } from "@/features/auth/useAuth";
import { useFavoritesCloudSync } from "@/features/favorites/useFavoritesCloudSync";
import { restoreDrawReminders, scheduleWeeklyDrawReminder } from "@/features/mylotto/drawReminders";
import { ensureResultChannel } from "@/features/mylotto/pushSubscription";
import { useNotificationRouting } from "@/features/notifications/useNotificationRouting";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { scheduleSpittoWeeklyReminder } from "@/features/spitto/weeklyReminder";
import { scheduleRankingWeeklyReminder } from "@/features/stores/rankingWeeklyReminder";
import { scheduleReportWeeklyReminder } from "@/features/report/reportReminder";
import { scheduleSajuMorning } from "@/features/saju/sajuMorning";
import { useBirthProfile } from "@/features/saju/useBirthProfile";
import { AdBanner } from "@/features/ads/AdBanner";
import { LaunchGate } from "@/features/launch/LaunchGate";
import { skipGateOnce } from "@/features/launch/gateRules";
import { UpdateGate } from "@/features/appUpdate/components/UpdateGate";
import { UpdatePopup } from "@/features/notices/components/UpdatePopup";
import { FirstSaveNotificationPrompt } from "@/features/notifications/components/FirstSaveNotificationPrompt";
import { useAutoCheckTickets } from "@/features/mylotto/useAutoCheckTickets";
import { colors } from "@/constants/theme";
// 지오펜스 백그라운드 태스크는 앱 로드 시점에 반드시 최상위에서 등록되어야
// OS가 재시작 후 백그라운드에서 앱을 깨울 때도 태스크를 찾을 수 있다.
import "@/features/geofencing/geofenceTask";

// 모든 API(Supabase 쿼리) 실패를 화면마다 따로 try/catch로 잡지 않고 이 한 곳에서
// Sentry로 보낸다 - "실제 사용자 폰에서 네트워크 오류가 얼마나 나는지" 확인하려면
// 개별 화면 코드를 다 훑는 것보다 이 방식이 누락 없이 안전하다.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 기본 1분 캐시 (개별 쿼리에서 필요 시 override)
      gcTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false, // RN에는 브라우저 탭 포커스 개념이 없어 불필요한 리페치 방지
    },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      reportError(error, `api:${String(query.queryKey[0] ?? "unknown")}`);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      reportError(error, "api:mutation");
    },
  }),
});

// 앱을 껐다 켜면 쿼리 캐시가 메모리에서 날아가 매번 Supabase를 다시 조회했다 - AsyncStorage에
// 캐시를 저장해 재실행 시 마지막 데이터를 즉시 보여주고, 백그라운드에서만 새로고침한다.
const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "lotto-query-cache",
});

// 배너는 화면 묶음(Stack) **바깥**에 딱 하나 둔다. 화면마다 하나씩 붙어 있을 때는 홈 → 스캔 →
// 보관함으로 들어가면 뒤에 가려진 화면의 배너까지 세 개가 같이 돌았다(2026-12-25) - 아무도 못
// 보는 노출이라 단가만 깎는다. 화면을 옮길 때마다 광고를 새로 받지도 않는다.
//
// 관리자 화면만 뺀다(내부용이라 광고를 띄울 자리가 아니고, 내가 직접 누르는 화면이라
// 자기 광고 클릭으로 잡힌다).
const AD_FREE_PATHS = new Set(["/admin"]);

export default function RootLayout() {
  const initAuth = useAuth((s) => s.init);
  useFavoritesCloudSync();
  // 보관함 티켓의 추첨 결과 대조는 mylotto.tsx(전체 목록) 안에만 있었다 - 같은 "추첨 전"
  // 배지를 그리는 스캔 탭 보관함(scan.tsx)에서는 대조가 돌지 않아, 추첨이 끝나고 서버에
  // 결과가 있어도 전체 목록 화면을 한 번 열기 전까지 계속 "추첨 전"으로 보였다. 화면이
  // 아니라 앱 단위의 관심사이므로 루트에서 한 번만 돌린다.
  useAutoCheckTickets();
  // 알림을 눌러서 들어왔으면 그 알림이 가리키는 화면으로 보낸다. 2026-12 전까지는
  // 이 처리가 없어서 어떤 알림을 눌러도 마지막 화면이 그대로 열릴 뿐이었다.
  useNotificationRouting();

  // 대문에 가려진 채로 배너가 뜨면 아무도 못 보는 노출이 된다 - 대문이 걷힌 뒤에 그린다.
  const [gateDone, setGateDone] = useState(false);
  const handleGateDone = useCallback(() => setGateDone(true), []);

  const [fontsLoaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  });

  useEffect(() => {
    initSentry();
    initAuth();
    logAppOpen();
    // 표준 app_open에는 우리 쪽 값을 못 얹는다(표준 보고서가 정해진 파라미터만 읽는다) -
    // "다음 추첨 회차에 다시 왔는가"를 보려면 회차를 따로 심어야 한다.
    logEvent("session_draw", { draw_no: upcomingDrawNo() });
    // 서버 결과 푸시가 뜰 채널을 미리 보장한다. 서버가 channelId를 달고 보내는데 그 채널이
    // 폰에 없으면 알림이 화면에 아예 안 뜬다(Expo Push 동작) - 앱을 지웠다 깐 폰이 그 사이
    // 발송분을 놓치는 걸 막는다. 안드로이드가 아니면 아무 일도 안 한다.
    ensureResultChannel().catch((err) => reportError(err, "result-channel"));
  }, [initAuth]);

  // 알림 예약은 폰에 저장된 설정·보관함을 다 읽은 뒤에 한다. 읽기 전에는 기본값이 보여서
  // 꺼둔 알림을 다시 걸거나, 켜둔 알림을 "꺼져 있다"고 건너뛴다.
  const settingsReady = useHydrated(useNotificationSettings);
  const ticketsReady = useHydrated(useMyLottoTickets);
  const favoritesReady = useHydrated(useFavorites);
  const birthReady = useHydrated(useBirthProfile);
  const remindersReady = settingsReady && ticketsReady && favoritesReady && birthReady;
  useEffect(() => {
    if (!remindersReady) return;
    restoreDrawReminders().catch((err) => reportError(err, "restore-draw-reminders"));
    // 주간 추첨 알림은 반복 예약이라 한 번만 걸면 되지만, 껍데기를 갈아끼우거나 OS가
    // 예약을 날린 뒤를 대비해 켜져 있으면 다시 건다. identifier가 고정이라 안 쌓인다.
    // 켠 적 없는 사람에게는(기본 false) 아무 일도 안 한다.
    scheduleWeeklyDrawReminder().catch((err) => reportError(err, "weekly-draw-reminder"));
    // 다음 금요일 스피또 알림을 그때의 최신 숫자로 다시 예약한다. identifier가 고정이라
    // 여러 번 열어도 쌓이지 않는다. 알림 권한이 없으면 아무것도 안 하고 조용히 끝난다.
    scheduleSpittoWeeklyReminder().catch((err) => reportError(err, "spitto-weekly-reminder"));
    scheduleRankingWeeklyReminder().catch((err) => reportError(err, "ranking-weekly-reminder"));
    // 리포트 알림은 유저가 고른 요일에 간다. 켠 적 없는 사람에게는(기본 false) 아무 일도
    // 안 하고, 보관함이 비어 있어도 예약하지 않는다.
    scheduleReportWeeklyReminder().catch((err) => reportError(err, "report-weekly-reminder"));
    scheduleSajuMorning().catch((err) => reportError(err, "saju-morning"));
  }, [remindersReady]);

  // 화면 전환마다 몇명이 어디를 보는지 재려고 경로가 바뀔 때마다 한 번씩 기록한다.
  const pathname = usePathname();
  // 관리자에게는 진짜 배너 대신 구글 시험용 배너를 띄운다(showRewardedAd.ts와 같은 이유).
  // 로그인 상태를 다 읽기 전에 그리면 관리자 폰에도 앱을 켤 때마다 진짜가 한 번씩 뜬다.
  const authReady = useAuth((s) => !s.isLoading);
  const isAdmin = useAuth((s) => !!s.user?.email && ADMIN_EMAILS.includes(s.user.email));
  useEffect(() => {
    logScreenView(pathname);
    trackPlayForReview(pathname);
  }, [pathname]);

  // 켤 때 새 업데이트를 받아둔다. 막 켠 홈 화면이면 바로 적용하고, 유저가 이미 뭔가 하고 있으면
  // 건드리지 않는다 - 오래 자리를 비웠다 돌아올 때나 다음에 새로 켤 때 적용된다(otaReload.ts).
  // Updates.isEnabled는 개발 빌드/Expo Go에서 false라 프로덕션 빌드에서만 동작한다.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  useEffect(() => {
    if (!Updates.isEnabled) return;
    const launchedAt = Date.now();
    let downloaded = false;
    let leftAt: number | null = null;

    (async () => {
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (!isAvailable) return;
        await Updates.fetchUpdateAsync();
        downloaded = true;
        if (canReloadAfterDownload(Date.now() - launchedAt, pathnameRef.current)) {
          await skipGateOnce();
          await Updates.reloadAsync();
        }
      } catch (err) {
        reportError(err, "ota-update-check");
      }
    })();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        leftAt = Date.now();
      } else if (state === "active" && leftAt !== null) {
        const awayMs = Date.now() - leftAt;
        leftAt = null;
        if (downloaded && canReloadOnReturn(awayMs)) {
          skipGateOnce()
            .then(() => Updates.reloadAsync())
            .catch((err) => reportError(err, "ota-update-reload"));
        }
      }
    });
    return () => subscription.remove();
  }, []);

  // JS만 바꾸는 OTA와 달리, 네이티브 부품(FCM, 광고 SDK 등)이 들어간 변경은 이 체크로
  // 스토어 새 버전을 강제로 받게 한다 - 안 그러면 구버전 껍데기가 영원히 남아있게 된다.
  useEffect(() => {
    checkForNativeUpdate();
  }, []);

  // 로또 추첨은 매주 토요일 20시35분 KST - GitHub Actions의 schedule 트리거는 정시성이
  // 없어(부하 시 몇 시간 지연/스킵 가능, 실측으로 확인됨) 추첨 후 시간대에 앱을 여는 순간
  // 서버에 최신 회차 반영을 재촉한다. 요일/시간을 여기서 먼저 걸러 그 외엔 서버 호출 자체를
  // 안 만든다 - 어차피 그 시간대가 아니면 신규 회차가 있을 수 없다. 실제 "먼저 연 사람만
  // 트리거, 이후엔 무시"는 Edge Function 쪽 sync_lock 원자적 UPDATE로 처리한다(가볍게 여러 번
  // 불러도 안전하다).
  //
  // 마운트 시점에만 재던지면, 토요일 저녁 8시가 되기 전부터 앱을 계속 켜놓고 있던 사람은
  // 이 체크 자체가 다시 안 돈다 - 화면을 포그라운드로 복귀할 때마다 다시 확인해야 한다
  // (2026-11-28 실측: 추첨 15분 뒤에도 홈 화면이 지난 회차에 머물러 있었음).
  useEffect(() => {
    const maybeTriggerDrawSync = () => {
      const now = new Date();
      const kstHour = (now.getUTCHours() + 9) % 24;
      const kstDay = new Date(now.getTime() + 9 * 60 * 60 * 1000).getUTCDay(); // 0=일 ... 6=토
      const isDrawWindow = kstDay === 6 && kstHour >= 20;
      if (!isDrawWindow) return;

      supabase.functions.invoke("trigger-draw-sync").catch((err) => reportError(err, "trigger-draw-sync"));
    };

    maybeTriggerDrawSync();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") maybeTriggerDrawSync();
    });
    return () => subscription.remove();
  }, []);

  // react-query의 refetchOnWindowFocus는 브라우저 탭 포커스(document.visibilitychange)를
  // 본다 - RN엔 그게 없어 기본으로는 "항상 포커스됨"으로 취급돼 동작하지 않는다. 포그라운드
  // 복귀를 이걸로 대신 알려줘야 refetchOnWindowFocus: true를 켠 개별 쿼리(홈 화면의 최신
  // 회차 등)가 실제로 돈다. 전역 기본값(defaultOptions.refetchOnWindowFocus)은 그대로
  // false라 이 연결만으로 모든 쿼리가 갑자기 다시 불려오진 않는다.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => subscription.remove();
  }, []);

  // 숫자 전용 폰트가 준비되기 전에 화면이 먼저 그려지면 순위/점수 숫자가
  // 시스템 폰트로 한 번 렌더링됐다가 폰트로 바뀌면서 깜빡이므로, 로딩 완료까지 대기한다.
  // 그동안은 대문이 닫힌 채로 덮고 있다. 대문이 앱 화면과 같은 자리(형제)에 있어야 폰트가
  // 준비돼 화면이 바뀌어도 대문이 처음부터 다시 그려지지 않는다.
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {fontsLoaded && (
        <SafeAreaProvider>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{ persister: asyncStoragePersister, maxAge: 24 * 60 * 60 * 1000 }}
          >
            {/* expo-status-bar는 Android 15 엣지투엣지에서 배경/아이콘 색 제어가 조용히
                무시되어(StatusBar.setBackgroundColor 등 deprecated API 사용) 흰 배경에 흰
                아이콘이 겹쳐 상태표시줄이 안 보이는 문제가 실기기에서 확인됐다 - 엣지투엣지를
                제대로 지원하는 react-native-edge-to-edge의 SystemBars로 교체. 배경이 대체로
                밝은 종이색이라 dark(짙은 아이콘)로 고정한다. */}
            <SystemBars style="dark" />
            <View style={{ flex: 1 }}>
              <Stack>
                <Stack.Screen name="(app)" options={{ headerShown: false }} />
                {/* 홈 버튼으로 들어오는 화면이라 헤더(=뒤로가기 화살표)를 띄운다. 탭이었을 때는
                    첫 화면이라 돌아갈 곳이 없어 헤더를 숨겼는데, 지금 숨기면 눈에 보이는
                    나가는 길이 안드로이드 하드웨어 버튼뿐이다. 색은 다른 화면 헤더와 같은
                    종이색이다 - 바로 아래 당첨번호 띠가 먹색이라 거기에 맞추고 싶어지지만,
                    그러면 이 화면만 검은 헤더가 되고 짙은 상태표시줄 아이콘이 안 보인다. */}
                <Stack.Screen
                  name="scan"
                  options={{
                    title: "QR 당첨확인",
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.textPrimary,
                    headerTitleStyle: { fontWeight: "800" },
                    headerShadowVisible: false,
                  }}
                />
                <Stack.Screen name="store/[id]" options={{ title: "판매점 상세" }} />
                <Stack.Screen name="draw/[drawNo]" options={{ title: "회차 배출업소" }} />
                <Stack.Screen name="mylotto" options={{ title: "내 복권 보관함" }} />
                <Stack.Screen name="ticket-entry" options={{ title: "번호 직접 입력" }} />
                <Stack.Screen name="replay" options={{ title: "놓친 당첨금" }} />
                <Stack.Screen name="admin" options={{ title: "관리자" }} />
              </Stack>
            </View>
            {gateDone && authReady && !AD_FREE_PATHS.has(pathname) && <AdBanner safeBottom testAd={isAdmin} />}
            {/* 구버전 껍데기에 갇힌 앱에만 뜨는 "스토어에서 업데이트" 전체화면. 서버에
                해당 런타임 표식이 등록돼 있을 때만 그려지고, 평소엔 null이다. Stack
                뒤에 둬서 탭바·헤더까지 덮는다 - 뒤 화면을 만질 수 있으면 안내가 아니다. */}
            <UpdateGate />
            {/* 업데이트 소식 팝업. 여기 한 번만 달아둔다 - 화면마다 달면 두 개가 겹쳐 뜬다.
                UpdateGate보다 뒤(= 아래 층)에 둬서, 구버전 안내가 뜬 상황에서는 소식이
                그 위를 덮지 않게 한다. 안내를 가리면 탈출 경로를 못 찾는다. */}
            <UpdatePopup />
            {/* 번호를 처음 저장한 순간 뜨는 알림 권한 모달. 어느 화면에서 저장했든 보관함
                개수 변화만 보고 전역에서 한 번만 뜬다 - 화면마다 달 필요 없음. */}
            <FirstSaveNotificationPrompt />
          </PersistQueryClientProvider>
        </SafeAreaProvider>
      )}
      <LaunchGate ready={fontsLoaded} onDone={handleGateDone} />
    </View>
  );
}
