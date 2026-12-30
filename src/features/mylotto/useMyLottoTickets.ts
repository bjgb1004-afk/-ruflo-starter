import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { GameType } from "@/features/qr/parseLottoQr";
import type { WinRank } from "@/features/qr/checkWinnings";
import { logEvent } from "@/lib/analytics";

// 로또 한 게임(6자리)의 정가. "총 구매액"은 저장된 티켓 개수 × 이 값으로 계산한다
// (사용자가 직접 입력할 필요 없이 QR에서 게임 수만 알면 자동 산출 가능).
export const LOTTO_UNIT_PRICE = 1000;

export interface MyLottoTicket {
  id: string;
  // 한 번의 QR 스캔(=한 장의 로또 용지)으로 함께 저장된 게임들을 묶는 키. addTickets() 호출
  // 1회당 하나씩 발급되어 그 안의 모든 게임이 같은 groupId를 공유한다("5천원치 샀으면
  // 한번에 묶어달라"는 요구사항 - 같은 용지=같은 그룹). 이 필드가 생기기 전에 저장된
  // 기존 티켓은 groupId가 없을 수 있어, 화면에서는 id로 폴백해 각자 별도 그룹으로 취급한다.
  groupId?: string;
  drawNo: number;
  savedAt: string;
  numbers: number[];
  purchaseType: GameType | null;
  // 추첨 전(아직 draw_history에 결과가 없음)에는 checked=false, rank/prizeAmount는 확정 전.
  checked: boolean;
  rank: WinRank;
  prizeAmount: number;
  // 실제로 돈을 내고 산 것인지. QR 스캔만 true고, 생성기·놓친 당첨금·번호 직접 입력에서
  // 저장한 것은 false다(직접 입력은 2026-12-30부터). 섞어두면 안 산 번호까지 구매액에 들어가 수익률이 거짓이 된다.
  // 이 필드가 생기기 전에 저장된 티켓은 undefined인데, 그때는 스캔·직접입력이 주된 경로였으므로
  // 산 것으로 본다(isPurchased 참고).
  purchased?: boolean;
  // QR 스캔 시 원본으로 찍힌 동행복권 URL - 보관함에서도 "원본 확인" 링크를 열 수 있게 저장한다.
  // 이 필드가 생기기 전에 저장된 기존 티켓은 undefined라 그 카드에는 링크를 표시하지 않는다.
  qrUrl?: string;
}

// 이미 결과가 나온 회차를 스캔한 경우 저장 시점에 바로 checked/rank/prizeAmount를 채워 넣을 수
// 있도록 선택 필드로 둔다. 생략하면(추첨 전 저장) checked=false로 시작해 나중에 markChecked로 갱신한다.
export type NewTicketInput = Pick<MyLottoTicket, "drawNo" | "numbers" | "purchaseType"> &
  // purchased는 일부러 필수다. 기본값을 두면 새 저장 화면을 만들 때 조용히 빠져서
  // 안 산 번호가 다시 구매액에 섞인다 - 부르는 쪽이 매번 밝히게 한다.
  Required<Pick<MyLottoTicket, "purchased">> &
  Partial<Pick<MyLottoTicket, "checked" | "rank" | "prizeAmount" | "qrUrl">>;

/** 산 것으로 볼지. purchased가 없는 구버전 티켓은 산 것으로 센다. */
export function isPurchased(ticket: MyLottoTicket): boolean {
  return ticket.purchased !== false;
}

interface MyLottoState {
  tickets: Record<string, MyLottoTicket>;
  /**
   * 실제로 넣은 게임의 번호들을 돌려준다. 같은 회차·같은 번호는 건너뛰므로 inputs보다 짧을 수 있다.
   * 개수가 아니라 번호를 돌려주는 이유: 화면 문구에는 길이만 쓰지만, 생성 번호 집계
   * (recordGeneratedTickets)는 "이번에 새로 들어간 것"만 서버에 올려야 중복 집계를 피한다.
   */
  /**
   * source는 어느 화면에서 저장했는지(scan/generator/replay/entry). 집계에만 쓴다 -
   * 호출부마다 따로 기록하면 새 저장 경로가 생길 때 조용히 빠지므로 여기 한 곳에서 센다
   * (pushSubscription.ts·drawReminders.ts가 같은 이유로 세워둔 규칙이다).
   */
  addTickets: (inputs: NewTicketInput[], source?: string) => number[][];
  markChecked: (id: string, rank: WinRank, prizeAmount: number) => void;
  removeTicket: (id: string) => void;
  /** 여러 개를 한 번에 지운다. 하나씩 지우면 지울 때마다 저장하고 화면을 다시 그린다. */
  removeTickets: (ids: readonly string[]) => void;
  clearAll: () => void;
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * 2026-12-27에 1257회가 추첨 전에 1256회 번호로 잘못 채점됐다. 그때 찍힌 결과를 지워 진짜
 * 추첨 뒤에 다시 맞춰보게 한다. 번호와 구매 정보는 그대로 둔다.
 */
export function clearWrongRound1257(tickets: Record<string, MyLottoTicket>): Record<string, MyLottoTicket> {
  return Object.fromEntries(
    Object.entries(tickets).map(([id, t]) => [
      id,
      t.drawNo === 1257 && t.checked ? { ...t, checked: false, rank: null, prizeAmount: 0 } : t,
    ]),
  );
}

export const useMyLottoTickets = create<MyLottoState>()(
  persist(
    (set, get) => ({
      tickets: {},

      addTickets: (inputs, source = "unknown") => {
        const now = new Date().toISOString();
        const groupId = generateId();
        const next = { ...get().tickets };
        const keyOf = (drawNo: number, numbers: number[]) => `${drawNo}:${numbers.join(",")}`;

        // 같은 용지를 실수로 다시 스캔(리스캔 잠금 창 밖에서 재시도, 화면 재진입 후 재스캔)
        // 해도 중복 저장되지 않게 막는다. 가리는 기준은 번호가 아니라 **용지**다 - QR 원문에는
        // 그 용지만의 일련번호가 들어 있어 용지 한 장을 정확히 가리킨다.
        //
        // 번호로 가리면 같은 번호를 여러 장 산 사람의 게임이 사라진다. 2026-11-07 1249회에
        // 같은 번호 3장(3,000원)짜리 용지가 보관함에 1줄로 들어갔다 - 구매액이 1/3로,
        // 당첨됐다면 당첨금도 1/3로 보인다. 같은 번호를 여러 장 사는 건 흔한 구매 방식이다.
        const paperUrl = inputs[0]?.qrUrl;
        if (paperUrl && Object.values(next).some((t) => t.qrUrl === paperUrl)) return [];

        // 건너뛴 건 화면에서 알아야 한다. 안 그러면 두 번 누른 사람에게 "저장했어요"라고 거짓말한다.
        const added: number[][] = [];
        // 이번 호출에서 이미 "산 것으로 승격"에 쓴 줄. 같은 번호가 용지에 두 번 적혀 있으면
        // 두 번째는 승격 대상이 없으니 새 줄로 들어가야 한다.
        const consumed = new Set<string>();

        for (const input of inputs) {
          const key = keyOf(input.drawNo, input.numbers);

          // 저장만 해뒀던 번호를 나중에 실제로 사서 스캔한 경우. 그냥 새로 넣으면 같은 번호가
          // "안 산 것"과 "산 것"으로 두 줄 보이고, 건너뛰면 영원히 구매액에서 빠진다 -
          // 있던 줄을 산 것으로 올려준다.
          if (input.purchased) {
            const upgradeId = Object.keys(next).find((id) => {
              const t = next[id];
              return !!t && !consumed.has(id) && t.purchased === false && keyOf(t.drawNo, t.numbers) === key;
            });
            if (upgradeId) {
              const previous = next[upgradeId]!;
              consumed.add(upgradeId);
              next[upgradeId] = {
                ...previous,
                purchased: true,
                purchaseType: input.purchaseType,
                qrUrl: input.qrUrl ?? previous.qrUrl,
              };
              added.push(input.numbers);
              continue;
            }
          }

          // 용지를 모르는 경로(번호 직접 입력, 생성기에서 "이 번호 저장")는 지금까지처럼
          // 번호로 가린다 - 복사본이 쌓이면 구매액과 성적 통계만 부풀려진다. 용지를 아는
          // 스캔은 위에서 용지 단위로 이미 걸렀으므로 여기서 또 가리지 않는다.
          if (!input.qrUrl && Object.values(next).some((t) => keyOf(t.drawNo, t.numbers) === key)) {
            continue;
          }

          const id = generateId();
          next[id] = {
            ...input,
            id,
            groupId,
            savedAt: now,
            checked: input.checked ?? false,
            rank: input.rank ?? null,
            prizeAmount: input.prizeAmount ?? 0,
          };
          added.push(input.numbers);
        }
        set({ tickets: next });
        // 실제로 들어간 게 있을 때만 센다 - 중복 저장을 누른 것까지 세면 저장률이 부푼다.
        if (added.length > 0) logEvent("number_save", { source, count: added.length });
        return added;
      },

      markChecked: (id, rank, prizeAmount) => {
        const current = get().tickets[id];
        if (!current) return;
        set({
          tickets: { ...get().tickets, [id]: { ...current, checked: true, rank, prizeAmount } },
        });
      },

      removeTicket: (id) => {
        const next = { ...get().tickets };
        delete next[id];
        set({ tickets: next });
      },

      removeTickets: (ids) => {
        const next = { ...get().tickets };
        for (const id of ids) delete next[id];
        set({ tickets: next });
      },

      clearAll: () => {
        set({ tickets: {} });
      },
    }),
    {
      name: "my-lotto-tickets",
      storage: createJSONStorage(() => AsyncStorage),
      // 버전 없이는 필드 이름/모양이 바뀌는 미래 변경이 기존 사용자의 저장된 실제 티켓
      // 데이터를 마이그레이션 없이 그대로 읽어버려 크래시나 조용한 데이터 손상으로 이어진다.
      // 지금 형태를 1로 고정해두고, 다음 스키마 변경부터는 반드시 version을 올리고
      // migrate()로 변환 경로를 명시한다.
      version: 2,
      migrate: (persisted, version) => {
        const state = persisted as MyLottoState;
        return version < 2 ? { ...state, tickets: clearWrongRound1257(state.tickets ?? {}) } : state;
      },
    },
  ),
);
