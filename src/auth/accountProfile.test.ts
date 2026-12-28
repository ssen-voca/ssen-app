import type { User } from '../api/auth';
import { accountProfile } from './accountProfile';

const base: User = { id: 1, name: '김', role: 'STUDENT', position: null, email: null, school: '동국대부속고', classroom: null };

describe('accountProfile', () => {
  it('labels teachers and assistants with their school and classroom count', () => {
    expect(accountProfile({ ...base, role: 'TEACHER', position: 'TEACHER' }, 3)).toEqual({
      badge: '선생님',
      info: [{ label: '학교', value: '동국대부속고' }, { label: '수업', value: '3개' }],
    });
    expect(accountProfile({ ...base, role: 'TEACHER', position: 'ASSISTANT', school: null }, 0)).toEqual({
      badge: '조교',
      info: [{ label: '학교', value: '-' }, { label: '수업', value: '0개' }],
    });
    expect(accountProfile({ ...base, role: 'TEACHER', position: 'TEACHER' }).info[1]).toEqual({ label: '수업', value: '-' });
  });

  it('shows a student school and classroom, with fallbacks', () => {
    expect(accountProfile({ ...base, classroom: { id: 3, name: '겨울 특강 A반', code: 'ABC234' } })).toEqual({
      badge: '학생',
      info: [{ label: '학교', value: '동국대부속고' }, { label: '수업', value: '겨울 특강 A반' }],
    });
    expect(accountProfile({ ...base, school: null }).info).toEqual([{ label: '학교', value: '-' }, { label: '수업', value: '참여 전' }]);
  });
});
