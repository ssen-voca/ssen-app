const React = require('react');
const { act, create } = require('react-test-renderer');
jest.mock('./api', () => ({ unreadCount: jest.fn() }));
const { unreadCount } = require('./api');
const { clearUnread, refreshUnread, useUnread } = require('./unread');

let seen;
function Probe() { seen = useUnread(); return null; }
let tree;
beforeEach(async () => { await act(async () => { tree = create(React.createElement(Probe)); clearUnread(); }); });
afterEach(async () => { await act(async () => tree.unmount()); jest.clearAllMocks(); });

it('shows the latest count and ignores a late older answer', async () => {
  let resolveOld;
  unreadCount.mockReturnValueOnce(new Promise((r) => { resolveOld = r; })).mockResolvedValueOnce(2);
  const old = refreshUnread();
  await act(async () => { await refreshUnread(); });
  expect(seen).toBe(2);
  await act(async () => { resolveOld(5); await old; });
  expect(seen).toBe(2);
});

it('clearUnread hides the dot and drops a pending refresh', async () => {
  unreadCount.mockResolvedValueOnce(3);
  await act(async () => { await refreshUnread(); });
  expect(seen).toBe(3);
  let resolve;
  unreadCount.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
  const pending = refreshUnread();
  await act(async () => clearUnread());
  await act(async () => { resolve(4); await pending; });
  expect(seen).toBe(0);
});

it('keeps the current count when the server cannot be reached', async () => {
  unreadCount.mockResolvedValueOnce(1);
  await act(async () => { await refreshUnread(); });
  unreadCount.mockRejectedValueOnce(new Error('offline'));
  await act(async () => { await refreshUnread(); });
  expect(seen).toBe(1);
});
