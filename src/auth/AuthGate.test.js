const React = require('react');
const { act, create } = require('react-test-renderer');

let mockAuth;
let mockPath;
jest.mock('expo-router', () => ({ Redirect: ({ href }) => `redirect:${href}`, usePathname: () => mockPath }));
jest.mock('./AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../components/CredentialsForm', () => ({ AuthView: ({ title, children }) => [title, children] }));

const { AuthGate } = require('./AuthGate');
const render = async () => {
  let tree;
  await act(async () => {
    tree = create(React.createElement(AuthGate, null, 'app'));
  });
  return JSON.stringify(tree.toJSON());
};

test('only signed-in users get past the login and signup screens', async () => {
  mockAuth = { status: 'anonymous', retry: jest.fn() };
  mockPath = '/';
  expect(await render()).toContain('redirect:/login');
  mockPath = '/study';
  expect(await render()).toContain('redirect:/login');
  mockPath = '/signup';
  expect(await render()).toBe('"app"');
  mockAuth = { status: 'authenticated', retry: jest.fn() };
  mockPath = '/study';
  expect(await render()).toBe('"app"');
  mockAuth = { status: 'unreachable', retry: jest.fn() };
  expect(await render()).toContain('서버에 연결할 수 없어요');
});

test('administrator login stays public and anonymous workspace visitors use the staff login', async () => {
  mockAuth = { status: 'anonymous', retry: jest.fn() };
  mockPath = '/admin-login';
  expect(await render()).toBe('"app"');
  mockPath = '/admin';
  expect(await render()).toContain('redirect:/admin-login');
});
