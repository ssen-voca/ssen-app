const React = require('react');
const { act, create } = require('react-test-renderer');

let mockAuth;
const mockToast = jest.fn();
jest.mock('expo-router', () => ({ Redirect: ({ href }) => require('react').createElement('redirect', { href }), router: { push: jest.fn() } }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../components/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../components/MainScroll', () => ({ MainScroll: ({ children }) => children }));
jest.mock('./api', () => ({ ...jest.requireActual('./api'), sendInquiry: jest.fn(), listMyInquiries: jest.fn(), markRead: jest.fn() }));
jest.mock('./unread', () => ({ refreshUnread: jest.fn() }));

const api = require('./api');
const { refreshUnread } = require('./unread');
const { FormButton } = require('../components/FormControls');
const Screen = require('./InquiryScreen').default;
const answered = { id: 7, category: 'CLASS', content: '다음 주 범위가 궁금해요', status: 'ANSWERED', answer: 'Week 2까지예요', answeredAt: '2026-12-29T05:00:00Z', answerRead: false, createdAt: '2026-12-28T05:00:00Z' };
let tree;
const text = () => JSON.stringify(tree.toJSON());
const submit = () => tree.root.findAllByType(FormButton).find((b) => b.props.label === '보내기');
const pressLabel = async (label) => {
  const node = tree.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && n.props.onPress)[0];
  await act(async () => node.props.onPress());
};
async function mount() { await act(async () => { tree = create(React.createElement(Screen)); }); }

beforeEach(() => {
  mockAuth = { status: 'authenticated', user: { id: 1, role: 'STUDENT' } };
  api.listMyInquiries.mockResolvedValue([answered]);
  api.markRead.mockResolvedValue(undefined);
});
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });

it('enables sending only with a type and 10+ characters, then sends and clears', async () => {
  await mount();
  expect(submit().props.disabled).toBe(true);
  const input = tree.root.findByProps({ accessibilityLabel: '문의 내용' });
  await act(async () => input.props.onChangeText('   짧아요   '));
  await pressLabel('문의 유형 선택');
  const option = tree.root.findAll((n) => typeof n.type !== 'string' && n.props.onPress && n.props.accessibilityState && 'selected' in n.props.accessibilityState)[1];
  await act(async () => option.props.onPress());
  expect(submit().props.disabled).toBe(true);
  await act(async () => tree.root.findByProps({ accessibilityLabel: '문의 내용' }).props.onChangeText('  Day 3 abandon 뜻이 틀렸어요  '));
  expect(submit().props.disabled).toBe(false);
  api.sendInquiry.mockResolvedValue({ ...answered, id: 8, category: 'WORD', content: 'Day 3 abandon 뜻이 틀렸어요', status: 'NEW', answer: null, answerRead: true });
  await act(async () => submit().props.onPress());
  expect(api.sendInquiry).toHaveBeenCalledWith({ category: 'WORD', content: 'Day 3 abandon 뜻이 틀렸어요' });
  expect(tree.root.findByProps({ accessibilityLabel: '문의 내용' }).props.value).toBe('');
  expect(mockToast).toHaveBeenCalledWith('문의를 보냈어요');
  expect(text()).toContain('답변 대기');
});

it('marks an unread answer as read when opened and refreshes the dot', async () => {
  await mount();
  expect(tree.root.findAllByProps({ testID: 'unread-dot' }).length).toBeGreaterThan(0);
  expect(text()).not.toContain('Week 2까지예요');
  await pressLabel('수업 관련 문의, 답변 완료, 새 답변');
  expect(text()).toContain('Week 2까지예요');
  expect(api.markRead).toHaveBeenCalledWith(7);
  expect(refreshUnread).toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'unread-dot' })).toHaveLength(0);
});

it('sends teachers back to their account page', async () => {
  mockAuth = { status: 'authenticated', user: { id: 2, role: 'TEACHER' } };
  await mount();
  expect(tree.root.findByType('redirect').props.href).toBe('/account');
  expect(api.listMyInquiries).not.toHaveBeenCalled();
});
