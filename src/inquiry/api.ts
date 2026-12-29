import { ApiError, request } from '../api/client';
import { session } from '../auth/session';

export type InquiryCategory = 'APP' | 'WORD' | 'CLASS' | 'OTHER';
export type InquiryStatus = 'NEW' | 'CHECKING' | 'ON_HOLD' | 'ANSWERED';
export type Inquiry = {
  id: number;
  category: InquiryCategory;
  content: string;
  status: InquiryStatus;
  answer: string | null;
  answeredAt: string | null;
  answerRead: boolean;
  createdAt: string;
};

export const CATEGORY_LABELS: Record<InquiryCategory, string> = {
  APP: '앱 이용',
  WORD: '단어 내용 오류',
  CLASS: '수업 관련',
  OTHER: '기타',
};
export const CATEGORIES = Object.keys(CATEGORY_LABELS) as InquiryCategory[];
export const CONTENT_MIN = 10;
export const CONTENT_MAX = 1000;

const BAD_RESPONSE = '서버 응답이 올바르지 않아요';

// 서버 응답 모양이 다르면 화면이 깨지지 않도록 여기서 거른다.
export function toInquiry(value: unknown): Inquiry {
  const raw = value as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'number' || typeof raw.content !== 'string'
    || !(typeof raw.category === 'string' && raw.category in CATEGORY_LABELS)
    || !['NEW', 'CHECKING', 'ON_HOLD', 'ANSWERED'].includes(raw.status as string)) {
    throw new ApiError(0, BAD_RESPONSE);
  }
  return {
    id: raw.id,
    category: raw.category as InquiryCategory,
    content: raw.content,
    status: raw.status as InquiryStatus,
    answer: typeof raw.answer === 'string' ? raw.answer : null,
    answeredAt: typeof raw.answeredAt === 'string' ? raw.answeredAt : null,
    answerRead: raw.answerRead !== false,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export async function sendInquiry(body: { category: InquiryCategory; content: string }): Promise<Inquiry> {
  return toInquiry(await session.call((token) => request<unknown>('/api/me/inquiries', { method: 'POST', body, token })));
}

export async function listMyInquiries(): Promise<Inquiry[]> {
  const raw = await session.call((token) => request<unknown>('/api/me/inquiries', { token }));
  if (!Array.isArray(raw)) throw new ApiError(0, BAD_RESPONSE);
  return raw.map(toInquiry);
}

export async function markRead(id: number): Promise<void> {
  await session.call((token) => request<void>(`/api/me/inquiries/${id}/read`, { method: 'POST', token }));
}

export async function unreadCount(): Promise<number> {
  const raw = await session.call((token) => request<{ count?: unknown }>('/api/me/inquiries/unread-count', { token }));
  return typeof raw?.count === 'number' ? raw.count : 0;
}

// 학생에게 보이는 상태: 답변이 달렸는지만 알려 준다.
export function studentStatusLabel(status: InquiryStatus): string {
  return status === 'ANSWERED' ? '답변 완료' : '답변 대기';
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`;
}
