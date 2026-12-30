import type { Href } from "expo-router";

export interface MenuItem {
  key: string;
  emoji: string;
  label: string;
  /** 이름만 보고 뭔지 모르는 화면이 있다 - 한 줄 설명을 붙여야 눌러본다. */
  sub: string;
  href: Href;
}

// 더보기 목록과 홈 카드가 같이 쓴다. 홈에 무엇을 띄울지는 유저가 고른다(useHomeMenu).
//
// 순서는 2026-12-30 Firebase 실측이다. 사주·리포트·제외 뽑기가 12/24에야 공개돼서 28일 합계로는
// 불리하므로 12/25~12/29에 들어간 사람 수로 세웠고, 같으면 조회수로 갈랐다 -
// 지도 12명 · 생성기 12명 > 사주 10명 > 놓친당첨금 8명 · 회차현황 8명 > 리포트 5명 · 스피또 5명
// > 랭킹 4명 > 제외 3명 > 추첨기 2명. 즐겨찾기와 설정은 찾을 자리가 뻔한 맨 아래에 둔다.
// 표본이 31명이고 개발자 폰도 섞여 있으니, 다시 셀 때는 28일치가 쌓인 뒤에 본다.
//
// 지도는 원래 홈에만 있었다. 홈에서 뺄 수 있게 되면서 여기에도 있어야 길이 안 끊긴다.
export const MENU_ITEMS: readonly MenuItem[] = [
  { key: "map", emoji: "🗺️", label: "내 주변 명당", sub: "1등 나온 판매점 지도로 보기", href: "/map" },
  { key: "generator", emoji: "🎲", label: "번호 생성기", sub: "천재들의 한수 · 뽑아서 보관함에 저장", href: "/more/generator" },
  { key: "saju", emoji: "🔮", label: "내 사주 번호", sub: "생일로 오늘의 번호", href: "/more/saju" },
  { key: "replay", emoji: "💸", label: "놓친 당첨금", sub: "내 번호로 지난 회차 대입", href: "/replay" },
  { key: "stats", emoji: "📊", label: "회차별 당첨현황", sub: "지난 회차 골라서 조회", href: "/more/stats" },
  { key: "report", emoji: "📈", label: "내 번호 리포트", sub: "내 번호 × 회차 통계", href: "/more/report" },
  { key: "spitto", emoji: "🎫", label: "스피또 현황", sub: "남은 1등 · 지급 마감일", href: "/more/spitto" },
  { key: "ranking", emoji: "🏆", label: "명당 랭킹", sub: "1등 많이 나온 판매점 순위", href: "/ranking" },
  { key: "exclude", emoji: "🚫", label: "번호 제외 뽑기", sub: "뺄 번호 · 꼭 넣을 번호 직접 고르기", href: "/more/exclude" },
  { key: "machine", emoji: "🎱", label: "로또 추첨기", sub: "공이 굴러 나오는 번호 뽑기", href: "/more/machine" },
  { key: "favorites", emoji: "⭐", label: "즐겨찾기", sub: "저장해둔 판매점", href: "/more/favorites" },
  { key: "settings", emoji: "⚙️", label: "앱 설정", sub: "알림 · 스캔 설정", href: "/more/settings" },
];
