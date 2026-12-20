import { useSajuDaily } from "./useSajuDaily";

// 날짜가 넘어갈 때 비우는 자리가 세 군데(today/redraw/markRecorded)라 한 군데만
// 빠뜨려도 "어제 회수를 이어받는다"거나 "오늘 집계를 영영 못 보낸다"가 된다.

const 어제 = "2026-12-19";
const 오늘 = "2026-12-20";

beforeEach(() => {
  useSajuDaily.setState({ dateKey: "", nth: 0, recordedCount: 0 });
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

  it("어제 많이 뽑았어도 오늘 첫 번호가 묻히지 않는다", () => {
    // 어제 5개를 보냈는데 오늘 개수를 이어서 세면 오늘 1개째가 "이미 보냈다"로 묻힌다.
    useSajuDaily.getState().markRecorded(어제, 5);
    useSajuDaily.getState().redraw(오늘);
    expect(useSajuDaily.getState().today(오늘).recordedCount).toBe(0);
    expect(useSajuDaily.getState().markRecorded(오늘, 2)).toBe(2);
  });
});
