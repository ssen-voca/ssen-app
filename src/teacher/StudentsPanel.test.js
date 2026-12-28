const React = require('react');
const { act, create } = require('react-test-renderer');
jest.mock('./workspace', () => ({ getClassroomStudents: jest.fn(), moveClassroomStudent: jest.fn(), removeClassroomStudent: jest.fn() }));
const api = require('./workspace');
const { StudentsPanel } = require('./StudentsPanel');
const classes = [{ id: 1, name: 'A반', code: 'ABC234' }, { id: 2, name: 'B반', code: 'XYZ234' }];
const students = [{ id: 10, name: '김하늘', school: '서울고' }, { id: 11, name: '이봄', school: '가을고' }];
let tree;
const buttons = label => tree.root.findAllByType('button').filter(n => n.children.join('') === label);
async function mount() { await act(async () => { tree = create(React.createElement(StudentsPanel, { classroom: classes[0], classrooms: classes })); }); }
beforeEach(() => { api.getClassroomStudents.mockResolvedValue(students); api.moveClassroomStudent.mockResolvedValue(undefined); api.removeClassroomStudent.mockResolvedValue(undefined); });
afterEach(async () => { await act(async () => tree?.unmount()); jest.clearAllMocks(); });
it('shows the class roster and filters by school', async () => {
  await mount();
  expect(api.getClassroomStudents).toHaveBeenCalledWith(1);
  await act(async () => tree.root.findByType('input').props.onChange({ target: { value: '서울고' } }));
  const rows = tree.root.findByType('tbody').findAllByType('tr');
  expect(rows).toHaveLength(1);
  expect(rows[0].findByType('strong').children).toEqual(['김하늘']);
});
it('moves a student only after reviewing the target class', async () => {
  await mount();
  await act(async () => tree.root.findAllByType('select')[0].props.onChange({ target: { value: '2' } }));
  await act(async () => buttons('이동')[0].props.onClick());
  expect(api.moveClassroomStudent).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('B반');
  await act(async () => buttons('확인하고 반영')[0].props.onClick());
  expect(api.moveClassroomStudent).toHaveBeenCalledWith(1, 10, 2);
  expect(tree.root.findByType('tbody').findAllByType('tr')).toHaveLength(1);
});
it('cancels exclusion and retains the roster on a server conflict', async () => {
  await mount();
  await act(async () => buttons('수업에서 제외')[0].props.onClick());
  await act(async () => buttons('취소')[0].props.onClick());
  expect(api.removeClassroomStudent).not.toHaveBeenCalled();
  api.removeClassroomStudent.mockRejectedValueOnce(new Error('학생의 클래스가 변경됐어요'));
  await act(async () => buttons('수업에서 제외')[0].props.onClick());
  await act(async () => buttons('확인하고 반영')[0].props.onClick());
  expect(tree.root.findByType('tbody').findAllByType('tr')).toHaveLength(2);
  expect(JSON.stringify(tree.toJSON())).toContain('학생의 클래스가 변경됐어요');
});
