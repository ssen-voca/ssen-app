const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('./workspace', () => ({ ...jest.requireActual('./workspace'), listWorkspaceClassrooms: jest.fn(), getClassroomWords: jest.fn(), updateClassroomWords: jest.fn(), getClassroomStudents: jest.fn() }));
jest.mock('./api', () => ({ createClassroom: jest.fn() }));
const api = require('./workspace');
const Screen = require('./AdminScreen.web').default;
const word = { id: 'one', word: 'study', chapter: 'Week 1', meanings: ['공부하다'], synonyms: ['learn'], details: { example: '', exampleKo: '', exampleMeaning: '' } };
let tree;
const button = label => tree.root.findAllByType('button').find(n => n.children.join('') === label);
async function mount() { await act(async () => { tree = create(React.createElement(Screen)); }); }
beforeEach(() => {
  mockAuth = { status: 'authenticated', user: { id: 1, role: 'TEACHER' }, logout: jest.fn().mockResolvedValue(undefined) };
  global.window = { addEventListener: jest.fn(), removeEventListener: jest.fn(), confirm: jest.fn(() => true) };
  api.listWorkspaceClassrooms.mockResolvedValue([{ id: 1, name: 'A반', code: 'ABC234' }, { id: 2, name: 'B반', code: 'XYZ234' }]);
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
  const event = { clipboardData: { getData: () => 'learn\tWeek 2\t배우다\nread\tWeek 3\t읽다' }, preventDefault: jest.fn() };
  await act(async () => tree.root.findAllByType('textarea')[0].props.onPaste(event));
  expect(event.preventDefault).toHaveBeenCalled();
  const cells = tree.root.findAllByType('textarea');
  expect(cells[0].props.value).toBe('learn');
  expect(cells[1].props.value).toBe('Week 2');
  expect(cells[9].props.value).toBe('read');
  expect(api.updateClassroomWords).not.toHaveBeenCalled();
});
