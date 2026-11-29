const React = require('react');
const { act, create } = require('react-test-renderer');

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('./MainScroll', () => ({ MainScroll: ({ children }) => children }));
const mockSearch = jest.fn();
jest.mock('../api/schools', () => ({ searchSchools: (...a) => mockSearch(...a) }));

const { CredentialsForm } = require('./CredentialsForm');
let tree;
const onSubmit = jest.fn(async () => {});
const byLabel = (label) => tree.root.findByProps({ accessibilityLabel: label });
const button = () => tree.root.findByProps({ label: '가입하기' });
const text = () => JSON.stringify(tree.toJSON());
const press = (label) => act(async () => byLabel(label).props.onPress());

beforeEach(async () => {
  jest.useFakeTimers();
  onSubmit.mockClear();
  mockSearch.mockReset();
  mockSearch.mockResolvedValue([{ code: '1', name: '동국대학교사범대학부속고등학교', kind: '고등학교', region: '서울특별시' }]);
  await act(async () => {
    tree = create(React.createElement(CredentialsForm, { submitLabel: '가입하기', onSubmit, linkLabel: '로그인', linkHref: '/login', showValid: true }));
  });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.useRealTimers();
});

test('picks a school from search, keeps the button off until every field is valid, then submits', async () => {
  expect(byLabel('이름').props.placeholder).toBe('예: 홍길동');
  expect(byLabel('이름').props.placeholderTextColor).toBeTruthy();
  expect(button().props.disabled).toBe(true);
  expect(text()).not.toContain('저장하지 않아요');

  await press('학교 검색하기');
  await act(async () => byLabel('학교 이름 검색').props.onChangeText('동국대'));
  await act(async () => jest.advanceTimersByTime(300));
  expect(mockSearch).toHaveBeenCalledWith('동국대', expect.anything());
  expect(text()).toContain('고등학교 · 서울특별시');
  await press('동국대학교사범대학부속고등학교 고르기');
  expect(text()).toContain('동국대학교사범대학부속고등학교');

  await act(async () => byLabel('이름').props.onChangeText('홍길동'));
  await act(async () => byLabel('휴대폰 번호 뒤 4자리').props.onChangeText('12a34'));
  expect(button().props.disabled).toBe(false);
  await act(async () => button().props.onPress());
  expect(onSubmit).toHaveBeenCalledWith({ school: '동국대학교사범대학부속고등학교', name: '홍길동', phoneLast4: '1234' });
});

test('a school missing from the list can be used as typed', async () => {
  mockSearch.mockResolvedValue([]);
  await press('학교 검색하기');
  await act(async () => byLabel('학교 이름 검색').props.onChangeText('동국대부속고'));
  await act(async () => jest.advanceTimersByTime(300));
  expect(text()).toContain('검색 결과가 없어요');
  await press('동국대부속고 그대로 쓰기');
  expect(byLabel('학교: 동국대부속고. 눌러서 바꾸기')).toBeTruthy();
});
