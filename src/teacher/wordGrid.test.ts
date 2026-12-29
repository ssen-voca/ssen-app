import { clearSelectedCells, rangeBounds, type CellRange } from './wordGrid';
import type { Word } from '../data/types';
const word = (id: string): Word => ({ id, number: 3, word: id, chapter: 'Week 1', day: 'Day 2', meanings: ['첫 뜻', '둘째 뜻'], synonyms: ['first', 'second'], partsOfSpeech: ['명사', '동사'], details: { example: 'Example.', exampleKo: '예문.', exampleMeaning: '' } });
it('clears a reversed rectangular selection while preserving hidden rows, IDs, and unselected fields', () => {
  const words = [word('a'), word('hidden'), word('b')], visible = [words[0], words[2]];
  const range: CellRange = { anchor: { wordId: 'b', column: 5 }, focus: { wordId: 'a', column: 4 } };
  expect(rangeBounds(visible, range)).toEqual({ top: 0, bottom: 1, left: 4, right: 5 });
  const next = clearSelectedCells(words, visible, range);
  expect(next[1]).toBe(words[1]);
  expect(next[0]).toMatchObject({ id: 'a', number: 3, day: 'Day 2', meanings: ['첫 뜻', '둘째 뜻'], synonyms: ['', ''], partsOfSpeech: ['', ''] });
  expect(next[2].details).toBe(words[2].details);
  expect(words[0].synonyms).toEqual(['first', 'second']);
});
it('clearing meanings does not erase unselected synonyms or parts of speech', () => {
  const words = [word('a')];
  const next = clearSelectedCells(words, words, { anchor: { wordId: 'a', column: 3 }, focus: { wordId: 'a', column: 3 } });
  expect(next[0].meanings).toEqual(['', '']);
  expect(next[0].synonyms).toEqual(['first', 'second']);
  expect(next[0].partsOfSpeech).toEqual(['명사', '동사']);
});
it('does not clear anything when the selection is no longer visible', () => {
  const words = [word('a')];
  expect(clearSelectedCells(words, words, { anchor: { wordId: 'missing', column: 0 }, focus: { wordId: 'a', column: 1 } })).toBe(words);
});

it('edits and clears optional Day without changing Week or number', () => {
  const { edit, valueOf } = require('./wordGrid');
  const w = word('a');
  expect(valueOf(edit(w, 'day', 'Day 3'), 'day')).toBe('Day 3');
  const next = clearSelectedCells([w], [w], { anchor: { wordId: 'a', column: 2 }, focus: { wordId: 'a', column: 2 } });
  expect(next[0].day).toBeUndefined();
  expect(next[0].chapter).toBe('Week 1');
  expect(next[0].number).toBe(3);
});
