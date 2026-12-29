import { useSyncExternalStore } from 'react';
import { unreadCount } from './api';

// 학생의 안 읽은 답변 수. 하단 내 정보 탭과 문의하기 메뉴의 빨간 점이 같은 값을 본다.
let count = 0;
let generation = 0;
const listeners = new Set<() => void>();

function set(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUnread(): number {
  return useSyncExternalStore(subscribe, () => count, () => 0);
}

// 학생일 때만 부른다. 늦게 도착한 옛 응답이 최신 값을 덮지 않게 하고, 실패하면 지금 값을 그대로 둔다.
export async function refreshUnread(): Promise<void> {
  const mine = ++generation;
  try {
    const next = await unreadCount();
    if (mine === generation) set(next);
  } catch {}
}

// 로그아웃하거나 학생이 아니면 점을 끈다.
export function clearUnread(): void {
  generation++;
  set(0);
}
