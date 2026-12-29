import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { MeaningRow } from '../components/study/MeaningRow';
import { ExampleBlock } from '../components/study/ExampleBlock';
import { WordRow } from '../components/wordbook/WordRow';
import { AppText } from '../components/AppText';
import { makeId } from '../data/normalize';
import type { Word } from '../data/types';
import { createClassroom, type TeacherClassroom } from './api';
import { parseWorkbook } from './excel';
import { readWorkbook } from './readWorkbook';
import { draftErrors, getClassroomWords, listWorkspaceClassrooms, mergeImported, pastedCells, updateClassroomWords } from './workspace';
import { StudentsPanel } from './StudentsPanel';
import { ClassSettingsPanel } from './ClassSettingsPanel';
import { InquiriesPanel } from './InquiriesPanel';
import { columns, edit, valueOf, renumberWords } from './wordGrid';
import { useGridSelection } from './useGridSelection';

type Draft = { base: Word[]; words: Word[] };
const dirty = (d?: Draft) => !!d && JSON.stringify(d.base) !== JSON.stringify(d.words);
const message = (e: unknown) => e instanceof Error ? e.message : '요청에 실패했어요.';

export default function AdminScreen() {
  const { status, user } = useAuth();
  if (status === 'loading') return null;
  if (status !== 'authenticated' || user?.role !== 'TEACHER') return <Redirect href="/admin-login" />;
  return <Workspace key={user.id} />;
}

function Workspace() {
  const [workspaceTab, setWorkspaceTab] = useState<'words' | 'students' | 'settings' | 'inquiries'>('words');
  const { user, logout } = useAuth();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const logoutDialog = useRef<HTMLDialogElement>(null);
  // 처음에는 사이드바를 숨기고, 왼쪽 위 메뉴(≡) 버튼으로 연다.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [classes, setClasses] = useState<TeacherClassroom[]>([]);
  const [selected, setSelected] = useState<number>();
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [wordId, setWordId] = useState('');
  const [filter, setFilter] = useState('');
  const [week, setWeek] = useState('all');
  const [day, setDay] = useState('all');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [mode, setMode] = useState<'study' | 'list'>('study');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [className, setClassName] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const createDialog = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  const generation = useRef(0);
  const draft = selected === undefined ? undefined : drafts[selected];
  const words = draft?.words ?? [];
  const issues = draftErrors(words);
  const classroom = classes.find(c => c.id === selected);
  const visible = words.filter(w => (week === 'all' || w.chapter === week) && (day === 'all' || (w.day ?? '') === day) && `${w.word} ${w.meanings.join(' ')}`.toLowerCase().includes(filter.toLowerCase()));
  const current = visible.find(w => w.id === wordId) ?? visible[0];
  const hasChanges = Object.values(drafts).some(dirty);

  useEffect(() => {
    if (logoutOpen) logoutDialog.current?.showModal();
  }, [logoutOpen]);
  useEffect(() => {
    if (createOpen) createDialog.current?.showModal();
  }, [createOpen]);

  async function confirmLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await logout();
      router.replace('/admin-login');
    } catch (e) {
      if (live.current) { setError(message(e)); setBusy(false); setLogoutOpen(false); }
    }
  }

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; generation.current++; };
  }, []);
  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasChanges]);

  async function loadClasses() {
    setLoading(true); setError('');
    try {
      const list = await listWorkspaceClassrooms();
      if (!live.current) return;
      setClasses(list); setSelected(id => id ?? list[0]?.id);
    } catch (e) { if (live.current) setError(message(e)); }
    finally { if (live.current) setLoading(false); }
  }
  useEffect(() => { void loadClasses(); }, []);

  async function loadWords(id: number) {
    const mine = ++generation.current;
    setLoading(true); setError('');
    try {
      const loaded = await getClassroomWords(id);
      if (live.current && mine === generation.current) setDrafts(all => ({ ...all, [id]: { base: loaded, words: loaded } }));
    } catch (e) { if (live.current && mine === generation.current) setError(message(e)); }
    finally { if (live.current && mine === generation.current) setLoading(false); }
  }
  useEffect(() => {
    generation.current++;
    setReview(false); setChecked(false); setError(''); setNotice(''); setWordId(''); setWeek('all'); setDay('all'); setFilter('');
    if (selected !== undefined && !drafts[selected]) void loadWords(selected);
    else setLoading(false);
  }, [selected]);

  function change(next: Word[]) {
    if (selected === undefined || !draft || busy) return;
    if (next.length !== words.length || next.some((w, i) => w.id !== words[i]?.id)) next = renumberWords(next);
    setDrafts(all => ({ ...all, [selected]: { ...draft, words: next } }));
    setReview(false); setChecked(false); setNotice('');
  }
  function pasteBlock(text: string, rowIndex: number, column: number) {
    const next = [...words];
    const rows = pastedCells(text);
    rows.forEach((cells, offset) => {
      const target = visible[rowIndex + offset];
      let w: Word = target ?? { id: makeId(), word: '', chapter: week === 'all' ? 'Week 1' : week, day: day === 'all' ? undefined : day, meanings: [''], synonyms: [''], details: { example: '', exampleKo: '', exampleMeaning: '' } };
      cells.forEach((value, i) => { if (columns[column + i]) w = edit(w, columns[column + i].key, value); });
      if (target) next[next.findIndex(item => item.id === target.id)] = w;
      else next.push(w);
    });
    change(next);
  }
  const grid = useGridSelection({ words, visible, busy, change, preview: setWordId, paste: pasteBlock });
  function addWord(position: 'below' | 'end') {
    const anchor = current;
    const w: Word = { id: makeId(), word: '', chapter: week === 'all' ? (anchor?.chapter ?? 'Week 1') : week, day: day === 'all' ? anchor?.day : day, meanings: [''], synonyms: [''], details: { example: '', exampleKo: '', exampleMeaning: '' } };
    const next = [...words];
    const index = position === 'below' && anchor ? words.findIndex(item => item.id === anchor.id) + 1 : words.length;
    next.splice(index, 0, w);
    change(next); setFilter(''); setWordId(w.id); setAddMenuOpen(false);
  }
  async function importFile(file: File) {
    if (selected === undefined || !draft) return;
    setBusy(true); setError('');
    try {
      const parsed = parseWorkbook(await readWorkbook(file));
      if (!live.current) return;
      if (parsed.errors.length) throw new Error(parsed.errors.map(e => `${e.sheet} ${e.row ? `${e.row}행` : ''}: ${e.message}`).join('\n'));
      setDrafts(all => ({ ...all, [selected]: { ...draft, words: mergeImported(draft.words, parsed.words) } }));
      setReview(false); setChecked(false);
      setNotice(`${file.name}에서 ${parsed.words.length}개를 초안에 가져왔어요. ${parsed.warnings.map(w => w.message).join(' ')}`);
    } catch (e) { if (live.current) setError(message(e)); }
    finally { if (live.current) setBusy(false); }
  }
  async function publish() {
    if (selected === undefined || !draft || !checked || issues.length || busy) return;
    setBusy(true); setError('');
    try {
      const saved = await updateClassroomWords(selected, draft.base, draft.words);
      if (!live.current) return;
      setDrafts(all => ({ ...all, [selected]: { base: saved, words: saved } }));
      setReview(false); setChecked(false); setNotice(`${classroom?.name}에 ${saved.length}개 단어를 반영했어요.`);
    } catch (e) { if (live.current) setError(message(e)); }
    finally { if (live.current) setBusy(false); }
  }
  async function create() {
    if (!className.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const c = await createClassroom(className.trim());
      if (!live.current) return;
      setClasses(all => [...all, c]); setSelected(c.id); setClassName(''); setCreateOpen(false);
    } catch (e) { if (live.current) setError(message(e)); }
    finally { if (live.current) setBusy(false); }
  }
  const button: CSSProperties = { border: '1px solid var(--admin-border, #ded8e8)', borderRadius: 9, padding: '9px 13px', background: 'var(--admin-button-bg, #fffefd)', color: 'var(--admin-accent, #553a9e)', cursor: 'pointer', font: 'inherit', fontSize: 13 };
  const workspaceTabs = <nav className="admin-workspace-tabs" aria-label="관리 화면 선택"><button type="button" aria-pressed={workspaceTab === 'words'} onClick={() => setWorkspaceTab('words')}>단어 관리</button><button type="button" aria-pressed={workspaceTab === 'students'} onClick={() => setWorkspaceTab('students')}>학생 관리</button><button type="button" aria-pressed={workspaceTab === 'settings'} onClick={() => setWorkspaceTab('settings')}>수업 관리</button><button type="button" aria-pressed={workspaceTab === 'inquiries'} onClick={() => setWorkspaceTab('inquiries')}>문의</button></nav>;
  return <div className="teacher-workspace" data-admin-theme="purple">
    <style>{css}</style>
    <header className="admin-header">
      <div className="admin-brand">
        <button type="button" className="admin-icon-button" aria-label={sidebarOpen ? '메뉴 닫기' : '메뉴 열기'} title={sidebarOpen ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={sidebarOpen} aria-controls="admin-class-sidebar" onClick={() => setSidebarOpen(open => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <div><span className="admin-kicker">독해 VOCA</span><h1>수업 관리자</h1></div>
      </div>
      <div className="admin-header-tools">

        {workspaceTabs}
      </div>
    </header>
    {process.env.EXPO_PUBLIC_ADMIN_DEMO === 'true' && <div className="admin-demo-banner">로컬 샘플 미리보기 · 변경은 실제 수업에 반영되지 않아요.</div>}
    <div className="admin-body">
      {sidebarOpen && <aside id="admin-class-sidebar" aria-label="클래스 사이드바" className="admin-sidebar">
        <div className="admin-sidebar-top">
          <div className="admin-section-label"><span>전체 클래스 <span>{classes.length}</span></span><span className="admin-sidebar-tools">
            <button type="button" className="admin-icon-button" aria-label="클래스 목록 새로고침" title="새로고침" disabled={busy || loading} onClick={() => void loadClasses()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg></button>
            <button type="button" className="admin-icon-button" aria-label="새 클래스 만들기" title="새 클래스" disabled={busy} onClick={() => setCreateOpen(true)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
          </span></div>
          <p className="admin-muted">선생님·조교 공용</p>
          <nav aria-label="클래스 선택">{classes.map(c => <button key={c.id} disabled={busy} aria-current={c.id === selected ? 'page' : undefined} className={`admin-class ${c.id === selected ? 'active' : ''}`} onClick={() => setSelected(c.id)}><strong>{c.name}</strong><small>참여 코드 {c.code}{dirty(drafts[c.id]) ? ' · 수정 중' : ''}</small></button>)}</nav>
          {!classes.length && !loading && <p>아직 클래스가 없어요.</p>}
        </div>
        <div className="admin-sidebar-footer" aria-label="로그인한 계정">
          <div className="admin-account-row">
            <span className="admin-account-avatar" aria-hidden="true">{user?.name?.slice(0, 1) || 'T'}</span>
            <div className="admin-account-meta">
              <strong>{user?.name} 쌤</strong>
              <small>관리자 계정</small>
            </div>
          </div>
          <div className="admin-account-actions">
            <button type="button" style={button} disabled={busy} onClick={() => { if (!hasChanges || window.confirm('반영하지 않은 초안이 있어요. 나가면 초안이 사라져요. 나갈까요?')) router.push('/account'); }}>학생 앱으로</button>
            <button type="button" style={button} disabled={busy} onClick={() => setLogoutOpen(true)}>로그아웃</button>
          </div>
        </div>
      </aside>}
      <main className="admin-main">
        {workspaceTab === 'inquiries' ? <InquiriesPanel /> :
        workspaceTab === 'students' ? <StudentsPanel key={selected ?? 'none'} classroom={classroom} classrooms={classes} /> :
        workspaceTab === 'settings' ? <ClassSettingsPanel key={selected ?? 'none'} classroom={classroom} onUpdated={updated => setClasses(all => all.map(c => c.id === updated.id ? updated : c))} onDeleted={(id, name) => { setClasses(all => { const next = all.filter(c => c.id !== id); setSelected(cur => cur === id ? next[0]?.id : cur); return next; }); setDrafts(all => { const rest = { ...all }; delete rest[id]; return rest; }); setNotice(`"${name}" 수업을 삭제했어요.`); setWorkspaceTab('words'); }} /> :
        <>
        <div className="admin-word-context">

        {error && <div role="alert" className="admin-error">{error}<div><button style={button} disabled={busy || loading} onClick={() => { if (selected !== undefined) { if (!dirty(draft) || window.confirm('서버 내용을 다시 불러오면 현재 클래스의 초안이 사라져요. 계속할까요?')) void loadWords(selected); } else void loadClasses(); }}>다시 불러오기</button></div></div>}
        {notice && <p role="status" className="admin-notice">{notice}</p>}
        {review && <section aria-label="업데이트 최종 확인" className="admin-review"><strong>{classroom?.name} 학생들에게 변경 내용을 반영합니다.</strong><p>추가 {words.filter(w => !draft?.base.some(b => b.id === w.id)).length}개 · 수정 {words.filter(w => draft?.base.some(b => b.id === w.id && JSON.stringify(b) !== JSON.stringify(w))).length}개 · 삭제 {draft?.base.filter(b => !words.some(w => w.id === b.id)).length}개</p><label><input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)} /> 오른쪽 앱 미리보기와 변경 내용을 확인했어요.</label><div className="admin-actions"><button style={button} disabled={busy} onClick={() => setReview(false)}>계속 편집</button><button style={button} disabled={!checked || busy} onClick={() => void publish()}>{busy ? '반영 중…' : '학생 단어장에 업데이트'}</button></div></section>}
        {loading && <p role="status">클래스 내용을 불러오는 중이에요…</p>}
          {issues.length > 0 && <div role="alert" className="admin-error">{issues.slice(0, 8).map((s, i) => <div key={i}>{s}</div>)}{issues.length > 8 && <div>외 {issues.length - 8}개 오류</div>}</div>}
        </div>
        <div className="admin-panes">
        <div className="admin-editing-column">
        {draft && !loading && <>
          <div className="admin-toolbar"><input aria-label="단어 검색" placeholder="단어·뜻 검색" value={filter} onChange={e => setFilter(e.target.value)} /><select aria-label="Week 선택" value={week} onChange={e => { setWeek(e.target.value); setDay('all'); }}><option value="all">전체 Week</option>{[...new Set(words.map(w => w.chapter))].map(c => <option key={c}>{c}</option>)}</select><select aria-label="Day 선택" value={day} onChange={e => setDay(e.target.value)}><option value="all">전체 Day</option>{[...new Set(words.filter(w => week === 'all' || w.chapter === week).map(w => w.day ?? ''))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(d => <option key={d} value={d}>{d || 'Day 미지정'}</option>)}</select><button style={button} disabled={busy} onClick={() => fileRef.current?.click()}>엑셀 가져오기</button><input type="file" ref={fileRef} accept=".xlsx" hidden disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} /><div className="admin-add-word"><button style={button} disabled={busy} aria-expanded={addMenuOpen} aria-haspopup="menu" onClick={() => setAddMenuOpen(!addMenuOpen)}>＋ 단어 추가 ▾</button>{addMenuOpen && <><button className="admin-menu-dismiss" aria-label="단어 추가 메뉴 닫기" onClick={() => setAddMenuOpen(false)} /><div className="admin-add-menu" role="menu" onKeyDown={e => { if (e.key === 'Escape') setAddMenuOpen(false); }}><button role="menuitem" style={button} disabled={!current} onClick={() => addWord('below')}>이 행 바로 아래에 추가</button><button role="menuitem" style={button} onClick={() => addWord('end')}>맨 밑에 추가</button></div></>}</div><button style={button} disabled={busy || !dirty(draft)} onClick={() => { if (window.confirm('현재 클래스의 수정을 모두 되돌릴까요?')) change(draft.base); }}>수정 되돌리기</button><button type="button" style={button} disabled={busy || !grid.count} onClick={grid.deleteRows}>선택 행 삭제</button><button type="button" style={button} disabled={busy || !grid.canUndo} onClick={grid.undoBulk}>일괄 작업 되돌리기</button><button style={{ ...button, background: 'var(--admin-primary, #6b4fbb)', color: '#fff' }} disabled={!draft || !dirty(draft) || busy || loading || !!issues.length} onClick={() => { setReview(true); setChecked(false); }}>업데이트 검토</button></div>
            <section className="admin-editor" aria-label="단어 표 편집"><div className="admin-pane-heading"><strong>단어 편집 <small role="status">{grid.count ? `${grid.count}칸 선택` : ''}</small></strong><span>드래그로 선택 · Delete로 비우기 · 두 번 클릭/F2로 편집</span></div><div className="admin-table-scroll" ref={grid.ref} tabIndex={0} aria-label="단어 셀 선택 및 편집" {...grid.handlers}><table role="grid" aria-label="단어 편집 표"><thead><tr><th className="admin-col-num">번호</th>{columns.map(c => <th key={c.key} className={c.key === 'word' ? 'admin-col-word' : undefined} style={{ minWidth: c.width }}>{c.label}</th>)}<th className="admin-col-delete">삭제</th></tr></thead><tbody>{visible.map((w, index) => <tr key={w.id} className={w.id === current?.id ? 'selected' : ''}><th className="admin-col-num" aria-label={`${index + 1}행 번호`}>{w.number ?? words.indexOf(w) + 1}</th>{columns.map((c, columnIndex) => <td key={c.key} role="gridcell" data-grid-word={w.id} data-grid-column={columnIndex} aria-selected={!!grid.bounds && index >= grid.bounds.top && index <= grid.bounds.bottom && columnIndex >= grid.bounds.left && columnIndex <= grid.bounds.right} className={grid.bounds && index >= grid.bounds.top && index <= grid.bounds.bottom && columnIndex >= grid.bounds.left && columnIndex <= grid.bounds.right ? `admin-grid-selected ${c.key === 'word' ? 'admin-col-word' : ''}` : c.key === 'word' ? 'admin-col-word' : ''} onDoubleClick={() => grid.beginEdit({ wordId: w.id, column: columnIndex })}><textarea readOnly={grid.editing?.wordId !== w.id || grid.editing?.column !== columnIndex} tabIndex={grid.editing?.wordId === w.id && grid.editing?.column === columnIndex ? 0 : -1} ref={node => { if (node && grid.editing?.wordId === w.id && grid.editing?.column === columnIndex && document.activeElement !== node) { node.focus(); node.setSelectionRange(node.value.length, node.value.length); } }} aria-label={`${index + 1}행 ${c.label}`} disabled={busy} rows={Math.max(2, w.meanings.length)} value={valueOf(w, c.key)} onFocus={() => setWordId(w.id)} onPaste={e => { const text = e.clipboardData.getData('text/plain'); if (text.includes('\t')) { e.preventDefault(); pasteBlock(text, index, columns.indexOf(c)); } }} onChange={e => change(words.map(item => item.id === w.id ? edit(w, c.key, e.target.value) : item))} /></td>)}<td className="admin-cell-delete"><button className="admin-delete-button" disabled={busy} aria-label={`${w.word || '새 단어'} 삭제`} onClick={() => { if (window.confirm(`${w.word || '이 단어'}를 초안에서 삭제할까요? 업데이트하면 학생 단어장에서도 삭제돼요.`)) change(words.filter(item => item.id !== w.id)); }}>×</button></td></tr>)}</tbody></table>{!visible.length && <p className="admin-empty">{words.length ? '검색 결과가 없어요.' : '엑셀을 가져오거나 단어를 추가해 주세요.'}</p>}</div></section>
        </>}
        </div>
        {draft && !loading &&
            <section className="admin-preview" aria-label="학생 앱 미리보기"><div className="admin-preview-controls"><div className="admin-pane-heading"><strong>앱 미리보기</strong></div><div className="admin-preview-tabs"><button style={button} aria-pressed={mode === 'study'} onClick={() => setMode('study')}>학습 화면</button><button style={button} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>단어장</button></div></div><div className="admin-phone"><div className="admin-phone-top"><b>쎈슬기 독해보카</b><span>{current ? `No. ${current.number ?? words.indexOf(current) + 1} · ${current.chapter}${current.day ? ` · ${current.day}` : ''}` : '단어장'}</span></div>{mode === 'list' ? <div className="admin-word-list">{visible.map(w => <WordRow key={w.id} word={w} prefs={{ maskWord: false, maskMeaning: false, activeChapter: 'all' }} shown={{}} onOpen={() => { setWordId(w.id); setMode('study'); }} />)}</div> : current ? <Preview key={current.id} word={{ ...current, number: current.number ?? words.indexOf(current) + 1 }} /> : <p className="admin-empty">단어를 선택하면 앱 화면이 보여요.</p>}{mode === 'study' && current && <div className="admin-preview-nav"><button style={button} disabled={visible.indexOf(current) === 0} onClick={() => setWordId(visible[visible.indexOf(current) - 1].id)}>← 이전</button><span>{visible.indexOf(current) + 1} / {visible.length}</span><button style={button} disabled={visible.indexOf(current) === visible.length - 1} onClick={() => setWordId(visible[visible.indexOf(current) + 1].id)}>다음 →</button></div>}</div><p className="admin-muted admin-preview-note">뜻을 꾹 누르면 동의어, 예문을 누르면 해석을 확인할 수 있어요.</p></section>
        }
        </div>
        </>
        }
      </main>
    </div>
    {createOpen && <dialog ref={createDialog} className="admin-logout-dialog" aria-labelledby="admin-create-title" onCancel={e => { e.preventDefault(); if (!busy) setCreateOpen(false); }}>
      <form onSubmit={e => { e.preventDefault(); void create(); }}>
        <h2 id="admin-create-title">새 클래스 만들기</h2>
        <label htmlFor="class-name" className="admin-create-label">클래스 이름</label>
        <input id="class-name" className="admin-create-input" autoFocus maxLength={100} placeholder="예: 고2 월수반" value={className} disabled={busy} onChange={e => setClassName(e.target.value)} />
        <div className="admin-actions"><button type="button" style={button} disabled={busy} onClick={() => { setCreateOpen(false); setClassName(''); }}>취소</button><button type="submit" style={{ ...button, background: 'var(--admin-primary, #6b4fbb)', color: '#fff' }} disabled={busy || !className.trim()}>{busy ? '만드는 중…' : '클래스 만들기'}</button></div>
      </form>
    </dialog>}
    {logoutOpen && <dialog ref={logoutDialog} className="admin-logout-dialog" aria-labelledby="admin-logout-title" aria-describedby="admin-logout-description" onCancel={e => { e.preventDefault(); if (!busy) setLogoutOpen(false); }}>
      <h2 id="admin-logout-title">로그아웃할까요?</h2>
      <p id="admin-logout-description">{hasChanges ? '아직 반영하지 않은 초안이 있어요. 로그아웃하면 초안이 사라져요. 필요한 내용을 업데이트한 뒤 나가 주세요.' : '이 기기에서 관리자 로그인을 종료합니다.'}</p>
      <div className="admin-actions"><button style={button} autoFocus disabled={busy} onClick={() => setLogoutOpen(false)}>계속 작업하기</button><button style={{ ...button, background: 'var(--admin-primary, #6b4fbb)', color: '#fff' }} disabled={busy} onClick={() => void confirmLogout()}>{busy ? '로그아웃 중…' : '로그아웃하기'}</button></div>
    </dialog>}
  </div>;
}

function Preview({ word }: { word: Word }) {
  const [open, setOpen] = useState(true);
  return <View style={{ padding: 20, gap: 12 }}><View style={{ padding: 24, minHeight: 130, borderRadius: 20, borderWidth: 1, borderColor: '#eeeae4', backgroundColor: '#fffefd', alignItems: 'center', justifyContent: 'center' }}><AppText style={{ fontSize: 36, fontWeight: '700', textAlign: 'center' }}>{word.word || '새 단어'}</AppText><AppText style={{ marginTop: 9, color: '#8d8a99', fontSize: 11 }}>No. {word.number ?? 1} · WORD · {word.chapter}{word.day ? ` · ${word.day}` : ''}</AppText></View><AppText style={{ marginTop: 8, fontWeight: '700', fontSize: 13 }}>뜻</AppText>{word.meanings.map((meaning, i) => <MeaningRow key={i} number={i + 1} meaning={meaning} synonyms={word.synonyms[i] ?? ''} pos={word.partsOfSpeech?.[i]} />)}<View style={{ marginTop: 6 }}><ExampleBlock word={word} open={open} onToggle={() => setOpen(!open)} /></View></View>;
}

const css = `
.teacher-workspace{height:100dvh;overflow:auto;background:#f7f6f9;color:#27243a;font:14px "Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif}
.teacher-workspace *{box-sizing:border-box}.teacher-workspace button:disabled{opacity:.45;cursor:default!important}.teacher-workspace button:focus-visible,.teacher-workspace input:focus-visible,.teacher-workspace select:focus-visible{outline:2px solid #6b4fbb;outline-offset:2px}.teacher-workspace h1{font-size:23px;margin:5px 0 0}.teacher-workspace h2{font-size:22px;margin:0 0 8px}.teacher-workspace p{line-height:1.65}.admin-header{display:flex;gap:24px;align-items:center;justify-content:space-between;padding:22px 28px;border-bottom:1px solid #e7e3ec;background:#fffefd}.admin-kicker{font-size:10px;font-weight:800;letter-spacing:1.5px;color:#6b4fbb}.admin-muted{color:#827a91;font-size:12px}.admin-body{display:flex;min-height:calc(100dvh - 96px)}.admin-sidebar{width:220px;flex-shrink:0;padding:26px 16px;border-right:1px solid #e7e3ec;background:#fffefd}.admin-section-label{font-weight:800;display:flex;justify-content:space-between;align-items:center}.admin-sidebar-tools{display:flex;gap:2px}.admin-create-label{display:block;margin:18px 0 8px;font-weight:700;font-size:13px}.admin-create-input{width:100%;padding:11px 12px;border:1px solid var(--admin-border,#ded8e8);border-radius:9px;font:inherit;margin-bottom:20px}.admin-class{display:block;width:100%;border:1px solid transparent;background:transparent;color:inherit;text-align:left;border-radius:10px;padding:13px 12px;margin:6px 0;cursor:pointer;font:inherit}.admin-class small{display:block;font-size:11px;margin-top:7px;color:#827a91}.admin-class.active{background:#efe9fa;border-color:#d9cdf0;color:#553a9e}.teacher-workspace input:not([type=checkbox]),.teacher-workspace select{font:inherit;border:1px solid #ded8e8;border-radius:8px;padding:9px;background:#fff;min-width:0}.admin-main{padding:28px;min-width:0;flex:1}.admin-title{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:22px}.admin-toolbar,.admin-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin:14px 0}.admin-toolbar>input{width:180px}.admin-error{white-space:pre-wrap;background:#fff0ef;color:#ac3434;padding:14px;border-radius:10px;margin:12px 0;font-size:13px}.admin-notice{background:#edf6ee;color:#386546;padding:12px;border-radius:10px}.admin-review{padding:18px;border:1px solid #cbb9ed;border-radius:12px;background:#f0eafa;margin-bottom:18px}.admin-panes{display:grid;grid-template-columns:minmax(280px,1fr) 402px;gap:22px;align-items:start}.admin-editor,.admin-preview{min-width:0}.admin-editor{background:#fff;border:1px solid #e7e3ec;border-radius:12px;overflow:hidden}.admin-pane-heading{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:14px 16px;font-size:13px}.admin-pane-heading>span{font-size:11px;color:#827a91}.admin-pane-heading>.admin-live{color:#4c8766}.admin-table-scroll{overflow:auto;max-height:calc(100dvh - 310px);min-height:300px}.teacher-workspace table{border-collapse:separate;border-spacing:0;width:100%;font-size:12px}.teacher-workspace th{font-weight:600;background:#f5f2f9;padding:10px 8px;text-align:left;position:sticky;top:0;z-index:1;border-bottom:1px solid #e7e3ec}.teacher-workspace tbody th{position:static;background:#faf9fc}.teacher-workspace td{padding:0;border-right:1px solid #ece8f0;border-bottom:1px solid #ece8f0;vertical-align:top}.teacher-workspace textarea{resize:vertical;width:100%;min-height:68px;border:0;padding:12px 9px;font:inherit;line-height:1.6;background:transparent;color:inherit;display:block}.teacher-workspace textarea:focus{outline:2px solid #9b80d2;outline-offset:-2px;background:#fff}.teacher-workspace tr.selected td{background:#f8f5fe}.admin-preview-tabs{display:flex;gap:8px;margin:0 0 12px}.admin-preview-tabs [aria-pressed=true]{background:#efe9fa!important;border-color:#6b4fbb!important}.admin-phone{width:100%;max-width:402px;min-height:600px;border:1px solid #e7e3dc;border-radius:24px;background:#f5f2eb;overflow:hidden;box-shadow:0 12px 28px #28243c0b}.admin-phone-top{padding:23px 20px 18px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e7e3dc}.admin-phone-top b{font-size:17px}.admin-phone-top span{font-size:12px;color:#6b4fbb}.admin-preview-nav{display:flex;justify-content:space-between;align-items:center;padding:20px;font-size:12px;color:#827a91}.admin-word-list{display:flex;flex-direction:column;gap:10px;padding:20px;max-height:650px;overflow:auto}.admin-empty{padding:28px;color:#827a91;text-align:center}
.admin-workspace-tabs{display:flex;gap:6px;padding:4px;width:fit-content;background:#eeeaf4;border-radius:11px;margin-bottom:22px}.admin-workspace-tabs button{border:0;background:transparent;color:#827a91;padding:9px 18px;border-radius:8px;font:inherit;font-size:13px;cursor:pointer}.admin-workspace-tabs button[aria-pressed=true]{background:#fffefd;box-shadow:0 2px 7px #27243a0a;color:#553a9e;font-weight:700}.admin-brand,.admin-header-actions{display:flex;align-items:center;gap:14px}.admin-icon-button{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex-shrink:0;border:0;border-radius:8px;background:transparent;color:#827a91;cursor:pointer}.admin-icon-button:hover{color:#553a9e;background:#efe9fa}.admin-editing-column{min-width:0;width:100%}.admin-preview{position:sticky;top:20px;max-height:calc(100dvh - 40px);overflow-y:auto;scrollbar-width:thin}.admin-preview>.admin-pane-heading{padding:0 0 12px}.admin-sidebar{display:flex;flex-direction:column;justify-content:space-between;gap:20px}.admin-sidebar-top{display:flex;flex-direction:column}.admin-sidebar-footer{border-top:1px solid #ece8f0;padding-top:16px;display:flex;flex-direction:column;gap:10px}.admin-account-row{display:flex;align-items:center;gap:10px}.admin-account-avatar{width:34px;height:34px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:11px;background:#efe9fa;color:#553a9e;font-weight:800;font-size:13px}.admin-account-meta{display:flex;flex-direction:column;min-width:0}.admin-account-meta strong{font-size:13px;color:#27243a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.admin-account-meta small{font-size:11px;color:#827a91}.admin-account-actions{display:flex;gap:6px}.admin-account-actions>button{flex:1;padding:7px 8px!important;font-size:12px!important;white-space:nowrap}.teacher-workspace th.admin-col-num{min-width:54px;white-space:nowrap;text-align:center}.teacher-workspace th.admin-col-delete{min-width:60px;white-space:nowrap;text-align:center}.teacher-workspace td.admin-cell-delete{vertical-align:middle;text-align:center;padding:8px!important;border-right:0}.admin-delete-button{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #ded8e8;border-radius:8px;background:#fffefd;color:#7a6f8f;cursor:pointer;font:inherit;font-size:16px;line-height:1}.admin-delete-button:hover:not(:disabled){border-color:#e5bcbc;background:#fff5f5;color:#ac3434}.admin-logout-dialog{width:min(420px,calc(100vw - 32px));padding:28px;border:1px solid #ded8e8;border-radius:18px;color:#27243a;background:#fffefd;box-shadow:0 20px 70px #27243a26;font:inherit}.admin-logout-dialog::backdrop{background:#27243a66}.admin-logout-dialog p{color:#827a91;font-size:14px;line-height:1.7}.admin-logout-dialog .admin-actions{justify-content:flex-end;margin-bottom:0}
.admin-header-tools{display:flex;align-items:center;justify-content:flex-end;gap:24px;margin-left:auto;flex-wrap:wrap}.admin-header .admin-workspace-tabs{margin:0}.admin-theme-picker{display:flex;align-items:center;gap:8px;font-size:12px;color:#827a91;white-space:nowrap}.admin-theme-picker select{font-size:12px!important;padding:7px!important}.admin-word-context{margin-bottom:14px}.admin-word-context .admin-title{margin-bottom:0}.admin-demo-banner{padding:8px 28px;background:#f5f5f8;border-bottom:1px solid #e7e6ed;color:#6d687a;font-size:12px}.admin-grid-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:0 14px 12px;font-size:11px;color:#827a91}.admin-grid-actions>span{margin-right:auto;flex:1 0 150px;min-width:150px;white-space:nowrap}.admin-grid-actions button{padding:6px 9px!important;font-size:11px!important}.teacher-workspace .admin-editor td.admin-grid-selected{background:var(--admin-selection,#efe9fa);box-shadow:inset 0 0 0 1px var(--admin-selection-border,#c7b7e5)}.admin-editor textarea[readonly]{cursor:cell;user-select:none;resize:none}.admin-table-scroll:focus-visible{outline:2px solid var(--admin-selection-border,#a68bcf);outline-offset:-2px}.admin-preview{--admin-accent:#553a9e;--admin-border:#ded8e8;--admin-button-bg:#fffefd;--admin-primary:#6b4fbb}.admin-preview-controls>.admin-pane-heading{padding:0 0 12px}.admin-grid-actions button:focus-visible{outline-offset:1px}
/* Both panes share the same control row and content row, including wrapped toolbars. */
@media(min-width:701px){.admin-panes{grid-template-rows:auto auto auto;row-gap:14px}.admin-editing-column,.admin-preview{display:contents}.admin-toolbar{grid-column:1;grid-row:1;margin:0;align-self:center;min-height:70px}.admin-editor{grid-column:1;grid-row:2;align-self:start}.admin-preview-controls{grid-column:2;grid-row:1;align-self:center}.admin-phone{grid-column:2;grid-row:2;align-self:start}.admin-preview-note{grid-column:2;grid-row:3;margin:0}.admin-table-scroll{max-height:calc(100dvh - 290px)}}
.teacher-workspace[data-admin-theme=light]{--admin-accent:#666075;--admin-primary:#716a80;--admin-border:#e1dfe7;--admin-button-bg:#fff;--admin-selection:#eeedf3;--admin-selection-border:#aaa5b8;background:#fff;color:#303039}.teacher-workspace[data-admin-theme=light] .admin-main{background:#fff}.teacher-workspace[data-admin-theme=light] .admin-header,.teacher-workspace[data-admin-theme=light] .admin-sidebar{background:#fff;border-color:#eeedf1}.teacher-workspace[data-admin-theme=light] .admin-kicker{color:#827c8f}.teacher-workspace[data-admin-theme=light] .admin-workspace-tabs{background:#f5f4f7}.teacher-workspace[data-admin-theme=light] .admin-workspace-tabs button[aria-pressed=true]{color:#595365;background:#fff;box-shadow:0 1px 4px #28243a08}.teacher-workspace[data-admin-theme=light] .admin-class.active{background:#f5f4f8;border-color:#e5e2eb;color:#5f586d}.teacher-workspace[data-admin-theme=light] .admin-account-avatar{background:#f1f0f5;color:#70687e}.teacher-workspace[data-admin-theme=light] .admin-icon-button:hover{background:#f5f4f8;color:#656071}.teacher-workspace[data-admin-theme=light] .admin-editor{border-color:#e6e4ec}.teacher-workspace[data-admin-theme=light] .admin-editor th{background:#f8f8fa;border-color:#e9e7ed;color:#60596c}.teacher-workspace[data-admin-theme=light] .admin-editor tbody th{background:#fdfdfe}.teacher-workspace[data-admin-theme=light] .admin-editor tr.selected td:not(.admin-grid-selected){background:#fff}.teacher-workspace[data-admin-theme=light] .admin-editor td{border-color:#eeedf2}.teacher-workspace[data-admin-theme=light] .admin-editor textarea:focus{outline-color:#a7a1b4;background:#fff}.teacher-workspace[data-admin-theme=light] .admin-review{border-color:#dedbe7;background:#f8f7fa}.teacher-workspace[data-admin-theme=light] .admin-student-button{color:#6b6478;border-color:#e1dfe7}.teacher-workspace[data-admin-theme=light] .admin-student-primary{background:#716a80;color:#fff}.teacher-workspace[data-admin-theme=light] .admin-student-total,.teacher-workspace[data-admin-theme=light] .admin-student-avatar,.teacher-workspace[data-admin-theme=light] .admin-student-class{background:#f5f4f8;color:#70697f;border-color:#e6e3ec}
@media(max-width:950px){.admin-header{flex-wrap:wrap;gap:16px}.admin-header-tools{gap:14px}}@media(max-width:700px){.admin-header-tools{width:100%;justify-content:space-between;gap:10px}.admin-header .admin-workspace-tabs button{padding:8px 12px}.admin-preview-controls{margin-bottom:12px}.admin-grid-actions{gap:6px}}

.teacher-workspace[data-admin-theme=light] .admin-settings-button{color:#6b6478;border-color:#e1dfe7;background:#fff}.teacher-workspace[data-admin-theme=light] .admin-settings-primary{background:#716a80;color:#fff}.teacher-workspace[data-admin-theme=light] .admin-code-value{color:#70697f}.teacher-workspace[data-admin-theme=light] .admin-header button:focus-visible,.teacher-workspace[data-admin-theme=light] .admin-editor button:focus-visible{outline-color:#a7a1b4}
@media(max-width:1200px){.admin-sidebar{width:180px}.admin-main{padding:20px}.admin-panes{grid-template-columns:minmax(250px,1fr) 350px;gap:16px}}
@media(max-width:950px){.admin-body{display:block}.admin-sidebar{width:100%;border-right:0;border-bottom:1px solid #e7e3ec;padding:16px}.admin-sidebar nav{display:flex;gap:8px;overflow:auto}.admin-class{min-width:160px;width:auto}.admin-header>.admin-muted{display:none}.admin-panes{grid-template-columns:minmax(250px,1fr) 330px}}
@media(max-width:700px){.admin-editing-column{width:100%}.admin-preview{position:static;max-height:none;overflow:visible}.admin-brand{gap:8px}.admin-header-actions{gap:8px}.admin-header-actions>.admin-muted{display:none}.admin-header{padding:16px}.admin-main{padding:16px}.admin-panes{display:flex;flex-direction:column}.admin-editor,.admin-preview{width:100%}.admin-phone{margin:auto}.admin-table-scroll{max-height:440px}.admin-pane-heading{flex-wrap:wrap}}

.teacher-workspace th.admin-col-num{position:sticky;left:0;z-index:4;width:54px;min-width:54px;max-width:54px;border-right:1px solid #ded8e8}.teacher-workspace tbody th.admin-col-num{z-index:2;background:#faf9fc}.teacher-workspace .admin-col-word{position:sticky;left:54px;z-index:2;background:#fff;box-shadow:3px 0 5px #27243a0a}.teacher-workspace thead th.admin-col-word{z-index:4;background:#f5f2f9}.teacher-workspace[data-admin-theme=light] thead th.admin-col-word{background:#f7f6f9}
.admin-add-word{position:relative}.admin-menu-dismiss{position:fixed;inset:0;z-index:19;border:0;background:transparent;cursor:default}.admin-add-menu{position:absolute;left:0;top:calc(100% + 6px);z-index:20;display:flex;flex-direction:column;gap:4px;min-width:205px;padding:6px;background:#fffefd;border:1px solid #ded8e8;border-radius:10px;box-shadow:0 8px 24px #27243a20}.admin-add-menu button{text-align:left;white-space:nowrap}

/* Desktop fills the viewport; only the sheet, preview and supporting panels scroll. */
@media(min-width:701px){
.teacher-workspace{display:flex;flex-direction:column;overflow:hidden}.admin-header{flex-shrink:0;padding:14px 24px}.admin-body{display:flex;flex:1;min-height:0;overflow:hidden}.admin-sidebar{width:200px;overflow:auto;min-height:0}.admin-main{display:flex;flex-direction:column;min-height:0;overflow:auto;padding:14px 20px}.admin-word-context{flex-shrink:0;margin:0;max-height:20vh;overflow:auto}.admin-word-context:empty{display:none}.admin-panes{flex:1;min-height:0;grid-template-rows:auto minmax(0,1fr) auto;column-gap:18px;row-gap:10px;align-items:stretch}.admin-toolbar{min-height:0;gap:6px;align-self:start;align-content:start}.admin-toolbar>input{width:150px}.admin-toolbar button,.admin-toolbar select,.admin-toolbar input{font-size:12px!important;padding:7px 9px!important}.admin-editor{display:flex;flex-direction:column;min-height:0;align-self:stretch}.admin-pane-heading{padding:9px 12px;font-size:12px;flex-shrink:0}.admin-pane-heading small{font-weight:400;color:#827a91;margin-left:6px}.admin-table-scroll{flex:1;min-height:0;max-height:none;overscroll-behavior:contain}.admin-phone{min-height:0;height:100%;align-self:stretch;overflow:auto;overscroll-behavior:contain}.admin-preview-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;align-self:start}.admin-preview-controls>.admin-pane-heading{padding:0;flex:1;white-space:nowrap}.admin-preview-tabs{margin:0}.admin-preview-tabs button{padding:7px 9px!important;font-size:12px!important}.admin-preview-note{font-size:11px}.admin-review{position:fixed;z-index:30;top:50%;left:50%;transform:translate(-50%,-50%);width:min(520px,90vw);max-height:80vh;overflow:auto;box-shadow:0 0 0 100vmax #27243a66,0 15px 50px #27243a33}.admin-error{margin:0 0 8px;padding:8px 12px;max-height:90px;overflow:auto;font-size:12px}.admin-notice{margin:0 0 8px;padding:8px 12px}
}
`;
