const React = require('react');
const { act, create } = require('react-test-renderer');
let mockAuth;
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() }, usePathname: () => '/' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../inquiry/api', () => ({ unreadCount: jest.fn() }));
const { unreadCount } = require('../inquiry/api');
const { BottomNav } = require('./BottomNav');
let tree;
async function mount() { await act(async () => { tree = create(React.createElement(BottomNav)); }); }
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });

it('shows a red dot on 내 정보 when a student has an unread answer', async () => {
  mockAuth = { user: { id: 1, role: 'STUDENT' } };
  unreadCount.mockResolvedValue(1);
  await mount();
  expect(tree.root.findAllByProps({ testID: 'nav-unread-dot' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ accessibilityLabel: '내 정보, 새 답변 있음' }).length).toBeGreaterThan(0);
});

it('never asks the server for teachers', async () => {
  mockAuth = { user: { id: 2, role: 'TEACHER' } };
  await mount();
  expect(unreadCount).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'nav-unread-dot' })).toHaveLength(0);
});
