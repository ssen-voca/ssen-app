import { ApiError, request } from '../api/client';
import { draftErrors, getClassroomStudents, getClassroomWords, listWorkspaceClassrooms, mergeImported, moveClassroomStudent, pastedCells, removeClassroomStudent, updateClassroomWords } from './workspace';
import type { Word } from '../data/types';
jest.mock('../api/client', () => ({ ...jest.requireActual('../api/client'), request: jest.fn() }));
jest.mock('../auth/session', () => ({ session: { call: (fn: (token: string) => unknown) => fn('staff-token') } }));
const mockRequest = request as jest.MockedFunction<typeof request>;
const word: Word = { id: 'server-id', number: 1, word: 'study', chapter: 'Week 1', meanings: ['공부하다'], synonyms: ['learn'], details: { example: '', exampleKo: '', exampleMeaning: '' } };
beforeEach(() => mockRequest.mockReset());
it('reads the roster and scopes student changes to the original classroom', async () => {
  mockRequest.mockResolvedValueOnce([{ id: 10, name: '김하늘', school: null }]).mockResolvedValue(undefined);
  await expect(getClassroomStudents(2)).resolves.toEqual([{ id: 10, name: '김하늘', school: null }]);
  await moveClassroomStudent(2, 10, 3);
  expect(mockRequest).toHaveBeenLastCalledWith('/api/teacher/workspace/classrooms/2/students/10/classroom', { token: 'staff-token', method: 'PUT', body: { classroomId: 3 } });
  await removeClassroomStudent(2, 10);
  expect(mockRequest).toHaveBeenLastCalledWith('/api/teacher/workspace/classrooms/2/students/10', { token: 'staff-token', method: 'DELETE' });
});
it('parses Excel block paste including multiline and escaped quotes', () => {
  expect(pastedCells('study\tWeek 1\t"공부하다\n연구하다"\r\nlearn\tWeek 2\t"He said ""hello"""\r\n')).toEqual([
    ['study', 'Week 1', '공부하다\n연구하다'], ['learn', 'Week 2', 'He said "hello"'],
  ]);
});
it('loads the shared staff list and class catalog without joining a class', async () => {
  mockRequest.mockResolvedValueOnce([{ id: 2, name: 'B반', code: 'ABC234' }]).mockResolvedValueOnce([word]);
  expect(await listWorkspaceClassrooms()).toHaveLength(1);
  await expect(getClassroomWords(2)).resolves.toEqual([word]);
  expect(mockRequest).toHaveBeenLastCalledWith('/api/teacher/workspace/classrooms/2/words', { token: 'staff-token' });
});
it('sends the original snapshot for conflict detection and preserves conflict errors', async () => {
  mockRequest.mockRejectedValue(new ApiError(409, '다른 쌤이 먼저 수정했어요'));
  await expect(updateClassroomWords(2, [word], [{ ...word, word: 'learn' }])).rejects.toMatchObject({ status: 409 });
  expect(mockRequest).toHaveBeenCalledWith('/api/teacher/workspace/classrooms/2/words', expect.objectContaining({ method: 'PUT', body: { baseWords: [word], words: [{ ...word, word: 'learn' }] } }));
});
it.each([null, {}, [{}], [{ ...word, details: {} }], [word, word]])('rejects malformed or duplicate catalog responses: %j', async raw => {
  mockRequest.mockResolvedValue(raw);
  await expect(getClassroomWords(2)).rejects.toBeInstanceOf(ApiError);
});
it('merges imported Week/number into the stored ID so bookmarks survive', () => {
  const imported = { ...word, id: 'import:Week 1:1', word: 'studied' };
  expect(mergeImported([word], [imported])).toEqual([{ ...imported, id: 'server-id' }]);
  expect(mergeImported([word], [{ ...imported, number: 2 }])).toHaveLength(2);
});
it('blocks incomplete meanings, mismatched arrays and invalid examples', () => {
  expect(draftErrors([word])).toEqual([]);
  expect(draftErrors([{ ...word, meanings: ['', '둘'] }]).length).toBeGreaterThan(0);
  expect(draftErrors([{ ...word, details: { example: 'He studies.', exampleKo: '', exampleMeaning: '' } }])).toHaveLength(1);
  expect(draftErrors([{ ...word, details: { example: 'He studies.', exampleKo: '그는 공부한다.', exampleMeaning: '없음' } }])).toHaveLength(1);
  expect(draftErrors([])).toEqual([]); // Explicitly reviewed deletion of all words is supported.
});
