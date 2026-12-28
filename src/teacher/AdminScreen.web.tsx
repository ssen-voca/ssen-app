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

type Draft = { base: Word[]; words: Word[] };
type Field = 'word' | 'chapter' | 'meanings' | 'partsOfSpeech' | 'synonyms' | 'example' | 'exampleForm' | 'exampleKo' | 'exampleMeaning';
const columns: { key: Field; label: string; width: number }[] = [
  { key: 'word', label: '단어', width: 150 }, { key: 'chapter', label: 'Week', width: 100 },
  { key: 'meanings', label: '뜻', width: 190 }, { key: 'partsOfSpeech', label: '품사', width: 95 },
  { key: 'synonyms', label: '동의어', width: 170 }, { key: 'example', label: '영어 예문', width: 280 },
  { key: 'exampleForm', label: '예문 활용형', width: 130 }, { key: 'exampleKo', label: '예문 해석', width: 280 },
  { key: 'exampleMeaning', label: '해석 강조 표현', width: 150 },
];
const valueOf = (w: Word, key: Field): string => {
  if (key === 'meanings' || key === 'synonyms' || key === 'partsOfSpeech') return (w[key] ?? []).join('\n');
  if (key === 'word' || key === 'chapter') return w[key];
  return w.details[key] ?? '';
};
function edit(w: Word, key: Field, value: string): Word {
  if (key === 'word' || key === 'chapter') return { ...w, [key]: value };
  if (key === 'meanings') {
    const meanings = value.split('\n');
    return { ...w, meanings, synonyms: meanings.map((_, i) => w.synonyms[i] ?? ''), partsOfSpeech: meanings.map((_, i) => w.partsOfSpeech?.[i] ?? '') };
  }
  if (key === 'synonyms' || key === 'partsOfSpeech') return { ...w, [key]: value.split('\n') };
  return { ...w, details: { ...w.details, [key]: value } };
}
const dirty = (d?: Draft) => !!d && JSON.stringify(d.base) !== JSON.stringify(d.words);
const message = (e: unknown) => e instanceof Error ? e.message : '요청에 실패했어요.';

export default function AdminScreen() {
  const { status, user } = useAuth();
  if (status === 'loading') return null;
  if (status !== 'authenticated' || user?.role !== 'TEACHER') return <Redirect href="/admin-login" />;
  return <Workspace key={user.id} />;
}

function Workspace() {
  const [workspaceTab, setWorkspaceTab] = useState<'words' | 'students' | 'settings'>('words');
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
  const [mode, setMode] = useState<'study' | 'list'>('study');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [className, setClassName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  const generation = useRef(0);
  const draft = selected === undefined ? undefined : drafts[selected];
  const words = draft?.words ?? [];
  const issues = draftErrors(words);
  const classroom = classes.find(c => c.id === selected);
  const visible = words.filter(w => (week === 'all' || w.chapter === week) && `${w.word} ${w.meanings.join(' ')}`.toLowerCase().includes(filter.toLowerCase()));
  const current = visible.find(w => w.id === wordId) ?? visible[0];
  const hasChanges = Object.values(drafts).some(dirty);

  useEffect(() => {
    if (logoutOpen) logoutDialog.current?.showModal();
  }, [logoutOpen]);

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
    setReview(false); setChecked(false); setError(''); setNotice(''); setWordId(''); setWeek('all'); setFilter('');
    if (selected !== undefined && !drafts[selected]) void loadWords(selected);
    else setLoading(false);
  }, [selected]);

  function change(next: Word[]) {
    if (selected === undefined || !draft || busy) return;
    setDrafts(all => ({ ...all, [selected]: { ...draft, words: next } }));
    setReview(false); setChecked(false); setNotice('');
  }
  function pasteBlock(text: string, rowIndex: number, column: number) {
    const next = [...words];
    const rows = pastedCells(text);
    rows.forEach((cells, offset) => {
      const target = visible[rowIndex + offset];
      let w: Word = target ?? { id: makeId(), word: '', chapter: week === 'all' ? 'Week 1' : week, meanings: [''], synonyms: [''], details: { example: '', exampleKo: '', exampleMeaning: '' } };
      cells.forEach((value, i) => { if (columns[column + i]) w = edit(w, columns[column + i].key, value); });
      if (target) next[next.findIndex(item => item.id === target.id)] = w;
      else next.push(w);
    });
    change(next);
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
      setClasses(all => [...all, c]); setSelected(c.id); setClassName('');
    } catch (e) { if (live.current) setError(message(e)); }
    finally { if (live.current) setBusy(false); }
  }
  const button: CSSProperties = { border: '1px solid #ded8e8', borderRadius: 9, padding: '9px 13px', background: '#fffefd', color: '#553a9e', cursor: 'pointer', font: 'inherit', fontSize: 13 };
  const workspaceTabs = <nav className="admin-workspace-tabs" aria-label="관리 화면 선택"><button type="button" aria-pressed={workspaceTab === 'words'} onClick={() => setWorkspaceTab('words')}>단어 관리</button><button type="button" aria-pressed={workspaceTab === 'students'} onClick={() => setWorkspaceTab('students')}>학생 관리</button><button type="button" aria-pressed={workspaceTab === 'settings'} onClick={() => setWorkspaceTab('settings')}>수업 관리</button></nav>;
  return <div className="teacher-workspace">
    <style>{css}</style>
    <header className="admin-header">
      <div className="admin-brand">
        <button type="button" className="admin-icon-button" aria-label={sidebarOpen ? '메뉴 닫기' : '메뉴 열기'} title={sidebarOpen ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={sidebarOpen} aria-controls="admin-class-sidebar" onClick={() => setSidebarOpen(open => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <div><span className="admin-kicker">SSEN VOCA / TEACHER</span><h1>수업 관리자</h1></div>
      </div>
    </header>
    <div className="admin-body">
      {sidebarOpen && <aside id="admin-class-sidebar" aria-label="클래스 사이드바" className="admin-sidebar">
        <div className="admin-sidebar-top">
          <div className="admin-section-label">전체 클래스 <span>{classes.length}</span></div>
          <p className="admin-muted">선생님·조교 공용</p>
          <nav aria-label="클래스 선택">{classes.map(c => <button key={c.id} disabled={busy} aria-current={c.id === selected ? 'page' : undefined} className={`admin-class ${c.id === selected ? 'active' : ''}`} onClick={() => setSelected(c.id)}><strong>{c.name}</strong><small>참여 코드 {c.code}{dirty(drafts[c.id]) ? ' · 수정 중' : ''}</small></button>)}</nav>
          {!classes.length && !loading && <p>아직 클래스가 없어요.</p>}
          <form onSubmit={e => { e.preventDefault(); void create(); }} className="admin-create"><label htmlFor="class-name">새 클래스</label><input id="class-name" maxLength={100} placeholder="예: 고2 월수반" value={className} disabled={busy} onChange={e => setClassName(e.target.value)} /><button style={button} disabled={busy || !className.trim()}>클래스 만들기</button></form>
          <button style={button} disabled={busy || loading} onClick={() => void loadClasses()}>목록 새로고침</button>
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
        {workspaceTabs}
        {workspaceTab === 'students' ? <StudentsPanel key={selected ?? 'none'} classroom={classroom} classrooms={classes} /> :
        workspaceTab === 'settings' ? <ClassSettingsPanel key={selected ?? 'none'} classroom={classroom} onUpdated={updated => setClasses(all => all.map(c => c.id === updated.id ? updated : c))} onDeleted={(id, name) => { setClasses(all => { const next = all.filter(c => c.id !== id); setSelected(cur => cur === id ? next[0]?.id : cur); return next; }); setDrafts(all => { const rest = { ...all }; delete rest[id]; return rest; }); setNotice(`"${name}" 수업을 삭제했어요.`); setWorkspaceTab('words'); }} /> :
        <div className="admin-panes">
        <div className="admin-editing-column">
        <div className="admin-title"><div><h2>{classroom?.name ?? '클래스를 선택하세요'}</h2><span className="admin-muted">{words.length}개 단어 · {dirty(draft) ? '반영 전 초안' : '현재 반영된 내용'}</span></div><button style={{ ...button, background: '#6b4fbb', color: '#fff' }} disabled={!draft || !dirty(draft) || busy || loading || !!issues.length} onClick={() => { setReview(true); setChecked(false); }}>업데이트 검토</button></div>
        {error && <div role="alert" className="admin-error">{error}<div><button style={button} disabled={busy || loading} onClick={() => { if (selected !== undefined) { if (!dirty(draft) || window.confirm('서버 내용을 다시 불러오면 현재 클래스의 초안이 사라져요. 계속할까요?')) void loadWords(selected); } else void loadClasses(); }}>다시 불러오기</button></div></div>}
        {notice && <p role="status" className="admin-notice">{notice}</p>}
        {review && <section aria-label="업데이트 최종 확인" className="admin-review"><strong>{classroom?.name} 학생들에게 변경 내용을 반영합니다.</strong><p>추가 {words.filter(w => !draft?.base.some(b => b.id === w.id)).length}개 · 수정 {words.filter(w => draft?.base.some(b => b.id === w.id && JSON.stringify(b) !== JSON.stringify(w))).length}개 · 삭제 {draft?.base.filter(b => !words.some(w => w.id === b.id)).length}개</p><label><input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)} /> 오른쪽 앱 미리보기와 변경 내용을 확인했어요.</label><div className="admin-actions"><button style={button} disabled={busy} onClick={() => setReview(false)}>계속 편집</button><button style={button} disabled={!checked || busy} onClick={() => void publish()}>{busy ? '반영 중…' : '학생 단어장에 업데이트'}</button></div></section>}
        {loading && <p role="status">클래스 내용을 불러오는 중이에요…</p>}
        {draft && !loading && <>
          <div className="admin-toolbar"><input aria-label="단어 검색" placeholder="단어·뜻 검색" value={filter} onChange={e => setFilter(e.target.value)} /><select aria-label="Week 선택" value={week} onChange={e => setWeek(e.target.value)}><option value="all">전체 Week</option>{[...new Set(words.map(w => w.chapter))].map(c => <option key={c}>{c}</option>)}</select><button style={button} disabled={busy} onClick={() => fileRef.current?.click()}>엑셀 가져오기</button><input type="file" ref={fileRef} accept=".xlsx" hidden disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} /><button style={button} disabled={busy} onClick={() => { const w: Word = { id: makeId(), word: '', chapter: week === 'all' ? 'Week 1' : week, meanings: [''], synonyms: [''], details: { example: '', exampleKo: '', exampleMeaning: '' } }; change([...words, w]); setFilter(''); setWordId(w.id); }}>＋ 단어 추가</button><button style={button} disabled={busy || !dirty(draft)} onClick={() => { if (window.confirm('현재 클래스의 수정을 모두 되돌릴까요?')) change(draft.base); }}>수정 되돌리기</button></div>
          {issues.length > 0 && <div role="alert" className="admin-error">{issues.slice(0, 8).map((s, i) => <div key={i}>{s}</div>)}{issues.length > 8 && <div>외 {issues.length - 8}개 오류</div>}</div>}
            <section className="admin-editor" aria-label="단어 표 편집"><div className="admin-pane-heading"><strong>단어 편집</strong><span>여러 칸 붙여넣기 · 뜻·품사·동의어는 줄바꿈</span></div><div className="admin-table-scroll"><table><thead><tr><th className="admin-col-num">번호</th>{columns.map(c => <th key={c.key} style={{ minWidth: c.width }}>{c.label}</th>)}<th className="admin-col-delete">삭제</th></tr></thead><tbody>{visible.map((w, index) => <tr key={w.id} className={w.id === current?.id ? 'selected' : ''}><th><button style={{ ...button, padding: 6 }} aria-label={`${w.word || '새 단어'} 미리보기`} onClick={() => setWordId(w.id)}>{w.number ?? index + 1}</button></th>{columns.map(c => <td key={c.key}><textarea aria-label={`${index + 1}행 ${c.label}`} disabled={busy} rows={Math.max(2, w.meanings.length)} value={valueOf(w, c.key)} onFocus={() => setWordId(w.id)} onPaste={e => { const text = e.clipboardData.getData('text/plain'); if (text.includes('\t')) { e.preventDefault(); pasteBlock(text, index, columns.indexOf(c)); } }} onChange={e => change(words.map(item => item.id === w.id ? edit(w, c.key, e.target.value) : item))} /></td>)}<td className="admin-cell-delete"><button className="admin-delete-button" disabled={busy} aria-label={`${w.word || '새 단어'} 삭제`} onClick={() => { if (window.confirm(`${w.word || '이 단어'}를 초안에서 삭제할까요? 업데이트하면 학생 단어장에서도 삭제돼요.`)) change(words.filter(item => item.id !== w.id)); }}>×</button></td></tr>)}</tbody></table>{!visible.length && <p className="admin-empty">{words.length ? '검색 결과가 없어요.' : '엑셀을 가져오거나 단어를 추가해 주세요.'}</p>}</div></section>
        </>}
        </div>
        {draft && !loading &&
            <section className="admin-preview" aria-label="학생 앱 실시간 미리보기"><div className="admin-pane-heading"><strong>앱 미리보기</strong><span className="admin-live">● 실시간</span></div><div className="admin-preview-tabs"><button style={button} aria-pressed={mode === 'study'} onClick={() => setMode('study')}>학습 화면</button><button style={button} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>단어장</button></div><div className="admin-phone"><div className="admin-phone-top"><b>쎈슬기 독해보카</b><span>{current?.chapter ?? '단어장'}</span></div>{mode === 'list' ? <div className="admin-word-list">{visible.map(w => <WordRow key={w.id} word={w} prefs={{ maskWord: false, maskMeaning: false, activeChapter: 'all' }} shown={{}} onOpen={() => { setWordId(w.id); setMode('study'); }} />)}</div> : current ? <Preview key={current.id} word={current} /> : <p className="admin-empty">단어를 선택하면 앱 화면이 보여요.</p>}{mode === 'study' && current && <div className="admin-preview-nav"><button style={button} disabled={visible.indexOf(current) === 0} onClick={() => setWordId(visible[visible.indexOf(current) - 1].id)}>← 이전</button><span>{visible.indexOf(current) + 1} / {visible.length}</span><button style={button} disabled={visible.indexOf(current) === visible.length - 1} onClick={() => setWordId(visible[visible.indexOf(current) + 1].id)}>다음 →</button></div>}</div><p className="admin-muted">뜻을 꾹 누르면 동의어, 예문을 누르면 해석을 확인할 수 있어요.</p></section>
        }
        </div>
        }
      </main>
    </div>
    {logoutOpen && <dialog ref={logoutDialog} className="admin-logout-dialog" aria-labelledby="admin-logout-title" aria-describedby="admin-logout-description" onCancel={e => { e.preventDefault(); if (!busy) setLogoutOpen(false); }}>
      <h2 id="admin-logout-title">로그아웃할까요?</h2>
      <p id="admin-logout-description">{hasChanges ? '아직 반영하지 않은 초안이 있어요. 로그아웃하면 초안이 사라져요. 필요한 내용을 업데이트한 뒤 나가 주세요.' : '이 기기에서 관리자 로그인을 종료합니다.'}</p>
      <div className="admin-actions"><button style={button} autoFocus disabled={busy} onClick={() => setLogoutOpen(false)}>계속 작업하기</button><button style={{ ...button, background: '#6b4fbb', color: '#fff' }} disabled={busy} onClick={() => void confirmLogout()}>{busy ? '로그아웃 중…' : '로그아웃하기'}</button></div>
    </dialog>}
  </div>;
}

function Preview({ word }: { word: Word }) {
  const [open, setOpen] = useState(true);
  return <View style={{ padding: 20, gap: 12 }}><View style={{ padding: 24, minHeight: 130, borderRadius: 20, borderWidth: 1, borderColor: '#eeeae4', backgroundColor: '#fffefd', alignItems: 'center', justifyContent: 'center' }}><AppText style={{ fontSize: 36, fontWeight: '700', textAlign: 'center' }}>{word.word || '새 단어'}</AppText><AppText style={{ marginTop: 9, color: '#8d8a99', fontSize: 11 }}>WORD · {word.chapter}</AppText></View><AppText style={{ marginTop: 8, fontWeight: '700', fontSize: 13 }}>뜻</AppText>{word.meanings.map((meaning, i) => <MeaningRow key={i} number={i + 1} meaning={meaning} synonyms={word.synonyms[i] ?? ''} pos={word.partsOfSpeech?.[i]} />)}<View style={{ marginTop: 6 }}><ExampleBlock word={word} open={open} onToggle={() => setOpen(!open)} /></View></View>;
}

const css = `
.teacher-workspace{height:100dvh;overflow:auto;background:#f7f6f9;color:#27243a;font:14px "Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif}
.teacher-workspace *{box-sizing:border-box}.teacher-workspace button:disabled{opacity:.45;cursor:default!important}.teacher-workspace button:focus-visible,.teacher-workspace input:focus-visible,.teacher-workspace select:focus-visible{outline:2px solid #6b4fbb;outline-offset:2px}.teacher-workspace h1{font-size:23px;margin:5px 0 0}.teacher-workspace h2{font-size:22px;margin:0 0 8px}.teacher-workspace p{line-height:1.65}.admin-header{display:flex;gap:24px;align-items:center;justify-content:space-between;padding:22px 28px;border-bottom:1px solid #e7e3ec;background:#fffefd}.admin-kicker{font-size:10px;font-weight:800;letter-spacing:1.5px;color:#6b4fbb}.admin-muted{color:#827a91;font-size:12px}.admin-body{display:flex;min-height:calc(100dvh - 96px)}.admin-sidebar{width:220px;flex-shrink:0;padding:26px 16px;border-right:1px solid #e7e3ec;background:#fffefd}.admin-section-label{font-weight:800;display:flex;justify-content:space-between}.admin-class{display:block;width:100%;border:1px solid transparent;background:transparent;color:inherit;text-align:left;border-radius:10px;padding:13px 12px;margin:6px 0;cursor:pointer;font:inherit}.admin-class small{display:block;font-size:11px;margin-top:7px;color:#827a91}.admin-class.active{background:#efe9fa;border-color:#d9cdf0;color:#553a9e}.admin-create{display:flex;flex-direction:column;gap:10px;margin:28px 0 18px}.teacher-workspace input:not([type=checkbox]),.teacher-workspace select{font:inherit;border:1px solid #ded8e8;border-radius:8px;padding:9px;background:#fff;min-width:0}.admin-main{padding:28px;min-width:0;flex:1}.admin-title{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:22px}.admin-toolbar,.admin-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin:14px 0}.admin-toolbar>input{width:180px}.admin-error{white-space:pre-wrap;background:#fff0ef;color:#ac3434;padding:14px;border-radius:10px;margin:12px 0;font-size:13px}.admin-notice{background:#edf6ee;color:#386546;padding:12px;border-radius:10px}.admin-review{padding:18px;border:1px solid #cbb9ed;border-radius:12px;background:#f0eafa;margin-bottom:18px}.admin-panes{display:grid;grid-template-columns:minmax(280px,1fr) 402px;gap:22px;align-items:start}.admin-editor,.admin-preview{min-width:0}.admin-editor{background:#fff;border:1px solid #e7e3ec;border-radius:12px;overflow:hidden}.admin-pane-heading{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:14px 16px;font-size:13px}.admin-pane-heading>span{font-size:11px;color:#827a91}.admin-pane-heading>.admin-live{color:#4c8766}.admin-table-scroll{overflow:auto;max-height:calc(100dvh - 310px);min-height:300px}.teacher-workspace table{border-collapse:separate;border-spacing:0;width:100%;font-size:12px}.teacher-workspace th{font-weight:600;background:#f5f2f9;padding:10px 8px;text-align:left;position:sticky;top:0;z-index:1;border-bottom:1px solid #e7e3ec}.teacher-workspace tbody th{position:static;background:#faf9fc}.teacher-workspace td{padding:0;border-right:1px solid #ece8f0;border-bottom:1px solid #ece8f0;vertical-align:top}.teacher-workspace textarea{resize:vertical;width:100%;min-height:68px;border:0;padding:12px 9px;font:inherit;line-height:1.6;background:transparent;color:inherit;display:block}.teacher-workspace textarea:focus{outline:2px solid #9b80d2;outline-offset:-2px;background:#fff}.teacher-workspace tr.selected td{background:#f8f5fe}.admin-preview-tabs{display:flex;gap:8px;margin:0 0 12px}.admin-preview-tabs [aria-pressed=true]{background:#efe9fa!important;border-color:#6b4fbb!important}.admin-phone{width:100%;max-width:402px;min-height:600px;border:1px solid #e7e3dc;border-radius:24px;background:#f5f2eb;overflow:hidden;box-shadow:0 12px 28px #28243c0b}.admin-phone-top{padding:23px 20px 18px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e7e3dc}.admin-phone-top b{font-size:17px}.admin-phone-top span{font-size:12px;color:#6b4fbb}.admin-preview-nav{display:flex;justify-content:space-between;align-items:center;padding:20px;font-size:12px;color:#827a91}.admin-word-list{display:flex;flex-direction:column;gap:10px;padding:20px;max-height:650px;overflow:auto}.admin-empty{padding:28px;color:#827a91;text-align:center}
.admin-workspace-tabs{display:flex;gap:6px;padding:4px;width:fit-content;background:#eeeaf4;border-radius:11px;margin-bottom:22px}.admin-workspace-tabs button{border:0;background:transparent;color:#827a91;padding:9px 18px;border-radius:8px;font:inherit;font-size:13px;cursor:pointer}.admin-workspace-tabs button[aria-pressed=true]{background:#fffefd;box-shadow:0 2px 7px #27243a0a;color:#553a9e;font-weight:700}.admin-brand,.admin-header-actions{display:flex;align-items:center;gap:14px}.admin-icon-button{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex-shrink:0;border:0;border-radius:8px;background:transparent;color:#827a91;cursor:pointer}.admin-icon-button:hover{color:#553a9e;background:#efe9fa}.admin-editing-column{min-width:0;width:100%}.admin-preview{position:sticky;top:20px;max-height:calc(100dvh - 40px);overflow-y:auto;scrollbar-width:thin}.admin-preview>.admin-pane-heading{padding:0 0 12px}.admin-sidebar{display:flex;flex-direction:column;justify-content:space-between;gap:20px}.admin-sidebar-top{display:flex;flex-direction:column}.admin-sidebar-footer{border-top:1px solid #ece8f0;padding-top:16px;display:flex;flex-direction:column;gap:10px}.admin-account-row{display:flex;align-items:center;gap:10px}.admin-account-avatar{width:34px;height:34px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:11px;background:#efe9fa;color:#553a9e;font-weight:800;font-size:13px}.admin-account-meta{display:flex;flex-direction:column;min-width:0}.admin-account-meta strong{font-size:13px;color:#27243a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.admin-account-meta small{font-size:11px;color:#827a91}.admin-account-actions{display:flex;gap:6px}.admin-account-actions>button{flex:1;padding:7px 8px!important;font-size:12px!important;white-space:nowrap}.teacher-workspace th.admin-col-num{min-width:54px;white-space:nowrap;text-align:center}.teacher-workspace th.admin-col-delete{min-width:60px;white-space:nowrap;text-align:center}.teacher-workspace td.admin-cell-delete{vertical-align:middle;text-align:center;padding:8px!important;border-right:0}.admin-delete-button{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #ded8e8;border-radius:8px;background:#fffefd;color:#7a6f8f;cursor:pointer;font:inherit;font-size:16px;line-height:1}.admin-delete-button:hover:not(:disabled){border-color:#e5bcbc;background:#fff5f5;color:#ac3434}.admin-logout-dialog{width:min(420px,calc(100vw - 32px));padding:28px;border:1px solid #ded8e8;border-radius:18px;color:#27243a;background:#fffefd;box-shadow:0 20px 70px #27243a26;font:inherit}.admin-logout-dialog::backdrop{background:#27243a66}.admin-logout-dialog p{color:#827a91;font-size:14px;line-height:1.7}.admin-logout-dialog .admin-actions{justify-content:flex-end;margin-bottom:0}
@media(max-width:1200px){.admin-sidebar{width:180px}.admin-main{padding:20px}.admin-panes{grid-template-columns:minmax(250px,1fr) 350px;gap:16px}}
@media(max-width:950px){.admin-body{display:block}.admin-sidebar{width:100%;border-right:0;border-bottom:1px solid #e7e3ec;padding:16px}.admin-sidebar nav{display:flex;gap:8px;overflow:auto}.admin-class{min-width:160px;width:auto}.admin-create{margin:12px 0;flex-direction:row;flex-wrap:wrap;align-items:center}.admin-header>.admin-muted{display:none}.admin-panes{grid-template-columns:minmax(250px,1fr) 330px}}
@media(max-width:700px){.admin-editing-column{width:100%}.admin-preview{position:static;max-height:none;overflow:visible}.admin-brand{gap:8px}.admin-header-actions{gap:8px}.admin-header-actions>.admin-muted{display:none}.admin-header{padding:16px}.admin-main{padding:16px}.admin-panes{display:flex;flex-direction:column}.admin-editor,.admin-preview{width:100%}.admin-phone{margin:auto}.admin-table-scroll{max-height:440px}.admin-pane-heading{flex-wrap:wrap}}
`;
