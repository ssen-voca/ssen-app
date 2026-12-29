import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors } from '../../theme';
import { AppText } from '../AppText';
import { Icon } from '../Icon';

export type Option = { value: string; label: string };
type Props = {
  weeks: Option[];
  days: Option[];
  week: string;
  day: string;
  onWeek: (value: string) => void;
  onDay: (value: string) => void;
  /** 전체 탭을 보일지(학습 탭은 숨긴다). */
  showAll?: boolean;
  /** 고른 탭에 밑줄을 그을지(학습 탭은 글자색만). */
  underline?: boolean;
  /** 학습 화면의 Week·Day 펼침 목록에 전체 선택지를 추가한다. */
  includeAllOption?: boolean;
};
type Kind = 'week' | 'day';

// 전체 · Week · Day 탭 줄. 고른 탭은 보라색 글자와 밑줄로 보인다.
// Week·Day는 눌러 펼친 목록에서 고르고, 고른 값이 탭 이름 자리에 나온다. 'all'은 고르지 않은 상태.
export function WeekDayFilter({ weeks, days, week, day, onWeek, onDay, showAll = true, underline = true, includeAllOption = false }: Props) {
  const [open, setOpen] = useState<Kind | null>(null);
  const weekLabel = weeks.find((o) => o.value === week)?.label ?? (includeAllOption && week === 'all' ? 'Week 전체' : undefined);
  const dayLabel = days.find((o) => o.value === day)?.label ?? (includeAllOption && day === 'all' && week !== 'all' && days.length > 0 ? 'Day 전체' : undefined);
  const choices = open === 'week' ? weeks : open === 'day' ? days : [];
  const options = open && includeAllOption ? [{ value: 'all', label: '전체' }, ...choices] : choices;
  const current = open === 'week' ? week : day;
  // Week·Day 목록을 펼치면 아직 고르기 전이어도 전체 탭은 꺼진다.
  const allActive = week === 'all' && !open;
  const pick = (value: string) => {
    if (open === 'week') onWeek(value);
    else onDay(value);
    setOpen(null);
  };

  const tab = (kind: Kind, title: string, picked: string | undefined, disabled = false) => {
    const active = !!picked || open === kind;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 선택${picked ? `: ${picked}` : ''}`}
        accessibilityState={{ expanded: open === kind, disabled }}
        disabled={disabled}
        onPress={() => setOpen(open === kind ? null : kind)}
        style={[styles.tab, active && underline && styles.tabActive]}
      >
        <AppText style={[styles.tabText, active && styles.tabTextActive]}>{picked ?? title}</AppText>
        <Icon name="chevronDown" size={14} color={active ? colors.accent : colors.muted} />
      </Pressable>
    );
  };

  return (
    <View>
      <View style={styles.row}>
        {showAll && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="전체 보기"
            accessibilityState={{ selected: allActive }}
            onPress={() => {
              setOpen(null);
              onWeek('all');
            }}
            style={[styles.tab, allActive && underline && styles.tabActive]}
          >
            <AppText style={[styles.tabText, allActive && styles.tabTextActive]}>전체</AppText>
          </Pressable>
        )}
        {tab('week', 'Week', weekLabel)}
        {tab('day', 'Day', dayLabel, week === 'all' || days.length === 0)}
      </View>
      {open && (
        // 선택지는 한 줄로 두고 옆으로 넘겨 고른다.
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="list"
          style={styles.options}
          contentContainerStyle={styles.optionsRow}
        >
          {options.map((o) => {
            const selected = o.value === current;
            return (
              <Pressable
                key={o.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => pick(o.value)}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <AppText style={[styles.optionText, selected && styles.optionTextSelected]}>{o.label}</AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 22 },
  // 밑줄은 탭 아래 2px 테두리. 고르지 않은 탭은 투명하게 두어 높이를 맞춘다.
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 40,
    paddingHorizontal: 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  tabTextActive: { color: colors.accent, fontWeight: '800' },
  options: { marginVertical: 10, flexGrow: 0 },
  optionsRow: { gap: 6 },
  option: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  optionText: { fontSize: 13, color: colors.text },
  optionTextSelected: { color: colors.accent, fontWeight: '800' },
});
