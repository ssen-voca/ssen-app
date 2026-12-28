import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { searchSchools, type School } from '../api/schools';
import { colors, fonts } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

type Props = { initial: string; onPick: (school: string) => void; onClose: () => void };
type Result = { query: string; schools: School[] } | { query: string; failed: true };

// 학교 이름 일부로 검색해서 고른다. 목록에 없으면(예: 예전에 직접 적어 가입한 학교) 입력한 그대로 쓸 수 있다.
export function SchoolSearch({ initial, onPick, onClose }: Props) {
  const [query, setQuery] = useState(initial);
  const [result, setResult] = useState<Result>();
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchSchools(trimmed, controller.signal).then(
        (schools) => setResult({ query: trimmed, schools }),
        () => !controller.signal.aborted && setResult({ query: trimmed, failed: true }),
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const current = result?.query === trimmed ? result : undefined;
  const loading = trimmed.length >= 2 && !current;

  return (
    <View>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="학교 검색 닫기" onPress={onClose} hitSlop={8} style={styles.back}>
          <AppText style={styles.backText}>←</AppText>
        </Pressable>
        <AppText role="heading" style={styles.title}>
          학교 검색
        </AppText>
      </View>
      <View style={styles.inputBox}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          autoFocus
          autoComplete="off"
          autoCorrect={false}
          value={query}
          onChangeText={setQuery}
          placeholder="학교 이름을 입력해 주세요"
          placeholderTextColor="#b9b6c4"
          accessibilityLabel="학교 이름 검색"
          style={styles.input}
        />
      </View>

      {loading && <ActivityIndicator color={colors.accent} style={styles.spinner} />}
      {current && 'failed' in current && <AppText style={styles.notice}>학교 목록을 불러오지 못했어요.</AppText>}
      {current && 'schools' in current && current.schools.length === 0 && <AppText style={styles.notice}>검색 결과가 없어요.</AppText>}

      <View style={styles.list}>
        {current &&
          'schools' in current &&
          current.schools.map((school) => (
            <Pressable key={school.code} accessibilityRole="button" accessibilityLabel={`${school.name} 고르기`} onPress={() => onPick(school.name)} style={styles.row}>
              <AppText style={styles.name}>{school.name}</AppText>
              <AppText style={styles.meta}>{[school.kind, school.region].filter(Boolean).join(' · ')}</AppText>
            </Pressable>
          ))}
        {current && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${trimmed} 그대로 쓰기`} onPress={() => onPick(trimmed)} style={styles.row}>
            <AppText style={styles.direct}>목록에 없어요 · ‘{trimmed}’ 그대로 쓰기</AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, columnGap: 8 },
  back: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 20 },
  title: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '700' },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    columnGap: 8,
  },
  input: { flex: 1, minWidth: 0, height: '100%', color: colors.text, fontFamily: fonts.body, fontSize: 14, outlineWidth: 0, outlineStyle: 'solid' },
  notice: { marginTop: 14, marginLeft: 2, color: colors.muted, fontSize: 12.5 },
  spinner: { marginTop: 20 },
  list: { marginTop: 10 },
  row: { paddingVertical: 13, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { fontSize: 14.5, fontWeight: '700' },
  meta: { marginTop: 3, color: colors.muted, fontSize: 12 },
  direct: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
