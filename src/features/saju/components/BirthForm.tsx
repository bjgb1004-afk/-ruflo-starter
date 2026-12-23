import { useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Dropdown } from "@/components/Dropdown";
import { colors, spacing, radius } from "@/constants/theme";
import type { BirthInput, Gender } from "../engine/chart";

// 생일을 받는 폼. **고르게만 한다 - 직접 적게 하지 않는다.**
// 글자로 받으면 "1990년"이나 "90" 같은 입력을 전부 막아야 하는데, 목록에서 고르면
// 잘못된 값이 애초에 안 들어온다(지역·회차 고를 때 쓰는 Dropdown을 그대로 쓴다).
//
// **태어난 시간은 모르는 사람이 많다.** 그래서 "모름"이 기본값이다. 엔진이 시간이 없으면
// 세 기둥(년·월·일)으로 보고 시주가 필요한 해석만 건너뛴다 - 빈칸으로 두거나 아무 시간이나
// 넣게 하는 것보다 정확하다.

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1930 + 1 }, (_, i) => THIS_YEAR - i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** 시간은 두 시간 단위(자시·축시…)로 받는다. 분까지 물어봐야 대부분 기억하지 못한다. */
const HOURS = [
  { hour: 0, label: "자시 (23:30~01:29)" },
  { hour: 2, label: "축시 (01:30~03:29)" },
  { hour: 4, label: "인시 (03:30~05:29)" },
  { hour: 6, label: "묘시 (05:30~07:29)" },
  { hour: 8, label: "진시 (07:30~09:29)" },
  { hour: 10, label: "사시 (09:30~11:29)" },
  { hour: 12, label: "오시 (11:30~13:29)" },
  { hour: 14, label: "미시 (13:30~15:29)" },
  { hour: 16, label: "신시 (15:30~17:29)" },
  { hour: 18, label: "유시 (17:30~19:29)" },
  { hour: 20, label: "술시 (19:30~21:29)" },
  { hour: 22, label: "해시 (21:30~23:29)" },
];

function Toggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      {options.map((o) => {
        const active = o === value;
        return (
          <Pressable
            key={o}
            style={[styles.toggle, active && styles.toggleActive]}
            onPress={() => onChange(o)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.toggleText, active && styles.toggleTextActive]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BirthForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = "내 번호 받기",
}: {
  initial?: BirthInput | null;
  onSubmit: (birth: BirthInput) => void;
  /** 고치러 들어온 경우에만 준다. 아무것도 안 바꾸고 원래 화면으로 돌아가는 버튼이 생긴다. */
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [calendar, setCalendar] = useState<"양력" | "음력">(initial?.calendar ?? "양력");
  const [gender, setGender] = useState<Gender>(initial?.gender ?? "남");
  const [year, setYear] = useState<number | null>(initial?.year ?? null);
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);
  const [day, setDay] = useState<number | null>(initial?.day ?? null);
  const [isLeapMonth, setIsLeapMonth] = useState(initial?.isLeapMonth ?? false);
  const [timeKnown, setTimeKnown] = useState(initial?.hour !== undefined);
  const [hour, setHour] = useState<number | null>(initial?.hour ?? null);

  const ready = year !== null && month !== null && day !== null && (!timeKnown || hour !== null);

  const submit = useCallback(() => {
    if (year === null || month === null || day === null) return;
    onSubmit({
      calendar,
      year,
      month,
      day,
      isLeapMonth: calendar === "음력" ? isLeapMonth : undefined,
      hour: timeKnown && hour !== null ? hour : undefined,
      minute: timeKnown && hour !== null ? 0 : undefined,
      gender,
    });
  }, [calendar, year, month, day, isLeapMonth, timeKnown, hour, gender, onSubmit]);

  const hourLabel = useMemo(() => HOURS.find((h) => h.hour === hour) ?? null, [hour]);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>달력</Text>
      <Toggle options={["양력", "음력"] as const} value={calendar} onChange={setCalendar} />

      {calendar === "음력" && (
        <Pressable
          style={styles.checkRow}
          onPress={() => setIsLeapMonth((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isLeapMonth }}
        >
          <Text style={styles.checkBox}>{isLeapMonth ? "☑" : "☐"}</Text>
          <Text style={styles.checkText}>윤달이에요</Text>
        </Pressable>
      )}

      <Text style={styles.label}>생년월일</Text>
      <View style={styles.dateRow}>
        <View style={styles.dateCell}>
          <Dropdown
            placeholder="년"
            value={year}
            options={YEARS}
            getKey={(y) => String(y)}
            getLabel={(y) => `${y}년`}
            onSelect={setYear}
          />
        </View>
        <View style={styles.dateCell}>
          <Dropdown
            placeholder="월"
            value={month}
            options={MONTHS}
            getKey={(m) => String(m)}
            getLabel={(m) => `${m}월`}
            onSelect={setMonth}
          />
        </View>
        <View style={styles.dateCell}>
          <Dropdown
            placeholder="일"
            value={day}
            options={DAYS}
            getKey={(d) => String(d)}
            getLabel={(d) => `${d}일`}
            onSelect={setDay}
          />
        </View>
      </View>

      <Text style={styles.label}>태어난 시간</Text>
      <Pressable
        style={styles.checkRow}
        onPress={() => setTimeKnown((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: !timeKnown }}
      >
        <Text style={styles.checkBox}>{timeKnown ? "☐" : "☑"}</Text>
        <Text style={styles.checkText}>시간을 몰라요</Text>
      </Pressable>
      {timeKnown ? (
        <Dropdown
          placeholder="태어난 시간"
          value={hourLabel}
          options={HOURS}
          getKey={(h) => String(h.hour)}
          getLabel={(h) => h.label}
          onSelect={(h) => setHour(h.hour)}
        />
      ) : (
        <Text style={styles.hint}>시간을 몰라도 괜찮아요. 년·월·일 세 기둥으로 봐요.</Text>
      )}

      <Text style={styles.label}>성별</Text>
      <Toggle options={["남", "여"] as const} value={gender} onChange={setGender} />

      <Pressable
        style={[styles.submit, !ready && styles.submitDisabled]}
        onPress={submit}
        disabled={!ready}
        accessibilityRole="button"
      >
        <Text style={styles.submitText}>{submitLabel}</Text>
      </Pressable>
      {onCancel && (
        <Pressable style={styles.cancel} onPress={onCancel} accessibilityRole="button">
          <Text style={styles.cancelText}>안 바꾸고 돌아가기</Text>
        </Pressable>
      )}

      <Text style={styles.privacy}>
        생일은 이 폰에만 저장되고 서버로 보내지 않아요. 번호는 폰 안에서 계산해요.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, marginTop: spacing.sm },
  toggleRow: { flexDirection: "row", gap: spacing.sm },
  toggle: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    backgroundColor: colors.background,
  },
  toggleActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  toggleText: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
  toggleTextActive: { color: colors.surface },
  dateRow: { flexDirection: "row", gap: spacing.sm },
  dateCell: { flex: 1 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  checkBox: { fontSize: 18, color: colors.primary },
  checkText: { fontSize: 14, color: colors.textSecondary },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  submit: {
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  submitDisabled: { opacity: 0.4 },
  submitText: { fontSize: 16, fontWeight: "700", color: colors.surface },
  cancel: { paddingVertical: spacing.md, alignItems: "center" },
  cancelText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  privacy: { fontSize: 11, color: colors.textMuted, lineHeight: 16, marginTop: spacing.xs },
});
