// 최신 회차 당첨번호(미러)와 1·2등 배출 판매점(동행복권 공식 경로)을 수집해 draw_history에
// upsert하고, 1등 구매방식(자동/수동)을 draw_first_prize_methods에 반영한다.
//
// 실행: npm run ingest:draws (GitHub Actions sync-data.yml에서 매일 1회 자동 실행)
import { supabaseAdmin } from "./lib/supabaseAdmin";
import { fetchBackupDraw, isDrawnResult } from "./lib/backupDraw";
import { normalizeMirrorDraw, prizeColumns, type MirrorDrawResponse, type NormalizedDraw } from "./lib/mirrorDraw";
import {
  fetchWinStoreRecords,
  resolveWinStores,
  syncFirstPrizeMethods,
  type ResolvedWinStores,
} from "./lib/winStoreResolver";
import { buildGrid, type StoreGridIndex } from "./lib/storeMatcher";
import { loadAllStores } from "./lib/loadStores";

// 당첨번호는 동행복권 구 경로(common.do?method=getLottoNumber)가 2026-09-26 재실측에서도
// 302로 홈으로 튕겨(UA·Referer·세션쿠키를 다 붙여도 동일) 여전히 못 쓴다. 대신 매주 자동
// 갱신되는 오픈소스 미러(smok95/lotto)를 쓴다 - 당첨번호, 보너스, 1~5등 배당까지 한 번의
// 요청으로 모두 준다. 배출점은 개편으로 열린 공식 경로를 쓰므로(lib/dhlotteryWinStores.ts)
// "공식은 전부 막혔다"로 뭉뚱그리면 안 된다 - 막힌 건 이 당첨번호 경로다.
const MIRROR_ENDPOINT = "https://raw.githubusercontent.com/smok95/lotto/master/results/";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function nowKst(): Date {
  return new Date(Date.now() + KST_OFFSET_MS);
}

// 추첨(토 20:35)~미러 갱신(실측 20:49경) 사이의 "발표 직후" 창. 이 창 밖(평소 안전망
// 3시 cron 등)에서는 신규 회차가 있을 수 없으니 기다릴 이유가 없다.
function isDrawAnnouncementWindow(): boolean {
  const kst = nowKst();
  const day = kst.getUTCDay(); // 6 = 토요일
  const hour = kst.getUTCHours();
  const minute = kst.getUTCMinutes();
  return day === 6 && ((hour === 20 && minute >= 30) || (hour === 21 && minute <= 30));
}

// 배당(1~3등 금액)은 당첨번호보다 늦게 확정된다 - 번호 발표 직후가 아니라 추첨일 밤 내내
// 기다릴 수 있어야 한다. 번호 대기 창(위)보다 넓게 잡는 이유다.
function isDrawNight(): boolean {
  const kst = nowKst();
  return kst.getUTCDay() === 6 && kst.getUTCHours() >= 20;
}

const MIRROR_POLL_INTERVAL_MS = 20_000;
const MIRROR_POLL_MAX_ATTEMPTS = 30; // 20초 * 30회 = 최대 10분 대기

// GitHub Actions의 schedule cron은 정시 실행을 보장하지 않는다(공식 문서에 명시된 best-effort
// 동작, 20:50 단발 실행이 통째로 스킵된 적도 실측으로 확인됨). 그래서 "여러 시각에 나눠
// 재시도"만으로는 특정 실행이 운 좋게 미러 갱신 시점(20:49경)과 겹치길 바라는 구조가 되어
// 9시를 넘기는 경우가 있었다. 발표 직후 창 안에서는 실행이 뜬 그 자리에서 미러가 올라올
// 때까지 최대 10분 기다리게 해, 어느 cron이 걸리든 그 실행 하나로 끝낼 수 있게 한다.
async function fetchDrawWaitingForAnnouncement(drwNo: number): Promise<NormalizedDraw | null> {
  const draw = await fetchLatestDraw(drwNo);
  if (draw || !isDrawAnnouncementWindow()) return draw;

  console.log(`⏳ 회차 ${drwNo} 발표 대기 중(발표 직후 창) - 최대 10분 재시도...`);
  for (let attempt = 1; attempt <= MIRROR_POLL_MAX_ATTEMPTS; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, MIRROR_POLL_INTERVAL_MS));
    const retried = await fetchLatestDraw(drwNo);
    if (retried) {
      console.log(`  ✅ ${(attempt * MIRROR_POLL_INTERVAL_MS) / 1000}초 대기 후 발표 확인`);
      return retried;
    }
  }
  console.log(`  ⏹️ 10분 대기 후에도 미발표 - 다음 실행에서 재시도`);
  return null;
}

// 아직 발표되지 않은 회차는 404 - null 반환으로 "여기까지가 최신"임을 알린다. 번호만 있고
// 배당이 아직 없는 회차는 draw.prizes가 null로 온다(lib/mirrorDraw.ts 참고).
async function fetchDrawFromMirror(drwNo: number): Promise<NormalizedDraw | null> {
  // 쿼리로 캐시를 비켜간다. raw.githubusercontent는 응답을 몇 분간 캐시하므로, 발표 직후
  // 20초 간격 폴링이 같은 구버전만 반복해 받으면 기다리는 의미가 없다.
  const res = await fetch(`${MIRROR_ENDPOINT}${drwNo}.json?t=${Date.now()}`);
  if (!res.ok) return null;
  return normalizeMirrorDraw((await res.json()) as MirrorDrawResponse);
}

// 이번 주 회차는 미러가 늦으면 예비 출처에서 받는다(lib/backupDraw.ts). 과거 회차 보정은
// 수백 건을 돌 수 있어 미러만 쓴다.
async function fetchLatestDraw(drwNo: number): Promise<NormalizedDraw | null> {
  const mirror = await fetchDrawFromMirror(drwNo);
  if (mirror?.prizes) return mirror;

  const backup = await fetchBackupDraw(drwNo);
  if (!backup) return mirror;
  const { data: previous, error } = await supabaseAdmin
    .from("draw_history")
    .select("winning_numbers, bonus_number")
    .eq("draw_no", drwNo - 1)
    .maybeSingle();
  if (error) throw error;
  if (!isDrawnResult(backup, previous && { numbers: previous.winning_numbers, bonus: previous.bonus_number })) {
    console.log(`  ⏳ 회차 ${drwNo}: 예비 출처가 아직 지난 회차 번호를 보여준다 - 쓰지 않는다`);
    return mirror;
  }
  if (mirror && [...mirror.numbers, mirror.bnusNo].join() !== [...backup.numbers, backup.bnusNo].join()) {
    console.warn(`  ⚠️ 회차 ${drwNo}: 두 출처의 번호가 달라 예비 출처를 쓰지 않는다`);
    return mirror;
  }
  console.log(`  🛟 회차 ${drwNo}: 예비 출처에서 받음`);
  return backup;
}

// 당첨번호는 먼저, 배당은 곧. 이 둘을 한 번에 기다리지 않는 게 핵심이다 - 번호를 배당까지
// 기다렸다 저장하면 유저가 제일 먼저 보고 싶은 번호가 늦어진다. 번호는 위에서 바로 저장하고,
// 배당은 이 함수가 채운다.
//
// 왜 "다음 실행"에 안 맡기는가: 예약 실행(cron)은 몇 시간씩 밀리고 토요일 밤 실행은 통째로
// 스킵된 적도 있다(1250회 실측: 토요일 cron 8개가 전부 안 떴고, 실제로 돈 건 앱오픈 트리거
// 하나였다). 그러니 "지금 돌고 있는 이 실행"이 추첨일 밤엔 끝까지 기다리는 게 가장 빠르다.
async function fillLatestPrizes(): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("draw_history")
    .select("draw_no, first_prize_amount_per_win")
    .order("draw_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.first_prize_amount_per_win !== null) return;

  // 추첨일 밤에만 기다린다. 그 외 시각엔 이미 올라와 있는 것만 가져오고 바로 넘어간다
  // (과거 회차는 backfillPrizeAmounts가 맡는다).
  const maxAttempts = isDrawNight() ? MIRROR_POLL_MAX_ATTEMPTS : 1;
  console.log("");
  console.log(
    `💰 회차 ${data.draw_no} 배당 채우기` +
      (maxAttempts > 1 ? ` (아직이면 20초 간격으로 최대 ${(MIRROR_POLL_INTERVAL_MS * maxAttempts) / 60_000}분 대기)` : ""),
  );

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const draw = await fetchLatestDraw(data.draw_no);
    if (draw?.prizes) {
      const { error: updateError } = await supabaseAdmin
        .from("draw_history")
        .update(prizeColumns(draw.prizes))
        .eq("draw_no", data.draw_no);
      if (updateError) {
        console.error(`   ❌ 배당 저장 실패: ${updateError.message}`);
        return;
      }
      const waited = ((attempt - 1) * MIRROR_POLL_INTERVAL_MS) / 1000;
      console.log(
        `   ✅ 1등 ${draw.prizes.firstPrizeWinnerCount}명 / ` +
          `${draw.prizes.firstPrizeAmountPerWin.toLocaleString("ko-KR")}원` +
          (waited > 0 ? ` (${waited}초 대기)` : " (즉시)"),
      );
      return;
    }
    if (attempt < maxAttempts) await new Promise((resolve) => setTimeout(resolve, MIRROR_POLL_INTERVAL_MS));
  }

  console.log("   미러에 아직 배당 없음 - 다음 실행(앱오픈 트리거 포함)에서 재시도");
}

// 배출점 조회·매칭은 과거 회차 재수집(rebuildWinStoresFromOfficial.ts)과 규칙이 같아야 해서
// lib/winStoreResolver.ts에 있다. 여기서는 그 실패가 당첨번호 저장을 막지 않게만 감싼다:
// 배출점 소스는 네트워크 오류/일시 장애가 실제로 나는데(1243회: lottorich `fetch failed`)
// 그게 upsert까지 막으면 draw_history에 회차 자체가 없어져 앱 보관함이 추첨 후에도
// "추첨 전"으로 남는다. 배출점은 없어도 되는 부가 정보이므로 빈 값으로 진행하고
// backfillPrizeStoreIds()가 다음 실행에서 채운다.
async function resolvePrizeStoresSafely(drwNo: number, index: StoreGridIndex): Promise<ResolvedWinStores> {
  try {
    const records = await fetchWinStoreRecords(drwNo);
    const resolved = resolveWinStores(records, index);
    if (resolved.unmatched > 0) {
      console.warn(`[draw ${drwNo}] 매장 매칭 실패(미등록/폐업 가능): ${resolved.unmatched}건`);
    }
    return resolved;
  } catch (error) {
    console.warn(
      `  ⚠️ 배출점 조회 실패(${error instanceof Error ? error.message : String(error)}) - ` +
        `당첨번호만 먼저 저장하고 다음 실행에서 배출점을 채운다`,
    );
    return { first: [], second: [], firstMethods: new Map(), unmatched: 0 };
  }
}

// 구매방식은 공식 경로에서만 오므로(lottorich 폴백엔 없음) 빈 결과일 때 건드리면 안 된다 -
// 기존 pyony.com 스크래핑(fetchPurchaseMethods.ts)으로 채워둔 과거 데이터를 지워버린다.
async function syncFirstPrizeMethodsIfAvailable(
  drwNo: number,
  firstMethods: ResolvedWinStores["firstMethods"],
): Promise<void> {
  if (firstMethods.size === 0) return;
  try {
    await syncFirstPrizeMethods(drwNo, firstMethods);
    console.log(`  🏷️ 1등 구매방식 ${firstMethods.size}건 반영`);
  } catch (error) {
    // 구매방식은 부가 정보다 - 실패해도 회차/배출점 수집을 중단시키지 않는다.
    console.error(`  ❌ ${error instanceof Error ? error.message : String(error)}`);
  }
}

// 배출점 소스는 추첨 직후 목록을 한 번에 다 올리지 않고 조금씩 채운다(1243회 실측:
// 22:45에 93건이던 게 15분 뒤 104건). 즉 추첨 당일 첫 수집은 거의 항상 부분 수집이고,
// 조회가 실패하면 0건이다. 메인 루프는 lastStoredDrawNo+1부터만 돌아 이미 저장된 회차를
// 다시 보지 않으므로, 이 보정이 없으면 그 부분/빈 상태가 영구히 굳는다.
//
// 언제까지 재시도할지: 당첨자 수만큼 배출점이 다 모일 때까지로 하면, 폐업/미등록으로
// stores에 영원히 매칭되지 않는 매장이 있어 끝나지 않는다. 그래서 "발표 후 RECHECK_DAYS
// 동안, 아직 당첨자 수보다 적으면 다시 조회"로 기간을 끊는다(안전망 cron이 매일 돌아 그
// 사이에 며칠치 재시도 기회가 있다).
// 2026-10-16: 3회차/8일은 너무 좁았다. 배출점이 당첨자 수보다 적은 회차가 447건 쌓여
// 있었고(1245회만 봐도 10명 중 8건), 8일이 지나면 그 회차는 영구히 그대로 굳는다. 재조회는
// 회차당 요청 1건이고 "늘어날 때만 반영"이라 안전하므로 창을 넓힌다. 1등에 인터넷 구매분이
// 섞인 회차는 배출점 수가 당첨자 수에 영원히 못 미치므로 이 창 안에서는 매번 다시 보지만,
// 그래도 그게 "모자란 채로 굳는 것"보다 낫다.
const RECHECK_DAYS = 60;
const RECENT_DRAWS_TO_RECHECK = 10;

async function backfillPrizeStoreIds(index: StoreGridIndex): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("draw_history")
    .select(
      "draw_no, draw_date, first_prize_winner_count, second_prize_winner_count, first_prize_store_ids, second_prize_store_ids",
    )
    .order("draw_no", { ascending: false })
    .limit(RECENT_DRAWS_TO_RECHECK);
  if (error) throw error;

  const cutoff = Date.now() - RECHECK_DAYS * 24 * 60 * 60 * 1000;

  for (const row of data ?? []) {
    if (new Date(row.draw_date).getTime() < cutoff) continue;

    const storedFirst = row.first_prize_store_ids?.length ?? 0;
    const storedSecond = row.second_prize_store_ids?.length ?? 0;
    const isComplete =
      storedFirst >= (row.first_prize_winner_count ?? 0) &&
      storedSecond >= (row.second_prize_winner_count ?? 0);
    if (isComplete) continue;

    const { first, second, firstMethods } = await resolvePrizeStoresSafely(row.draw_no, index);
    // 응답이 일시적으로 비거나 더 적게 오는 경우(장애/구조 변경)에 이미 저장된 배출점을
    // 덮어써 지우지 않는다. 합계로 비교하면 2등이 늘어난 만큼 1등이 줄어드는 교환이
    // 통과해버리므로(1등 배출점은 배너/랭킹의 핵심 데이터) 등수별로 각각 본다.
    const grew = first.length > storedFirst || second.length > storedSecond;
    const shrank = first.length < storedFirst || second.length < storedSecond;
    if (!grew || shrank) continue;

    const { error: updateError } = await supabaseAdmin
      .from("draw_history")
      .update({ first_prize_store_ids: first, second_prize_store_ids: second })
      .eq("draw_no", row.draw_no);
    if (updateError) {
      console.error(`  ❌ 회차 ${row.draw_no} 배출점 보정 실패: ${updateError.message}`);
      continue;
    }
    console.log(
      `  ♻️ 회차 ${row.draw_no} 배출점 보정: 1등 ${storedFirst}→${first.length}건 / 2등 ${storedSecond}→${second.length}건`,
    );
    await syncFirstPrizeMethodsIfAvailable(row.draw_no, firstMethods);
  }
}

// 메인 루프는 lastStoredDrawNo+1부터만 돌기 때문에, 금액이 비어 있는 상태로 한 번 저장된
// 회차는 영구히 비어 있었다. 실측(2026-10-12): 262~1245회 중 1등 1인당첨금이 채워진 회차는
// 1226~1244의 19건뿐이고, 1245회는 1~3등이 전부 비어 있었다. 그래서 "놓친 당첨금" 화면에
// 과거 1등 번호를 넣으면 1등이 0원으로 나왔다.
//
// 2·3등은 일회성 스크립트(scripts/backfillSecondPrizeAmount.ts / ThirdPrize)로 한 번
// 메웠지만, 그 방식은 다음에 또 빈 회차가 생기면 사람이 기억해서 다시 돌려야 한다. 그래서
// 보정을 수집 배치 안으로 넣는다 - 매일 돌면서 빈 회차를 스스로 메운다.
//
// 미러에 요청을 몰아넣지 않도록 한 번 실행에 PRIZE_BACKFILL_LIMIT회차까지만 처리한다
// (기본 300 = 약 40초). 과거치가 많이 남았으면 다음 실행에서 이어 받는다.
const PRIZE_BACKFILL_LIMIT = Number(process.env.PRIZE_BACKFILL_LIMIT ?? 300);
const PRIZE_BACKFILL_DELAY_MS = 120;

async function backfillPrizeAmounts(): Promise<void> {
  if (PRIZE_BACKFILL_LIMIT <= 0) return;

  // 1등 금액이 비어 있는 회차를 최신부터 메운다 - 사람들이 먼저 보는 쪽이 최근 회차다.
  const { data, error } = await supabaseAdmin
    .from("draw_history")
    .select("draw_no")
    .is("first_prize_amount_per_win", null)
    .order("draw_no", { ascending: false })
    .limit(PRIZE_BACKFILL_LIMIT);
  if (error) throw error;

  const targets = data ?? [];
  if (targets.length === 0) return;

  console.log("");
  console.log(`💰 1인 당첨금이 빈 회차 보정: ${targets.length}건 (최신부터)`);

  let filled = 0;
  let missing = 0;

  for (const { draw_no } of targets) {
    const draw = await fetchDrawFromMirror(draw_no);
    if (!draw?.prizes) {
      // 미러에도 아직 배당이 없는 회차(추첨 직후). 빈 값으로 덮어쓰지 않고 다음 실행에서
      // 다시 본다 - null을 써버리면 이미 채워진 회차를 지우는 사고가 난다.
      missing += 1;
      continue;
    }

    const { error: updateError } = await supabaseAdmin
      .from("draw_history")
      .update(prizeColumns(draw.prizes))
      .eq("draw_no", draw_no);
    if (updateError) {
      console.error(`  ❌ 회차 ${draw_no} 금액 보정 실패: ${updateError.message}`);
      continue;
    }
    filled += 1;
    await new Promise((resolve) => setTimeout(resolve, PRIZE_BACKFILL_DELAY_MS));
  }

  console.log(`   ✅ ${filled}건 보정${missing > 0 ? ` / 미러에 아직 배당 없음 ${missing}건` : ""}`);
}

// 메인 루프가 "마지막 저장 회차 다음"만 보므로 앞쪽 공백도 영구히 비어 있었다. 실측
// (2026-10-12): draw_history는 262회부터 시작하고 1~261회(2002~2007년)가 아예 없었다.
// 그래서 "놓친 당첨금"의 전체 구간이 실제로는 262회부터였고, 수학 분석의 후보도 미러 전체를
// 쓰는 스레드 자동화와 갈렸다.
//
// 뒤로도 메운다. 배출점(first/second_prize_store_ids)은 그 시절 소스가 없어 빈 배열로 둔다 -
// 당첨번호·배당은 미러에 다 있다.
const EARLY_BACKFILL_LIMIT = Number(process.env.EARLY_BACKFILL_LIMIT ?? 0);

async function backfillEarlyDraws(): Promise<void> {
  if (EARLY_BACKFILL_LIMIT <= 0) return;

  const { data, error } = await supabaseAdmin
    .from("draw_history")
    .select("draw_no")
    .order("draw_no", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const firstStored = data?.draw_no ?? 0;
  if (firstStored <= 1) return;

  console.log("");
  console.log(`⏪ 앞쪽 공백 보정: ${firstStored - 1}회 이하 (최대 ${EARLY_BACKFILL_LIMIT}건)`);

  let filled = 0;
  let missing = 0;

  for (let drwNo = firstStored - 1; drwNo >= 1 && filled + missing < EARLY_BACKFILL_LIMIT; drwNo--) {
    const draw = await fetchDrawFromMirror(drwNo);
    if (!draw?.prizes) {
      // 미러에 그 회차 파일이 없거나 배당이 비어 있다 - 건너뛰고 계속 내려간다.
      missing += 1;
      continue;
    }

    const { error: insertError } = await supabaseAdmin.from("draw_history").upsert(
      {
        draw_no: draw.drwNo,
        draw_date: draw.drwNoDate,
        winning_numbers: draw.numbers,
        bonus_number: draw.bnusNo,
        ...prizeColumns(draw.prizes),
        first_prize_store_ids: [],
        second_prize_store_ids: [],
      },
      { onConflict: "draw_no" },
    );
    if (insertError) {
      console.error(`  ❌ 회차 ${drwNo} 저장 실패: ${insertError.message}`);
      continue;
    }
    filled += 1;
    await new Promise((resolve) => setTimeout(resolve, PRIZE_BACKFILL_DELAY_MS));
  }

  console.log(`   ✅ ${filled}건 추가${missing > 0 ? ` / 미러에 없음 ${missing}건` : ""}`);
}

async function getLastStoredDrawNo(): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("draw_history")
    .select("draw_no")
    .order("draw_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.draw_no ?? 0;
}

async function main() {
  console.log("🚀 로또 당첨번호 자동 수집 시작...");
  console.log("");

  try {
    const lastDrawNo = await getLastStoredDrawNo();
    console.log(`📍 마지막 저장 회차: ${lastDrawNo || "없음"}`);

    console.log("🏪 stores 테이블 로드 중...");
    const stores = await loadAllStores();
    const storeIndex = buildGrid(stores);
    console.log(`   ${stores.length}개 매장 로드 완료`);
    console.log("");

    let inserted = 0;
    let failed = 0;

    // 최신 회차 번호를 미리 알 수 없으므로 다음 회차부터 순서대로 시도하다가
    // 아직 발표 안 된 회차(미러에 파일 없음 = null)를 만나면 멈춘다. 한 번 실행에
    // 최대 10회차까지만 처리해(정상적으론 매주 1개) 자동화가 오래 멈춰 있었던
    // 경우에도 무한정 돌지 않게 한다.
    for (let drwNo = lastDrawNo + 1; drwNo <= lastDrawNo + 10; drwNo++) {
      // 발표 대기(최대 10분)는 바로 다음 회차에만 의미가 있다 - 그 다음 회차는 같은 밤에
      // 나올 리 없으니 기다리면 그냥 시간 낭비다.
      const draw =
        drwNo === lastDrawNo + 1 ? await fetchDrawWaitingForAnnouncement(drwNo) : await fetchDrawFromMirror(drwNo);
      if (!draw) {
        console.log(`⏹️  회차 ${drwNo}: 아직 발표되지 않음 - 수집 종료`);
        break;
      }

      try {
        console.log(`📄 회차 ${draw.drwNo} (${draw.drwNoDate}): 당첨번호 ${draw.numbers.join("-")}+${draw.bnusNo}`);

        const {
          first: firstPrizeStoreIds,
          second: secondPrizeStoreIds,
          firstMethods,
        } = await resolvePrizeStoresSafely(draw.drwNo, storeIndex);

        console.log(`  • 1등 배출점: ${firstPrizeStoreIds.length}건, 2등 배출점: ${secondPrizeStoreIds.length}건`);

        // 배출점 소스는 예고 없이 응답 구조나 서비스 자체가 바뀔 수 있다(쓰던 fullayer.com이
        // 실제로 그래서 교체됐고, 공식 경로도 2026-09 개편으로 주소가 바뀐 것이다). 그렇게
        // 되면 조회 함수가 조용히 빈 배열만 반환해 "당첨자는 있는데 배출점 0건"이던 예전
        // DATA_GO_KR_API_KEY 문제가 티 안 나게 재발한다 - 당첨자 수(0보다 큼)와 매칭된
        // 배출점 수(0)가 어긋나면 명시적으로 경고해 GitHub Actions 로그에서 바로 눈에 띄게 한다.
        if ((draw.prizes?.firstPrizeWinnerCount ?? 0) > 0 && firstPrizeStoreIds.length === 0) {
          console.warn(
            `  ⚠️ 1등 당첨자가 ${draw.prizes!.firstPrizeWinnerCount}명인데 배출점이 0건입니다 - ` +
              `배출점 소스(공식/lottorich) 응답 구조가 바뀌었을 가능성이 있습니다. 확인 필요.`,
          );
        }

        // 배당이 아직 집계 전이면 배당 칸을 아예 안 보낸다(null로 덮어쓰지 않는다).
        // 당첨번호는 이 자리에서 바로 저장되고, 배당은 아래 fillLatestPrizes()가 채운다.
        const { error } = await supabaseAdmin.from("draw_history").upsert(
          {
            draw_no: draw.drwNo,
            draw_date: draw.drwNoDate,
            winning_numbers: draw.numbers,
            bonus_number: draw.bnusNo,
            ...(draw.prizes ? prizeColumns(draw.prizes) : {}),
            first_prize_store_ids: firstPrizeStoreIds,
            second_prize_store_ids: secondPrizeStoreIds,
          },
          { onConflict: "draw_no" },
        );

        if (error) {
          console.error(`  ❌ DB 저장 실패: ${error.message}`);
          failed += 1;
        } else {
          console.log(draw.prizes ? `  ✅ 저장 완료` : `  ✅ 당첨번호 저장 완료 (배당은 아직 집계 전)`);
          inserted += 1;
          // draw_first_prize_methods.draw_no가 draw_history를 참조하므로 회차 저장 뒤에 넣는다.
          await syncFirstPrizeMethodsIfAvailable(draw.drwNo, firstMethods);
        }
      } catch (error) {
        console.error(`❌ 회차 ${draw.drwNo} 처리 실패:`, error instanceof Error ? error.message : String(error));
        failed += 1;

        if (failed >= 3) {
          console.error("❌ 연속 3건 실패, 중단");
          break;
        }
      }
    }

    // 배당 채우기를 배출점 작업보다 먼저 한다. 앱 화면의 "집계 중..."을 지우는 게 배출점
    // 목록보다 급하고, 배출점 조회는 느리고 실패도 잦아서 뒤에 두는 게 안전하다
    // (같은 이유로 당첨 알림도 배출점 작업보다 앞으로 옮긴 적이 있다 - 커밋 00c227c).
    await fillLatestPrizes();

    await backfillPrizeStoreIds(storeIndex);
    await backfillPrizeAmounts();
    // 기본값 0이라 매일 돌는 배치에서는 아무 일도 하지 않는다. 공백을 메울 때만
    // EARLY_BACKFILL_LIMIT를 줘서 수동으로 돌린다 - 2002년까지 내려가는 건 한 번만 하면 된다.
    await backfillEarlyDraws();

    console.log("");
    console.log("✅ 완료!");
    console.log(`   저장: ${inserted}건 / 실패: ${failed}건`);

    // 지금까지는 저장 0건/실패 1건이어도 exit 0이라 GitHub Actions가 초록불로 끝났다
    // (1243회 누락이 며칠 묻힐 수 있던 이유). 회차 저장 실패는 실패로 드러낸다.
    if (failed > 0) process.exitCode = 1;
  } catch (error) {
    console.error("❌ 배치 실행 실패:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("❌ 예상치 못한 오류:", err);
  process.exit(1);
});
