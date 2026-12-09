// 보관함 티켓 개수가 "0 -> 1"로 바뀌는 순간(=번호를 생전 처음 저장한 순간)만 true.
// prevCount가 null이면 아직 기준점을 못 잡은 것(앱 막 켰을 때, 하이드레이션 전/직후)이라
// 무조건 false - 안 그러면 이미 번호를 여러 개 갖고 있던 기존 유저도 앱을 재실행할 때마다
// "처음 저장"으로 오인되어 모달이 또 뜬다.
export function shouldShowFirstSavePrompt(prevCount: number | null, nextCount: number): boolean {
  if (prevCount === null) return false;
  return prevCount === 0 && nextCount > 0;
}
