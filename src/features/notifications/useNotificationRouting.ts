import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { useRouter, useRootNavigationState } from "expo-router";
import { logEvent } from "@/lib/analytics";
import { notificationRoute } from "./notificationRoute";

// 알림을 눌러서 들어왔으면 그 알림이 가리키는 화면으로 보낸다. 2026-12 전까지는 이
// 처리가 아예 없어서, 당첨 알림을 받고도 어느 장이 됐는지 직접 찾아 들어가야 했다.
//
// 함정 두 가지를 여기서 막는다.
//
// ① 콜드스타트: 앱이 꺼져 있을 때 알림을 누르면 useLastNotificationResponse가 첫
//    렌더부터 그 응답을 들고 있다. 그때는 expo-router가 아직 안 올라와서 push가 조용히
//    무시된다 - rootNavigationState.key가 생길 때까지 기다린다.
// ② 중복 이동: 이 훅은 같은 응답을 계속 돌려준다. 그냥 두면 리렌더마다 push가 또 걸려
//    화면이 쌓인다 - 처리한 응답을 기억해 한 번만 보낸다.
export function useNotificationRouting() {
  const router = useRouter();
  const navigationState = useRootNavigationState();
  const response = Notifications.useLastNotificationResponse();
  const handledRef = useRef<string | null>(null);

  const navigatorReady = !!navigationState?.key;

  useEffect(() => {
    if (!response || !navigatorReady) return;

    const { request, date } = response.notification;
    // 주간 반복 알림은 매번 같은 identifier로 울린다 - 발송 시각을 같이 묶어야
    // 다음 주 알림을 "이미 처리함"으로 잘못 보지 않는다.
    const key = `${request.identifier}:${date}`;
    if (handledRef.current === key) return;
    handledRef.current = key;

    const data = request.content.data;
    const path = notificationRoute(data);

    const type = typeof (data as { type?: unknown } | null)?.type === "string"
      ? ((data as { type: string }).type)
      : "draw-result"; // data가 없는 건 서버 결과 푸시뿐이다
    logEvent("notification_click", { type });

    if (!path) return;
    // push가 아니라 navigate: 같은 화면을 여러 장 쌓지 않는다(알림을 연달아 누르는 경우).
    router.navigate(path as never);
  }, [response, navigatorReady, router]);
}
