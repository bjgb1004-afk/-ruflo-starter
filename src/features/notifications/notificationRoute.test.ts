import { notificationRoute } from "./notificationRoute";

// 이 매핑이 틀리면 알림을 눌러도 엉뚱한 화면이 뜬다 - 지금(2026-12)까지는 아예 이동
// 자체가 없었으므로, 기준선은 "누르면 알맞은 곳으로 간다"이다.
describe("notificationRoute", () => {
  it("로컬 알림 종류별로 각자의 화면으로 보낸다", () => {
    expect(notificationRoute({ type: "draw-reminder", drawNo: 1250 })).toBe("/");
    expect(notificationRoute({ type: "draw-reminder-weekly" })).toBe("/");
    expect(notificationRoute({ type: "win-alert" })).toBe("/mylotto");
    expect(notificationRoute({ type: "spitto-weekly" })).toBe("/more/spitto");
    expect(notificationRoute({ type: "ranking-weekly" })).toBe("/ranking");
    expect(notificationRoute({ type: "report-weekly" })).toBe("/more/report");
  });

  // 예약 알림은 data를 달 수 없다(drawReminders.ts 맨 위). identifier만으로 같은 곳에 가야 한다.
  it("data 없는 예약 알림은 identifier로 찾아간다", () => {
    expect(notificationRoute(null, "draw-reminder-1256")).toBe("/");
    expect(notificationRoute({}, "draw-reminder-weekly")).toBe("/");
    expect(notificationRoute(undefined, "spitto-weekly")).toBe("/more/spitto");
    expect(notificationRoute(null, "ranking-weekly")).toBe("/ranking");
    expect(notificationRoute(null, "report-weekly")).toBe("/more/report");
    expect(notificationRoute(null, "saju-morning-2026-12-29")).toBe("/more/saju");
    expect(notificationRoute(null, "0:1766600000%abc")).toBe("/mylotto");
  });

  // 서버 푸시(sendMylottoNotifications.ts)는 예전에 {to,sound,title,body}만 보내 data가
  // 없었다. 그 발송분이 아직 폰에 남아 있을 수 있어 기본값을 유지한다 - 내 번호 결과니까
  // 보관함이다.
  it("data가 없는 옛 서버 결과 푸시도 보관함으로 간다", () => {
    expect(notificationRoute(undefined)).toBe("/mylotto");
    expect(notificationRoute(null)).toBe("/mylotto");
    expect(notificationRoute({})).toBe("/mylotto");
  });

  // 2026-12-05부터 서버가 type을 달고 보낸다. 이 줄이 매핑에서 빠지면 "모르는 type"이
  // 되어 눌러도 아무 데도 안 간다 - data 없는 쪽과 결과가 같아야 한다.
  it("type을 단 서버 결과 푸시도 같은 곳으로 간다", () => {
    expect(notificationRoute({ type: "draw-result", drawNo: 1253 })).toBe("/mylotto");
  });

  it("명당 도착 알림은 그 판매점 상세로 간다", () => {
    expect(notificationRoute({ type: "geofence-arrival", storeId: "abc123" })).toBe("/store/abc123");
  });

  // id가 없으면 경로를 만들 수 없다. 빈 /store/ 로 보내면 빈 화면이 뜬다.
  it("판매점 id가 없으면 이동하지 않는다", () => {
    expect(notificationRoute({ type: "geofence-arrival" })).toBeNull();
    expect(notificationRoute({ type: "geofence-arrival", storeId: "" })).toBeNull();
  });

  // 나중에 새 알림 종류가 생겼는데 매핑을 안 넣은 경우. 아무 데로나 보내지 않는다.
  it("모르는 type이면 이동하지 않는다", () => {
    expect(notificationRoute({ type: "something-new" })).toBeNull();
  });
});
