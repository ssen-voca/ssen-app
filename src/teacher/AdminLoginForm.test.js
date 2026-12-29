const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { replace: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../api/auth', () => ({ adminSignup: jest.fn() }));
jest.mock('../components/MainScroll', () => ({ MainScroll: ({ children }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const Form = require('./AdminLoginForm').default;
const { FormButton } = require('../components/FormControls');
const { AuthField } = require('../components/CredentialsForm');
const { adminSignup } = require('../api/auth');
const { router } = require('expo-router');
let tree;
async function mount(props) { await act(async () => { tree = create(React.createElement(Form, props)); }); }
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
it('signs up staff with only a name and number, then sends them to admin login', async () => {
  await mount({ signup: true });
  const text = () => JSON.stringify(tree.toJSON());
  expect(text()).toContain('관리자 회원가입');
  const fields = tree.root.findAllByType(AuthField);
  expect(fields.map(f => f.props.label)).toEqual(['이름', '휴대폰 번호 뒤 4자리']);
  await act(async () => { fields[0].props.onChangeText(' 박조교 '); fields[1].props.onChangeText('5678'); });
  adminSignup.mockRejectedValueOnce(new Error('이미 가입된 관리자예요. 로그인해 주세요.'));
  const submit = () => tree.root.findAllByType(FormButton).find(b => b.props.label === '가입하기');
  await act(async () => submit().props.onPress());
  expect(text()).toContain('이미 가입된 관리자예요');
  adminSignup.mockResolvedValueOnce(undefined);
  await act(async () => submit().props.onPress());
  expect(adminSignup).toHaveBeenLastCalledWith({ name: '박조교', phoneLast4: '5678' });
  expect(mockAuth.loginTeacher).not.toHaveBeenCalled();
  expect(text()).toContain('가입이 완료됐어요');
  await act(async () => tree.root.findByType(FormButton).props.onPress());
  expect(router.replace).toHaveBeenCalledWith('/admin-login');
});
it('links admin login to admin signup', async () => {
  await mount();
  const links = tree.root.findAll(n => typeof n.type !== 'string' && n.props.accessibilityRole === 'link');
  const link = links.find(n => JSON.stringify(n.props.children?.props?.children) === '"회원가입"');
  await act(async () => link.props.onPress());
  expect(router.replace).toHaveBeenCalledWith('/admin-signup');
});
it('toggles the shared admin password visibility', async () => {
  await mount();
  const password = () => tree.root.findAllByType(AuthField).find(f => f.props.label === '관리자 비밀번호');
  expect(password().props.secureTextEntry).toBe(true);
  await act(async () => tree.root.findByProps({ accessibilityLabel: '비밀번호 보기' }).props.onPress());
  expect(password().props.secureTextEntry).toBe(false);
  expect(tree.root.findAllByProps({ accessibilityLabel: '비밀번호 숨기기' }).length).toBeGreaterThan(0);
});
