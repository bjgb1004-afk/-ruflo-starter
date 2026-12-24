/**
 * 방금 읽은 용지가 아직 카메라 앞에 그대로 있는지. 카메라는 같은 QR을 1초에도 여러 번 읽어
 * 주므로, 안 거르면 1.5초마다 진동과 "저장됨"이 되풀이된다(2026-12-25).
 *
 * 용지가 화면에서 사라진 지 잠깐(AWAY_MS) 지나야 새로 비춘 것으로 본다. 읽을 때마다 lastSeenAt을
 * 갱신해 주면, 계속 들고 있는 동안은 끝까지 걸러진다.
 */
const AWAY_MS = 2_500;

export interface LastScan {
  data: string;
  lastSeenAt: number;
}

export function isStillInFrame(last: LastScan | null, data: string, now: number): boolean {
  return last !== null && last.data === data && now - last.lastSeenAt < AWAY_MS;
}
