// 이 앱의 Play 스토어 주소. 한 곳에만 둔다 - 업데이트 안내·설정의 "별점 남기기"가
// 누르는 주소와, 공유 글에 적어 보내는 주소가 같아야 한다.

/** 기기 안에서 버튼으로 누를 때. 스토어 앱이 바로 열린다. */
export const PLAY_STORE_URL = "market://details?id=com.gzc.lottomap";

/**
 * 남에게 보낼 때 쓰는 주소. `market://`은 카카오톡·문자에서 링크로 안 걸려서
 * 받은 사람이 누를 수 없다.
 */
export const PLAY_STORE_WEB_URL =
  "https://play.google.com/store/apps/details?id=com.gzc.lottomap";

/**
 * 공유 글 끝에 붙이는 설치 링크 한 줄.
 *
 * **왜 반드시 붙이나**: 링크가 없으면 받은 사람이 앱을 까는 길은 스토어에서 "복권명당"을
 * 직접 검색하는 것뿐이다. 그런데 2026-12-06 확인 결과 우리 앱은 "로또", "로또 당첨확인",
 * "로또 판매점" 검색에 아예 안 잡히고 "복권명당"으로만 1위인데, 그 단어를 검색하는 사람이
 * 없다. 즉 링크를 빼면 공유를 아무리 많이 해도 설치로 이어지지 않는다.
 * 공유는 스토어 순위에 기대지 않는 유일한 유입 경로라서 이 한 줄이 통로 전체다.
 */
export const INSTALL_LINK_LINE = `▶ 복권명당 받기: ${PLAY_STORE_WEB_URL}`;
