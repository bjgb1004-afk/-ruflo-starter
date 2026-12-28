import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

// 알림을 종류별로 끄고 켤 수 있게 하는 설정. 서버로는 안 보내고 이 기기에만
// 저장한다(useScanSettings.ts와 동일 패턴). 기본값은 전부 true -
// 이 설정이 생기기 전까지는 알림 권한만 있으면 전부 자동으로 왔으므로, 기존 사용자가
// 업데이트만으로 조용히 수신을 멈추는 일이 없게 한다. (새 항목을 더할 때도 기본 true를
// 지킬 것 - 저장된 설정에 없는 키는 여기 초기값으로 떨어지므로 기존 유저가 영향받지 않는다.)
interface NotificationSettingsState {
  spittoWeekly: boolean;
  rankingWeekly: boolean;
  /**
   * 보관함에 저장한 번호에 딸린 추첨 알림 두 종류를 함께 끄고 켠다 - 추첨 시각의
   * "곧 결과가 나와요"(로컬 예약, drawReminders.ts)와 추첨 뒤의 당첨/낙첨 결과
   * (서버 푸시, mylotto/pushSubscription.ts). 유저 눈에는 둘 다 "내가 저장한 번호
   * 때문에 오는 알림"이라 한 스위치로 묶는다. 한쪽만 꺼지면 껐다고 생각한 뒤에도
   * 알림이 와서 스위치가 고장 난 것처럼 보인다.
   */
  drawAlerts: boolean;
  /**
   * 보관함이 빈 홈에 "추첨 결과 알림 받기" 카드를 띄울지. 한 번 거절하면 false가 되고
   * 다시는 OS 권한 창을 강제하지 않는다 - 되살리는 길은 앱 설정 한 곳뿐이다.
   * 기본 true는 위 규칙 그대로다(아직 아무 선택도 안 한 사람에게 보여주는 게 기본).
   */
  showPermissionCard: boolean;
  /**
   * 보관함에 번호가 없어도 매주 추첨 시각에 울리는 알림. **여기만 기본 false다.**
   *
   * 위 "기본 true" 규칙은 *이미 받고 있던 알림이 업데이트만으로 조용히 멈추는 것*을
   * 막으려는 것이다. 이건 전에 없던 새 알림이라 false가 아무것도 멈추지 않는다.
   * 반대로 true로 두면 기존 사용자 전원에게 동의 없이 주 1회 알림이 새로 생긴다 -
   * 그래서 카드나 설정에서 직접 켠 사람에게만 간다.
   */
  weeklyDrawReminder: boolean;
  /**
   * 내 번호 리포트 주간 알림. **여기도 기본 false다** - 위 weeklyDrawReminder와 같은
   * 이유로, 전에 없던 새 알림이라 false가 아무것도 멈추지 않는다. true로 두면 기존
   * 사용자 전원에게 동의 없이 주 1회 알림이 새로 생긴다.
   */
  reportWeekly: boolean;
  /**
   * 그 알림을 받을 요일(0=일~6=토). 기존 주간 알림 둘은 요일이 코드에 박혀 있지만 이건
   * 유저가 고른다. 기본 목요일(4) - 주말에 사러 가기 전이고 금·토·일은 이미 다른 알림이
   * 차 있다(스피또 금요일, 추첨 토요일, 명당랭킹 일요일).
   */
  reportWeekday: number;
  /** 월~금 아침 사주 알림(saju/sajuMorning.ts). 새 알림이라 기본 false다 - 이유는 위와 같다. */
  sajuMorning: boolean;
  /** 그 알림을 받을 시각(한국 시각 정시). 유저가 고른다. */
  sajuMorningHour: number;
  /** 홈의 "아침마다 내 사주" 안내 줄을 보여줄지. 닫으면 다시 안 나온다. */
  showSajuMorningCard: boolean;
  setSpittoWeekly: (v: boolean) => void;
  setRankingWeekly: (v: boolean) => void;
  setDrawAlerts: (v: boolean) => void;
  setShowPermissionCard: (v: boolean) => void;
  setWeeklyDrawReminder: (v: boolean) => void;
  setReportWeekly: (v: boolean) => void;
  setReportWeekday: (v: number) => void;
  setSajuMorning: (v: boolean) => void;
  setSajuMorningHour: (v: number) => void;
  hideSajuMorningCard: () => void;
}

export const useNotificationSettings = create<NotificationSettingsState>()(
  persist(
    (set) => ({
      spittoWeekly: true,
      rankingWeekly: true,
      drawAlerts: true,
      showPermissionCard: true,
      weeklyDrawReminder: false,
      reportWeekly: false,
      reportWeekday: 4,
      sajuMorning: false,
      sajuMorningHour: 8,
      showSajuMorningCard: true,
      setSpittoWeekly: (v) => set({ spittoWeekly: v }),
      setRankingWeekly: (v) => set({ rankingWeekly: v }),
      setDrawAlerts: (v) => set({ drawAlerts: v }),
      setShowPermissionCard: (v) => set({ showPermissionCard: v }),
      setWeeklyDrawReminder: (v) => set({ weeklyDrawReminder: v }),
      setReportWeekly: (v) => set({ reportWeekly: v }),
      setReportWeekday: (v) => set({ reportWeekday: v }),
      setSajuMorning: (v) => set({ sajuMorning: v }),
      setSajuMorningHour: (v) => set({ sajuMorningHour: v }),
      hideSajuMorningCard: () => set({ showSajuMorningCard: false }),
    }),
    {
      name: "notification-settings",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);
