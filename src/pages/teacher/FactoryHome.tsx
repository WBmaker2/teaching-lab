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
import { compressImage, type CompressedImage } from '../../lib/image';
import { renderPdfPages } from '../../lib/pdf';
import { dateLabel, toDate } from '../../lib/profile';
import { SUBJECTS, type Grade, type Subject } from '../../../shared/contracts/teaching';
import type { QuestionBank } from '../../../shared/contracts/factory';

type BankWithId = QuestionBank & { id: string };

const EXAMPLE_TEXT =
  '분수는 전체를 똑같이 나눈 것 중 몇 조각을 나타내는 수입니다. 같은 크기의 피자를 8조각으로 나누면 한 조각은 작아지고, 4조각으로 나누면 한 조각은 커집니다. 그래서 분모가 클수록 한 조각은 작아집니다. 1/8은 8조각 중 1조각이고, 1/4은 4조각 중 1조각이므로 1/4이 1/8보다 큽니다.';

const MAX_SOURCES = 5;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

interface ImageSource {
  id: string;
  kind: 'image';
  file: File;
  preview: string;
}

interface PdfSource {
  id: string;
  kind: 'pdf';
  file: File;
  pageCount: number;
  pages: CompressedImage[];
}

type SourceItem = ImageSource | PdfSource;

type ReadUnit =
  | { kind: 'image'; file: File }
  | { kind: 'pdf'; page: CompressedImage; pageNumber: number };

function makeSourceId(): string {
  return `src-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sourceUnitCount(source: SourceItem): number {
  return source.kind === 'image' ? 1 : source.pages.length;
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp|heic)$/i.test(file.name);
}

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
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [sourceLabel, setSourceLabel] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageProgress, setImageProgress] = useState('');
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const sourcesRef = useRef<SourceItem[]>([]);
  const busyRef = useRef(false);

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

  function revokeAllObjectUrls() {
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  }

  function revokeObjectUrl(url: string) {
    if (!objectUrlsRef.current.has(url)) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(url);
  }

  function applySources(next: SourceItem[]) {
    sourcesRef.current = next;
    setSources(next);
  }

  const acceptFiles = useCallback(async (files: File[]) => {
    if (busyRef.current) return;
    setError('');
    setNotice('');
    setImageProgress('');

    const supported = files.filter((file) => isPdfFile(file) || isImageFile(file));
    if (supported.length === 0) {
      setError('JPG·PNG·WEBP 이미지나 PDF만 올릴 수 있어요.');
      return;
    }
    if (supported.length !== files.length) {
      setError('지원하지 않는 파일이 섞여 있어요. JPG·PNG·WEBP 이미지나 PDF만 넣어 주세요.');
      return;
    }
    const tooLarge = supported.find((file) => file.size > MAX_FILE_BYTES);
    if (tooLarge) {
      setError(`"${tooLarge.name}" 파일이 20MB를 넘어요.`);
      return;
    }

    const currentUnits = sourcesRef.current.reduce((total, source) => total + sourceUnitCount(source), 0);
    if (currentUnits >= MAX_SOURCES) {
      setError(`사진과 PDF를 합쳐 최대 ${MAX_SOURCES}쪽/장까지 넣을 수 있어요. 먼저 하나를 빼 주세요.`);
      return;
    }

    setImageBusy(true);
    busyRef.current = true;
    const createdUrls: string[] = [];
    try {
      const newSources: SourceItem[] = [];
      for (const file of supported) {
        if (isPdfFile(file)) {
          setImageProgress(`${file.name} 준비 중`);
          const rendered = await renderPdfPages(file, (done, total) => {
            setImageProgress(`PDF ${done}/${total}쪽 준비 중`);
          });
          newSources.push({
            id: makeSourceId(),
            kind: 'pdf',
            file,
            pageCount: rendered.pageCount,
            pages: rendered.pages,
          });
        } else {
          const preview = URL.createObjectURL(file);
          objectUrlsRef.current.add(preview);
          createdUrls.push(preview);
          newSources.push({ id: makeSourceId(), kind: 'image', file, preview });
        }
      }

      const addedUnits = newSources.reduce((total, source) => total + sourceUnitCount(source), 0);
      if (currentUnits + addedUnits > MAX_SOURCES) {
        for (const url of createdUrls) revokeObjectUrl(url);
        setError(
          `사진과 PDF를 합쳐 최대 ${MAX_SOURCES}쪽/장까지 읽을 수 있어요. (지금 ${currentUnits}개, 추가 ${addedUnits}개)`,
        );
        return;
      }

      const next = [...sourcesRef.current, ...newSources];
      applySources(next);

      const first = supported[0];
      const baseName = first.name.replace(/\.[^.]+$/, '').trim();
      const generic = /^(image|screenshot|스크린샷|화면 ?캡처|untitled)$/i.test(baseName);
      const suggested = generic
        ? supported.length > 1
          ? `교과서 자료 ${supported.length}개`
          : '교과서 캡처'
        : supported.length > 1
          ? `${baseName} 외 ${supported.length - 1}개`.slice(0, 60)
          : baseName.slice(0, 60);
      if (suggested) setTitle((previous) => (previous.trim() ? previous : suggested));
    } catch {
      for (const url of createdUrls) revokeObjectUrl(url);
      setError('PDF를 읽지 못했어요. 화면을 캡처해 붙여넣거나 파일을 다시 확인해 주세요.');
    } finally {
      busyRef.current = false;
      setImageBusy(false);
      setImageProgress('');
    }
  }, []);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files ?? []).filter(
        (file) => isImageFile(file) || isPdfFile(file),
      );
      if (files.length === 0) return;
      event.preventDefault();
      void acceptFiles(files);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [acceptFiles]);

  useEffect(
    () => () => {
      for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
      objectUrlsRef.current.clear();
    },
    [],
  );

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    void acceptFiles(files);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    setDragging(false);
    void acceptFiles(files);
  }

  function removeSource(id: string) {
    const target = sourcesRef.current.find((source) => source.id === id);
    if (target?.kind === 'image') revokeObjectUrl(target.preview);
    const next = sourcesRef.current.filter((source) => source.id !== id);
    applySources(next);
  }

  function clearSources() {
    revokeAllObjectUrls();
    applySources([]);
  }

  async function readSources() {
    const units = sourcesRef.current.flatMap<ReadUnit>((source) =>
      source.kind === 'image'
        ? [{ kind: 'image' as const, file: source.file }]
        : source.pages.map((page, index) => ({
            kind: 'pdf' as const,
            page,
            pageNumber: index + 1,
          })),
    );
    if (units.length === 0) return;

    let combined = '';
    let truncated = false;
    let failed = 0;
    let processed = 0;
    let imageCount = 0;
    let imageRead = 0;
    let pdfRead = 0;
    let lastError: unknown = null;

    for (let index = 0; index < units.length; index += 1) {
      processed = index + 1;
      const unit = units[index];
      setImageProgress(`${index + 1}/${units.length} 읽는 중`);
      try {
        let dataUrl: string;
        let marker: string;
        if (unit.kind === 'image') {
          imageCount += 1;
          dataUrl = (await compressImage(unit.file)).dataUrl;
          marker = `[사진 ${imageCount}]`;
        } else {
          dataUrl = unit.page.dataUrl;
          marker = `[PDF ${unit.pageNumber}쪽]`;
        }
        const result = await api.factoryExtract({ imageDataUrl: dataUrl });
        combined += `${combined ? '\n\n' : ''}${marker}\n${result.text}`;
        if (unit.kind === 'image') imageRead += 1;
        else pdfRead += 1;
      } catch (error) {
        failed += 1;
        lastError = error;
      }
      if (combined.length >= 20000) {
        truncated = true;
        break;
      }
    }

    if (!combined.trim()) throw lastError ?? new Error('IMAGE_DECODE');
    const summary = [
      imageRead ? `사진 ${imageRead}장` : '',
      pdfRead ? `PDF ${pdfRead}쪽` : '',
    ]
      .filter(Boolean)
      .join('·');

    setSourceText(combined.slice(0, 20000));
    setSourceType(units.some((unit) => unit.kind === 'pdf') ? 'pdf' : 'image');
    setSourceLabel(summary ? `${summary}에서 읽은 지문` : '');
    setNotice(
      [
        `${summary || '자료'}에서 ${Math.min(combined.length, 20000).toLocaleString()}자를 읽었어요.`,
        failed > 0 ? `${failed}개는 읽지 못했어요.` : '',
        truncated && processed < units.length ? `앞 ${processed}개만 읽었어요.` : '',
        truncated ? '20,000자까지만 넣었어요.' : '',
        '아래 지문을 확인·수정한 뒤 문제를 만들어 주세요.',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  async function handleExtract() {
    if (sourcesRef.current.length === 0 || busyRef.current) return;
    busyRef.current = true;
    setImageBusy(true);
    setError('');
    setNotice('');
    setImageProgress('');
    try {
      await readSources();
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
      busyRef.current = false;
      setImageBusy(false);
      setImageProgress('');
    }
  }

  const imageSourceCount = sources.filter((source) => source.kind === 'image').length;
  const pdfPageTotal = sources.reduce(
    (total, source) => total + (source.kind === 'pdf' ? source.pages.length : 0),
    0,
  );
  const sourceSummary = [
    imageSourceCount ? `사진 ${imageSourceCount}장` : '',
    pdfPageTotal ? `PDF ${pdfPageTotal}쪽` : '',
  ]
    .filter(Boolean)
    .join(' · ');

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
                  텍스트를 붙여넣거나 교과서 사진 여러 장·PDF에서 글자를 읽어 올 수 있어요. 원본은 저장하지 않습니다.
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
                            multiple
                            onChange={handleImageChange}
                            disabled={imageBusy || creating}
                            aria-describedby="bank-image-help"
                          />
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={handleExtract}
                            disabled={sources.length === 0 || imageBusy || creating}
                          >
                            {imageBusy ? imageProgress || '지문 읽는 중' : '지문 읽기'}
                          </button>
                        </div>
                        <p className="image-dropzone__hint">
                          이 카드에 파일을 끌어다 놓거나, 화면을 캡처한 뒤 <kbd>Ctrl</kbd>+<kbd>V</kbd>(맥은 <kbd>⌘</kbd>+<kbd>V</kbd>)로 붙여넣어도 돼요. 사진과 PDF를 섞어서 넣을 수 있어요.
                        </p>
                        {imageBusy && imageProgress && (
                          <span className="sr-only" role="status">
                            {imageProgress}
                          </span>
                        )}
                        {sources.length > 0 && (
                          <>
                            <div className="image-preview-grid">
                              {sources.map((source, index) => (
                                <figure className="image-preview-item" key={source.id}>
                                  <img
                                    src={source.kind === 'image' ? source.preview : source.pages[0]?.dataUrl ?? ''}
                                    alt={`${index + 1}번째 ${source.kind === 'pdf' ? 'PDF 첫 쪽' : '교과서 사진'} 미리보기`}
                                  />
                                  {source.kind === 'pdf' && (
                                    <span className="image-preview-badge">
                                      PDF {source.pages.length}쪽
                                      {source.pageCount > source.pages.length ? ` / ${source.pageCount}쪽` : ''}
                                    </span>
                                  )}
                                  <figcaption title={source.file.name}>
                                    {source.kind === 'pdf' ? `PDF · ${source.file.name}` : source.file.name}
                                  </figcaption>
                                  <button
                                    type="button"
                                    className="image-preview-remove"
                                    aria-label={`${source.file.name} 빼기`}
                                    title="이 자료 빼기"
                                    disabled={imageBusy || creating}
                                    onClick={() => removeSource(source.id)}
                                  >
                                    ×
                                  </button>
                                </figure>
                              ))}
                            </div>
                            <div className="row row--between" style={{ marginTop: 8, gap: 8 }}>
                              <p className="tiny muted" style={{ margin: 0 }}>
                                {sourceSummary} · 합쳐서 최대 {MAX_SOURCES}쪽/장
                              </p>
                              <button
                                type="button"
                                className="link-button"
                                onClick={clearSources}
                                disabled={imageBusy || creating}
                              >
                                전체 지우기
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                      <span className="field__hint" id="bank-image-help">
                        JPG·PNG·WEBP 사진과 PDF를 섞어도 됩니다. 사진과 PDF를 합쳐 최대 {MAX_SOURCES}쪽/장, 파일당 20MB 이하.
                        PDF는 파일마다 앞 5쪽까지. 긴 변 1,600px로 압축해 읽고 원본은 저장하지 않아요.
                      </span>
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <div className="row row--between">
                        <label htmlFor="bank-source">지문</label>
                        <button
                          type="button"
                          className="link-button"
                          disabled={imageBusy || creating}
                          onClick={() => {
                            setTitle('분수의 크기 비교 지문');
                            setSourceText(EXAMPLE_TEXT);
                            setStandards('[4수01-10]');
                            setSourceType('text');
                            setSourceLabel('');
                            clearSources();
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
                        placeholder="교과서 지문을 붙여넣거나 위에서 사진·PDF를 읽어 오세요."
                        maxLength={20000}
                      />
                      <span className="field__hint">
                        {sourceText.length}/20,000자
                        {sourceType === 'text'
                          ? ''
                          : ` · ${sourceLabel || (sourceType === 'image' ? '이미지에서 읽은 지문' : 'PDF에서 읽은 지문')}`}
                      </span>
                    </div>
                  </div>
                  <StickerButton
                    type="button"
                    variant="primary"
                    size="lg"
                    pulse
                    loading={creating}
                    disabled={imageBusy}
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
