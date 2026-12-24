// 새 업데이트를 받은 뒤 언제 앱을 다시 띄울지.
//
// 전에는 받자마자 무조건 다시 띄웠다. 앱을 켜고 QR을 찍거나 번호를 뽑는 중에 화면이 통째로
// 꺼졌다 켜졌고, 광고를 보던 중이면 보상도 사라진다(2026-12-25). 그래서 방해가 안 되는
// 두 순간에만 다시 띄운다. 둘 다 아니면 다음에 앱을 새로 켤 때 저절로 적용된다.

/** 켠 지 이만큼 안이고 아직 홈이면, 유저가 뭘 시작하기 전이다. */
const JUST_LAUNCHED_MS = 6_000;
/** 이만큼 자리를 비웠다 돌아왔으면 하던 일이 끝난 것으로 본다. 광고 한 편보다 훨씬 길다. */
const LONG_AWAY_MS = 5 * 60 * 1000;

export function canReloadAfterDownload(sinceLaunchMs: number, pathname: string): boolean {
  return pathname === "/" && sinceLaunchMs < JUST_LAUNCHED_MS;
}

export function canReloadOnReturn(awayMs: number): boolean {
  return awayMs >= LONG_AWAY_MS;
}
