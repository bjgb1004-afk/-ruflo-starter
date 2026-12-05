import { supabase } from "@/lib/supabase";
import { displayStoreName } from "@/features/stores/utils/storeName";
import type { DrawHistory, StoreWinningRow } from "@/types/database.types";

// RecentDrawSummary(당첨번호/당첨금 표시)와 useAutoCheckTickets/scan.tsx(등수/당첨금
// 계산)가 공통으로 쓰는 필드만 선택한다. first_prize_store_ids는 getLatestFirstPrizeWinners가
// 이 함수 결과를 그대로 재사용하기 때문에 필요.
const DRAW_SUMMARY_COLUMNS =
  "draw_no, draw_date, winning_numbers, bonus_number, first_prize_winner_count, first_prize_amount_per_win, second_prize_amount_per_win, second_prize_winner_count, third_prize_amount_per_win, third_prize_winner_count, fourth_prize_winner_count, fifth_prize_winner_count, first_prize_store_ids";

export type DrawSummary = Pick<
  DrawHistory,
  | "draw_no"
  | "draw_date"
  | "winning_numbers"
  | "bonus_number"
  | "first_prize_winner_count"
  | "first_prize_amount_per_win"
  | "second_prize_amount_per_win"
  | "second_prize_winner_count"
  | "third_prize_amount_per_win"
  | "third_prize_winner_count"
  | "fourth_prize_winner_count"
  | "fifth_prize_winner_count"
  | "first_prize_store_ids"
>;

export async function getLatestDraw(): Promise<DrawSummary | null> {
  const { data, error } = await supabase
    .from("draw_history")
    .select(DRAW_SUMMARY_COLUMNS)
    .order("draw_no", { ascending: false })
    .limit(1)
    .maybeSingle()
    .returns<DrawSummary>();
  if (error) throw error;
  return data;
}

export async function getDrawByNo(drawNo: number): Promise<DrawSummary | null> {
  const { data, error } = await supabase
    .from("draw_history")
    .select(DRAW_SUMMARY_COLUMNS)
    .eq("draw_no", drawNo)
    .maybeSingle()
    .returns<DrawSummary>();
  if (error) throw error;
  return data;
}

// 보관함처럼 서로 다른 회차 티켓이 여러 개 쌓인 화면에서, 회차마다 별도 요청을 보내는 대신
// 한 번의 in() 쿼리로 가져온다.
export async function getDrawsByNos(drawNos: number[]): Promise<DrawSummary[]> {
  if (drawNos.length === 0) return [];
  const { data, error } = await supabase
    .from("draw_history")
    .select(DRAW_SUMMARY_COLUMNS)
    .in("draw_no", drawNos)
    .returns<DrawSummary[]>();
  if (error) throw error;
  return data ?? [];
}

export interface LatestWinnerStore {
  drawNo: number;
  drawDate: string;
  storeId: string;
  storeName: string;
}

// 홈 화면 배너용: 가장 최근 회차의 1등 배출점 중 하나를 이름과 함께 반환한다.
// (한 회차에 1등 배출점이 여러 곳일 수 있어 첫 번째만 사용, 여러 곳이면 "외 N곳" 문구로 처리)
export async function getLatestFirstPrizeWinners(): Promise<{
  drawNo: number;
  drawDate: string;
  stores: LatestWinnerStore[];
} | null> {
  const draw = await getLatestDraw();
  if (!draw || draw.first_prize_store_ids.length === 0) return null;

  // store_ranking_stats에 있는지로 한 번 더 걸러내던 예전 코드는, draw_history엔 이미
  // 확정된 배출점인데 refresh_store_ranking_stats() 배치가 아직 안 돌았거나(회차 수집 직후
  // 몇 초~몇 분의 간격) 매장 병합 직후처럼 그 테이블이 일시적으로 뒤처져 있으면 결과가
  // 통째로 비어버리는 버그였다 - "이번 회차 당첨매장 없음"과 구분이 안 됐다. 이 배너는
  // 매장 이름만 보여주면 되고 순위 데이터가 필요 없으니, stores 조회 결과를 그대로 쓴다.
  const { data: storeData, error: storeError } = await supabase
    .from("stores")
    .select("id, name, address")
    .in("id", draw.first_prize_store_ids)
    .returns<{ id: string; name: string; address: string }[]>();
  if (storeError) throw storeError;

  const stores: LatestWinnerStore[] = (storeData ?? []).map((s) => ({
    drawNo: draw.draw_no,
    drawDate: draw.draw_date,
    storeId: s.id,
    storeName: displayStoreName(s.name, s.address),
  }));

  return { drawNo: draw.draw_no, drawDate: draw.draw_date, stores };
}

export interface DrawWinnerStore {
  storeId: string;
  storeName: string;
  address: string | null;
  sido: string | null;
  // 이 회차에 이 가게가 배출한 당첨자 수. 한 가게가 같은 회차에 2장을 배출하면 2다
  // (draw_history의 배출점 배열에 같은 id가 장수만큼 들어 있다 - 그게 "1등 횟수"의 단위다).
  winnerCount: number;
  // pyony.com에서 매칭된 경우만 값이 있고, 매칭 안 되면 null(추정하지 않음). 2등은 소스 자체가
  // 없어 항상 null.
  purchaseType: PurchaseType | null;
}

export interface DrawWinnersDetail {
  drawNo: number;
  drawDate: string;
  firstPrizeStores: DrawWinnerStore[];
  secondPrizeStores: DrawWinnerStore[];
  // 1등 배출점 중 구매 방식이 확인된 곳만 집계(요약 카드용). 미확인 매장은 집계에서 제외한다.
  purchaseTypeSummary: Record<PurchaseType, number>;
}

export type PurchaseType = "자동" | "수동" | "반자동";

// 회차 상세(전체 배출업소 목록) 화면용: 1등/2등 배출점 전체를 주소까지 포함해 반환한다.
// 홈 배너는 "N곳 중 1곳"만 보여주지만, 이 화면은 limit/slice 없이 draw_history의
// first_prize_store_ids / second_prize_store_ids 전체를 그대로 조회한다.
export async function getDrawWinnersDetail(drawNo: number): Promise<DrawWinnersDetail | null> {
  const { data: draw, error: drawError } = await supabase
    .from("draw_history")
    .select("draw_no, draw_date, first_prize_store_ids, second_prize_store_ids")
    .eq("draw_no", drawNo)
    .maybeSingle()
    .returns<{
      draw_no: number;
      draw_date: string;
      first_prize_store_ids: string[];
      second_prize_store_ids: string[];
    }>();
  if (drawError) throw drawError;
  if (!draw) return null;

  const allIds = [...draw.first_prize_store_ids, ...draw.second_prize_store_ids];
  if (allIds.length === 0) {
    return {
      drawNo: draw.draw_no,
      drawDate: draw.draw_date,
      firstPrizeStores: [],
      secondPrizeStores: [],
      purchaseTypeSummary: { 자동: 0, 수동: 0, 반자동: 0 },
    };
  }

  const [{ data, error }, { data: methods, error: methodsError }] = await Promise.all([
    supabase
      .from("stores")
      .select("id, name, address, sido")
      .in("id", allIds)
      .returns<{ id: string; name: string; address: string | null; sido: string | null }[]>(),
    supabase
      .from("draw_first_prize_methods")
      .select("store_id, purchase_type")
      .eq("draw_no", drawNo)
      .returns<{ store_id: string; purchase_type: PurchaseType }[]>(),
  ]);
  if (error) throw error;
  if (methodsError) throw methodsError;

  const byId = new Map((data ?? []).map((s) => [s.id, s]));
  const methodByStoreId = new Map((methods ?? []).map((m) => [m.store_id, m.purchase_type]));
  // 같은 가게가 2장을 배출하면 배열에 id가 두 번 있다. 목록은 "곳" 단위로 보여주는 화면이라
  // 한 줄로 합치고, 몇 명인지는 winnerCount로 넘긴다.
  const toWinnerStores = (ids: string[]): DrawWinnerStore[] => {
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...counts].map(([id, winnerCount]) => {
      const s = byId.get(id);
      return {
        storeId: id,
        storeName: s?.name ?? "알 수 없음",
        address: s?.address ?? null,
        sido: s?.sido ?? null,
        winnerCount,
        purchaseType: methodByStoreId.get(id) ?? null,
      };
    });
  };

  const purchaseTypeSummary: Record<PurchaseType, number> = { 자동: 0, 수동: 0, 반자동: 0 };
  for (const type of methodByStoreId.values()) {
    purchaseTypeSummary[type]++;
  }

  return {
    drawNo: draw.draw_no,
    drawDate: draw.draw_date,
    firstPrizeStores: toWinnerStores(draw.first_prize_store_ids),
    secondPrizeStores: toWinnerStores(draw.second_prize_store_ids),
    purchaseTypeSummary,
  };
}

export interface FirstPrizePoint {
  storeId: string;
  latitude: number;
  longitude: number;
  sido: string | null;
}

export interface DrawHomeSummary {
  purchaseTypeSummary: Record<PurchaseType, number>;
  /** 이 회차 1등 배출점의 좌표. 홈이 "내 주변 N장"을 폰에서 직접 계산하는 데 쓴다. */
  firstPrizePoints: FirstPrizePoint[];
}

async function fetchFirstPrizePoints(storeIds: string[]): Promise<FirstPrizePoint[]> {
  // 같은 가게가 한 회차에 두 장을 배출하면 배열에 id가 두 번 들어 있다.
  const unique = [...new Set(storeIds)];
  if (unique.length === 0) return [];
  const { data, error } = await supabase
    .from("stores")
    .select("id, latitude, longitude, sido")
    .in("id", unique)
    .returns<{ id: string; latitude: number; longitude: number; sido: string | null }[]>();
  if (error) throw error;
  return (data ?? []).map((s) => ({
    storeId: s.id,
    latitude: s.latitude,
    longitude: s.longitude,
    sido: s.sido,
  }));
}

// 홈 전용 요약. 홈은 구매방식 숫자 세 개만 쓰는데 예전엔 getDrawWinnersDetail을 그대로
// 불러서 1·2등 배출점 83곳의 이름·주소까지 통째로 받았다 - 1252회 실측으로 한 번에
// 13.1KB였고 그중 실제로 쓰는 건 0.04KB였다(2026-12-06). 필요한 것만 받으면 1.4KB다.
// 회차 상세 화면은 이름·주소가 진짜로 필요하니 거기서는 getDrawWinnersDetail을 계속 쓴다.
//
// first_prize_store_ids를 인자로 받는 이유: 홈은 이미 getLatestDraw로 그 배열을 갖고 있다.
// 여기서 draw_history를 다시 읽으면 uuid 배열만 3.4KB를 또 받는다.
export async function getDrawHomeSummary(
  drawNo: number,
  firstPrizeStoreIds: string[],
): Promise<DrawHomeSummary> {
  const [methodsResult, firstPrizePoints] = await Promise.all([
    supabase
      .from("draw_first_prize_methods")
      .select("store_id, purchase_type")
      .eq("draw_no", drawNo)
      .returns<{ store_id: string; purchase_type: PurchaseType }[]>(),
    fetchFirstPrizePoints(firstPrizeStoreIds),
  ]);
  if (methodsResult.error) throw methodsResult.error;

  // 구매방식은 가게 단위로 한 번만 센다(getDrawWinnersDetail의 methodByStoreId와 같은 규칙).
  const methodByStoreId = new Map((methodsResult.data ?? []).map((m) => [m.store_id, m.purchase_type]));
  const purchaseTypeSummary: Record<PurchaseType, number> = { 자동: 0, 수동: 0, 반자동: 0 };
  for (const type of methodByStoreId.values()) purchaseTypeSummary[type]++;

  return { purchaseTypeSummary, firstPrizePoints };
}

export async function getWinningsByStore(storeId: string): Promise<StoreWinningRow[]> {
  const { data, error } = await (supabase
    .from("draw_history")
    .select("draw_no, draw_date, first_prize_store_ids, second_prize_store_ids") as any)
    .or(
      `first_prize_store_ids.cs.{${storeId}},second_prize_store_ids.cs.{${storeId}}`,
    )
    .order("draw_no", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    draw_no: row.draw_no,
    draw_date: row.draw_date,
    rank: row.first_prize_store_ids?.includes(storeId) ? 1 : 2,
  }));
}

// 판매점 상세 "최근 당첨 이력"용: 이 매장의 1등 당첨 회차별 구매 방식(자동/수동/반자동).
// pyony.com 매칭이 안 된 회차는 맵에 없음(추정하지 않고 UI에서 태그 자체를 숨김).
export async function getPurchaseMethodsForStore(storeId: string): Promise<Map<number, PurchaseType>> {
  const { data, error } = await supabase
    .from("draw_first_prize_methods")
    .select("draw_no, purchase_type")
    .eq("store_id", storeId)
    .returns<{ draw_no: number; purchase_type: PurchaseType }[]>();
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.draw_no, row.purchase_type]));
}

