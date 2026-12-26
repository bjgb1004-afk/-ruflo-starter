import { isFreshNotice } from "./UpdatePopup";

jest.mock("@/features/notices/api/noticesApi", () => ({ getRecentNotices: jest.fn() }));

it("최근 공지만 저절로 뜨고, 내려간 공지 뒤의 옛 소식은 안 뜬다", () => {
  const now = Date.parse("2026-12-28T00:00:00Z");
  expect(isFreshNotice("2026-12-26T12:47:53.279924", now)).toBe(true);
  expect(isFreshNotice("2026-11-18T13:38:35.180237", now)).toBe(false);
});
