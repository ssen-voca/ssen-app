const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { replace: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../components/MainScroll', () => ({ MainScroll: ({ children }) => children }));
const Form = require('./AdminLoginForm').default;
const { FormInput, FormButton } = require('../components/FormControls');
let tree;
async function mount() { await act(async () => { tree = create(React.createElement(Form)); }); }
beforeEach(() => { mockAuth = { status: 'anonymous', user: null, loginTeacher: jest.fn().mockResolvedValue(undefined) }; });
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });
it('requires staff credentials and shows login errors without granting access', async () => {
  await mount();
  const submit = () => tree.root.findAllByType(FormButton).find(b => b.props.label === '관리자 로그인');
  await act(async () => submit().props.onPress());
  expect(mockAuth.loginTeacher).not.toHaveBeenCalled();
  const fields = tree.root.findAllByType(FormInput);
  await act(async () => { fields[0].props.onChangeText(' 테스트학원 '); fields[1].props.onChangeText('김선생'); fields[2].props.onChangeText('1234'); });
  mockAuth.loginTeacher.mockRejectedValueOnce(new Error('학교·이름·번호를 확인해 주세요.'));
  await act(async () => submit().props.onPress());
  expect(mockAuth.loginTeacher).toHaveBeenCalledWith({ school: '테스트학원', name: '김선생', phoneLast4: '1234' });
  expect(JSON.stringify(tree.toJSON())).toContain('학교·이름·번호');
  expect(tree.root.findAllByType('redirect')).toHaveLength(0);
});
it('opens the workspace only for an authenticated teacher', async () => {
  mockAuth = { ...mockAuth, status: 'authenticated', user: { role: 'TEACHER' } };
  await mount();
  expect(tree.root.findByType('redirect').props.href).toBe('/admin');
});
it('explains why an authenticated student cannot enter', async () => {
  mockAuth = { ...mockAuth, status: 'authenticated', user: { role: 'STUDENT' } };
  await mount();
  expect(tree.root.findAllByType('redirect')).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('학생 계정으로는 접근할 수 없어요');
});
