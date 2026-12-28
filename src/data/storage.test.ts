import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAMPLE_WORDS } from './samples';
import { DEFAULT_PREFS, PREFS_KEY, WORDS_KEY, loadPrefs, loadWords, savePrefs, saveWords } from './storage';

beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

describe('loadWords', () => {
  it('returns the samples without writing when the key is missing', async () => {
    expect(await loadWords()).toEqual({ words: SAMPLE_WORDS, persist: true });
    expect(await AsyncStorage.getItem(WORDS_KEY)).toBeNull();
  });

  it('normalizes stored words and drops unusable ones', async () => {
    await AsyncStorage.setItem(
      WORDS_KEY,
      JSON.stringify([
        { id: 'a', word: 'insight', meanings: ['통찰력'] },
        { id: 'b', word: '', meanings: ['빈 단어'] },
        { id: 'c', word: 'nothing', meanings: [] },
      ]),
    );
    const { words, persist } = await loadWords();
    expect(persist).toBe(true);
    expect(words.map((word) => word.id)).toEqual(['a']);
    expect(words[0].chapter).toBe('Week 1');
  });

  it('keeps an intentionally empty word list', async () => {
    await AsyncStorage.setItem(WORDS_KEY, '[]');
    expect(await loadWords()).toEqual({ words: [], persist: true });
  });

  it('keeps an empty list when every stored entry is invalid', async () => {
    await AsyncStorage.setItem(WORDS_KEY, JSON.stringify([{ id: 'b', word: '', meanings: [] }]));
    expect(await loadWords()).toEqual({ words: [], persist: true });
  });

  it('uses the samples without persisting when stored JSON is corrupt', async () => {
    await AsyncStorage.setItem(WORDS_KEY, '{not json');
    expect(await loadWords()).toEqual({ words: SAMPLE_WORDS, persist: false });
    expect(await AsyncStorage.getItem(WORDS_KEY)).toBe('{not json');
  });

  it('uses the samples without persisting when stored JSON is not an array', async () => {
    await AsyncStorage.setItem(WORDS_KEY, '{"a":1}');
    expect(await loadWords()).toEqual({ words: SAMPLE_WORDS, persist: false });
  });

  it('uses the samples without persisting when storage throws', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('denied'));
    expect(await loadWords()).toEqual({ words: SAMPLE_WORDS, persist: false });
  });
});

describe('saveWords', () => {
  it('writes the list and reports success', async () => {
    expect(await saveWords(SAMPLE_WORDS)).toBe(true);
    expect(JSON.parse((await AsyncStorage.getItem(WORDS_KEY)) as string)).toEqual(SAMPLE_WORDS);
  });

  it('reports failure without rejecting when setItem throws', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('quota'));
    expect(await saveWords(SAMPLE_WORDS)).toBe(false);
  });

  it('reports failure when the list cannot be stringified', async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(await saveWords([circular as never])).toBe(false);
  });
});

describe('prefs', () => {
  it('starts with words and meanings visible when nothing is stored', async () => {
    expect(await loadPrefs()).toEqual({ maskWord: false, maskMeaning: false, activeChapter: 'all' });
  });

  it('ignores saved mask flags and invalid chapter values on a new session', async () => {
    await AsyncStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ maskWord: true, maskMeaning: 'yes', activeChapter: 3, view: 'list' }),
    );
    expect(await loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it('remembers the Week but starts the next session fully visible', async () => {
    const prefs = { maskWord: true, maskMeaning: true, activeChapter: 'Week 2' };
    await savePrefs(prefs);
    expect(JSON.parse((await AsyncStorage.getItem(PREFS_KEY)) as string)).toEqual({ activeChapter: 'Week 2' });
    expect(await loadPrefs()).toEqual({ ...DEFAULT_PREFS, activeChapter: 'Week 2' });
  });

  it('replaces the old word-only startup while retaining its Week', async () => {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ maskWord: false, maskMeaning: true, activeChapter: 'Week 3' }));
    expect(await loadPrefs()).toEqual({ maskWord: false, maskMeaning: false, activeChapter: 'Week 3' });
  });

  it('does not throw when saving fails', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('quota'));
    await expect(savePrefs(DEFAULT_PREFS)).resolves.toBeUndefined();
  });
});

describe('legacy prefs', () => {
  it('ignores the removed maskDetails switch', async () => {
    await AsyncStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ maskWord: true, maskMeaning: false, maskDetails: true, activeChapter: 'Week 2' }),
    );
    expect(await loadPrefs()).toEqual({ ...DEFAULT_PREFS, activeChapter: 'Week 2' });
  });
});

describe('legacy chapter names', () => {
  it('reads a saved "Day N" active chapter as "Week N"', async () => {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ activeChapter: 'Day 2' }));
    expect((await loadPrefs()).activeChapter).toBe('Week 2');
  });
});
