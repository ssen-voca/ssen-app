import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent } from 'react';
import type { Word } from '../data/types';
import { clearSelectedCells, renumberWords, columns, rangeBounds, type Cell, type CellRange } from './wordGrid';

type Options = { words: Word[]; visible: Word[]; busy: boolean; change: (words: Word[]) => void; preview: (id: string) => void; paste: (text: string, row: number, column: number) => void };
export function useGridSelection({ words, visible, busy, change, preview, paste }: Options) {
  const [range, setRange] = useState<CellRange | null>(null);
  const [editing, setEditing] = useState<Cell | null>(null);
  const [undo, setUndo] = useState<{ before: Word[]; after: Word[] } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const anchor = useRef<Cell | null>(null);
  const lastDown = useRef<{ cell: Cell; time: number } | null>(null);
  const point = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<number | null>(null);
  const bounds = rangeBounds(visible, range);
  const ids = visible.map(w => w.id).join('\0');
  function stop() {
    anchor.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }
  useEffect(() => { stop(); setRange(null); setEditing(null); }, [ids]);
  useEffect(() => { if (busy) { stop(); setEditing(null); } }, [busy]);
  useEffect(() => { if (undo && words !== undo.after) setUndo(null); }, [words, undo]);
  useEffect(() => () => stop(), []);
  function cellAt(target: EventTarget | null): Cell | null {
    const node = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-grid-word]');
    if (!node?.dataset.gridWord || node.dataset.gridColumn === undefined) return null;
    return { wordId: node.dataset.gridWord, column: Number(node.dataset.gridColumn) };
  }
  function extend(cell: Cell | null) {
    if (!cell || !anchor.current) return;
    if (cell.wordId !== anchor.current.wordId || cell.column !== anchor.current.column) lastDown.current = null;
    const start = anchor.current;
    setRange(old => old?.focus.wordId === cell.wordId && old.focus.column === cell.column ? old : { anchor: start, focus: cell });
  }
  function scrollDrag() {
    const node = ref.current, p = point.current;
    if (!anchor.current || !node || !p) return;
    const raw = node.getBoundingClientRect();
    const rect = { left: Math.max(0, raw.left), right: Math.min(innerWidth, raw.right), top: Math.max(0, raw.top), bottom: Math.min(innerHeight, raw.bottom) };
    const dx = p.x < rect.left + 24 ? -16 : p.x > rect.right - 24 ? 16 : 0;
    const dy = p.y < rect.top + 44 ? -12 : p.y > rect.bottom - 24 ? 12 : 0;
    if (dx || dy) node.scrollBy(dx, dy);
    extend(cellAt(document.elementFromPoint(Math.max(rect.left + 2, Math.min(rect.right - 2, p.x)), Math.max(rect.top + 44, Math.min(rect.bottom - 2, p.y)))));
    frame.current = requestAnimationFrame(scrollDrag);
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (busy || event.button !== 0) return;
    const cell = cellAt(event.target);
    if (!cell || (editing?.wordId === cell.wordId && editing.column === cell.column)) return;
    event.preventDefault();
    const previous = lastDown.current;
    if (!event.shiftKey && previous && previous.cell.wordId === cell.wordId && previous.cell.column === cell.column && Date.now() - previous.time < 500) {
      lastDown.current = null; beginEdit(cell); return;
    }
    lastDown.current = { cell, time: Date.now() };
    stop(); setEditing(null);
    const first = event.shiftKey && range ? range.anchor : cell;
    anchor.current = first;
    setRange({ anchor: first, focus: cell }); preview(cell.wordId);
    point.current = { x: event.clientX, y: event.clientY };
    ref.current?.focus({ preventScroll: true });
    ref.current?.setPointerCapture?.(event.pointerId);
    if (ref.current) frame.current = requestAnimationFrame(scrollDrag);
  }
  function clear() {
    if (!range || busy) return;
    const next = clearSelectedCells(words, visible, range);
    setUndo({ before: words, after: next }); setEditing(null); change(next); ref.current?.focus({ preventScroll: true });
  }
  function deleteRows() {
    if (!bounds || busy) return;
    const selected = new Set(visible.slice(bounds.top, bounds.bottom + 1).map(w => w.id));
    if (!window.confirm(`선택한 ${selected.size}개 행을 초안에서 삭제할까요? 업데이트하기 전에는 학생 단어장에 반영되지 않아요.`)) return;
    const next = renumberWords(words.filter(w => !selected.has(w.id)));
    setUndo({ before: words, after: next }); change(next); setRange(null); setEditing(null);
  }
  function undoBulk() { if (undo && !busy) { change(undo.before); setUndo(null); setRange(null); } }
  function beginEdit(cell: Cell) { if (!busy) { lastDown.current = null; stop(); setRange({ anchor: cell, focus: cell }); setEditing(cell); preview(cell.wordId); } }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (busy || event.nativeEvent?.isComposing) return;
    if (editing && event.key !== 'Escape' && event.key !== 'Tab') return;
    if (event.key === 'Escape') { event.preventDefault(); stop(); setEditing(null); setRange(null); ref.current?.focus({ preventScroll: true }); return; }
    if (!editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && undo) { event.preventDefault(); undoBulk(); return; }
    if (!editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && visible.length) { event.preventDefault(); setRange({ anchor: { wordId: visible[0].id, column: 0 }, focus: { wordId: visible[visible.length - 1].id, column: columns.length - 1 } }); return; }
    if (!range) return;
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); clear(); return; }
    if (event.key === 'Enter' || event.key === 'F2') { event.preventDefault(); beginEdit(range.focus); return; }
    const row = visible.findIndex(w => w.id === range.focus.wordId);
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, event.shiftKey ? -1 : 1] };
    const move = moves[event.key];
    if (!move || row < 0) return;
    event.preventDefault();
    let r = row + move[0], c = range.focus.column + move[1];
    if (event.key === 'Tab') { if (c >= columns.length) { c = 0; r++; } if (c < 0) { c = columns.length - 1; r--; } }
    r = Math.max(0, Math.min(visible.length - 1, r)); c = Math.max(0, Math.min(columns.length - 1, c));
    const cell = { wordId: visible[r].id, column: c };
    setEditing(null); setRange({ anchor: event.shiftKey && event.key !== 'Tab' ? range.anchor : cell, focus: cell }); preview(cell.wordId); ref.current?.focus({ preventScroll: true });
    ref.current?.querySelectorAll('tbody textarea')[r * columns.length + c]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  const handlers = {
    onDoubleClick: () => { if (!editing && range && bounds && bounds.top === bounds.bottom && bounds.left === bounds.right) beginEdit(range.focus); },
    onPointerDown: start,
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => { point.current = { x: e.clientX, y: e.clientY }; extend(cellAt(e.target)); },
    onPointerOver: (e: PointerEvent<HTMLDivElement>) => extend(cellAt(e.target)),
    onPointerUp: stop, onPointerCancel: stop, onLostPointerCapture: stop, onKeyDown,
    onPaste: (e: ClipboardEvent<HTMLDivElement>) => {
      if (e.defaultPrevented || editing || busy || !range) return;
      e.preventDefault(); paste(e.clipboardData.getData('text/plain'), visible.findIndex(w => w.id === range.focus.wordId), range.focus.column);
    },
  };
  return { ref, handlers, bounds, range, editing, beginEdit, clear, deleteRows, undoBulk, canUndo: !!undo, count: bounds ? (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1) : 0 };
}
