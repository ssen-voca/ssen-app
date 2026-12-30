import { useBookmarks } from '../bookmarks/BookmarksContext';
import { useAuth } from '../auth/AuthContext';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { WeekDayFilter } from '../components/wordbook/WeekDayFilter';
import { ExampleBlock } from '../components/study/ExampleBlock';
import { MeaningRow } from '../components/study/MeaningRow';
import { startStudy, studyList, studyReducer, swipeDirection, wheelStep, wordNumber } from '../data/study';
import { useBookView } from '../data/BookViewContext';
import { searchWords } from '../data/filter';
import { useWords } from '../data/WordsContext';
import { dayTabs, effectiveChapter, weekTabs } from '../data/wordList';
import { colors, fonts, isNarrow } from '../theme';

const TRANSLATION_HINT = '↖  해석을 꾹 누르면 맥락 뜻이 보여요';

function StudyEmpty() {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <AppText style={styles.emptyIconText}>▤</AppText>
      </View>
      <AppText role="heading" style={styles.emptyTitle}>
        아직 학습할 단어가 없어요
      </AppText>
      <AppText style={styles.emptyText}>단어를 추가하면 이곳에서 한 장씩 공부할 수 있어요.</AppText>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/add')} style={styles.emptyButton}>
        <AppText style={styles.emptyButtonText}>단어 추가하기</AppText>
      </Pressable>
    </View>
  );
}

export default function StudyScreen() {
  const { ready, words: localWords, prefs } = useWords();
  const saved = useBookmarks();
  const { user } = useAuth();
  const words = user ? saved.words : localWords;
  const { word: wordParam, source: sourceParam } = useLocalSearchParams<{ word?: string | string[]; source?: string }>();
  const source = sourceParam === 'myvoca' ? 'myvoca' : 'wordbook';
  const wordId = typeof wordParam === 'string' ? wordParam : undefined;
  if (!ready || (user && saved.loading)) return <View style={styles.screen} />;
  // 쿼리나 학습 범위(Week)가 바뀌면 처음부터 다시 시작한다.
  return <StudyBody key={`${source}:${wordId ?? 'all'}:${effectiveChapter(words, prefs.activeChapter)}`} wordId={wordId} source={source} />;
}

function StudyBody({ wordId, source }: { wordId?: string; source: 'wordbook' | 'myvoca' }) {
  const { words: localWords, prefs } = useWords();
  const { user } = useAuth();
  const saved = useBookmarks();
  const toast = useToast();
  const words = user ? saved.words : localWords;
  const myView = useBookView()?.my;
  // Keep this visit's deck stable when removing a bookmark on the current card.
  const [bookmarkIds] = useState(() => [...saved.ids]);
  const sourceWords = useMemo(() => {
    if (source !== 'myvoca') return words;
    const scoped = searchWords(words.filter(word => bookmarkIds.includes(word.id)), '', myView?.chapter ?? 'all');
    const requestedDay = myView?.day ?? 'all';
    const selectedDay = dayTabs(scoped).some(tab => tab.value === requestedDay) ? requestedDay : 'all';
    return searchWords(scoped, myView?.query ?? '', 'all').filter(word => selectedDay === 'all' || word.day === selectedDay);
  }, [words, source, bookmarkIds, myView?.chapter, myView?.day, myView?.query]);
  const [pickedChapter, setPickedChapter] = useState<string>();
  const chapter = pickedChapter ?? effectiveChapter(words, prefs.activeChapter);
  const [pickedDay, setPickedDay] = useState('all');
  const { list: weekList, start: weekStart, scope } = useMemo(() => studyList(sourceWords, pickedChapter === undefined ? wordId : undefined, chapter, source, bookmarkIds), [sourceWords, wordId, chapter, source, pickedChapter, bookmarkIds]);
  // Day는 고른 Week 안에서만 고른다.
  const days = useMemo(() => (scope === 'all' ? [] : dayTabs(weekList)), [scope, weekList]);
  const day = days.some((tab) => tab.value === pickedDay) ? pickedDay : 'all';
  const list = useMemo(() => (day === 'all' ? weekList : weekList.filter((word) => word.day === day)), [weekList, day]);
  const start = day === 'all' ? weekStart : 0;
  const total = list.length;
  const [state, dispatch] = useReducer(studyReducer, start, startStudy);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const wheelRef = useRef<View>(null);
  const lastWheel = useRef(0);
  const lastSwipe = useRef(0);
  const layoutHeight = useRef(0);
  const contentHeight = useRef(0);
  const overflows = useRef(false);

  const move = useCallback(
    (step: number) => {
      if (total < 2) return;
      dispatch({ type: 'move', step, length: total });
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [total],
  );

  const contentPan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-20, 20])
        .failOffsetY([-20, 20])
        .onEnd((event) => {
          const step = swipeDirection(event.translationX, event.translationY);
          if (step !== 0) {
            lastSwipe.current = Date.now();
            move(step);
          }
        }),
    [move],
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = wheelRef.current as unknown as HTMLElement | null;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      // 해석이 열려 있거나 내용이 화면보다 길어 스크롤이 필요하면 휠을 단어 넘기기로 가로채지 않는다.
      const result = wheelStep({
        deltaY: event.deltaY,
        locked: state.translationOpen || overflows.current,
        length: total,
        now: Date.now(),
        lastWheel: lastWheel.current,
      });
      if (!result.consume) return;
      event.preventDefault();
      lastWheel.current = result.lastWheel;
      if (result.step !== 0) move(result.step);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [move, state.translationOpen, total]);

  const updateOverflow = () => {
    overflows.current = contentHeight.current > layoutHeight.current + 1;
  };

  const toggleTranslation = () => {
    // 마우스 드래그로 넘긴 직후에 이어지는 클릭은 예문 토글로 세지 않는다.
    if (Date.now() - lastSwipe.current < 100) return;
    dispatch({ type: 'toggleTranslation' });
  };

  const pickWeek = (value: string) => {
    if (value === scope && day === 'all') return;
    setPickedChapter(value);
    setPickedDay('all');
    dispatch({ type: 'reset' });
  };

  const pickDay = (value: string) => {
    if (value === day) return;
    setPickedDay(value);
    dispatch({ type: 'reset' });
  };

  const index = state.index >= total ? 0 : state.index;
  const word = list[index];
  const bookmarked = word ? saved.ids.includes(word.id) : false;
  const bookmarkPending = word ? saved.pending.has(word.id) : false;
  const pad = width >= 621 ? 24 : 20;
  const narrow = isNarrow(width);
  const wordSize = Math.min(40, Math.max(32, width * 0.09));
  const wordStyle = { fontSize: wordSize, lineHeight: wordSize * 1.12, letterSpacing: -0.025 * wordSize };
  const hint = total > 0 && state.translationOpen ? TRANSLATION_HINT : '';

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: 16 + insets.top, paddingHorizontal: pad }}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="단어장으로 돌아가기"
            // Slot 라우트의 뒤로가기 기록은 진입한 단어장과 다를 수 있어 출처로 돌아간다.
            onPress={() => router.replace(source === 'myvoca' ? '/my-voca' : '/')}
            style={styles.back}
          >
            <Icon name="back" size={26} color={colors.text} />
          </Pressable>
          <View style={styles.filter}>
            {source !== 'myvoca' && (
              <WeekDayFilter weeks={weekTabs(words)} days={days} week={scope} day={day} onWeek={pickWeek} onDay={pickDay} showAll={false} underline={false} includeAllOption />
            )}
          </View>
          {word && <AppText accessibilityLabel="단어 번호" style={styles.count}>{`No. ${wordNumber(word, words)}`}</AppText>}
        </View>
        {source !== 'myvoca' && (
          <View style={styles.progress}>
            <View style={[styles.progressFill, { width: `${total ? ((index + 1) / total) * 100 : 0}%` }]} />
          </View>
        )}
      </View>

      <GestureDetector gesture={contentPan} touchAction="pan-y">
        <View style={styles.contentArea}>
          <View ref={wheelRef} style={styles.contentArea}>
            <ScrollView
              ref={scrollRef}
              style={styles.scroll}
              contentContainerStyle={[styles.content, { paddingHorizontal: pad }]}
              onLayout={(event) => {
                layoutHeight.current = event.nativeEvent.layout.height;
                updateOverflow();
              }}
              onContentSizeChange={(_, height) => {
                contentHeight.current = height;
                updateOverflow();
              }}
            >
              {!word ? (
                <StudyEmpty />
              ) : (
                <View key={word.id} style={styles.expanded}>
                  <View style={styles.card}>
                    <AppText style={[styles.cardWord, wordStyle]}>{word.word}</AppText>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={bookmarked ? '북마크 해제' : 'MY VOCA에 저장'}
                      accessibilityState={{ selected: bookmarked, disabled: bookmarkPending, busy: bookmarkPending }}
                      disabled={bookmarkPending}
                      onPress={() => saved.toggle(word.id).catch(error => toast(error instanceof Error ? error.message : '북마크를 변경하지 못했어요'))}
                      style={[styles.bookmark, bookmarkPending && styles.bookmarkPending]}
                    >
                      <Icon name={bookmarked ? 'starFilled' : 'star'} size={24} color={bookmarked ? '#4a2c91' : colors.muted} />
                    </Pressable>
                  </View>
                  <View style={styles.meaningHeading}>
                    <AppText style={styles.meaningHeadingTitle}>뜻</AppText>
                  </View>
                  <View style={styles.meanings}>
                    {word.meanings.map((meaning, i) => (
                      <MeaningRow key={i} number={i + 1} meaning={meaning} synonyms={word.synonyms[i] ?? ''} pos={word.partsOfSpeech?.[i]} />
                    ))}
                  </View>
                  <View style={styles.example}>
                    <ExampleBlock word={word} open={state.translationOpen} onToggle={toggleTranslation} />
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </GestureDetector>

      <View style={[styles.footer, { paddingHorizontal: pad, paddingBottom: 23 + insets.bottom }]}>
        <AppText style={[styles.footerText, narrow && styles.footerTextNarrow]}>{total > 1 ? '' : '선택한 단어 학습'}</AppText>
        <AppText style={[styles.footerText, styles.footerHint, narrow && styles.footerTextNarrow]}>{hint}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  // 칩 목록이 펼쳐지면 아래로 길어지므로 뒤로가기·쪽수는 칩 줄 높이에 맞춰 위에 둔다.
  toolbar: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 42 },
  // 박스 없이 얇은 꺾쇠만 둔다. 누르는 영역은 34px 그대로.
  back: { width: 34, height: 34, marginTop: 3, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  filter: { flex: 1, minWidth: 0, marginLeft: 8 },
  count: { marginTop: 11, color: '#6f6c80', fontSize: 12, fontWeight: '700' },
  progress: { height: 4, marginTop: 14, borderRadius: 5, overflow: 'hidden', backgroundColor: '#e7e5df' },
  progressFill: { height: 4, borderRadius: 5, backgroundColor: colors.accent },
  contentArea: { flex: 1, minHeight: 0 },
  scroll: { flex: 1 },
  content: { paddingBottom: 18 },
  expanded: { paddingTop: 18, paddingBottom: 24 },
  card: {
    width: '100%',
    minHeight: 130,
    padding: 20,
    borderWidth: 1,
    borderColor: '#eeeae4',
    borderRadius: 20,
    backgroundColor: colors.surface,
    boxShadow: '0 12px 24px rgba(40, 36, 60, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardWord: { maxWidth: '100%', paddingHorizontal: 28, fontFamily: fonts.serif, fontWeight: '700', textAlign: 'center' },
  bookmark: { position: 'absolute', top: 6, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bookmarkPending: { opacity: 0.5 },
  meaningHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 20,
    marginBottom: 10,
  },
  meaningHeadingTitle: { fontSize: 13, fontWeight: '700' },
  meanings: { gap: 9 },
  example: { marginTop: 16 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingTop: 10 },
  footerText: { color: '#8d8a99', fontSize: 10 },
  footerTextNarrow: { fontSize: 9 },
  footerHint: { flexShrink: 1, color: colors.accent, textAlign: 'right' },
  empty: { alignItems: 'center', paddingTop: 170, paddingHorizontal: 15 },
  emptyIcon: {
    width: 54,
    height: 54,
    marginBottom: 15,
    borderRadius: 17,
    backgroundColor: '#ebe5f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconText: { color: colors.accent, fontSize: 25 },
  emptyTitle: { marginBottom: 8, fontSize: 19, fontWeight: '700' },
  emptyText: { marginVertical: 13, color: colors.muted, fontSize: 13, textAlign: 'center' },
  emptyButton: { marginTop: 12, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, backgroundColor: colors.accent },
  emptyButtonText: { color: '#fff', fontWeight: '700' },
});
