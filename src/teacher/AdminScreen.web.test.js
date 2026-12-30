const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('./workspace', () => ({ ...jest.requireActual('./workspace'), listWorkspaceClassrooms: jest.fn(), getClassroomWords: jest.fn(), updateClassroomWords: jest.fn(), getClassroomStudents: jest.fn() }));
jest.mock('./api', () => ({ createClassroom: jest.fn(), updateClassroom: jest.fn(), reissueClassroomCode: jest.fn(), deleteClassroom: jest.fn() }));
const api = require('./workspace');
const teacherApi = require('./api');
const Screen = require('./AdminScreen.web').default;
const word = { id: 'one', word: 'study', chapter: 'Week 1', meanings: ['공부하다'], synonyms: ['learn'], details: { example: '', exampleKo: '', exampleMeaning: '' } };
let tree;
const button = label => tree.root.findAllByType('button').find(n => n.children.join('') === label);
async function mount() { await act(async () => { tree = create(React.createElement(Screen)); }); }
beforeEach(() => {
  mockAuth = { status: 'authenticated', user: { id: 1, role: 'TEACHER' }, logout: jest.fn().mockResolvedValue(undefined) };
  global.window = { addEventListener: jest.fn(), removeEventListener: jest.fn(), confirm: jest.fn(() => true) };
  api.listWorkspaceClassrooms.mockResolvedValue([{ id: 1, name: 'A반', code: 'ABC234', joinable: true, studentCount: 1 }, { id: 2, name: 'B반', code: 'XYZ234', joinable: false, studentCount: 0 }]);
  api.getClassroomWords.mockImplementation(async id => id === 1 ? [word] : [{ ...word, id: 'two', word: 'learn' }]);
  api.updateClassroomWords.mockImplementation(async (_id, _base, words) => words);
  api.getClassroomStudents.mockResolvedValue([]);
});
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); delete global.window; });
it('redirects students before loading staff data', async () => {
  mockAuth.user.role = 'STUDENT'; await mount();
  expect(tree.root.findByType('redirect').props.href).toBe('/admin-login');
  expect(api.listWorkspaceClassrooms).not.toHaveBeenCalled();
});
it('shows only the original number in the preview header and no duplicate card metadata or fraction', async () => {
  api.getClassroomWords.mockResolvedValue([
    { ...word, number: 17, day: 'Day 1' },
    { ...word, id: 'next', word: 'learn', number: 42, day: 'Day 2' },
  ]);
  await mount();
  const phone = () => tree.root.findByProps({ className: 'admin-phone' });
  const heading = () => tree.root.findByProps({ className: 'admin-phone-top' }).findByType('span').children.join('');
  expect(heading()).toBe('No. 17');
  expect(phone().findAll(n => typeof n.children?.[0] === 'string' && n.children[0].includes('· WORD'))).toHaveLength(0);
  expect(tree.root.findByProps({ className: 'admin-preview-nav' }).findAllByType('span')).toHaveLength(0);
  await act(async () => button('다음 →').props.onClick());
  expect(heading()).toBe('No. 42');
  expect(phone().findAll(n => n.children?.[0] === 'No. 42')).toHaveLength(1);
});
it('opens the sidebar only from the menu button and keeps drafts when it closes or tabs change', async () => {
  await mount();
  await act(async () => tree.root.findAllByType('textarea')[0].props.onChange({ target: { value: 'draft' } }));
  const labelled = label => tree.root.findAllByType('button').find(n => n.props['aria-label'] === label);
  // 처음에는 사이드바가 닫혀 있고, 메뉴 버튼으로 연다.
  expect(tree.root.findAllByType('aside')).toHaveLength(0);
  await act(async () => labelled('메뉴 열기').props.onClick());
  expect(JSON.stringify(tree.toJSON())).toContain('전체 클래스');
  // 사이드바 접기 화살표는 없다. 메뉴 버튼 하나로만 열고 닫는다.
  expect(labelled('사이드바 줄이기')).toBeUndefined();
  await act(async () => labelled('메뉴 닫기').props.onClick());
  expect(tree.root.findAllByType('aside')).toHaveLength(0);
  await act(async () => labelled('메뉴 열기').props.onClick());
  expect(tree.root.findAllByType('aside')).toHaveLength(1);
  await act(async () => button('학생 관리').props.onClick());
  expect(tree.root.findAllByType('textarea')).toHaveLength(0);
  await act(async () => button('단어 관리').props.onClick());
  expect(tree.root.findAllByType('textarea')[0].props.value).toBe('draft');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
});
it('requires confirmation to log out and warns about unpublished drafts', async () => {
  await mount();
  await act(async () => tree.root.findAllByType('textarea')[0].props.onChange({ target: { value: 'draft' } }));
  await act(async () => tree.root.findAllByType('button').find(n => n.props['aria-label'] === '메뉴 열기').props.onClick());
  await act(async () => button('로그아웃').props.onClick());
  expect(JSON.stringify(tree.toJSON())).toContain('초안이 사라져요');
  await act(async () => button('계속 작업하기').props.onClick());
  expect(mockAuth.logout).not.toHaveBeenCalled();
  await act(async () => button('로그아웃').props.onClick());
  await act(async () => button('로그아웃하기').props.onClick());
  expect(mockAuth.logout).toHaveBeenCalledTimes(1);
  expect(require('expo-router').router.replace).toHaveBeenCalledWith('/admin-login');
});
it('previews edits immediately, keeps drafts across classes, and publishes only after explicit review', async () => {
  await mount();
  const cell = () => tree.root.findAllByType('textarea').find(n => n.props['aria-label'] === '1행 단어');
  await act(async () => cell().props.onChange({ target: { value: 'studied' } }));
  expect(JSON.stringify(tree.toJSON())).toContain('studied');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
  await act(async () => tree.root.findAllByType('button').find(n => n.props['aria-label'] === '메뉴 열기').props.onClick());
  await act(async () => tree.root.findAllByType('button').find(n => n.findAllByType('strong').some(s => s.children[0] === 'B반')).props.onClick());
  expect(cell().props.value).toBe('learn');
  await act(async () => tree.root.findAllByType('button').find(n => n.findAllByType('strong').some(s => s.children[0] === 'A반')).props.onClick());
  expect(cell().props.value).toBe('studied');
  await act(async () => button('업데이트 검토').props.onClick());
  expect(button('학생 단어장에 업데이트').props.disabled).toBe(true);
  await act(async () => tree.root.findAllByType('input').find(n => n.props.type === 'checkbox').props.onChange({ target: { checked: true } }));
  await act(async () => button('학생 단어장에 업데이트').props.onClick());
  expect(api.updateClassroomWords).toHaveBeenCalledWith(1, [word], [{ ...word, word: 'studied' }]);
  expect(button('업데이트 검토').props.disabled).toBe(true);
});
it('keeps the draft when another teacher has already published', async () => {
  await mount();
  await act(async () => tree.root.findAllByType('textarea')[0].props.onChange({ target: { value: 'draft-value' } }));
  await act(async () => button('업데이트 검토').props.onClick());
  await act(async () => tree.root.findAllByType('input').find(n => n.props.type === 'checkbox').props.onChange({ target: { checked: true } }));
  api.updateClassroomWords.mockRejectedValueOnce(new Error('다른 쌤이 먼저 수정했어요'));
  await act(async () => button('학생 단어장에 업데이트').props.onClick());
  expect(tree.root.findAllByType('textarea')[0].props.value).toBe('draft-value');
  expect(JSON.stringify(tree.toJSON())).toContain('다른 쌤이 먼저 수정했어요');
});
it('pastes an Excel block across columns and appends rows without publishing', async () => {
  await mount();
  const event = { clipboardData: { getData: () => 'learn\tWeek 2\tDay 1\t배우다\nread\tWeek 3\tDay 2\t읽다' }, preventDefault: jest.fn() };
  await act(async () => tree.root.findAllByType('textarea')[0].props.onPaste(event));
  expect(event.preventDefault).toHaveBeenCalled();
  const cells = tree.root.findAllByType('textarea');
  expect(cells[0].props.value).toBe('learn');
  expect(cells[1].props.value).toBe('Week 2');
  expect(cells[2].props.value).toBe('Day 1');
  expect(cells[12].props.value).toBe('Day 2');
  expect(cells[10].props.value).toBe('read');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
});
it('manages classroom rename, join toggle, code reissue, and delete from the 수업 관리 tab', async () => {
  teacherApi.updateClassroom.mockImplementation(async (id, changes) => ({ id, name: changes.name ?? 'A반', code: 'ABC234', joinable: changes.joinable ?? true, studentCount: 1, createdAt: '' }));
  teacherApi.reissueClassroomCode.mockResolvedValue({ id: 1, name: 'A반 수정', code: 'NEW789', joinable: false, studentCount: 1, createdAt: '' });
  teacherApi.deleteClassroom.mockResolvedValue(undefined);
  await mount();
  await act(async () => button('수업 관리').props.onClick());
  const input = label => tree.root.findAllByType('input').find(n => n.props['aria-label'] === label);
  const forms = () => tree.root.findAllByType('form');
  await act(async () => input('수업 이름').props.onChange({ target: { value: 'A반 수정' } }));
  await act(async () => forms()[0].props.onSubmit({ preventDefault: jest.fn() }));
  expect(teacherApi.updateClassroom).toHaveBeenCalledWith(1, { name: 'A반 수정' });
  await act(async () => button('참여 닫기').props.onClick());
  expect(teacherApi.updateClassroom).toHaveBeenCalledWith(1, { joinable: false });
  await act(async () => button('코드 다시 만들기').props.onClick());
  await act(async () => button('다시 만들기').props.onClick());
  expect(teacherApi.reissueClassroomCode).toHaveBeenCalledWith(1);
  expect(JSON.stringify(tree.toJSON())).toContain('NEW789');
  expect(button('수업 삭제').props.disabled).toBe(true);
  await act(async () => input('삭제할 수업 이름 확인').props.onChange({ target: { value: 'A반 수정' } }));
  expect(button('수업 삭제').props.disabled).toBe(false);
  await act(async () => forms()[1].props.onSubmit({ preventDefault: jest.fn() }));
  expect(teacherApi.deleteClassroom).toHaveBeenCalledWith(1);
});

it('drags a rectangle, clears only selected cells with Delete, and undoes without publishing', async () => {
  api.getClassroomWords.mockResolvedValueOnce([word, { ...word, id: 'second', word: 'learn', synonyms: ['study'] }]);
  await mount();
  const grid = () => tree.root.findAllByType('div').find(n => n.props['aria-label'] === '단어 셀 선택 및 편집');
  const target = (id, column) => ({ closest: () => ({ dataset: { gridWord: id, gridColumn: String(column) } }) });
  await act(async () => grid().props.onPointerDown({ button: 0, target: target('one', 4), preventDefault: jest.fn(), clientX: 0, clientY: 0 }));
  await act(async () => grid().props.onPointerOver({ target: target('second', 5) }));
  await act(async () => grid().props.onPointerUp());
  expect(tree.root.findAll(n => n.type === 'td' && n.props['aria-selected'])).toHaveLength(4);
  const preventDefault = jest.fn();
  await act(async () => grid().props.onKeyDown({ key: 'Delete', preventDefault }));
  expect(preventDefault).toHaveBeenCalled();
  expect(tree.root.findAllByType('textarea')[5].props.value).toBe('');
  expect(tree.root.findAllByType('textarea')[15].props.value).toBe('');
  expect(tree.root.findAllByType('textarea')[3].props.value).toBe('공부하다');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
  await act(async () => button('일괄 작업 되돌리기').props.onClick());
  expect(tree.root.findAllByType('textarea')[5].props.value).toBe('learn');
  expect(tree.root.findAllByType('textarea')[15].props.value).toBe('study');
});
it('keeps Delete as text editing inside an edited cell', async () => {
  await mount();
  const cell = tree.root.findAll(n => n.type === 'td' && n.props['data-grid-column'] === 5)[0];
  await act(async () => cell.props.onDoubleClick());
  expect(tree.root.findAllByType('textarea')[5].props.readOnly).toBe(false);
  const preventDefault = jest.fn();
  await act(async () => tree.root.findAllByType('div').find(n => n.props['aria-label'] === '단어 셀 선택 및 편집').props.onKeyDown({ key: 'Delete', preventDefault }));
  expect(preventDefault).not.toHaveBeenCalled();
  expect(tree.root.findAllByType('textarea')[5].props.value).toBe('learn');
});
it('selects all filtered rows and confirms row deletion while preserving hidden words', async () => {
  api.getClassroomWords.mockResolvedValueOnce([word, { ...word, id: 'second', word: 'learn' }]);
  await mount();
  const search = tree.root.findAllByType('input').find(n => n.props['aria-label'] === '단어 검색');
  await act(async () => search.props.onChange({ target: { value: 'study' } }));
  const grid = tree.root.findAllByType('div').find(n => n.props['aria-label'] === '단어 셀 선택 및 편집');
  await act(async () => grid.props.onKeyDown({ key: 'a', ctrlKey: true, preventDefault: jest.fn() }));
  window.confirm.mockReturnValueOnce(false);
  await act(async () => button('선택 행 삭제').props.onClick());
  expect(tree.root.findAllByType('textarea')).toHaveLength(10);
  await act(async () => button('선택 행 삭제').props.onClick());
  expect(tree.root.findAllByType('textarea')).toHaveLength(0);
  await act(async () => search.props.onChange({ target: { value: '' } }));
  expect(tree.root.findAllByType('textarea')[0].props.value).toBe('learn');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
});
it('keeps purple, removes redundant controls and puts actions in the compact toolbar', async () => {
  await mount();
  const root = tree.root.findAllByType('div').find(n => n.props.className === 'teacher-workspace');
  expect(root.props['data-admin-theme']).toBe('purple');
  expect(tree.root.findAllByType('select').some(n => n.props['aria-label'] === '관리자 색상 비교')).toBe(false);
  expect(button('선택 내용 비우기')).toBeUndefined();
  expect(tree.root.findAllByType('div').some(n => n.props.className === 'admin-title')).toBe(false);
  const toolbar = tree.root.findAllByType('div').find(n => n.props.className === 'admin-toolbar');
  for (const label of ['선택 행 삭제', '일괄 작업 되돌리기', '업데이트 검토']) expect(button(label).parent).toBe(toolbar);
  const tabs = tree.root.findAllByType('nav').find(n => n.props['aria-label'] === '관리 화면 선택');
  expect(tabs.parent.props.className).toBe('admin-header-tools');
});
it('filters optional Day within Week and resets Day when Week changes', async () => {
  api.getClassroomWords.mockResolvedValue([word, { ...word, id: 'day1', word: 'dayone', day: 'Day 1' }, { ...word, id: 'week2', word: 'nextweek', chapter: 'Week 2', day: 'Day 2' }]);
  await mount();
  const select = label => tree.root.findAllByType('select').find(n => n.props['aria-label'] === label);
  const shown = () => tree.root.findAllByType('textarea').filter(n => /행 단어$/.test(n.props['aria-label'])).map(n => n.props.value);
  await act(async () => select('Week 선택').props.onChange({ target: { value: 'Week 1' } }));
  await act(async () => select('Day 선택').props.onChange({ target: { value: 'Day 1' } }));
  expect(shown()).toEqual(['dayone']);
  await act(async () => select('Day 선택').props.onChange({ target: { value: '' } }));
  expect(shown()).toEqual(['study']);
  await act(async () => select('Week 선택').props.onChange({ target: { value: 'Week 2' } }));
  expect(select('Day 선택').props.value).toBe('all');
  expect(shown()).toEqual(['nextweek']);
});

it('enters direct editing after a second pointer click on the same cell', async () => {
  await mount();
  const grid = () => tree.root.findAllByType('div').find(n => n.props['aria-label'] === '단어 셀 선택 및 편집');
  const target = { closest: () => ({ dataset: { gridWord: 'one', gridColumn: '5' } }) };
  const event = { button: 0, target, preventDefault: jest.fn(), clientX: 0, clientY: 0 };
  await act(async () => grid().props.onPointerDown(event));
  await act(async () => grid().props.onPointerUp());
  await act(async () => grid().props.onPointerDown(event));
  expect(tree.root.findAllByType('textarea')[5].props.readOnly).toBe(false);
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
});

it('inserts below the selected row or at the end, renumbers on deletion, and displays automatic numbers without edit controls', async () => {
  api.getClassroomWords.mockResolvedValue([word, { ...word, id: 'two', word: 'learn', number: 8 }]);
  await mount();
  const numbers = () => tree.root.findAllByType('th').filter(n => /^\d+행 번호$/.test(n.props['aria-label'] ?? ''));
  await act(async () => button('＋ 단어 추가 ▾').props.onClick());
  await act(async () => button('이 행 바로 아래에 추가').props.onClick());
  expect(numbers().map(n => n.children[0])).toEqual(['1', '2', '3']);
  expect(tree.root.findAllByType('textarea').filter(n => /행 단어$/.test(n.props['aria-label'])).map(n => n.props.value)).toEqual(['study', '', 'learn']);
  await act(async () => button('＋ 단어 추가 ▾').props.onClick());
  await act(async () => button('맨 밑에 추가').props.onClick());
  expect(numbers().map(n => n.children[0])).toEqual(['1', '2', '3', '4']);
  await act(async () => tree.root.findAllByType('button').find(n => n.props['aria-label'] === 'learn 삭제').props.onClick());
  expect(numbers().map(n => n.children[0])).toEqual(['1', '2', '3']);
  expect(tree.root.findAllByType('input').filter(n => n.props.type === 'number')).toHaveLength(0);
  expect(tree.root.findAllByType('button').filter(n => n.children.join('') === '보기')).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('No. 3');
});
it('refreshes and creates classes from sidebar icons, with creation in a popup', async () => {
  teacherApi.createClassroom.mockResolvedValue({ id: 3, name: 'C반', code: 'NEW234', joinable: true, studentCount: 0 });
  await mount();
  const labelled = label => tree.root.findAllByType('button').find(n => n.props['aria-label'] === label);
  await act(async () => labelled('메뉴 열기').props.onClick());
  const text = () => JSON.stringify(tree.toJSON());
  expect(button('목록 새로고침')).toBeUndefined();
  expect(text()).toContain('독해 VOCA');
  expect(text()).not.toContain('SSEN VOCA');
  expect(text()).not.toContain('실시간');
  expect(tree.root.findAllByType('dialog')).toHaveLength(0);
  api.listWorkspaceClassrooms.mockClear();
  await act(async () => labelled('클래스 목록 새로고침').props.onClick());
  expect(api.listWorkspaceClassrooms).toHaveBeenCalled();
  await act(async () => labelled('새 클래스 만들기').props.onClick());
  const input = tree.root.findByProps({ id: 'class-name' });
  await act(async () => input.props.onChange({ target: { value: 'C반' } }));
  await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault() {} }));
  expect(teacherApi.createClassroom).toHaveBeenCalledWith('C반');
  expect(tree.root.findAllByType('dialog')).toHaveLength(0);
  expect(text()).toContain('C반');
});
