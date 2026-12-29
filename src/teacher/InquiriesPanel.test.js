const React = require('react');
const { act, create } = require('react-test-renderer');
jest.mock('./api', () => ({ listInquiries: jest.fn(), setInquiryStatus: jest.fn(), answerInquiry: jest.fn() }));
const api = require('./api');
const { InquiriesPanel } = require('./InquiriesPanel');

const base = { category: 'WORD', answer: null, answeredAt: null, answerRead: true, answeredBy: null, createdAt: '2026-12-29T05:00:00Z' };
const items = [
  { ...base, id: 1, content: 'abandon 뜻 추가해 주세요', status: 'NEW', student: { id: 11, name: '김민지', school: '서울고', classroom: '고2 월수반' } },
  { ...base, id: 2, category: 'APP', content: '학습 화면이 멈춰요', status: 'CHECKING', student: { id: 12, name: '박준호', school: '한빛고', classroom: null } },
  { ...base, id: 3, category: 'CLASS', content: '범위 궁금해요', status: 'ANSWERED', answer: 'Week 2까지', answeredAt: '2026-12-29T06:00:00Z', answeredBy: '데모쌤', student: { id: 11, name: '김민지', school: '서울고', classroom: '고2 월수반' } },
];
let tree;
const text = () => JSON.stringify(tree.toJSON());
const filter = label => tree.root.findAllByType('button').find(b => b.props['aria-pressed'] !== undefined && b.children[0] === label);
const rows = () => tree.root.findAllByType('button').filter(b => b.props.role === 'listitem');
async function mount() { await act(async () => { tree = create(React.createElement(InquiriesPanel)); }); }
beforeEach(() => { api.listInquiries.mockResolvedValue(items); });
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });

it('counts each status and filters the list', async () => {
  await mount();
  const counts = ['전체', '새 문의', '확인 중', '보류', '답변 완료'].map(l => filter(l).findByType('b').children[0]);
  expect(counts).toEqual(['3', '1', '1', '0', '1']);
  expect(rows()).toHaveLength(3);
  await act(async () => filter('확인 중').props.onClick());
  expect(rows()).toHaveLength(1);
  expect(text()).toContain('박준호');
  await act(async () => filter('보류').props.onClick());
  expect(text()).toContain('이 상태의 문의가 없어요');
});

it('shows who asked, changes the status, and saves an answer', async () => {
  await mount();
  await act(async () => rows()[0].props.onClick());
  expect(text()).toContain('서울고 · 고2 월수반');
  expect(text()).toContain('abandon 뜻 추가해 주세요');
  api.setInquiryStatus.mockResolvedValue({ ...items[0], status: 'CHECKING' });
  await act(async () => tree.root.findByProps({ id: 'inquiry-status' }).props.onChange({ target: { value: 'CHECKING' } }));
  expect(api.setInquiryStatus).toHaveBeenCalledWith(1, 'CHECKING');
  await act(async () => tree.root.findByProps({ id: 'inquiry-answer' }).props.onChange({ target: { value: '  추가했어요  ' } }));
  api.answerInquiry.mockResolvedValue({ ...items[0], status: 'ANSWERED', answer: '추가했어요', answeredAt: '2026-12-29T07:00:00Z', answeredBy: '데모쌤' });
  const save = tree.root.findAllByType('button').find(b => b.children[0] === '답변 저장');
  await act(async () => save.props.onClick());
  expect(api.answerInquiry).toHaveBeenCalledWith(1, '추가했어요');
  expect(rows()[0].findAllByType('span')[0].children[0]).toBe('답변 완료');
  expect(tree.root.findAllByType('button').some(b => b.children[0] === '답변 수정')).toBe(true);
});

it('keeps the answer on screen and shows the error when saving fails', async () => {
  await mount();
  await act(async () => rows()[1].props.onClick());
  await act(async () => tree.root.findByProps({ id: 'inquiry-answer' }).props.onChange({ target: { value: '확인 중이에요' } }));
  api.answerInquiry.mockRejectedValue(new Error('서버에 연결할 수 없어요'));
  await act(async () => tree.root.findAllByType('button').find(b => b.children[0] === '답변 저장').props.onClick());
  expect(text()).toContain('서버에 연결할 수 없어요');
  expect(tree.root.findByProps({ id: 'inquiry-answer' }).props.value).toBe('확인 중이에요');
});
