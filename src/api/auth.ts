import { ApiError, request } from './client';

export type Tokens = { accessToken: string; refreshToken: string };
export type Credentials = { school: string; name: string; phoneLast4: string };
export type TeacherCredentials = { name: string; phoneLast4: string; adminPassword: string };
export type Classroom = { id: number; name: string; code: string };
// 교사 계정의 표시 구분. 조교는 교사와 권한이 같고(role은 TEACHER) 표시만 다르다. 학생은 null.
export type Position = 'TEACHER' | 'ASSISTANT';
export type User = {
  id: number;
  name: string;
  role: string;
  position: Position | null;
  email: string | null;
  school: string | null;
  classroom: Classroom | null;
};

const BAD_RESPONSE = '서버 응답이 올바르지 않아요';

// 2xx여도 형태가 다르면(프록시·잘못된 서버·구버전 서버 등) 인증 상태가 깨지지 않도록 여기서 걸러낸다.
function fields(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new ApiError(0, BAD_RESPONSE);
  return value as Record<string, unknown>;
}

function str(value: unknown): string {
  if (typeof value !== 'string' || value === '') throw new ApiError(0, BAD_RESPONSE);
  return value;
}

function toTokens(value: unknown): Tokens {
  const raw = fields(value);
  return { accessToken: str(raw.accessToken), refreshToken: str(raw.refreshToken) };
}

function toClassroom(value: unknown): Classroom | null {
  if (value === null) return null;
  const raw = fields(value);
  if (typeof raw.id !== 'number' || typeof raw.name !== 'string' || typeof raw.code !== 'string') {
    throw new ApiError(0, BAD_RESPONSE);
  }
  return { id: raw.id, name: raw.name, code: raw.code };
}

// 표시용 값이라 인증이 깨지지 않게 관대하게 읽는다: 구버전 서버처럼 키가 없거나 모르는 값이면 교사는 교사로, 그 밖은 null로 본다.
function toPosition(value: unknown, role: string): Position | null {
  if (role !== 'TEACHER') return null;
  return value === 'ASSISTANT' ? 'ASSISTANT' : 'TEACHER';
}

function toUser(value: unknown): User {
  const raw = fields(value);
  if (typeof raw.id !== 'number' || typeof raw.name !== 'string' || typeof raw.role !== 'string') {
    throw new ApiError(0, BAD_RESPONSE);
  }
  if (raw.email !== null && typeof raw.email !== 'string') throw new ApiError(0, BAD_RESPONSE);
  // school·classroom 키가 없으면(undefined) 구버전 응답이므로 거절한다. 없는 값은 명시적인 null이다.
  if (raw.school !== null && typeof raw.school !== 'string') throw new ApiError(0, BAD_RESPONSE);
  return {
    id: raw.id,
    name: raw.name,
    role: raw.role,
    position: toPosition(raw.position, raw.role),
    email: raw.email,
    school: raw.school,
    classroom: toClassroom(raw.classroom),
  };
}

export async function signup(credentials: Credentials): Promise<Tokens> {
  return toTokens(await request<unknown>('/api/auth/signup', { method: 'POST', body: credentials }));
}

export async function login(credentials: Credentials): Promise<Tokens> {
  return toTokens(await request<unknown>('/api/auth/login', { method: 'POST', body: credentials }));
}

export async function refresh(refreshToken: string): Promise<{ accessToken: string }> {
  const raw = fields(await request<unknown>('/api/auth/refresh', { method: 'POST', body: { refreshToken } }));
  return { accessToken: str(raw.accessToken) };
}

export async function getMe(accessToken: string): Promise<User> {
  return toUser(await request<unknown>('/api/users/me', { token: accessToken }));
}

export async function joinClassroom(accessToken: string, code: string): Promise<Classroom> {
  const classroom = toClassroom(await request<unknown>('/api/me/classroom', { method: 'POST', body: { code }, token: accessToken }));
  // 참여 응답은 항상 수업이어야 한다. null이면 잘못된 응답으로 본다.
  if (!classroom) throw new ApiError(0, BAD_RESPONSE);
  return classroom;
}

// 서버는 수업이 없어도 204를 돌려준다(여러 번 불러도 같다).
export async function leaveClassroom(accessToken: string): Promise<void> {
  await request<void>('/api/me/classroom', { method: 'DELETE', token: accessToken });
}

// 선생님·조교는 이름·번호와 관리자 공통 비밀번호로 들어온다. AuthContext가 TEACHER인지 다시 확인한 뒤 저장한다.
export async function loginTeacher(credentials: TeacherCredentials): Promise<Tokens> {
  return toTokens(await request<unknown>('/api/auth/admin-login', { method: 'POST', body: credentials }));
}

// 선생님·조교 가입. 공통 비밀번호는 로그인할 때만 받으므로 가입은 토큰 없이 201로 끝난다.
export async function adminSignup(credentials: { name: string; phoneLast4: string }): Promise<void> {
  await request<void>('/api/auth/admin-signup', { method: 'POST', body: credentials });
}
