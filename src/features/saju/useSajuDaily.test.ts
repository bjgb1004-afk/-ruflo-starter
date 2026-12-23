import { useSajuDaily } from "./useSajuDaily";

// 비우는 자리가 세 군데(today/redraw/markRecorded)라 한 군데만 빠뜨려도 "어제 회수를
// 이어받는다"거나 "오늘 집계를 영영 못 보낸다"가 된다.
//
// 열쇠는 날짜 **그리고 생일**이다. 날짜만 보면 생일을 고친 뒤에도 회수가 남아서 새 사주로
// 들어가자마자 번호가 여러 개 뜬다(2026-12-21 실기기에서 나온 버그).

const 어제 = "2026-12-19|양력|1988-5-17|평|시간모름|남";
const 오늘 = "2026-12-20|양력|1988-5-17|평|시간모름|남";
/** 같은 날인데 태어난 시간만 넣은 경우. 실기기 버그가 난 바로 그 상황이다. */
const 오늘_시간넣음 = "2026-12-20|양력|1988-5-17|평|9:0|남";

beforeEach(() => {
  useSajuDaily.setState({ scopes: {} });
});

describe("처음 열었을 때", () => {
  it("회수 0, 아직 아무것도 안 보냄", () => {
    expect(useSajuDaily.getState().today(오늘)).toEqual({ nth: 0, recordedCount: 0 });
  });
});

describe("같은 날 안에서", () => {
  it("다시 뽑을 때마다 회수가 올라간다", () => {
    const { redraw } = useSajuDaily.getState();
    expect(redraw(오늘)).toBe(1);
    expect(redraw(오늘)).toBe(2);
    expect(useSajuDaily.getState().today(오늘).nth).toBe(2);
  });

  it("같은 번호를 두 번 세지 않는다", () => {
    // 하루에 앱을 세 번 열어도 같은 번호가 세 번 쌓이면 안 된다.
    expect(useSajuDaily.getState().markRecorded(오늘, 1)).toBe(1);
    expect(useSajuDaily.getState().markRecorded(오늘, 1)).toBe(0);
    expect(useSajuDaily.getState().markRecorded(오늘, 1)).toBe(0);
  });

  it("다시 뽑아 늘어난 만큼만 새로 센다", () => {
    // 새 번호는 다른 코너처럼 세야 한다 - 첫 번호만 세고 끝내면 안 된다.
    expect(useSajuDaily.getState().markRecorded(오늘, 1)).toBe(1);
    expect(useSajuDaily.getState().markRecorded(오늘, 3)).toBe(2); // 2·3번째만 새것
    expect(useSajuDaily.getState().markRecorded(오늘, 3)).toBe(0);
  });

  it("집계를 보낸 뒤에도 회수는 그대로다", () => {
    useSajuDaily.getState().redraw(오늘);
    useSajuDaily.getState().redraw(오늘);
    useSajuDaily.getState().markRecorded(오늘, 3);
    expect(useSajuDaily.getState().today(오늘).nth).toBe(2);
  });
});

describe("날짜가 넘어가면", () => {
  it("어제 회수를 이어받지 않는다", () => {
    useSajuDaily.getState().redraw(어제);
    useSajuDaily.getState().redraw(어제);
    expect(useSajuDaily.getState().today(오늘).nth).toBe(0);
    expect(useSajuDaily.getState().redraw(오늘)).toBe(1);
  });

  it("어제 보냈어도 오늘 것은 다시 보낸다", () => {
    expect(useSajuDaily.getState().markRecorded(어제, 1)).toBe(1);
    expect(useSajuDaily.getState().today(오늘).recordedCount).toBe(0);
    expect(useSajuDaily.getState().markRecorded(오늘, 1)).toBe(1);
  });

  it("생일을 고치면 회수가 처음부터다", () => {
    // 실기기 버그: 시간 모름으로 뽑고 "한 조합 더"를 누른 뒤 시간을 넣었더니 번호가
    // 바로 2개 나왔다. 회수가 남아 있어서 새 사주로 들어가자마자 nth+1개가 그려진 것.
    useSajuDaily.getState().redraw(오늘);
    expect(useSajuDaily.getState().today(오늘).nth).toBe(1);
    expect(useSajuDaily.getState().today(오늘_시간넣음).nth).toBe(0);
  });

  it("생일을 고치면 집계도 처음부터다", () => {
    // 옛 생일로 보낸 번호는 새 생일 번호와 다른 것이므로 새로 세야 한다.
    expect(useSajuDaily.getState().markRecorded(오늘, 2)).toBe(2);
    expect(useSajuDaily.getState().markRecorded(오늘_시간넣음, 1)).toBe(1);
  });

  it("어제 많이 뽑았어도 오늘 첫 번호가 묻히지 않는다", () => {
    // 어제 5개를 보냈는데 오늘 개수를 이어서 세면 오늘 1개째가 "이미 보냈다"로 묻힌다.
    useSajuDaily.getState().markRecorded(어제, 5);
    useSajuDaily.getState().redraw(오늘);
    expect(useSajuDaily.getState().today(오늘).recordedCount).toBe(0);
    expect(useSajuDaily.getState().markRecorded(오늘, 2)).toBe(2);
  });
});

describe("뽑기 방식을 오갈 때", () => {
  const 재물 = `${오늘}|wealth`;
  const 귀인 = `${오늘}|noble`;

  it("다른 방식을 보고 돌아와도 회수가 남아 있다", () => {
    useSajuDaily.getState().redraw(재물);
    useSajuDaily.getState().redraw(재물);
    useSajuDaily.getState().redraw(귀인);
    expect(useSajuDaily.getState().today(재물).nth).toBe(2);
    expect(useSajuDaily.getState().today(귀인).nth).toBe(1);
  });

  it("돌아왔을 때 같은 번호를 또 세지 않는다", () => {
    expect(useSajuDaily.getState().markRecorded(재물, 1)).toBe(1);
    expect(useSajuDaily.getState().markRecorded(귀인, 1)).toBe(1);
    expect(useSajuDaily.getState().markRecorded(재물, 1)).toBe(0);
  });

  it("날이 바뀌면 어제 것은 저장분에서 사라진다", () => {
    useSajuDaily.getState().redraw(어제);
    useSajuDaily.getState().redraw(재물);
    expect(Object.keys(useSajuDaily.getState().scopes)).toEqual([재물]);
  });
});
