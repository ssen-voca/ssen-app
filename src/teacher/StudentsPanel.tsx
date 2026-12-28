import { useEffect, useRef, useState } from 'react';
import type { TeacherClassroom } from './api';
import { getClassroomStudents, moveClassroomStudent, removeClassroomStudent, type ClassroomStudent } from './workspace';

type Props = { classroom: TeacherClassroom | undefined; classrooms: TeacherClassroom[] };
type Action = { student: ClassroomStudent; targetId: number | null };
export function StudentsPanel({ classroom, classrooms }: Props) {
  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [search, setSearch] = useState('');
  const [targets, setTargets] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef(true);
  const generation = useRef(0);
  useEffect(() => { live.current = true; return () => { live.current = false; generation.current++; }; }, []);
  async function load() {
    if (!classroom) return;
    const mine = ++generation.current;
    setLoading(true); setError('');
    try {
      const list = await getClassroomStudents(classroom.id);
      if (live.current && mine === generation.current) setStudents(list);
    } catch (e) { if (live.current && mine === generation.current) setError(e instanceof Error ? e.message : '학생 목록을 불러오지 못했어요.'); }
    finally { if (live.current && mine === generation.current) setLoading(false); }
  }
  useEffect(() => { void load(); }, [classroom?.id]);
  useEffect(() => { if (action) dialog.current?.showModal(); }, [action]);
  const visible = students.filter(s => `${s.name} ${s.school ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const target = classrooms.find(c => c.id === action?.targetId);
  async function confirm() {
    if (!action || !classroom || busy) return;
    setBusy(true); setError('');
    try {
      if (action.targetId === null) await removeClassroomStudent(classroom.id, action.student.id);
      else await moveClassroomStudent(classroom.id, action.student.id, action.targetId);
      if (!live.current) return;
      setStudents(list => list.filter(s => s.id !== action.student.id));
      setNotice(action.targetId === null ? `${action.student.name} 학생을 수업에서 제외했어요.` : `${action.student.name} 학생을 ${target?.name}으로 이동했어요.`);
      setAction(null);
    } catch (e) { if (live.current) { setError(e instanceof Error ? e.message : '변경하지 못했어요.'); setAction(null); } }
    finally { if (live.current) setBusy(false); }
  }
  return <section className="admin-students" aria-label="클래스 학생 관리">
    <style>{styles}</style>
    <div className="admin-students-title"><div><span className="admin-kicker">CLASS MEMBERS</span><h2>{classroom?.name ?? '클래스를 선택하세요'}</h2><p className="admin-muted">학생 명단과 수업 배정을 관리해요.</p></div><div className="admin-student-total"><strong>{loading ? '…' : students.length}</strong><span>수강 학생</span></div></div>
    <div className="admin-students-toolbar"><input aria-label="학생 검색" value={search} onChange={e => setSearch(e.target.value)} placeholder="이름·학교 검색" /><button type="button" className="admin-student-button" disabled={!classroom || busy || loading} onClick={() => void load()}>목록 새로고침</button></div>
    {error && <div role="alert" className="admin-error">{error}</div>}
    {notice && <p role="status" className="admin-notice">{notice}</p>}
    <div className="admin-students-card">
      <div className="admin-pane-heading"><strong>학생 목록</strong><span>{visible.length}명 표시</span></div>
      {loading ? <p className="admin-empty" role="status">학생 목록을 불러오는 중이에요…</p> : !visible.length ? <p className="admin-empty">{students.length ? '검색 결과가 없어요.' : '아직 참여한 학생이 없어요. 학생에게 클래스 참여 코드를 안내해 주세요.'}</p> : <div className="admin-students-scroll"><table><thead><tr><th>학생</th><th>학교</th><th>현재 클래스</th><th>클래스 이동</th><th>수업 관리</th></tr></thead><tbody>{visible.map(s => <tr key={s.id}><td><div className="admin-student-name"><span className="admin-student-avatar" aria-hidden="true">{s.name.slice(0, 1)}</span><strong>{s.name}</strong></div></td><td>{s.school || '미등록'}</td><td><span className="admin-student-class">{classroom?.name}</span></td><td><div className="admin-student-move"><select aria-label={`${s.name} 이동할 클래스`} disabled={busy} value={targets[s.id] ?? ''} onChange={e => setTargets(all => ({ ...all, [s.id]: Number(e.target.value) }))}><option value="">클래스 선택</option>{classrooms.filter(c => c.id !== classroom?.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button type="button" className="admin-student-button" disabled={busy || !targets[s.id]} onClick={() => setAction({ student: s, targetId: targets[s.id] })}>이동</button></div></td><td><button type="button" className="admin-student-button admin-student-remove" disabled={busy} onClick={() => setAction({ student: s, targetId: null })}>수업에서 제외</button></td></tr>)}</tbody></table></div>}
    </div>
    <p className="admin-muted">클래스를 이동하거나 수업에서 제외해도 학생 계정과 학생이 직접 만든 단어는 유지돼요. 수업에서 제외한 학생은 참여 코드로 다시 들어올 수 있어요.</p>
    {action && <dialog ref={dialog} className="admin-logout-dialog" aria-labelledby="student-action-title" aria-describedby="student-action-description" onCancel={e => { e.preventDefault(); if (!busy) setAction(null); }}><h2 id="student-action-title">{action.targetId === null ? '수업에서 제외할까요?' : '클래스를 이동할까요?'}</h2><p id="student-action-description">{action.targetId === null ? `${action.student.name} 학생을 ${classroom?.name}에서 제외합니다. 학생 계정은 유지돼요.` : `${action.student.name} 학생의 클래스를 ${classroom?.name}에서 ${target?.name}으로 바꿉니다. 새 클래스의 수업 단어장을 보게 돼요.`}</p><div className="admin-actions"><button type="button" className="admin-student-button" autoFocus disabled={busy} onClick={() => setAction(null)}>취소</button><button type="button" className="admin-student-button admin-student-primary" disabled={busy} onClick={() => void confirm()}>{busy ? '변경 중…' : '확인하고 반영'}</button></div></dialog>}
  </section>;
}
const styles = `
.admin-students{max-width:1400px}.admin-students-title{display:flex;justify-content:space-between;gap:24px;align-items:center;margin:28px 0}.admin-students-title h2{margin-top:8px}.admin-student-total{display:flex;align-items:center;gap:12px;background:#efe9fa;border:1px solid #e0d6f3;border-radius:16px;padding:18px 24px;color:#6b4fbb}.admin-student-total strong{font-size:30px}.admin-student-total span{font-size:13px}.admin-students-toolbar{display:flex;gap:10px;margin-bottom:18px}.admin-students-toolbar>input{width:280px}.admin-students-card{border:1px solid #e7e3ec;border-radius:14px;overflow:hidden;background:#fffefd}.admin-students-scroll{overflow:auto}.teacher-workspace .admin-students th{padding:16px 20px;white-space:nowrap}.teacher-workspace .admin-students td{padding:18px 20px;vertical-align:middle;border-right:0}.admin-student-name{display:flex;align-items:center;gap:12px;white-space:nowrap;font-size:14px}.admin-student-avatar{width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:12px;background:#f1ecfa;color:#6b4fbb}.admin-student-class{display:inline-block;padding:6px 10px;border-radius:8px;background:#f5f2f9;color:#6b4fbb;white-space:nowrap}.admin-student-move{display:flex;gap:8px}.admin-student-button{font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;padding:9px 13px;border:1px solid #ded8e8;border-radius:9px;color:#553a9e;background:#fffefd}.admin-student-remove{color:#ac5555;border-color:#efdede}.admin-student-primary{background:#6b4fbb;color:#fff}.admin-students>p{margin-top:18px;line-height:1.8}@media(max-width:700px){.admin-student-total{padding:12px;gap:8px}.admin-student-total strong{font-size:24px}.admin-students-title{gap:12px}.admin-students-toolbar>input{width:100%}}
`;
