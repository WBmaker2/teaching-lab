import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import QRCode from 'qrcode';
import { Alert } from '../ui/Alert';
import { Icon } from '../ui/Icon';
import { Badge, PaperCard } from '../ui/PaperCard';
import { StickerButton } from '../ui/StickerButton';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { downloadCsv, csvTimestamp, type CsvCell } from '../../lib/csv';
import { dateLabel } from '../../lib/profile';
import type { Grade } from '../../../shared/contracts/teaching';
import type { TeacherClassroom, TeacherMember } from '../../../shared/contracts/teacher';

export function ClassroomPanel() {
  const { profile, refreshProfile } = useAuth();
  const [classroom, setClassroom] = useState<TeacherClassroom | null>(null);
  const [members, setMembers] = useState<TeacherMember[]>([]);
  const [loading, setLoading] = useState(Boolean(profile?.classroomId));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [name, setName] = useState(`${profile?.displayName ?? '우리'} 학급`);
  const [grade, setGrade] = useState<Grade>(4);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [qrError, setQrError] = useState('');

  useEffect(() => {
    if (!profile?.classroomId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');

    async function load() {
      try {
        const [classSnap, memberSnap] = await Promise.all([
          getDoc(doc(db, 'classrooms', profile!.classroomId!)),
          getDocs(collection(db, 'classrooms', profile!.classroomId!, 'members')),
        ]);
        if (!active) return;
        if (classSnap.exists()) {
          const data = classSnap.data();
          setClassroom({
            id: classSnap.id,
            name: String(data.name ?? ''),
            code: String(data.code ?? ''),
            grade: Number(data.grade ?? 4) as Grade,
            memberCount: Number(data.memberCount ?? 0),
            memberLimit: Number(data.memberLimit ?? 40),
            teacherEmail: typeof data.teacherEmail === 'string' ? data.teacherEmail : undefined,
          });
        }
        setMembers(
          memberSnap.docs.map((item) => ({
            uid: item.id,
            label: String(item.data().label ?? '학생'),
            joinedAt: item.data().joinedAt,
          })),
        );
      } catch {
        if (active) setError('학급 정보를 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [profile?.classroomId]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (name.trim().length < 2) {
      setError('학급 이름은 2글자 이상 입력해 주세요.');
      return;
    }
    setCreating(true);
    try {
      const result = await api.classroomCreate({ name: name.trim(), grade });
      setClassroom(result.classroom);
      setMembers([]);
      await refreshProfile();
      setMessage('학급을 만들었어요. 아래 초대 코드를 학생에게 알려 주세요.');
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setCreating(false);
    }
  }

  async function copyCode() {
    if (!classroom) return;
    try {
      await navigator.clipboard.writeText(classroom.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function toggleQr() {
    if (!classroom) return;
    if (showQr) {
      setShowQr(false);
      return;
    }
    setQrError('');
    try {
      const url = `${window.location.origin}/join?code=${encodeURIComponent(classroom.code)}`;
      const data = await QRCode.toDataURL(url, {
        margin: 1,
        width: 320,
        color: { dark: '#20261F', light: '#FBF7EC' },
      });
      setQrDataUrl(data);
      setShowQr(true);
    } catch {
      setQrError('QR 코드를 만들지 못했어요.');
    }
  }

  function exportRoster() {
    if (!classroom) return;
    const rows: CsvCell[][] = [
      ['학생 별명', '가입일'],
      ...members.map((member) => [member.label, dateLabel(member.joinedAt)]),
    ];
    downloadCsv(`${classroom.name}-명단-${csvTimestamp()}.csv`, rows);
  }

  return (
    <PaperCard>
      <div className="row row--between" style={{ marginBottom: 10 }}>
        <div>
          <h2 className="display" style={{ fontSize: '1.25rem' }}>
            학급 관리
          </h2>
          <p className="tiny muted">초대 코드와 학생 명단을 관리합니다.</p>
        </div>
        {classroom && <Badge tone="teal">사용 중</Badge>}
      </div>

      {error && (
        <div style={{ marginBottom: 12 }}>
          <Alert>{error}</Alert>
        </div>
      )}
      {message && (
        <div style={{ marginBottom: 12 }}>
          <Alert variant="info">{message}</Alert>
        </div>
      )}

      {!profile?.classroomId && !classroom ? (
        <form className="stack" onSubmit={handleCreate}>
          <div className="builder-grid">
            <div className="field">
              <label htmlFor="class-name">학급 이름</label>
              <input
                id="class-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={30}
                placeholder="예: 4학년 1반"
              />
            </div>
            <div className="field">
              <label htmlFor="class-grade">학년</label>
              <select
                id="class-grade"
                className="input"
                value={grade}
                onChange={(event) => setGrade(Number(event.target.value) as Grade)}
              >
                <option value={3}>3학년</option>
                <option value={4}>4학년</option>
                <option value={5}>5학년</option>
                <option value={6}>6학년</option>
              </select>
            </div>
          </div>
          <p className="tiny muted">학급을 만들면 6자리 초대 코드가 자동으로 발급됩니다.</p>
          <StickerButton type="submit" variant="primary" pulse loading={creating}>
            학급 만들기
          </StickerButton>
        </form>
      ) : loading ? (
        <p className="muted small">학급 정보를 불러오고 있어요.</p>
      ) : classroom ? (
        <div className="stack">
          <div className="row row--between" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div className="class-code-label">학급 초대 코드</div>
              <div className="class-code-display">{classroom.code}</div>
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button type="button" className="btn btn--sm" onClick={copyCode}>
                  {copied ? '복사됨' : '코드 복사'}
                </button>
                <button type="button" className="btn btn--sm" onClick={toggleQr}>
                  <Icon name="target" width={15} height={15} />
                  {showQr ? 'QR 닫기' : 'QR 코드'}
                </button>
                <button type="button" className="btn btn--sm" onClick={exportRoster} disabled={members.length === 0}>
                  <Icon name="chart" width={15} height={15} />
                  명단 CSV
                </button>
              </div>
            </div>
            <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
              <span className="tiny muted">학생 {members.length}명 · 정원 {classroom.memberLimit}명</span>
              <span className="tiny muted">{classroom.name} · {classroom.grade}학년</span>
            </div>
          </div>

          {qrError && <Alert>{qrError}</Alert>}
          {showQr && qrDataUrl && (
            <div className="qr-box">
              <img src={qrDataUrl} alt="학급 입장 QR 코드" width={220} height={220} />
              <p className="tiny muted">휴대폰 카메라로 찍으면 학급 코드가 자동으로 입력돼요.</p>
            </div>
          )}

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>학생 별명</th>
                  <th>가입일</th>
                </tr>
              </thead>
              <tbody>
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="tiny muted">
                      아직 입장한 학생이 없어요. 초대 코드를 알려 주세요.
                    </td>
                  </tr>
                ) : (
                  members.map((member) => (
                    <tr key={member.uid}>
                      <td>{member.label}</td>
                      <td className="tiny muted">{dateLabel(member.joinedAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="small muted">학급 정보를 찾지 못했어요. 새로고침해 주세요.</p>
      )}
    </PaperCard>
  );
}
