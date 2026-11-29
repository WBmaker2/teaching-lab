import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { SiteFooter, SiteHeader } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { toAppError } from '../../lib/errors';
import { compressImage } from '../../lib/image';
import { inspectPdf, renderPdfPages } from '../../lib/pdf';
import { dateLabel, toDate } from '../../lib/profile';
import { SUBJECTS, type Grade, type Subject } from '../../../shared/contracts/teaching';
import type { QuestionBank } from '../../../shared/contracts/factory';

type BankWithId = QuestionBank & { id: string };

const EXAMPLE_TEXT =
  '분수는 전체를 똑같이 나눈 것 중 몇 조각을 나타내는 수입니다. 같은 크기의 피자를 8조각으로 나누면 한 조각은 작아지고, 4조각으로 나누면 한 조각은 커집니다. 그래서 분모가 클수록 한 조각은 작아집니다. 1/8은 8조각 중 1조각이고, 1/4은 4조각 중 1조각이므로 1/4이 1/8보다 큽니다.';

export function FactoryHome() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [banks, setBanks] = useState<BankWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [grade, setGrade] = useState<Grade>(4);
  const [subject, setSubject] = useState<Subject>('수학');
  const [standards, setStandards] = useState('');
  const [sourceType, setSourceType] = useState<'text' | 'image' | 'pdf'>('text');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageProgress, setImageProgress] = useState('');
  const [pdfPages, setPdfPages] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const previewUrlRef = useRef('');

  useEffect(() => {
    if (!profile?.classroomId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    getDocs(query(collection(db, 'questionBanks'), where('classroomId', '==', profile.classroomId)))
      .then((snap) => {
        if (!active) return;
        setBanks(
          snap.docs
            .map((doc) => ({ ...(doc.data() as QuestionBank), id: doc.id }))
            .sort((a, b) => (toDate(b.updatedAt)?.getTime() ?? 0) - (toDate(a.updatedAt)?.getTime() ?? 0)),
        );
      })
      .catch(() => {
        if (active) setError('문제 은행을 불러오지 못했어요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.classroomId]);

  async function handleCreate() {
    setError('');
    if (title.trim().length < 2) {
      setError('문제 은행 제목을 입력해 주세요.');
      return;
    }
    if (sourceText.trim().length < 20) {
      setError('지문을 20글자 이상 붙여넣거나 이미지에서 읽어 주세요.');
      return;
    }
    setCreating(true);
    try {
      const result = await api.factoryCreateBank({
        title: title.trim(),
        sourceText: sourceText.trim(),
        grade,
        subject,
        standards: standards.split(',').map((item) => item.trim()).filter(Boolean),
        sourceType,
      });
      navigate(`/teacher/factory/${result.bankId}`);
    } catch (caught) {
      setError(toAppError(caught).message);
    } finally {
      setCreating(false);
    }
  }

  const setPreview = useCallback((url: string) => {
    if (previewUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = url.startsWith('blob:') ? url : '';
    setImagePreview(url);
  }, []);

  const acceptFile = useCallback(
    async (file: File) => {
      setError('');
      setNotice('');
      setImageProgress('');
      if (file.size > 20 * 1024 * 1024) {
        setError('파일은 20MB 이하만 올릴 수 있어요.');
        return;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '').trim();
      const suggestedTitle = /^(image|screenshot|스크린샷|화면 ?캡처|untitled)$/i.test(baseName)
        ? '교과서 캡처'
        : baseName.slice(0, 60);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const isImage =
        file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp|heic)$/i.test(file.name);

      if (isPdf) {
        setImageBusy(true);
        setImageProgress('PDF를 여는 중');
        try {
          const info = await inspectPdf(file);
          setImageFile(file);
          setPreview(info.previewDataUrl);
          setPdfPages(info.pageCount);
          setSourceType('pdf');
          if (suggestedTitle) setTitle((previous) => (previous.trim() ? previous : suggestedTitle));
        } catch {
          setError('PDF를 읽지 못했어요. 화면을 캡처해 붙여넣거나 파일을 다시 확인해 주세요.');
        } finally {
          setImageBusy(false);
          setImageProgress('');
        }
        return;
      }

      if (!isImage) {
        setError('JPG·PNG·WEBP 이미지나 PDF만 올릴 수 있어요.');
        return;
      }

      setImageFile(file);
      setPreview(URL.createObjectURL(file));
      setPdfPages(null);
      setSourceType('image');
      if (suggestedTitle) setTitle((previous) => (previous.trim() ? previous : suggestedTitle));
    },
    [setPreview],
  );

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files ?? []);
      const file = files.find(
        (item) => item.type.startsWith('image/') || item.type === 'application/pdf',
      );
      if (!file) return;
      event.preventDefault();
      void acceptFile(file);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [acceptFile]);

  useEffect(
    () => () => {
      if (previewUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void acceptFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    event.preventDefault();
    setDragging(false);
    void acceptFile(file);
  }

  async function readPdf(file: File) {
    const rendered = await renderPdfPages(file, (done, total) => {
      setImageProgress(`PDF ${done}/${total}쪽 준비 중`);
    });
    let combined = '';
    let truncated = false;
    let failedPages = 0;
    let lastError: unknown = null;
    for (let index = 0; index < rendered.pages.length; index += 1) {
      setImageProgress(`PDF ${index + 1}/${rendered.pages.length}쪽 읽는 중`);
      try {
        const result = await api.factoryExtract({ imageDataUrl: rendered.pages[index].dataUrl });
        combined += `${combined ? '\n\n' : ''}[${index + 1}쪽]\n${result.text}`;
      } catch (error) {
        failedPages += 1;
        lastError = error;
      }
      if (combined.length >= 20000) {
        truncated = true;
        break;
      }
    }
    if (!combined.trim()) throw lastError ?? new Error('PDF_RENDER');
    setSourceText(combined.slice(0, 20000));
    setSourceType('pdf');
    const skipped = rendered.pageCount > rendered.pages.length;
    setNotice(
      [
        `PDF ${rendered.pages.length - failedPages}쪽에서 ${Math.min(combined.length, 20000).toLocaleString()}자를 읽었어요.`,
        skipped ? `앞 ${rendered.pages.length}쪽만 읽었으니 나머지는 직접 붙여넣어 주세요.` : '',
        failedPages > 0 ? `${failedPages}쪽은 읽지 못했어요.` : '',
        truncated ? '20,000자까지만 넣었어요.' : '',
        '아래 지문을 확인·수정한 뒤 문제를 만들어 주세요.',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  async function handleExtract() {
    if (!imageFile) return;
    setImageBusy(true);
    setError('');
    setNotice('');
    setImageProgress('');
    try {
      const isPdfFile = imageFile.type === 'application/pdf' || /\.pdf$/i.test(imageFile.name);
      if (isPdfFile) {
        await readPdf(imageFile);
      } else {
        const compressed = await compressImage(imageFile);
        const result = await api.factoryExtract({ imageDataUrl: compressed.dataUrl });
        setSourceText(result.text);
        setSourceType('image');
        setNotice(
          `이미지에서 ${result.text.length.toLocaleString()}자를 읽었어요. 아래 지문을 확인·수정한 뒤 문제를 만들어 주세요.`,
        );
      }
    } catch (caught) {
      if (caught instanceof Error && caught.message === 'IMAGE_TYPE') {
        setError('이미지 파일만 올릴 수 있어요.');
      } else if (caught instanceof Error && (caught.message === 'IMAGE_SIZE' || caught.message === 'FILE_SIZE')) {
        setError('파일은 20MB 이하만 올릴 수 있어요.');
      } else if (caught instanceof Error && caught.message === 'IMAGE_TOO_LARGE') {
        setError('이미지가 너무 커요. 조금 더 가까이서 다시 찍어 주세요.');
      } else if (caught instanceof Error && caught.message === 'IMAGE_DECODE') {
        setError('이미지를 읽지 못했어요. JPG·PNG·WEBP로 저장하거나 화면을 캡처해 주세요.');
      } else if (caught instanceof Error && caught.message === 'PDF_RENDER') {
        setError('PDF를 읽지 못했어요. 화면을 캡처해 붙여넣거나 파일을 다시 확인해 주세요.');
      } else {
        setError(toAppError(caught).message);
      }
    } finally {
      setImageBusy(false);
      setImageProgress('');
    }
  }

  return (
    <div className="page">
      <SiteHeader mode="teacher" />
      <main className="page__main">
        <div className="container container--teacher">
          <div className="teacher-head">
            <div>
              <span className="eyebrow">문제 제작소</span>
              <h1 style={{ marginTop: 8 }}>지문에서 문제를 만듭니다</h1>
              <p>교과서 지문을 붙여넣으면 AI가 문제·해설·오답 이유 초안을 만듭니다. 승인한 문항은 학생이 직접 풀거나 하니의 쪽지시험으로 보낼 수 있어요.</p>
            </div>
          </div>

          {error && (
            <div style={{ marginBottom: 16 }}>
              <Alert>{error}</Alert>
            </div>
          )}

          {!profile?.classroomId ? (
            <PaperCard>
              <EmptyState
                icon={<Icon name="book" width={26} height={26} />}
                title="학급이 아직 없어요"
                action={
                  <Link to="/teacher/settings" className="btn btn--primary btn-pulse">
                    학급 만들기
                  </Link>
                }
              >
                학급을 만들면 문제 은행을 저장하고 시나리오로 보낼 수 있어요.
              </EmptyState>
            </PaperCard>
          ) : (
            <div className="factory-home-grid">
              <PaperCard
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes('Files')) return;
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(event) => {
                  const next = event.relatedTarget as Node | null;
                  if (!next || !event.currentTarget.contains(next)) setDragging(false);
                }}
                onDrop={handleDrop}
              >
                <h2 className="display" style={{ fontSize: '1.35rem', marginBottom: 4 }}>
                  새 문제 은행
                </h2>
                <p className="tiny muted" style={{ marginBottom: 14 }}>
                  텍스트를 붙여넣거나 교과서 사진·PDF에서 글자를 읽어 올 수 있어요. 원본은 저장하지 않습니다.
                </p>
                <div className="stack">
                  {notice && (
                    <Alert variant="info">{notice}</Alert>
                  )}
                  <div className="builder-grid">
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label htmlFor="bank-title">문제 은행 제목</label>
                      <input
                        id="bank-title"
                        className="input"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="예: 4학년 2학기 분수의 크기 비교"
                        maxLength={60}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="bank-grade">학년</label>
                      <select
                        id="bank-grade"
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
                    <div className="field">
                      <label htmlFor="bank-subject">과목</label>
                      <select
                        id="bank-subject"
                        className="input"
                        value={subject}
                        onChange={(event) => setSubject(event.target.value as Subject)}
                      >
                        {SUBJECTS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label htmlFor="bank-standards">성취기준 (쉼표로 구분)</label>
                      <input
                        id="bank-standards"
                        className="input"
                        value={standards}
                        onChange={(event) => setStandards(event.target.value)}
                        placeholder="예: [4수01-10]"
                      />
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label htmlFor="bank-image">교과서 사진·PDF (선택)</label>
                      <div className={`image-dropzone${dragging ? ' is-dragging' : ''}`}>
                        <div className="image-input-row">
                          <input
                            id="bank-image"
                            className="input"
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleImageChange}
                            disabled={imageBusy || creating}
                            aria-describedby="bank-image-help"
                          />
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={handleExtract}
                            disabled={!imageFile || imageBusy || creating}
                          >
                            {imageBusy ? imageProgress || '지문 읽는 중' : '지문 읽기'}
                          </button>
                        </div>
                        <p className="image-dropzone__hint">
                          이 카드에 파일을 끌어다 놓거나, 화면을 캡처한 뒤 <kbd>Ctrl</kbd>+<kbd>V</kbd>(맥은 <kbd>⌘</kbd>+<kbd>V</kbd>)로 붙여넣어도 돼요.
                        </p>
                        {imagePreview && (
                          <div className="image-preview-wrap">
                            <img
                              className="image-preview"
                              src={imagePreview}
                              alt={sourceType === 'pdf' ? 'PDF 첫 쪽 미리보기' : '선택한 교과서 사진 미리보기'}
                            />
                            <div className="tiny muted">
                              {imageFile?.name}
                              {pdfPages ? ` · PDF ${pdfPages}쪽` : ''}
                            </div>
                          </div>
                        )}
                      </div>
                      <span className="field__hint" id="bank-image-help">
                        JPG·PNG·WEBP·PDF, 20MB 이하. PDF는 최대 5쪽까지 읽고, 긴 변 1,600px로 압축해 읽어요. 원본은 저장하지 않아요.
                      </span>
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <div className="row row--between">
                        <label htmlFor="bank-source">지문</label>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => {
                            setTitle('분수의 크기 비교 지문');
                            setSourceText(EXAMPLE_TEXT);
                            setStandards('[4수01-10]');
                            setSourceType('text');
                            setImageFile(null);
                            setPdfPages(null);
                            setPreview('');
                            setNotice('');
                          }}
                        >
                          예시 지문 넣기
                        </button>
                      </div>
                      <textarea
                        id="bank-source"
                        className="textarea"
                        rows={9}
                        value={sourceText}
                        onChange={(event) => setSourceText(event.target.value)}
                        placeholder="교과서 지문을 붙여넣거나 위에서 이미지를 읽어 오세요."
                        maxLength={20000}
                      />
                      <span className="field__hint">
                        {sourceText.length}/20,000자{sourceType === 'image' ? ' · 이미지에서 읽은 지문' : sourceType === 'pdf' ? ' · PDF에서 읽은 지문' : ''}
                      </span>
                    </div>
                  </div>
                  <StickerButton
                    type="button"
                    variant="primary"
                    size="lg"
                    pulse
                    loading={creating}
                    onClick={handleCreate}
                  >
                    문제 만들기
                  </StickerButton>
                </div>
              </PaperCard>

              <div className="stack">
                <PaperCard tint="teal">
                  <h2 className="display" style={{ fontSize: '1.2rem', marginBottom: 8 }}>
                    이렇게 검수해요
                  </h2>
                  <ul className="plain-list">
                    <li>AI가 만든 문제는 바로 공개되지 않고 초안으로 저장돼요.</li>
                    <li>지문에 없는 근거를 쓰면 서버가 ‘근거 없음’으로 표시해요.</li>
                    <li>품질 80 이상만 일괄 승인할 수 있어요.</li>
                    <li>승인한 3문항을 학생 도전 문제나 하니 쪽지시험으로 보낼 수 있어요.</li>
                  </ul>
                </PaperCard>

                <PaperCard>
                  <div className="row row--between" style={{ marginBottom: 10 }}>
                    <h2 className="display" style={{ fontSize: '1.2rem' }}>
                      내 문제 은행
                    </h2>
                    <span className="tiny muted">{banks.length}개</span>
                  </div>
                  {loading ? (
                    <p className="small muted">불러오는 중…</p>
                  ) : banks.length === 0 ? (
                    <p className="small muted">아직 만든 문제 은행이 없어요.</p>
                  ) : (
                    <div className="stack" style={{ gap: 8 }}>
                      {banks.map((bank) => (
                        <Link key={bank.id} to={`/teacher/factory/${bank.id}`} className="record-item">
                          <div className="record-item__main">
                            <div className="record-item__title">{bank.title}</div>
                            <div className="record-item__meta">
                              {bank.grade}학년 {bank.subject} · {dateLabel(bank.updatedAt)}
                            </div>
                          </div>
                          <div className="row" style={{ gap: 8 }}>
                            <Badge tone={bank.status === 'done' ? 'teal' : 'sun'}>
                              {bank.status === 'done' ? '완료' : '검수 중'}
                            </Badge>
                            <Icon name="chevron-right" width={16} height={16} />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </PaperCard>
              </div>
            </div>
          )}
        </div>
      </main>
      <SiteFooter teacher />
    </div>
  );
}
