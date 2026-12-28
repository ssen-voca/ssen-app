import { useBookmarks } from '../../bookmarks/BookmarksContext';
import { useAuth } from '../../auth/AuthContext';
import { useBookView } from '../../data/BookViewContext';
import { router } from 'expo-router';
import { useMemo } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type PressableStateCallbackType,
} from 'react-native';
import { AppText } from '../AppText';
import { MainScroll } from '../MainScroll';
import { useToast } from '../Toast';
import { MaskPanel } from '../wordbook/MaskPanel';
import { WeekDayFilter } from '../wordbook/WeekDayFilter';
import { DaySection } from '../wordbook/DaySection';
import { WordRow } from '../wordbook/WordRow';
import { searchWords } from '../../data/filter';
import { dayTabs, effectiveChapter, groupByChapter, weekTabs } from '../../data/wordList';
import { useWords } from '../../data/WordsContext';
import { colors } from '../../theme';

export default function WordbookScreen({ mine = false }: { mine?: boolean }) {
  const local = useWords();
  const saved = useBookmarks(); const { user } = useAuth();
  const { home, my, update } = useBookView(); const view = mine ? my : home;
  const words = user ? saved.words : local.words;
  const source = mine ? words.filter(w => saved.ids.includes(w.id)) : words;
  const { ready } = local;
  const prefs = mine ? view.prefs : local.prefs;
  const shown = mine ? view.shown : local.shown;
  const setPref: typeof local.setPref = (key, value) => mine ? update(true, { prefs: { ...prefs, [key]: value }, shown: {} }) : local.setPref(key, value);
  // 단어·뜻을 한꺼번에 보이게(켬) 또는 가리게(끔) 한다. MY VOCA는 두 값을 한 번에 바꿔야 앞의 변경이 사라지지 않는다.
  const toggleAllMasks = () => {
    const mask = !(prefs.maskWord || prefs.maskMeaning);
    if (mine) update(true, { prefs: { ...prefs, maskWord: mask, maskMeaning: mask }, shown: {} });
    else { local.setPref('maskWord', mask); local.setPref('maskMeaning', mask); }
  };
  const toast = useToast();
  const query = view.query;
  const chapter = mine ? view.chapter : effectiveChapter(words, prefs.activeChapter);
  // Day는 Week 안의 구분이라, Week를 하나 골랐을 때만 Day 탭을 보인다.
  const days = useMemo(() => (chapter === 'all' ? [] : dayTabs(searchWords(source, '', chapter))), [source, chapter]);
  // 고른 Day가 이 Week에 없으면(Week를 바꿨거나 단어가 빠짐) 전체로 본다.
  const day = days.some((tab) => tab.value === view.day) ? view.day : 'all';
  const list = useMemo(
    () => searchWords(source, query, chapter).filter((word) => day === 'all' || word.day === day),
    [source, query, chapter, day],
  );
  const groups = useMemo(() => groupByChapter(list), [list]);
  const toggles = <MaskPanel prefs={prefs} onToggle={key => setPref(key, !prefs[key])} onToggleAll={toggleAllMasks} />;
  const pickers = (
    <WeekDayFilter
      weeks={weekTabs(source)}
      days={days}
      week={chapter}
      day={day}
      onWeek={(next) => {
        update(mine, { chapter: next, day: 'all', shown: {} });
        if (!mine) { local.setPref('activeChapter', next); local.setShown({}); }
      }}
      onDay={(next) => update(mine, { day: next, shown: {} })}
    />
  );

  if (!ready || (user && saved.loading)) {
    return <MainScroll key="loading"><AppText>단어장을 불러오는 중이에요…</AppText></MainScroll>;
  }

  const searching = query.trim() !== '';

  return (
    <MainScroll key={mine ? 'myvoca' : 'wordbook'} initialY={view.scrollY} onScrollY={scrollY => update(mine, { scrollY })} stickyHeaderIndices={[0]}>
      <View style={styles.stickyOptions}>
      <View style={styles.hero}>
        <View style={styles.heroMain}>{pickers}</View>
      </View>

      {saved.loading && <AppText>단어장을 불러오는 중이에요…</AppText>}
      {!!saved.error && <Pressable accessibilityRole="button" onPress={saved.reload}><AppText>{saved.error} · 다시 시도</AppText></Pressable>}
      </View>

      {groups.length > 0 ? (
        groups.map((group, i) => (
          <DaySection key={group.chapter} chapter={group.chapter} count={group.words.length} aside={i === 0 ? toggles : undefined}>
            {group.words.map((word) => (
              <WordRow
                key={word.id}
                word={word}
                prefs={prefs}
                shown={shown}
                initialExpanded={view.expandedIds.includes(word.id)}
                onExpandedChange={expanded => update(mine, { expandedIds: expanded ? [...view.expandedIds, word.id] : view.expandedIds.filter(id => id !== word.id) })}
                onOpen={() => router.navigate({ pathname: '/study', params: { word: word.id, source: mine ? 'myvoca' : 'wordbook' } })}
                bookmarked={saved.ids.includes(word.id)}
                pending={saved.pending.has(word.id)}
                onBookmark={() => saved.toggle(word.id).catch(e => toast(e.message))}
              />
            ))}
          </DaySection>
        ))
      ) : (
        <View style={styles.empty}>
          {mine && !searching ? (
            <View style={styles.emptyIllustrationSlot}>
              <Image
                source={require('../../../assets/seulki-E.png')}
                resizeMode="contain"
                accessible={false}
                aria-hidden
                style={styles.emptyIllustration}
              />
            </View>
          ) : (
            <View style={styles.emptyIcon}>
              <AppText style={styles.emptyIconText}>Aa</AppText>
            </View>
          )}
          <AppText role="heading" style={styles.emptyTitle}>
            {searching ? '검색 결과가 없어요.' : mine ? (source.length === 0 ? '아직 저장한 단어가 없어요.' : '이 Week에 저장한 단어가 없어요.') : '단어장에 단어가 없어요'}
          </AppText>
          <AppText style={styles.emptyText}>
            {searching ? '다른 단어나 뜻으로 검색해 보세요.' : mine ? '홈에서 북마크를 눌러 나만의 단어장을 만들어 보세요.' : '직접 입력하거나 사진·엑셀 파일을 불러와 보세요.'}
          </AppText>
          {!searching && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate(mine ? '/' : '/add')}
              style={(state) => [
                styles.emptyButton,
                (state as PressableStateCallbackType & { hovered?: boolean }).hovered && styles.emptyButtonHover,
              ]}
            >
              <AppText style={styles.emptyButtonText}>{mine ? '홈으로 이동' : '첫 단어 추가하기'}</AppText>
            </Pressable>
          )}
        </View>
      )}
    </MainScroll>
  );
}

const styles = StyleSheet.create({
  // 탭 줄 아래 선은 화면 끝까지 닿게 하고, 고른 탭의 밑줄이 이 선 위에 얹힌다.
  stickyOptions: {
    backgroundColor: colors.bg,
    zIndex: 10,
    marginHorizontal: -18,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  hero: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 4,
    paddingHorizontal: 2,
  },
  heroMain: { flex: 1, minWidth: 0, zIndex: 20 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyIllustrationSlot: { width: 76, height: 100, marginBottom: 4 },
  emptyIllustration: { width: '100%', height: '100%', pointerEvents: 'none' },
  emptyIcon: {
    width: 64,
    height: 64,
    marginBottom: 16,
    borderRadius: 22,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconText: { color: colors.accent, fontWeight: '800' },
  emptyTitle: { marginBottom: 8, fontSize: 18, fontWeight: '700' },
  emptyText: { marginBottom: 20, color: colors.muted, fontSize: 14, textAlign: 'center' },
  emptyButton: {
    minHeight: 47,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonHover: { backgroundColor: colors.accentDark },
  emptyButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
