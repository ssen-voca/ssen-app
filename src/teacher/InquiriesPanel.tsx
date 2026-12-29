import { useEffect, useRef, useState } from 'react';
import { CATEGORY_LABELS, type InquiryStatus } from '../inquiry/api';
import { answerInquiry, listInquiries, setInquiryStatus, type StaffInquiry } from './api';

export const STATUS_LABELS: Record<InquiryStatus, string> = { NEW: '새 문의', CHECKING: '확인 중', ON_HOLD: '보류', ANSWERED: '답변 완료' };
const STATUSES = Object.keys(STATUS_LABELS) as InquiryStatus[];
// 답변 완료는 답변을 저장해야만 된다.
const MANUAL: Exclude<InquiryStatus, 'ANSWERED'>[] = ['NEW', 'CHECKING', 'ON_HOLD'];

const when = (iso: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
};
const who = (q: StaffInquiry) => [q.student.school, q.student.classroom].filter(Boolean).join(' · ');

// 학생 문의 전체를 상태별로 거르고, 한 건을 골라 상태를 바꾸거나 답변한다.
export function InquiriesPanel() {
  const [items, setItems] = useState<StaffInquiry[]>([]);
  const [filter, setFilter] = useState<InquiryStatus | 'ALL'>('ALL');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  async function load() {
    setLoading(true); setError('');
    try { const list = await listInquiries(); if (live.current) setItems(list); }
    catch (e) { if (live.current) setError(e instanceof Error ? e.message : '문의를 불러오지 못했어요.'); }
    finally { if (live.current) setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const visible = filter === 'ALL' ? items : items.filter(q => q.status === filter);
  const selected = items.find(q => q.id === selectedId);
  const count = (s: InquiryStatus | 'ALL') => (s === 'ALL' ? items.length : items.filter(q => q.status === s).length);

  function pick(q: StaffInquiry) { setSelectedId(q.id); setAnswer(q.answer ?? ''); setNotice(''); setError(''); }
  const replace = (next: StaffInquiry) => setItems(list => list.map(q => (q.id === next.id ? next : q)));

  async function run(action: () => Promise<StaffInquiry>, done: string) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { const next = await action(); if (!live.current) return; replace(next); setAnswer(next.answer ?? ''); setNotice(done); }
    catch (e) { if (live.current) setError(e instanceof Error ? e.message : '저장하지 못했어요.'); }
    finally { if (live.current) setBusy(false); }
  }

  return <section className="admin-inquiries" aria-label="학생 문의">
    <style>{styles}</style>
    <div className="admin-inquiries-title"><div><span className="admin-kicker">INQUIRIES</span><h2>학생 문의</h2><p className="admin-muted">모든 클래스의 문의를 모아 보고, 처리 상태를 표시하고 답변해요. 답변하면 학생 앱에 알림 점이 떠요.</p></div>
      <button type="button" className="admin-student-button" disabled={loading || busy} onClick={() => void load()}>새로고침</button></div>
    <nav className="admin-inquiry-filters" aria-label="문의 상태 필터">
      {(['ALL', ...STATUSES] as const).map(s => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === 'ALL' ? '전체' : STATUS_LABELS[s]} <b>{count(s)}</b></button>)}
    </nav>
    {error && <div role="alert" className="admin-error">{error}</div>}
    <div className="admin-inquiry-layout">
      <div className="admin-inquiry-list" role="list" aria-label="문의 목록">
        {loading ? <p className="admin-empty" role="status">문의를 불러오는 중이에요…</p>
          : !visible.length ? <p className="admin-empty">{items.length ? '이 상태의 문의가 없어요.' : '아직 들어온 문의가 없어요.'}</p>
          : visible.map(q => <button key={q.id} type="button" role="listitem" aria-current={q.id === selectedId ? 'true' : undefined} className={`admin-inquiry-row ${q.id === selectedId ? 'active' : ''}`} onClick={() => pick(q)}>
            <span className={`admin-inquiry-badge s-${q.status}`}>{STATUS_LABELS[q.status]}</span>
            <span className="admin-inquiry-row-main"><strong>{q.student.name}</strong>{who(q) && <small> ({who(q)})</small>}<span className="admin-inquiry-snippet">{CATEGORY_LABELS[q.category]} · {q.content}</span></span>
            <time>{when(q.createdAt)}</time>
          </button>)}
      </div>
      <div className="admin-inquiry-detail" aria-label="문의 자세히">
        {!selected ? <p className="admin-empty">왼쪽 목록에서 문의를 골라 주세요.</p> : <>
          <div className="admin-inquiry-who"><strong>{selected.student.name}</strong><span>{who(selected) || '학교·클래스 정보 없음'}</span></div>
          <p className="admin-muted">{CATEGORY_LABELS[selected.category]} · {when(selected.createdAt)}</p>
          <p className="admin-inquiry-content">{selected.content}</p>
          <label className="admin-inquiry-label" htmlFor="inquiry-status">상태</label>
          <select id="inquiry-status" disabled={busy} value={selected.status === 'ANSWERED' ? 'ANSWERED' : selected.status} onChange={e => void run(() => setInquiryStatus(selected.id, e.target.value as typeof MANUAL[number]), '상태를 바꿨어요.')}>
            {MANUAL.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            {selected.status === 'ANSWERED' && <option value="ANSWERED" disabled>{STATUS_LABELS.ANSWERED}</option>}
          </select>
          <label className="admin-inquiry-label" htmlFor="inquiry-answer">답변</label>
          <textarea id="inquiry-answer" maxLength={2000} rows={6} placeholder="학생에게 보낼 답변을 적어 주세요." value={answer} disabled={busy} onChange={e => setAnswer(e.target.value)} />
          <div className="admin-inquiry-actions">
            <small className="admin-muted">{selected.answeredAt ? `마지막 답변 ${selected.answeredBy ?? ''} · ${when(selected.answeredAt)}` : '아직 답변하지 않았어요.'}</small>
            <button type="button" className="admin-inquiry-save" disabled={busy || !answer.trim() || answer.trim() === (selected.answer ?? '')} onClick={() => void run(() => answerInquiry(selected.id, answer.trim()), '답변을 저장했어요. 학생에게 알림 점이 떠요.')}>{selected.answer ? '답변 수정' : '답변 저장'}</button>
          </div>
          {notice && <p role="status" className="admin-notice">{notice}</p>}
        </>}
      </div>
    </div>
  </section>;
}

const styles = `
.admin-inquiries-title{display:flex;justify-content:space-between;gap:24px;align-items:center;margin:28px 0 18px}.admin-inquiries-title h2{margin-top:8px}
.admin-inquiry-filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.admin-inquiry-filters button{border:1px solid #e1dbea;border-radius:999px;padding:7px 13px;background:#fffefd;color:#6b6478;font:inherit;font-size:13px;cursor:pointer}
.admin-inquiry-filters button[aria-pressed=true]{border-color:#6b4fbb;background:#efe9fa;color:#553a9e;font-weight:700}
.admin-inquiry-filters b{margin-left:4px}
.admin-inquiry-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px;align-items:start}
.admin-inquiry-list,.admin-inquiry-detail{border:1px solid #e7e3ec;border-radius:14px;background:#fffefd;overflow:hidden}
.admin-inquiry-detail{padding:22px}
.admin-inquiry-row{display:flex;gap:12px;align-items:center;width:100%;padding:14px 16px;border:0;border-bottom:1px solid #f0edf3;background:transparent;text-align:left;font:inherit;color:inherit;cursor:pointer}
.admin-inquiry-row:hover{background:#faf8fd}.admin-inquiry-row.active{background:#f3eefc}
.admin-inquiry-row-main{flex:1;min-width:0}.admin-inquiry-row-main small{color:#827a91}
.admin-inquiry-snippet{display:block;margin-top:3px;color:#6b6478;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.admin-inquiry-row time{color:#a29bb0;font-size:12px;white-space:nowrap}
.admin-inquiry-badge{flex-shrink:0;min-width:64px;text-align:center;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:800;background:#f1f0f4;color:#6b6478}
.admin-inquiry-badge.s-NEW{background:#fdeaea;color:#c43c3c}.admin-inquiry-badge.s-CHECKING{background:#fff4dd;color:#9a6a00}.admin-inquiry-badge.s-ON_HOLD{background:#eeedf3;color:#6b6478}.admin-inquiry-badge.s-ANSWERED{background:#e7f4ec;color:#2f7a4e}
.admin-inquiry-who{display:flex;gap:10px;align-items:baseline}.admin-inquiry-who strong{font-size:17px}.admin-inquiry-who span{color:#827a91;font-size:13px}
.admin-inquiry-content{white-space:pre-wrap;padding:14px;border-radius:10px;background:#f7f6f9;margin:10px 0 18px}
.admin-inquiry-label{display:block;margin:14px 0 6px;font-weight:700;font-size:13px}
.admin-inquiry-detail select,.admin-inquiry-detail textarea{width:100%;padding:10px 12px;border:1px solid #ded8e8;border-radius:9px;font:inherit;background:#fff}
.admin-inquiry-detail textarea{resize:vertical}
.admin-inquiry-actions{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px}
.admin-inquiry-save{border:0;border-radius:9px;padding:10px 16px;background:var(--admin-primary,#6b4fbb);color:#fff;font:inherit;font-weight:700;cursor:pointer}
@media(max-width:950px){.admin-inquiry-layout{grid-template-columns:1fr}}
`;
