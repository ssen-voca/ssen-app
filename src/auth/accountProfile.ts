import type { User } from '../api/auth';

// 내 정보 프로필 카드의 배지와 정보 칸. 조교는 교사와 권한이 같고 표시만 다르다.
// 교사의 수업 수는 따로 불러오므로 아직 모르면(null) '-'로 보인다.
export function accountProfile(user: User, classroomCount: number | null = null): { badge: string; info: { label: string; value: string }[] } {
  if (user.role === 'TEACHER') {
    return {
      badge: user.position === 'ASSISTANT' ? '조교' : '선생님',
      info: [
        { label: '학교', value: user.school || '-' },
        { label: '수업', value: classroomCount === null ? '-' : `${classroomCount}개` },
      ],
    };
  }
  return {
    badge: '학생',
    info: [
      { label: '학교', value: user.school || '-' },
      { label: '수업', value: user.classroom?.name || '참여 전' },
    ],
  };
}
