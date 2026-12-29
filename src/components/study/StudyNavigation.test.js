const React = require('react');
const { act, create } = require('react-test-renderer');
const { DEFAULT_PREFS: mockPrefs } = require('../../data/storage');

const mockWords = [
  { id: 'a', word: 'insight', meanings: ['통찰'], synonyms: [''], chapter: 'Week 1', details: { example: '', exampleKo: '', exampleMeaning: '' } },
  { id: 'b', word: 'cultivate', meanings: ['기르다'], synonyms: [''], chapter: 'Week 2', details: { example: '', exampleKo: '', exampleMeaning: '' } },
];
let mockParams;
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Pan: () => {
    const gesture = {};
    for (const method of ['runOnJS', 'activeOffsetX', 'failOffsetY', 'onEnd']) gesture[method] = () => gesture;
    return gesture;
  } },
  GestureDetector: ({ children }) => children,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
jest.mock('../../data/WordsContext', () => ({ useWords: () => ({
  ready: true, words: mockWords, prefs: mockPrefs, shown: {}, setPref: jest.fn(), setShown: jest.fn(),
}) }));
jest.mock('../../bookmarks/BookmarksContext', () => ({ useBookmarks: () => ({
  words: mockWords, ids: ['a', 'b'], pending: new Set(), loading: false,
}) }));
jest.mock('../Toast', () => ({ useToast: () => jest.fn() }));

const { router } = require('expo-router');
const StudyScreen = require('../../app/study').default;
const WordbookScreen = require('../wordbook/WordbookScreen').default;
const { WordRow } = require('../wordbook/WordRow');
const { WeekDayFilter } = require('../wordbook/WeekDayFilter');
const filter = () => tree.root.findByType(WeekDayFilter);
const { MainScroll } = require('../MainScroll');
const { BookViewProvider } = require('../../data/BookViewContext');
let tree;
beforeEach(() => { jest.clearAllMocks(); mockParams = { word: 'a', source: 'myvoca' }; });
afterEach(async () => { await act(async () => tree?.unmount()); });

test.each([
  ['myvoca', true, '/my-voca'],
  ['myvoca', false, '/my-voca'],
  ['wordbook', true, '/'],
  [undefined, false, '/'],
])('study returns to its source (%s, history: %s)', async (source, hasHistory, destination) => {
  mockParams.source = source;
  router.canGoBack.mockReturnValue(hasHistory);
  await act(async () => { tree = create(React.createElement(StudyScreen)); });
  await act(async () => tree.root.findByProps({ accessibilityLabel: '단어장으로 돌아가기' }).props.onPress());
  expect(router.replace).toHaveBeenCalledWith(destination);
  expect(router.back).not.toHaveBeenCalled();
});

test('MY VOCA keeps its Week and scroll position after opening study and returning', async () => {
  const render = study => React.createElement(BookViewProvider, null,
    study ? React.createElement(StudyScreen) : React.createElement(WordbookScreen, { mine: true }));
  await act(async () => { tree = create(render(false)); });
  await act(async () => filter().props.onWeek('Week 2'));
  await act(async () => tree.root.findByType(MainScroll).props.onScrollY(650));
  await act(async () => tree.root.findByType(WordRow).props.onOpen());
  expect(router.navigate).toHaveBeenCalledWith({ pathname: '/study', params: { word: 'b', source: 'myvoca' } });
  mockParams = router.navigate.mock.calls[0][0].params;
  await act(async () => tree.update(render(true)));
  await act(async () => tree.root.findByProps({ accessibilityLabel: '단어장으로 돌아가기' }).props.onPress());
  expect(router.replace).toHaveBeenCalledWith('/my-voca');
  await act(async () => tree.update(render(false)));
  expect(filter().props.week).toBe('Week 2');
  expect(tree.root.findByType(MainScroll).props.initialY).toBe(650);
  expect(tree.root.findByType(WordRow).props.word.id).toBe('b');
});

test('study picks a Week, then a Day inside it, and shows only that Day', async () => {
  mockParams = {};
  mockWords.push(
    { ...mockWords[0], id: 'c', word: 'vivid', chapter: 'Week 2', day: 'Day 1' },
    { ...mockWords[0], id: 'd', word: 'clarity', chapter: 'Week 2', day: 'Day 2' },
  );
  try {
    await act(async () => { tree = create(React.createElement(StudyScreen)); });
    const text = () => JSON.stringify(tree.toJSON());
    expect(text()).not.toContain('WORD');
    expect(tree.root.findAll(n => n.props.accessibilityLabel === '전체 보기')).toHaveLength(0);
    expect(filter().props.days).toEqual([]);
    await act(async () => filter().props.onWeek('Week 2'));
    expect(filter().props.days.map(d => d.label)).toEqual(['Day 1', 'Day 2']);
    await act(async () => filter().props.onDay('Day 2'));
    expect(text()).toContain('clarity');
    expect(text()).toContain('Week 2 · Day 2');
    expect(text()).toContain('1 / 1');
    await act(async () => filter().props.onWeek('all'));
    expect(filter().props.day).toBe('all');
    expect(text()).toContain('1 / 4');
  } finally {
    mockWords.splice(2);
  }
});

test.each(['wordbook', 'myvoca'])('opened word and study show the saved number and Day (%s)', async source => {
  const before = { ...mockWords[0] };
  Object.assign(mockWords[0], { number: 58, day: 'Day 3' });
  mockParams = { word: mockWords[0].id, source };
  try {
    await act(async () => { tree = create(React.createElement(StudyScreen)); });
    expect(JSON.stringify(tree.toJSON())).toContain('No. 58 · Week 1 · Day 3');
  } finally { Object.assign(mockWords[0], before); delete mockWords[0].number; delete mockWords[0].day; }
});
