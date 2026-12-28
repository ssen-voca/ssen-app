import type { Word } from './types';

export type ChapterGroup = { chapter: string; words: Word[] };

export function upsertWord(words: Word[], word: Word): Word[] {
  return words.some((item) => item.id === word.id)
    ? words.map((item) => (item.id === word.id ? word : item))
    : [word, ...words];
}

export function removeWord(words: Word[], id: string): Word[] {
  return words.filter((item) => item.id !== id);
}

export function chapterOptions(words: Word[]): string[] {
  return ['Week 1', ...new Set(words.map((word) => word.chapter).filter((chapter) => chapter && chapter !== 'Week 1'))];
}

/** 챕터 이름을 숫자 순서로 비교한다 (Week 2가 Week 10보다 앞). */
export function compareChapters(a: string, b: string): number {
  return a.localeCompare(b, 'ko', { numeric: true });
}

/** 챕터별로 묶는다. 챕터는 숫자 순서, 챕터 안의 단어는 저장된 순서를 유지한다. */
export function groupByChapter(words: Word[]): ChapterGroup[] {
  const groups = new Map<string, Word[]>();
  for (const word of words) {
    const group = groups.get(word.chapter);
    if (group) group.push(word);
    else groups.set(word.chapter, [word]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => compareChapters(a, b))
    .map(([chapter, list]) => ({ chapter, words: list }));
}

/** 홈 목록과 같은 순서(챕터 순서 → 저장된 순서)로 펼친 단어 목록. */
export function orderedWords(words: Word[]): Word[] {
  return groupByChapter(words).flatMap((group) => group.words);
}

/** 저장된 활성 챕터에 단어가 더 이상 없으면 전체('all')로 되돌린다. */
export function effectiveChapter(words: Word[], active: string): string {
  return active === 'all' || words.some((word) => word.chapter === active) ? active : 'all';
}

/** Week 선택지: 단어가 있는 Week(숫자 순서). */
export function weekTabs(words: Word[]): { value: string; label: string }[] {
  return groupByChapter(words).map((group) => ({ value: group.chapter, label: group.chapter }));
}

/** Day 선택지: 이 단어들에 있는 Day(숫자 순서). Day가 하나도 없으면 빈 목록. */
export function dayTabs(words: Word[]): { value: string; label: string }[] {
  const days = [...new Set(words.flatMap((word) => (word.day ? [word.day] : [])))].sort(compareChapters);
  return days.map((day) => ({ value: day, label: day }));
}
