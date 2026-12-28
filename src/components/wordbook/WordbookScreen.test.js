const React = require('react');
const { act, create } = require('react-test-renderer');
const { TextInput } = require('react-native');
const { DEFAULT_PREFS } = require('../../data/storage');
const words = [{id:'a',word:'insight',meanings:['통찰'],synonyms:[''],chapter:'Week 1',details:{example:'',exampleKo:'',exampleMeaning:''}}, {id:'b',word:'cultivate',meanings:['기르다'],synonyms:[''],chapter:'Week 2',details:{example:'',exampleKo:'',exampleMeaning:''}}];
let mockMine = false, mockSaved;
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() }, usePathname: () => mockMine ? '/my-voca' : '/' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({top:0,bottom:0}) }));
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: {id:1} }) }));
let mockPrefs;
jest.mock('../../data/WordsContext', () => ({ useWords: () => ({ ready:true, words:[], prefs:mockPrefs,shown:{},setPref:jest.fn(),setShown:jest.fn() }) }));
jest.mock('../../bookmarks/BookmarksContext', () => ({ useBookmarks: () => mockSaved }));
jest.mock('../Toast', () => ({ useToast: () => jest.fn() }));
jest.mock('../MainScroll', () => ({ MainScroll: ({children}) => children }));
const { BookViewProvider } = require('../../data/BookViewContext');
const { TopBar } = require('../TopBar');
const { BottomNav } = require('../BottomNav');
const Screen = require('./WordbookScreen').default;
let tree;
const { WeekDayFilter } = require('./WeekDayFilter');
const filter = () => tree.root.findByType(WeekDayFilter);
const labels = options => options.map(o => o.label);
const pressLabel = async label => act(async () => tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress());
const pressText = async text => act(async () => tree.root.findAll(n => typeof n.props.onPress === 'function' && n.findAll(c => c.children?.[0] === text).length > 0).pop().props.onPress());
async function mount() { await act(async () => { tree=create(React.createElement(BookViewProvider,null,React.createElement(TopBar),React.createElement(Screen,{mine:mockMine}),React.createElement(BottomNav))); }); }
beforeEach(() => { mockPrefs={...DEFAULT_PREFS}; mockMine=false; mockSaved={words,ids:['a'],pending:new Set(),loading:false,error:'',toggle:jest.fn(),reload:jest.fn()}; });
afterEach(async()=>{await act(async()=>tree?.unmount());});
test('four navigation tabs (no 시험) and a single Week·Day filter in place of the greeting',async()=>{
 await mount();
 expect(tree.root.findAllByType(WeekDayFilter)).toHaveLength(1);
 const nav=tree.root.findByProps({accessibilityLabel:'주요 메뉴'});
 expect(nav.findAll(n=>typeof n.type === 'string' && n.props.accessibilityRole==='button')).toHaveLength(4);
 const output=JSON.stringify(tree.toJSON()); expect(output).toContain('MY VOCA'); expect(output).toContain('독해 VOCA 단어장');
 expect(output).not.toContain('시험'); expect(output).not.toContain('오늘도 한 단어씩');
});
test('saved words show a filled star',async()=>{
 mockMine=true; await mount();
 const { Icon }=require('../Icon');
 const names=tree.root.findAllByType(Icon).map(n=>n.props.name);
 expect(names).toContain('starFilled'); expect(names).not.toContain('bookmark'); expect(names).not.toContain('bookmarkFilled');
});
test('header search focuses the input on tap, searches meaning, then clears on close',async()=>{
 await mount(); const input=()=>tree.root.findByType(TextInput);
 // 입력칸은 항상 달려 있고 누르는 순간 focus해야 모바일에서 키보드가 뜬다.
 await act(async()=>tree.root.findByProps({accessibilityLabel:'검색 열기'}).props.onPress());
 expect(tree.root.findAllByProps({accessibilityLabel:'검색 닫기'}).length).toBeGreaterThan(0);
 expect(JSON.stringify(tree.toJSON())).not.toContain('독해 VOCA 단어장');
 await act(async()=>input().props.onChangeText('통찰'));
 expect(JSON.stringify(tree.toJSON())).toContain('insight'); expect(JSON.stringify(tree.toJSON())).not.toContain('cultivate');
 await act(async()=>tree.root.findByProps({accessibilityLabel:'검색 닫기'}).props.onPress());
 expect(input().props.value).toBe(''); expect(JSON.stringify(tree.toJSON())).toContain('cultivate'); expect(JSON.stringify(tree.toJSON())).toContain('독해 VOCA 단어장');
});
test('MY VOCA displays only bookmarked words with the word, meaning and all toggles',async()=>{
 mockMine=true; await mount(); const output=JSON.stringify(tree.toJSON()); expect(output).toContain('insight');expect(output).not.toContain('cultivate');
 expect(tree.root.findByProps({accessibilityLabel:'단어 보이기'})).toBeTruthy();expect(tree.root.findByProps({accessibilityLabel:'뜻 보이기'})).toBeTruthy();expect(tree.root.findByProps({accessibilityLabel:'전체 보이기'})).toBeTruthy();
});
test('MY VOCA empty state links home',async()=>{
 mockMine=true;mockSaved.ids=[];await mount();expect(JSON.stringify(tree.toJSON())).toContain('아직 저장한 단어가 없어요.');expect(JSON.stringify(tree.toJSON())).toContain('홈으로 이동');
});

test.each([false, true])('Week tabs follow the displayed wordbook source (MY VOCA: %s)', async (mine) => {
 mockMine=mine;
 mockSaved.words=[...words, {...words[0], id:'c', word:'clarity', chapter:'Week 3'}];
 mockSaved.ids=['a','b'];
 await mount();
 expect(labels(filter().props.weeks)).toEqual(mine ? ['Week 1','Week 2'] : ['Week 1','Week 2','Week 3']);
 // 검색해도 Week 탭은 원본 단어장 기준이다.
 await act(async()=>tree.root.findByProps({accessibilityLabel:'검색 열기'}).props.onPress());
 await act(async()=>tree.root.findByType(TextInput).props.onChangeText('통찰'));
 expect(filter().props.weeks).toHaveLength(mine ? 2 : 3);
});

test('MY VOCA has no title and its Week tabs update when bookmarks are removed', async () => {
 mockMine=true; mockSaved.ids=['a','b']; await mount();
 expect(JSON.stringify(tree.toJSON())).not.toContain('나만의 단어장</');
 const rerender=async ids=>{
  mockSaved={...mockSaved,ids};
  await act(async()=>tree.update(React.createElement(BookViewProvider,null,React.createElement(TopBar),React.createElement(Screen,{mine:true}),React.createElement(BottomNav))));
 };
 await rerender(['a']);
 expect(labels(filter().props.weeks)).toEqual(['Week 1']);
 await rerender([]);
 expect(filter().props.weeks).toEqual([]);
});

test.each([false, true])('Day choices come from the chosen Week and filter its words (MY VOCA: %s)', async (mine) => {
 mockMine=mine;
 const w=(id,word,chapter,day)=>({...words[0],id,word,chapter,...(day?{day}:{})});
 mockSaved.words=[w('a','insight','Week 1','Day 1'),w('b','cultivate','Week 1','Day 2'),w('c','clarity','Week 2','Day 10'),w('d','vivid','Week 2','Day 9'),w('e','plain','Week 3')];
 mockSaved.ids=['a','b','c','d','e'];
 if (!mine) { mockPrefs={...mockPrefs,activeChapter:'Week 1'}; }
 await mount();
 const text=()=>JSON.stringify(tree.toJSON());
 if (mine) {
  // Week를 고르기 전에는 Day를 고를 수 없다.
  expect(filter().props.days).toEqual([]);
  await act(async()=>filter().props.onWeek('Week 1'));
 }
 expect(labels(filter().props.days)).toEqual(['Day 1','Day 2']);
 await act(async()=>filter().props.onDay('Day 2'));
 expect(text()).toContain('cultivate'); expect(text()).not.toContain('insight'); expect(text()).not.toContain('clarity');
 // 홈의 Week는 (여기서 가짜로 둔) WordsContext에 저장돼 바뀌지 않으므로, Week 전환은 MY VOCA에서 본다.
 if (!mine) return;
 // Week를 바꾸면 Day는 풀리고, 그 Week의 Day만 고를 수 있다.
 await act(async()=>filter().props.onWeek('Week 2'));
 expect(filter().props.day).toBe('all');
 expect(labels(filter().props.days)).toEqual(['Day 9','Day 10']);
 // Day가 없는 Week에서는 Day를 고를 수 없고 단어는 모두 보인다.
 await act(async()=>filter().props.onWeek('Week 3'));
 expect(filter().props.days).toEqual([]);
 expect(text()).toContain('plain');
});

test('전체, Week, Day chips: pick Week then Day, and 전체 clears both', async () => {
 mockMine=true;
 const w=(id,word,chapter,day)=>({...words[0],id,word,chapter,day});
 mockSaved.words=[w('a','insight','Week 1','Day 1'),w('b','cultivate','Week 1','Day 2'),w('c','clarity','Week 2','Day 1')];
 mockSaved.ids=['a','b','c'];
 await mount();
 const text=()=>JSON.stringify(tree.toJSON());
 const daychip=()=>tree.root.findAll(n=>typeof n.props.accessibilityLabel==='string'&&n.props.accessibilityLabel.startsWith('Day 선택')&&typeof n.props.onPress==='function')[0];
 expect(daychip().props.disabled).toBe(true);
 const allSelected=()=>tree.root.findAll(n=>n.props.accessibilityLabel==='전체 보기'&&typeof n.props.onPress==='function')[0].props.accessibilityState.selected;
 expect(allSelected()).toBe(true);
 await pressLabel('Week 선택');
 // Week 목록을 펼치기만 해도 전체 탭은 꺼진다.
 expect(allSelected()).toBe(false);
 await pressText('Week 1');
 expect(filter().props.week).toBe('Week 1');
 expect(text()).not.toContain('clarity');
 expect(daychip().props.disabled).toBe(false);
 await pressLabel('Day 선택');
 await pressText('Day 2');
 expect(text()).toContain('cultivate'); expect(text()).not.toContain('insight');
 // 고른 값은 칩에만 보이고, 따로 태그 줄은 없다.
 expect(tree.root.findAll(n=>n.props.accessibilityLabel==='Day 선택: Day 2').length).toBeGreaterThan(0);
 expect(tree.root.findAll(n=>n.props.accessibilityLabel==='Day 2 해제')).toHaveLength(0);
 // 전체 칩은 Week·Day를 모두 푼다.
 await pressLabel('전체 보기');
 expect(filter().props.week).toBe('all'); expect(text()).toContain('clarity');
});

test('MY VOCA combines Week and search and distinguishes empty Week',async()=>{
 mockMine=true;await mount();
 await act(async()=>filter().props.onWeek('Week 2'));
 expect(JSON.stringify(tree.toJSON())).toContain('이 Week에 저장한 단어가 없어요.');
 await act(async()=>tree.root.findByProps({accessibilityLabel:'검색 열기'}).props.onPress());
 await act(async()=>tree.root.findByType(TextInput).props.onChangeText('통찰'));
 expect(JSON.stringify(tree.toJSON())).toContain('검색 결과가 없어요.');
 await act(async()=>filter().props.onWeek('Week 1'));
 expect(JSON.stringify(tree.toJSON())).toContain('insight');
});

test.each([false, true])('words, meanings and 전체 are all on at startup (MY VOCA: %s)',async(mine)=>{
 mockMine=mine; await mount();
 for (const label of ['단어 보이기', '뜻 보이기', '전체 보이기']) {
  expect(tree.root.findByProps({accessibilityLabel:label}).props.accessibilityState.checked).toBe(true);
 }
});

test('전체 toggles both fields and individual switches remain independent',async()=>{
 mockMine=true; await mount();
 const state=l=>tree.root.findByProps({accessibilityLabel:l}).props.accessibilityState.checked;
 expect(state('단어 보이기')).toBe(true); expect(state('뜻 보이기')).toBe(true); expect(state('전체 보이기')).toBe(true);
 await act(async()=>tree.root.findByProps({accessibilityLabel:'전체 보이기'}).props.onPress());
 expect(state('단어 보이기')).toBe(false); expect(state('뜻 보이기')).toBe(false);
 await act(async()=>tree.root.findByProps({accessibilityLabel:'뜻 보이기'}).props.onPress());
 expect(state('뜻 보이기')).toBe(true); expect(state('전체 보이기')).toBe(false);
 await act(async()=>tree.root.findByProps({accessibilityLabel:'전체 보이기'}).props.onPress());
 expect(state('단어 보이기')).toBe(true); expect(state('뜻 보이기')).toBe(true); expect(state('전체 보이기')).toBe(true);
});

test('the mask box has no 암기 모드 title text',async()=>{
 await mount();
 const texts=tree.root.findAll(n=>typeof n.type==='string' && typeof n.props.children==='string').map(n=>n.props.children);
 expect(texts).not.toContain('암기 모드'); expect(texts).toContain('전체');
});

test('word rows have no edit or delete buttons',async()=>{
 await mount(); const labels=tree.root.findAll(n=>typeof n.type==='string').map(n=>n.props.accessibilityLabel).filter(Boolean);
 expect(labels).not.toContain('단어 수정'); expect(labels).not.toContain('단어 삭제');
});
