import { useEffect, useRef, useState } from 'react';
import { deleteClassroom, reissueClassroomCode, updateClassroom, type TeacherClassroom } from './api';

type Props = {
  classroom: TeacherClassroom | undefined;
  onUpdated: (next: TeacherClassroom) => void;
  onDeleted: (id: number, name: string) => void;
};

const MAX_NAME = 100;
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : '요청에 실패했어요.');

export function ClassSettingsPanel({ classroom, onUpdated, onDeleted }: Props) {
  const [name, setName] = useState(classroom?.name ?? '');
  const [typedDeleteName, setTypedDeleteName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmCodeOpen, setConfirmCodeOpen] = useState(false);
  const codeDialog = useRef<HTMLDialogElement>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    setName(classroom?.name ?? '');
    setTypedDeleteName('');
    setError('');
    setNotice('');
    setConfirmCodeOpen(false);
  }, [classroom?.id, classroom?.name]);

  useEffect(() => {
    if (confirmCodeOpen) codeDialog.current?.showModal();
  }, [confirmCodeOpen]);

  if (!classroom) {
    return (
      <section className="admin-class-settings" aria-label="수업 관리">
        <style>{styles}</style>
        <div className="admin-settings-title">
          <div>
            <span className="admin-kicker">CLASS SETTINGS</span>
            <h2>클래스를 선택하세요</h2>
            <p className="admin-muted">왼쪽 위 메뉴(≡)에서 관리할 클래스를 고르면 이름·참여 코드·삭제를 관리할 수 있어요.</p>
          </div>
        </div>
      </section>
    );
  }

  const trimmedName = name.trim();
  const canSaveName = !busy && trimmedName.length > 0 && trimmedName !== classroom.name;
  const canDelete = !busy && typedDeleteName.trim() === classroom.name;

  async function saveName() {
    if (!classroom || !canSaveName) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateClassroom(classroom.id, { name: trimmedName });
      if (!live.current) return;
      onUpdated(updated);
      setNotice(`수업 이름을 "${updated.name}"(으)로 바꿨어요.`);
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function toggleJoinable() {
    if (!classroom || busy) return;
    const nextJoinable = !classroom.joinable;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateClassroom(classroom.id, { joinable: nextJoinable });
      if (!live.current) return;
      onUpdated(updated);
      setNotice(updated.joinable ? '학생 참여를 다시 열었어요.' : '학생 참여를 닫았어요.');
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function copyCode() {
    if (!classroom) return;
    setError('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('이 브라우저에서는 자동 복사를 지원하지 않아요.');
      await navigator.clipboard.writeText(classroom.code);
      if (live.current) setNotice(`참여 코드 ${classroom.code}를 복사했어요.`);
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    }
  }

  async function confirmReissueCode() {
    if (!classroom || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await reissueClassroomCode(classroom.id);
      if (!live.current) return;
      onUpdated(updated);
      setConfirmCodeOpen(false);
      setNotice(`새 참여 코드 ${updated.code}(으)로 다시 만들었어요.`);
    } catch (e) {
      if (live.current) {
        setError(errorMessage(e));
        setConfirmCodeOpen(false);
      }
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function removeClassroom() {
    if (!classroom || !canDelete) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await deleteClassroom(classroom.id);
      if (!live.current) return;
      onDeleted(classroom.id, classroom.name);
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    } finally {
      if (live.current) setBusy(false);
    }
  }

  return (
    <section className="admin-class-settings" aria-label="수업 관리">
      <style>{styles}</style>
      <div className="admin-settings-title">
        <div>
          <span className="admin-kicker">CLASS SETTINGS</span>
          <h2>{classroom.name}</h2>
          <p className="admin-muted">수업 이름, 참여 열기/닫기, 참여 코드, 수업 삭제를 관리할 수 있어요.</p>
        </div>
        <span className={`admin-join-badge ${classroom.joinable ? 'open' : 'closed'}`}>
          {classroom.joinable ? '참여 받는 중' : '참여 닫힘'}
        </span>
      </div>

      {error && <div role="alert" className="admin-error">{error}</div>}
      {notice && <p role="status" className="admin-notice">{notice}</p>}

      <div className="admin-settings-grid">
        <article className="admin-settings-card">
          <h3>수업 이름</h3>
          <p className="admin-muted">학생 앱의 MY VOCA와 관리자 목록에 표시되는 이름이에요.</p>
          <form
            className="admin-settings-row"
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <input
              aria-label="수업 이름"
              maxLength={MAX_NAME}
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="admin-settings-button admin-settings-primary" disabled={!canSaveName}>
              이름 저장
            </button>
          </form>
        </article>

        <article className="admin-settings-card">
          <h3>참여 설정</h3>
          <p className="admin-muted">
            {classroom.joinable
              ? '지금은 학생이 참여 코드로 들어올 수 있어요.'
              : '지금은 참여가 닫혀 있어 새 학생이 들어올 수 없어요.'}
          </p>
          <button type="button" className="admin-settings-button" disabled={busy} onClick={() => void toggleJoinable()}>
            {classroom.joinable ? '참여 닫기' : '참여 열기'}
          </button>
        </article>

        <article className="admin-settings-card admin-settings-span">
          <h3>참여 코드</h3>
          <p className="admin-muted">학생이 가입하거나 수업을 추가할 때 입력하는 코드예요.</p>
          <div className="admin-code-row">
            <strong className="admin-code-value" aria-label={`참여 코드 ${classroom.code}`}>
              {classroom.code}
            </strong>
            <div className="admin-code-actions">
              <button type="button" className="admin-settings-button" disabled={busy} onClick={() => void copyCode()}>
                코드 복사
              </button>
              <button type="button" className="admin-settings-button" disabled={busy} onClick={() => setConfirmCodeOpen(true)}>
                코드 다시 만들기
              </button>
            </div>
          </div>
        </article>

        <article className="admin-settings-card admin-settings-danger admin-settings-span">
          <h3>수업 삭제</h3>
          <p className="admin-muted">
            수업을 지우면 올린 단어와 학생들의 북마크가 사라지고, 학생들은 수업에서 빠져요. 되돌릴 수 없어요.
          </p>
          <form
            className="admin-settings-row"
            onSubmit={(e) => {
              e.preventDefault();
              void removeClassroom();
            }}
          >
            <input
              aria-label="삭제할 수업 이름 확인"
              placeholder={`수업 이름 "${classroom.name}"을(를) 그대로 입력`}
              value={typedDeleteName}
              disabled={busy}
              onChange={(e) => setTypedDeleteName(e.target.value)}
            />
            <button type="submit" className="admin-settings-button admin-settings-delete" disabled={!canDelete}>
              수업 삭제
            </button>
          </form>
        </article>
      </div>

      {confirmCodeOpen && (
        <dialog
          ref={codeDialog}
          className="admin-logout-dialog"
          aria-labelledby="reissue-code-title"
          aria-describedby="reissue-code-description"
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) setConfirmCodeOpen(false);
          }}
        >
          <h2 id="reissue-code-title">참여 코드를 다시 만들까요?</h2>
          <p id="reissue-code-description">
            기존 코드({classroom.code})는 바로 쓸 수 없게 됩니다. 이미 참여한 학생은 그대로 유지돼요.
          </p>
          <div className="admin-actions">
            <button type="button" className="admin-settings-button" autoFocus disabled={busy} onClick={() => setConfirmCodeOpen(false)}>
              취소
            </button>
            <button type="button" className="admin-settings-button admin-settings-primary" disabled={busy} onClick={() => void confirmReissueCode()}>
              {busy ? '생성 중…' : '다시 만들기'}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}

const styles = `
.admin-class-settings{max-width:960px}
.admin-settings-title{display:flex;justify-content:space-between;gap:20px;align-items:center;margin:28px 0}
.admin-settings-title h2{margin-top:8px}
.admin-join-badge{padding:7px 12px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
.admin-join-badge.open{background:#edf6ee;color:#386546}
.admin-join-badge.closed{background:#f2eff6;color:#6d647c}
.admin-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.admin-settings-card{background:#fffefd;border:1px solid #e7e3ec;border-radius:14px;padding:22px}
.admin-settings-card h3{margin:0 0 6px;font-size:15px}
.admin-settings-card p{margin:0 0 16px}
.admin-settings-span{grid-column:1 / -1}
.admin-settings-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.admin-settings-row>input{flex:1;min-width:200px}
.admin-code-row{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.admin-code-value{font-size:30px;letter-spacing:6px;color:#553a9e;font-weight:800}
.admin-code-actions{display:flex;gap:8px;flex-wrap:wrap}
.admin-settings-button{font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;padding:10px 14px;border:1px solid #ded8e8;border-radius:9px;color:#553a9e;background:#fffefd}
.admin-settings-primary{background:#6b4fbb;border-color:#6b4fbb;color:#fff}
.admin-settings-danger{border-color:#eed9d9;background:#fffcfc}
.admin-settings-danger h3{color:#9a3e3e}
.admin-settings-delete{background:#b45252;border-color:#b45252;color:#fff}
@media(max-width:760px){.admin-settings-grid{grid-template-columns:1fr}.admin-settings-title{flex-direction:column;align-items:flex-start}}
`;
