import { ApiError, request } from '../api/client';
import { session } from '../auth/session';
import type { Word } from '../data/types';
import type { TeacherClassroom } from './api';
import { MAX_WORDS } from './excel';

const ROOT = '/api/teacher/workspace/classrooms';
export type ClassroomStudent = { id: number; name: string; school: string | null };
export async function getClassroomStudents(id: number): Promise<ClassroomStudent[]> {
  const raw = await session.call(token => request<unknown>(`${ROOT}/${id}/students`, { token }));
  if (!Array.isArray(raw) || !raw.every(s => s && Number.isInteger(s.id) && typeof s.name === 'string' && (s.school === null || typeof s.school === 'string'))) {
    throw new ApiError(0, '학생 목록 응답이 올바르지 않아요.');
  }
  return raw;
}
export const moveClassroomStudent = (classroomId: number, studentId: number, targetId: number) => session.call(token =>
  request<void>(`${ROOT}/${classroomId}/students/${studentId}/classroom`, { token, method: 'PUT', body: { classroomId: targetId } }));
export const removeClassroomStudent = (classroomId: number, studentId: number) => session.call(token =>
  request<void>(`${ROOT}/${classroomId}/students/${studentId}`, { token, method: 'DELETE' }));
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');
export function isWord(value: unknown): value is Word {
  if (!value || typeof value !== 'object') return false;
  const w = value as Word;
  return typeof w.id === 'string' && !!w.id && typeof w.word === 'string' && typeof w.chapter === 'string' &&
    strings(w.meanings) && strings(w.synonyms) && !!w.details &&
    ['example', 'exampleKo', 'exampleMeaning'].every(k => typeof w.details[k as keyof Word['details']] === 'string') &&
    (w.partsOfSpeech === undefined || strings(w.partsOfSpeech)) &&
    (w.number === undefined || Number.isInteger(w.number)) &&
    (w.day === undefined || typeof w.day === 'string') &&
    (w.details.exampleForm === undefined || typeof w.details.exampleForm === 'string');
}
function catalog(raw: unknown): Word[] {
  if (!Array.isArray(raw) || !raw.every(isWord) || new Set(raw.map(w => w.id)).size !== raw.length) {
    throw new ApiError(0, '단어 응답이 올바르지 않아요. 다시 불러와 주세요.');
  }
  return raw;
}
export async function listWorkspaceClassrooms(): Promise<TeacherClassroom[]> {
  const raw = await session.call(token => request<unknown>(ROOT, { token }));
  if (!Array.isArray(raw) || !raw.every(c => c && Number.isInteger(c.id) && typeof c.name === 'string' && typeof c.code === 'string')) {
    throw new ApiError(0, '클래스 응답이 올바르지 않아요.');
  }
  return raw.map(c => ({
    id: c.id, name: c.name, code: c.code,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : '',
    joinable: typeof c.joinable === 'boolean' ? c.joinable : true,
    studentCount: typeof c.studentCount === 'number' ? c.studentCount : 0,
  }));
}
export const getClassroomWords = async (id: number) => catalog(await session.call(token => request<unknown>(`${ROOT}/${id}/words`, { token })));
export const updateClassroomWords = async (id: number, baseWords: Word[], words: Word[]) => catalog(await session.call(token =>
  request<unknown>(`${ROOT}/${id}/words`, { token, method: 'PUT', body: { baseWords, words } })));

export function draftErrors(words: Word[]): string[] {
  const errors: string[] = [];
  if (words.length > MAX_WORDS) errors.push(`한 클래스에는 ${MAX_WORDS}개까지 반영할 수 있어요.`);
  const ids = new Set<string>();
  for (const [i, w] of words.entries()) {
    const label = `${i + 1}행`;
    if (ids.has(w.id)) errors.push(`${label}: 중복된 단어 ID예요.`);
    ids.add(w.id);
    if (!w.word.trim() || !w.chapter.trim() || !w.meanings.length || w.meanings.some(m => !m.trim())) errors.push(`${label}: 단어, Week, 뜻을 채워 주세요.`);
    if (w.day && w.day.length > 100) errors.push(`${label}: Day는 100자 이내로 적어 주세요.`);
    if (w.chapter.length > 100 || w.id.length > 180 || JSON.stringify(w).length > 50000) errors.push(`${label}: 입력한 내용이 너무 길어요.`);
    if (w.synonyms.length !== w.meanings.length || (w.partsOfSpeech && w.partsOfSpeech.length !== w.meanings.length)) errors.push(`${label}: 뜻·품사·동의어 줄 수를 맞춰 주세요.`);
    if (!!w.details.example.trim() !== !!w.details.exampleKo.trim()) errors.push(`${label}: 예문과 해석을 함께 적어 주세요.`);
    if (w.details.exampleMeaning && !w.details.exampleKo.includes(w.details.exampleMeaning)) errors.push(`${label}: 강조 표현이 해석 안에 있어야 해요.`);
    if (w.details.exampleForm && !w.details.example.toLowerCase().includes(w.details.exampleForm.toLowerCase())) errors.push(`${label}: 활용형이 예문 안에 있어야 해요.`);
  }
  return errors;
}

// An imported Week/number identifies the same existing word, preserving bookmarks.
export function mergeImported(base: Word[], imported: Word[]): Word[] {
  const next = [...base];
  for (const word of imported) {
    const index = next.findIndex(w => w.id === word.id || (w.chapter === word.chapter && w.number !== undefined && w.number === word.number));
    if (index < 0) next.push(word);
    else next[index] = { ...word, id: next[index].id };
  }
  return next;
}

/** Excel clipboard TSV, including quoted cells containing tabs or newlines. */
export function pastedCells(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const source = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"' && (quoted || cell === '')) {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === '\t' || c === '\n')) {
      row.push(cell); cell = '';
      if (c === '\n') { rows.push(row); row = []; }
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
