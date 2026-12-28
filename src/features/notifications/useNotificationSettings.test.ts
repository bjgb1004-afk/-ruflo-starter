import { useNotificationSettings } from "./useNotificationSettings";

// 이 설정의 기본값이 틀리면 조용히 전원이 알림을 잃는다 - 설정이 없던 시절에 저장한
// 번호로 알림을 받아온 기존 유저가, 업데이트만으로 수신이 멈춘다(저장된 설정에 없는
// 키는 초기값으로 떨어지므로 기본값이 곧 기존 유저의 값이다). 그래서 기본 true를
// 못 박아 둔다.
describe("useNotificationSettings", () => {
  it("모든 알림이 기본으로 켜져 있다", () => {
    const s = useNotificationSettings.getState();
    expect(s.drawAlerts).toBe(true);
    expect(s.spittoWeekly).toBe(true);
    expect(s.rankingWeekly).toBe(true);
  });

  // 반대로 "전에 없던 새 알림"은 기본 꺼짐이어야 한다 - 기본 true로 두면 기존 사용자
  // 전원에게 동의 없이 주 1회 알림이 새로 생긴다.
  it("새로 생긴 알림들은 기본으로 꺼져 있다", () => {
    const s = useNotificationSettings.getState();
    expect(s.weeklyDrawReminder).toBe(false);
    expect(s.reportWeekly).toBe(false);
    expect(s.sajuMorning).toBe(false);
    // 요일은 목요일. 금·토·일은 이미 다른 주간 알림이 차 있다.
    expect(s.reportWeekday).toBe(4);
  });

  it("추첨 알림을 끄고 다시 켤 수 있다", () => {
    useNotificationSettings.getState().setDrawAlerts(false);
    expect(useNotificationSettings.getState().drawAlerts).toBe(false);

    useNotificationSettings.getState().setDrawAlerts(true);
    expect(useNotificationSettings.getState().drawAlerts).toBe(true);
  });

  it("추첨 알림을 꺼도 다른 알림 설정은 건드리지 않는다", () => {
    useNotificationSettings.getState().setDrawAlerts(false);
    const s = useNotificationSettings.getState();
    expect(s.spittoWeekly).toBe(true);
    expect(s.rankingWeekly).toBe(true);
    useNotificationSettings.getState().setDrawAlerts(true);
  });
});
