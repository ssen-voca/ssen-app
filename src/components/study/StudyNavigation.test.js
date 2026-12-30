const React = require('react');
const { act, create } = require('react-test-renderer');
const { DEFAULT_PREFS: mockPrefs } = require('../../data/storage');

const mockWords = [
  { id: 'a', word: 'insight', meanings: ['통찰'], synonyms: [''], chapter: 'Week 1', details: { example: '', exampleKo: '', exampleMeaning: '' } },
  { id: 'b', word: 'cultivate', meanings: ['기르다'], synonyms: [''], chapter: 'Week 2', details: { example: '', exampleKo: '', exampleMeaning: '' } },
];
let mockParams;
let mockSaved;
let mockPanEnd;
const mockToast = jest.fn();
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Pan: () => {
    const gesture = {};
    for (const method of ['runOnJS', 'activeOffsetX', 'failOffsetY']) gesture[method] = () => gesture;
    gesture.onEnd = callback => { mockPanEnd = callback; return gesture; };
    return gesture;
  } },
  GestureDetector: ({ children }) => children,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
jest.mock('../../data/WordsContext', () => ({ useWords: () => ({
  ready: true, words: mockWords, prefs: mockPrefs, shown: {}, setPref: jest.fn(), setShown: jest.fn(),
}) }));
jest.mock('../../bookmarks/BookmarksContext', () => ({ useBookmarks: () => mockSaved }));
jest.mock('../Toast', () => ({ useToast: () => mockToast }));

const { router } = require('expo-router');
const StudyScreen = require('../../app/study').default;
const WordbookScreen = require('../wordbook/WordbookScreen').default;
const { WordRow } = require('../wordbook/WordRow');
const { WeekDayFilter } = require('../wordbook/WeekDayFilter');
const filter = () => tree.root.findByType(WeekDayFilter);
const { MainScroll } = require('../MainScroll');
const { BookViewProvider } = require('../../data/BookViewContext');
const { Icon } = require('../Icon');
let tree;
const pressLabel = label => act(async () => tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress());
const pressOption = label => act(async () => {
  const choices = tree.root.findByProps({ accessibilityRole: 'list' }).findAll(n =>
    typeof n.props.onPress === 'function' && n.findAll(child => child.children?.[0] === label).length > 0);
  const choice = choices.pop();
  expect(choice).toBeDefined();
  await choice.props.onPress();
});
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { word: 'a', source: 'myvoca' };
  mockSaved = { words: mockWords, ids: ['a', 'b'], pending: new Set(), loading: false, toggle: jest.fn(async () => {}) };
});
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

test('MY VOCA starts at the selected bookmark and swipes through bookmarks across Weeks', async () => {
  mockWords.push({ ...mockWords[0], id: 'not-saved', word: 'unbookmarked' });
  mockParams = { word: 'b', source: 'myvoca' };
  try {
    await act(async () => { tree = create(React.createElement(StudyScreen)); });
    const text = () => JSON.stringify(tree.toJSON());
    expect(text()).toContain('cultivate');
    expect(text()).toContain('No. 2');
    await act(async () => mockPanEnd({ translationX: -100, translationY: 0 }));
    expect(text()).toContain('insight');
    expect(text()).toContain('No. 1');
    expect(text()).not.toContain('unbookmarked');
    await act(async () => mockPanEnd({ translationX: 100, translationY: 0 }));
    expect(text()).toContain('cultivate');
  } finally { mockWords.splice(2); }
});

test('MY VOCA continuous study respects its Week, Day and search filters', async () => {
  const { useBookView } = require('../../data/BookViewContext');
  let view;
  function Probe() { view = useBookView(); return null; }
  const render = studying => React.createElement(BookViewProvider, null, React.createElement(Probe), studying && React.createElement(StudyScreen));
  mockWords.push(
    { ...mockWords[0], id: 'c', word: 'vivid', chapter: 'Week 2', day: 'Day 1' },
    { ...mockWords[0], id: 'd', word: 'citrus', chapter: 'Week 2', day: 'Day 1' },
    { ...mockWords[0], id: 'e', word: 'clarity', chapter: 'Week 2', day: 'Day 2' },
  );
  mockSaved.ids = mockWords.map(word => word.id);
  mockParams = { word: 'c', source: 'myvoca' };
  try {
    await act(async () => { tree = create(render(false)); });
    await act(async () => view.update(true, { chapter: 'Week 2', day: 'Day 1', query: 'i' }));
    await act(async () => tree.update(render(true)));
    const text = () => JSON.stringify(tree.toJSON());
    expect(text()).toContain('vivid');
    await act(async () => mockPanEnd({ translationX: -100, translationY: 0 }));
    expect(text()).toContain('citrus');
    await act(async () => mockPanEnd({ translationX: -100, translationY: 0 }));
    expect(text()).toContain('vivid');
    expect(text()).not.toContain('clarity');
    expect(view.my).toMatchObject({ chapter: 'Week 2', day: 'Day 1', query: 'i' });
  } finally { mockWords.splice(2); }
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
    await pressLabel('Week 선택: Week 전체');
    await pressOption('Week 2');
    expect(filter().props.days.map(d => d.label)).toEqual(['Day 1', 'Day 2']);
    await pressLabel('Day 선택: Day 전체');
    await pressOption('Day 2');
    expect(text()).toContain('clarity');
    expect(text()).toContain('No. 4');
    expect(text()).not.toContain('1 / 1');
    await pressLabel('Day 선택: Day 2');
    await pressOption('전체');
    expect(filter().props.day).toBe('all');
    expect(text()).toContain('No. 2');
    await pressLabel('Week 선택: Week 2');
    await pressOption('전체');
    expect(filter().props.week).toBe('all');
    expect(filter().props.day).toBe('all');
    expect(text()).toContain('No. 1');
  } finally {
    mockWords.splice(2);
  }
});

test.each(['wordbook', 'myvoca'])('study shows the original number only in the upper right (%s)', async source => {
  const before = { ...mockWords[0] };
  Object.assign(mockWords[0], { number: 58, day: 'Day 3' });
  mockParams = { word: mockWords[0].id, source };
  try {
    await act(async () => { tree = create(React.createElement(StudyScreen)); });
    const text = JSON.stringify(tree.toJSON());
    expect(tree.root.findByProps({ accessibilityLabel: '단어 번호' }).props.children).toBe('No. 58');
    expect(text.match(/No\. 58/g)).toHaveLength(1);
    expect(text).not.toContain('Week 1 · Day 3');
    expect(tree.root.findByProps({ accessibilityLabel: '북마크 해제' }).props.accessibilityState.selected).toBe(true);
    expect(text).not.toContain('1 / ');
  } finally { Object.assign(mockWords[0], before); delete mockWords[0].number; delete mockWords[0].day; }
});

test.each(['wordbook', 'myvoca'])('study toggles the current bookmark without leaving the card (%s)', async source => {
  mockParams = { word: 'a', source };
  mockSaved.ids = source === 'myvoca' ? ['a'] : [];
  mockSaved.toggle.mockImplementation(async id => {
    mockSaved.ids = mockSaved.ids.includes(id) ? mockSaved.ids.filter(x => x !== id) : [...mockSaved.ids, id];
    tree.update(React.createElement(StudyScreen));
  });
  await act(async () => { tree = create(React.createElement(StudyScreen)); });
  const firstLabel = source === 'myvoca' ? '북마크 해제' : 'MY VOCA에 저장';
  const secondLabel = source === 'myvoca' ? 'MY VOCA에 저장' : '북마크 해제';
  expect(tree.root.findByProps({ accessibilityLabel: firstLabel }).findByType(Icon).props.name).toBe(source === 'myvoca' ? 'starFilled' : 'star');
  await pressLabel(firstLabel);
  expect(mockSaved.toggle).toHaveBeenLastCalledWith('a');
  expect(tree.root.findByProps({ accessibilityLabel: secondLabel }).findByType(Icon).props.name).toBe(source === 'myvoca' ? 'star' : 'starFilled');
  await pressLabel(secondLabel);
  expect(mockSaved.toggle).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(tree.toJSON())).toContain('insight');
  expect(router.navigate).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
});

test('pending bookmark requests disable the button and failures show the existing error', async () => {
  mockSaved.pending.add('a');
  await act(async () => { tree = create(React.createElement(StudyScreen)); });
  expect(tree.root.findByProps({ accessibilityLabel: '북마크 해제' }).props.disabled).toBe(true);
  mockSaved.pending.clear();
  mockSaved.toggle.mockRejectedValueOnce(new Error('저장 실패'));
  await act(async () => tree.update(React.createElement(StudyScreen)));
  await pressLabel('북마크 해제');
  expect(mockToast).toHaveBeenCalledWith('저장 실패');
  expect(tree.root.findByProps({ accessibilityLabel: '북마크 해제' }).props.accessibilityState.selected).toBe(true);
});
