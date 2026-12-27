import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LottoBall } from "@/components/LottoBall";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { DetailGate } from "./DetailGate";
import { PERIODS, type CompareRow, type GameCheck, type NumberStats } from "../numberStats";

// 내 번호 리포트의 숫자 표들. 세는 일은 numberStats.ts가 끝냈고 여기는 보여주기만 한다.
//
// 막대는 View 너비로 그린다(SVG 없음). 비교표의 모든 줄은 "나 / 실제" 두 막대와 두 숫자를
// 같이 준다 - 막대만 있으면 "얼마나"를 못 읽고 숫자만 있으면 한눈에 안 들어온다.

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
const num = (v: number | null, digits = 1) => (v === null ? "-" : v.toFixed(digits));

/** 처음에 펼쳐 보일 번호 수. 나머지는 버튼으로 연다. */
const NUMBER_PREVIEW = 10;
/** 이보다 게임이 적으면 비율이 게임 하나에 크게 흔들린다. */
const SMALL_SAMPLE = 10;

export function NumberStatsCards({
  drawNo,
  stats,
  period,
  onPeriodChange,
  afterChecks,
}: {
  /** 몇 회차 리포트인지. 아래쪽 비교표를 여는 기준이다. */
  drawNo: number;
  stats: NumberStats;
  period: number;
  onPeriodChange: (period: number) => void;
  /** 실제 성적과 "넣을 게임" 다음, 비교표 앞에 끼울 카드. */
  afterChecks?: ReactNode;
}) {
  const actualLabel = `실제 ${stats.periodRounds.toLocaleString()}회`;

  return (
    <>
      <RecordCard stats={stats} />
      <ChecksCard stats={stats} />
      {afterChecks}

      <View style={styles.card}>
        <Text style={styles.cardLabel}>비교할 기간</Text>
        <View style={styles.chipRow}>
          {PERIODS.map((p) => {
            const on = p.value === period;
            return (
              <Pressable
                key={p.label}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => onPeriodChange(p.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={on ? styles.chipTextOn : styles.chipText}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>아래 표의 &quot;실제&quot;와 &quot;기간&quot; 숫자가 이 기간으로 바뀌어요.</Text>
        {stats.totalGames < SMALL_SAMPLE && (
          <Text style={styles.note}>
            지금은 {stats.totalGames}게임뿐이라 한 게임만 더 저장해도 비율이 크게 움직여요.
          </Text>
        )}
      </View>

      <NumbersCard stats={stats} />

      <DetailGate drawNo={drawNo}>
      <Card label="여섯 개를 더한 값">
        <Text style={styles.big}>
          내 평균 {num(stats.sum.mine.average)} <Text style={styles.bigSub}>/ 실제 평균 {num(stats.sum.actualAverage)}</Text>
        </Text>
        <Text style={styles.note}>
          내 게임은 {stats.sum.mine.min}~{stats.sum.mine.max} 사이예요.
        </Text>
        <CompareTable rows={stats.sumRows} actualLabel={actualLabel} unit="게임" />
      </Card>

      <Card label="홀짝 (홀수 : 짝수)">
        <CompareTable rows={stats.oddRows} actualLabel={actualLabel} unit="게임" />
      </Card>

      <Card label="저고 (1~22 : 23~45)">
        <CompareTable rows={stats.lowRows} actualLabel={actualLabel} unit="게임" />
      </Card>

      <Card label="구간">
        <CompareTable rows={stats.sectorRows} actualLabel={actualLabel} unit="개" />
        <Text style={styles.note}>기준은 그 칸에 든 번호 개수예요. 41~45는 번호가 5개라 11.1%예요.</Text>
      </Card>

      <Card label="끝수">
        <CompareTable rows={stats.endingRows} actualLabel={actualLabel} unit="개" />
        <Text style={styles.note}>끝수 0과 6~9는 번호가 4개, 1~5는 5개예요.</Text>
      </Card>

      <Card label="조합의 짜임">
        <TableHead cells={["", "나", actualLabel]} />
        <TableLine
          cells={[
            "연속 번호가 든 게임",
            `${pct(stats.consecutive.mineRatio)} (${stats.consecutive.mine}게임)`,
            pct(stats.consecutive.actualRatio),
          ]}
        />
        <TableLine cells={["평균 이월수", `${num(stats.carried.mine, 2)}개`, `${num(stats.carried.actual, 2)}개`]} />
        <TableLine cells={["평균 AC값", num(stats.ac.mine, 1), num(stats.ac.actual, 1)]} />
        <Text style={styles.note}>
          이월수는 바로 앞 회차 당첨번호와 겹치는 개수예요. AC값은 번호 사이 간격이 얼마나 다양한지를 0~10으로
          나타내요.
        </Text>
      </Card>

      <PairsCard stats={stats} />
      </DetailGate>
    </>
  );
}

function Card({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      {children}
    </View>
  );
}

// ---------- 성적 ----------

function RecordCard({ stats }: { stats: NumberStats }) {
  const { record } = stats;
  if (record.checkedGames === 0) {
    return (
      <Card label="내 게임 성적">
        <Text style={styles.body}>아직 추첨이 끝난 게임이 없어요. 토요일 추첨 뒤에 여기에 성적이 쌓여요.</Text>
      </Card>
    );
  }
  const wins = ([1, 2, 3, 4, 5] as const).filter((r) => record.rankCounts[r] > 0);

  return (
    <Card label="내 게임 성적">
      <View style={styles.tiles}>
        <Tile label="추첨 끝난 게임" value={`${record.checkedGames}`} />
        <Tile label="5등 이상" value={`${record.wonGames}`} sub={pct(record.wonGames / record.checkedGames)} />
        <Tile label="평균 일치" value={num(record.averageMatch, 2)} sub="기준 0.80개" />
        <Tile
          label="최고 일치"
          value={`${record.bestMatch}개`}
          sub={record.bestRound === null ? undefined : `${record.bestRound}회`}
        />
      </View>
      {wins.length > 0 && (
        <Text style={styles.body}>{wins.map((r) => `${r}등 ${record.rankCounts[r]}번`).join(" · ")}</Text>
      )}

      <TableHead cells={["맞은 개수", "내 게임", "내 비율", "기준"]} />
      {record.rows.map((r) => (
        <TableLine
          key={r.matchCount}
          cells={[
            `${r.matchCount}개`,
            `${r.games}게임`,
            pct(r.ratio),
            // 5·6개는 소수점 한 자리로 적으면 0.0%가 되어 "없는 일"처럼 보인다.
            r.baseline < 0.001 ? `${(r.baseline * 100).toFixed(5)}%` : pct(r.baseline),
          ]}
          strong={r.matchCount >= 3 && r.games > 0}
        />
      ))}
      <Text style={styles.note}>기준은 아무 번호나 한 게임 넣었을 때의 비율이에요.</Text>
    </Card>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
      {sub !== undefined && <Text style={styles.tileSub}>{sub}</Text>}
    </View>
  );
}

// ---------- 게임별 점검 ----------

function ChecksCard({ stats }: { stats: NumberStats }) {
  const { checks } = stats;
  return (
    <Card label={checks.upcoming ? `${checks.drawNo}회에 넣을 내 게임` : `마지막으로 넣은 ${checks.drawNo}회 게임`}>
      {checks.games.map((g) => (
        <CheckLine key={g.numbers.join(",")} game={g} totalRounds={stats.totalRounds} />
      ))}
      {checks.total > checks.games.length && (
        <Text style={styles.note}>
          {checks.total}게임 중 앞의 {checks.games.length}게임만 보여드려요.
        </Text>
      )}
    </Card>
  );
}

function CheckLine({ game, totalRounds }: { game: GameCheck; totalRounds: number }) {
  const past = ([1, 2, 3, 4, 5] as const).filter((r) => game.pastRanks[r] > 0);
  return (
    <View style={styles.check}>
      <View style={styles.balls}>
        {game.numbers.map((n) => (
          <LottoBall key={n} number={n} size="xs" />
        ))}
      </View>
      <Text style={styles.body}>
        합 {game.sum} · 홀짝 {game.odd}:{6 - game.odd} · 저고 {game.low}:{6 - game.low} · AC {game.ac} · 이월{" "}
        {game.carried}개{game.consecutivePairs > 0 ? ` · 연속 ${game.consecutivePairs}쌍` : ""}
      </Text>
      <Text style={styles.note}>
        지난 {totalRounds.toLocaleString()}회에 넣었다면{" "}
        {past.length > 0 ? past.map((r) => `${r}등 ${game.pastRanks[r]}번`).join(" · ") : "5등 이상은 없었어요"}
      </Text>
    </View>
  );
}

// ---------- 번호별 성적표 ----------

function NumbersCard({ stats }: { stats: NumberStats }) {
  const [open, setOpen] = useState(false);
  const rows = open ? stats.numbers : stats.numbers.slice(0, NUMBER_PREVIEW);
  const total = stats.numbers.length;

  return (
    <Card label="번호별 성적표">
      <Text style={styles.note}>
        내가 많이 고른 순서예요. {stats.periodRounds.toLocaleString()}회 동안 번호 하나가 나올 평균은{" "}
        {num(stats.periodExpected)}번이에요.
      </Text>
      <View style={[styles.tableRow, styles.tableHead]}>
        <Text style={[styles.th, styles.colBall]}>번호</Text>
        <Text style={[styles.th, styles.col]}>내 선택</Text>
        <Text style={[styles.th, styles.col]}>기간 출현</Text>
        <Text style={[styles.th, styles.col]}>전체(순위)</Text>
        <Text style={[styles.th, styles.col]}>안 나온 지</Text>
        <Text style={[styles.th, styles.col]}>간격 평균/최장</Text>
      </View>
      {rows.map((r) => (
        <View key={r.number} style={styles.tableRow}>
          <View style={styles.colBall}>
            <LottoBall number={r.number} size="xs" />
          </View>
          <Text style={[styles.td, styles.col]}>
            {r.myCount}번{"\n"}
            <Text style={styles.tdSub}>{pct(r.myRatio, 0)}</Text>
          </Text>
          <Text style={[styles.td, styles.col]}>{r.periodCount}번</Text>
          <Text style={[styles.td, styles.col]}>
            {r.totalCount}번{"\n"}
            <Text style={styles.tdSub}>{r.totalRank}위</Text>
          </Text>
          <Text style={[styles.td, styles.col]}>{r.roundsSince === 0 ? "지난 회차" : `${r.roundsSince}회`}</Text>
          <Text style={[styles.td, styles.col]}>
            {num(r.averageGap)}
            {"\n"}
            <Text style={styles.tdSub}>{r.maxGap === null ? "-" : `${r.maxGap}회`}</Text>
          </Text>
        </View>
      ))}
      {total > NUMBER_PREVIEW && (
        <Pressable style={styles.more} onPress={() => setOpen((v) => !v)} accessibilityRole="button">
          <Text style={styles.moreText}>{open ? "접기" : `내 번호 ${total}개 전부 보기`}</Text>
        </Pressable>
      )}
    </Card>
  );
}

// ---------- 자주 묶은 번호 ----------

function PairsCard({ stats }: { stats: NumberStats }) {
  if (stats.pairs.length === 0) return null;
  return (
    <Card label="내가 자주 묶은 두 번호">
      <TableHead cells={["번호", "내가 묶은 횟수", "실제 같이 나온 회차"]} />
      {stats.pairs.map((p) => (
        <TableLine
          key={`${p.a}-${p.b}`}
          cells={[`${p.a} · ${p.b}`, `${p.myCount}게임`, `${p.together}번`]}
        />
      ))}
      <Text style={styles.note}>
        전체 {stats.totalRounds.toLocaleString()}회에서 아무 두 번호가 같이 나온 평균은 {num(stats.pairExpected)}번이에요.
      </Text>
    </Card>
  );
}

// ---------- 표 조각 ----------

function CompareTable({
  rows,
  actualLabel,
  unit,
}: {
  rows: readonly CompareRow[];
  actualLabel: string;
  unit: string;
}) {
  // 나도 실제도 0인 칸은 뺀다. 0:6처럼 양끝 칸이 줄만 차지한다.
  const shown = rows.filter((r) => r.mine > 0 || r.actualRatio > 0);
  const max = Math.max(...shown.map((r) => Math.max(r.mineRatio, r.actualRatio)), 0.01);
  const hasBaseline = shown.some((r) => r.baseline !== undefined);

  return (
    <>
      <View style={styles.legend}>
        <View style={[styles.dot, styles.barMine]} />
        <Text style={styles.legendText}>나</Text>
        <View style={[styles.dot, styles.barActual]} />
        <Text style={styles.legendText}>
          {actualLabel}
          {hasBaseline ? " (괄호는 기준)" : ""}
        </Text>
      </View>
      {shown.map((r) => (
        <View key={r.label} style={styles.compareRow}>
          <Text style={styles.compareLabel}>{r.label}</Text>
          <View style={styles.bars}>
            <Bar ratio={r.mineRatio / max} mine text={`${pct(r.mineRatio)} · ${r.mine}${unit}`} />
            <Bar
              ratio={r.actualRatio / max}
              text={`${pct(r.actualRatio)}${r.baseline === undefined ? "" : ` (${pct(r.baseline)})`}`}
            />
          </View>
        </View>
      ))}
    </>
  );
}

function Bar({ ratio, text, mine = false }: { ratio: number; text: string; mine?: boolean }) {
  return (
    <View style={styles.barLine}>
      <View style={styles.barTrack}>
        {/* 0이면 막대를 그리지 않는다 - 최소 너비를 주면 "조금은 있다"로 보인다. */}
        {ratio > 0 && (
          <View style={[styles.bar, mine ? styles.barMine : styles.barActual, { width: `${ratio * 100}%` }]} />
        )}
      </View>
      <Text style={[styles.barText, mine && styles.barTextMine]}>{text}</Text>
    </View>
  );
}

function TableHead({ cells }: { cells: readonly string[] }) {
  return (
    <View style={[styles.tableRow, styles.tableHead]}>
      {cells.map((c, i) => (
        <Text key={i} style={[styles.th, styles.col, i === 0 && styles.left]}>
          {c}
        </Text>
      ))}
    </View>
  );
}

function TableLine({ cells, strong = false }: { cells: readonly string[]; strong?: boolean }) {
  return (
    <View style={styles.tableRow}>
      {cells.map((c, i) => (
        <Text key={i} style={[styles.td, styles.col, i === 0 && styles.left, strong && styles.tdStrong]}>
          {c}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  cardLabel: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  body: { fontSize: 13, lineHeight: 20, color: colors.textPrimary },
  note: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  big: { fontSize: 18, fontWeight: "700", color: colors.textPrimary, marginTop: spacing.xs },
  bigSub: { fontSize: 13, fontWeight: "400", color: colors.textSecondary },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6 },

  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.xs },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextOn: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },

  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginVertical: spacing.xs },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  tileLabel: { fontSize: 12, color: colors.textSecondary },
  tileValue: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  tileSub: { fontSize: 12, color: colors.textSecondary },

  check: { gap: 4, paddingVertical: spacing.sm },

  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 5, gap: 4 },
  tableHead: { borderBottomWidth: 1, borderBottomColor: colors.border, marginTop: spacing.xs },
  th: { fontSize: 11, lineHeight: 15, color: colors.textSecondary },
  td: { fontSize: 13, lineHeight: 18, color: colors.textPrimary },
  tdSub: { fontSize: 11, color: colors.textSecondary },
  tdStrong: { fontWeight: "700" },
  col: { flex: 1, textAlign: "right" },
  left: { textAlign: "left" },
  colBall: { width: 30 },

  legend: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.xs },
  legendText: { fontSize: 11, color: colors.textSecondary, marginRight: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 3 },
  compareRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 4 },
  compareLabel: { width: 60, fontSize: 12, color: colors.textPrimary },
  bars: { flex: 1, gap: 2 },
  barLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  barTrack: { flex: 1, height: 9 },
  bar: { height: 9, borderRadius: 3 },
  barMine: { backgroundColor: colors.primary },
  barActual: { backgroundColor: colors.silver },
  barText: { width: 100, fontSize: 11, color: colors.textSecondary },
  barTextMine: { fontWeight: "700", color: colors.textPrimary },

  more: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  moreText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
});
