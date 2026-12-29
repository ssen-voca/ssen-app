import type { Word } from '../data/types';

export type Field = 'word' | 'chapter' | 'day' | 'meanings' | 'partsOfSpeech' | 'synonyms' | 'example' | 'exampleForm' | 'exampleKo' | 'exampleMeaning';
export type Cell = { wordId: string; column: number };
export type CellRange = { anchor: Cell; focus: Cell };
export const columns: { key: Field; label: string; width: number }[] = [
  { key: 'word', label: '단어', width: 150 }, { key: 'chapter', label: 'Week', width: 100 }, { key: 'day', label: 'Day', width: 100 },
  { key: 'meanings', label: '뜻', width: 190 }, { key: 'partsOfSpeech', label: '품사', width: 95 },
  { key: 'synonyms', label: '동의어', width: 170 }, { key: 'example', label: '영어 예문', width: 280 },
  { key: 'exampleForm', label: '예문 활용형', width: 130 }, { key: 'exampleKo', label: '예문 해석', width: 280 },
  { key: 'exampleMeaning', label: '해석 강조 표현', width: 150 },
];
export function valueOf(w: Word, key: Field): string {
  if (key === 'meanings' || key === 'synonyms' || key === 'partsOfSpeech') return (w[key] ?? []).join('\n');
  if (key === 'day') return w.day ?? '';
  if (key === 'word' || key === 'chapter') return w[key];
  return w.details[key] ?? '';
}
export function edit(w: Word, key: Field, value: string): Word {
  if (key === 'day') return { ...w, day: value.trim() || undefined };
  if (key === 'word' || key === 'chapter') return { ...w, [key]: value };
  if (key === 'meanings') {
    const meanings = value.split('\n');
    return { ...w, meanings, synonyms: meanings.map((_, i) => w.synonyms[i] ?? ''), partsOfSpeech: meanings.map((_, i) => w.partsOfSpeech?.[i] ?? '') };
  }
  if (key === 'synonyms' || key === 'partsOfSpeech') return { ...w, [key]: value.split('\n') };
  return { ...w, details: { ...w.details, [key]: value } };
}
export function rangeBounds(visible: Word[], range: CellRange | null) {
  if (!range) return null;
  const a = visible.findIndex(w => w.id === range.anchor.wordId);
  const b = visible.findIndex(w => w.id === range.focus.wordId);
  if (a < 0 || b < 0) return null;
  return { top: Math.min(a, b), bottom: Math.max(a, b), left: Math.min(range.anchor.column, range.focus.column), right: Math.max(range.anchor.column, range.focus.column) };
}
export function clearSelectedCells(words: Word[], visible: Word[], range: CellRange): Word[] {
  const bounds = rangeBounds(visible, range);
  if (!bounds) return words;
  const ids = new Set(visible.slice(bounds.top, bounds.bottom + 1).map(w => w.id));
  return words.map(w => {
    if (!ids.has(w.id)) return w;
    let next = w;
    for (let i = bounds.left; i <= bounds.right; i++) {
      const key = columns[i].key;
      next = key === 'meanings' ? { ...next, meanings: next.meanings.map(() => '') } : edit(next, key, '');
    }
    // Empty optional lists still align with every meaning; IDs, Day and unselected content are preserved.
    if (columns.slice(bounds.left, bounds.right + 1).some(c => c.key === 'partsOfSpeech')) next = { ...next, partsOfSpeech: next.meanings.map(() => '') };
    if (columns.slice(bounds.left, bounds.right + 1).some(c => c.key === 'synonyms')) next = { ...next, synonyms: next.meanings.map(() => '') };
    return next;
  });
}

export function renumberWords(words: Word[]): Word[] {
  if (words.every((w, i) => w.number === i + 1)) return words;
  return words.map((w, i) => w.number === i + 1 ? w : { ...w, number: i + 1 });
}
