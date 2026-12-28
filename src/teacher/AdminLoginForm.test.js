const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { replace: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../components/MainScroll', () => ({ MainScroll: ({ children }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const Form = require('./AdminLoginForm').default;
const { FormButton } = require('../components/FormControls');
const { AuthField } = require('../components/CredentialsForm');
let tree;
async function mount() { await act(async () => { tree = create(React.createElement(Form)); }); }
beforeEach(() => { mockAuth = { status: 'anonymous', user: null, loginTeacher: jest.fn().mockResolvedValue(undefined) }; });
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });
it('requires staff credentials and shows login errors without granting access', async () => {
  await mount();
  const submit = () => tree.root.findAllByType(FormButton).find(b => b.props.label === '로그인');
  await act(async () => submit().props.onPress());
  expect(mockAuth.loginTeacher).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('관리자 비밀번호를 입력해 주세요');
  const fields = tree.root.findAllByType(AuthField);
  expect(fields.map(f => f.props.label)).toEqual(['이름', '휴대폰 번호 뒤 4자리', '관리자 비밀번호']);
  await act(async () => { fields[0].props.onChangeText(' 김선생 '); fields[1].props.onChangeText('12a34'); fields[2].props.onChangeText('shared-pass'); });
  mockAuth.loginTeacher.mockRejectedValueOnce(new Error('이름, 휴대폰 번호 또는 관리자 비밀번호가 올바르지 않아요.'));
  await act(async () => submit().props.onPress());
  expect(mockAuth.loginTeacher).toHaveBeenCalledWith({ name: '김선생', phoneLast4: '1234', adminPassword: 'shared-pass' });
  expect(JSON.stringify(tree.toJSON())).toContain('관리자 비밀번호가 올바르지 않아요');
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
