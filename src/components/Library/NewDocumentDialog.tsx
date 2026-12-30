import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  FileUp,
  FileType,
  FolderPlus,
  Layers,
  LayoutGrid,
  Upload,
  X,
} from 'lucide-react';
import type {
  CoverStyleId,
  ExamBoard,
  ExamLevel,
  Language,
  PaperColor,
  PaperTemplateId,
  StudentProfile,
} from '../../types/models';
import { t, type TranslationKey } from '../../i18n/translations';
import { COVER_OPTIONS, NotebookCover } from '../../templates/covers';
import { PAPER_TEMPLATE_LIST } from '../../templates/paperTemplates';
import { attachDialogLightDismiss } from '../../utils/dialogHelpers';
import type { OfficialPaperSpec } from '../../data/pmtCatalog';

export type NewItemKind =
  | 'notebook'
  | 'exam'
  | 'planner'
  | 'pdf'
  | 'whiteboard'
  | 'textdoc'
  | 'folder'
  | 'studyset';

export interface NewItemPayload {
  kind: NewItemKind;
  title: string;
  coverId: CoverStyleId;
  customCoverDataUrl?: string;
  templateId: PaperTemplateId;
  paperColor: PaperColor;
  folderColor: string;
  pdfFile?: File;
  markSchemeFile?: File;
  examLevel?: ExamLevel;
  examBoard?: ExamBoard;
  examSubject?: string;
  examPaperCode?: string;
  examDurationMinutes?: number;
  examMaxMarks?: number;
}

interface NewDocumentDialogProps {
  open: boolean;
  lang: Language;
  initialKind?: NewItemKind;
  studentProfile?: StudentProfile;
  prefillExam?: OfficialPaperSpec | null;
  onClose: () => void;
  onSubmit: (payload: NewItemPayload) => Promise<void> | void;
}

const FOLDER_COLORS = ['#FBBF24', '#60A5FA', '#34D399', '#F472B6', '#A78BFA', '#FB923C'];

export function NewDocumentDialog({
  open,
  lang,
  initialKind = 'notebook',
  studentProfile,
  prefillExam,
  onClose,
  onSubmit,
}: NewDocumentDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<NewItemKind>(initialKind);
  const [title, setTitle] = useState('');
  const [coverId, setCoverId] = useState<CoverStyleId>('lavender-atom');
  const [customCoverDataUrl, setCustomCoverDataUrl] = useState<string | undefined>();
  const [templateId, setTemplateId] = useState<PaperTemplateId>('lined-medium');
  const [paperColor, setPaperColor] = useState<PaperColor>('white');
  const [folderColor, setFolderColor] = useState(FOLDER_COLORS[0]);
  const [pdfFile, setPdfFile] = useState<File | undefined>();
  const [markSchemeFile, setMarkSchemeFile] = useState<File | undefined>();
  const [examLevel, setExamLevel] = useState<ExamLevel>('IGCSE');
  const [examBoard, setExamBoard] = useState<ExamBoard>('Cambridge (CAIE)');
  const [examSubject, setExamSubject] = useState('Mathematics');
  const [examPaperCode, setExamPaperCode] = useState('');
  const [examDurationMinutes, setExamDurationMinutes] = useState(75);
  const [examMaxMarks, setExamMaxMarks] = useState(80);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      setKind(prefillExam ? 'exam' : initialKind);
      setTitle(prefillExam ? prefillExam.title : '');
      setPdfFile(undefined);
      setMarkSchemeFile(undefined);
      if (prefillExam) {
        setExamLevel(prefillExam.level);
        setExamBoard(prefillExam.board);
        setExamSubject(prefillExam.subject);
        setExamPaperCode(prefillExam.paperCode);
        setExamDurationMinutes(prefillExam.durationMinutes);
        setExamMaxMarks(prefillExam.maxMarks);
      } else {
        setExamPaperCode('');
        if (studentProfile) {
          setExamLevel(studentProfile.level);
          setExamBoard(studentProfile.board);
          if (studentProfile.subjects[0]) setExamSubject(studentProfile.subjects[0]);
        }
      }
      if (initialKind === 'planner') {
        setCoverId('five-year-linen');
        setPaperColor('cream');
        setTemplateId('planner-year-2027');
      } else {
        setCoverId('lavender-atom');
        setPaperColor('white');
        setTemplateId('lined-medium');
      }
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, initialKind, prefillExam, studentProfile]);

  useEffect(() => attachDialogLightDismiss(ref.current), []);

  const handleClose = () => {
    if (ref.current) ref.current.returnValue = '';
    onClose();
  };

  const handleCoverUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomCoverDataUrl(reader.result);
        setCoverId('custom');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'pdf' && !pdfFile) return;
    setBusy(true);
    try {
      const defaultName =
        kind === 'exam'
          ? `${examLevel} ${examSubject}${examPaperCode ? ` ${examPaperCode}` : ''}`
          : kind === 'planner'
            ? 'Planner 2027'
            : kind === 'whiteboard'
              ? 'Pizarra'
              : kind === 'textdoc'
                ? 'Documento'
                : kind === 'folder'
                  ? 'Nueva Carpeta'
                  : kind === 'studyset'
                    ? 'Nuevo Set de Estudio'
                    : kind === 'pdf' && pdfFile
                      ? pdfFile.name.replace(/\.pdf$/i, '')
                      : 'Nuevo Cuaderno';

      await onSubmit({
        kind,
        title: title.trim() || defaultName,
        coverId,
        customCoverDataUrl,
        templateId,
        paperColor,
        folderColor,
        pdfFile,
        markSchemeFile,
        examLevel,
        examBoard,
        examSubject: examSubject.trim() || 'General',
        examPaperCode: examPaperCode.trim() || undefined,
        examDurationMinutes,
        examMaxMarks,
      });
      handleClose();
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: NewItemKind; label: string; icon: React.ReactNode }> = [
    { id: 'notebook', label: t(lang, 'typeNotebook'), icon: <BookOpen size={16} /> },
    { id: 'exam', label: t(lang, 'typeExam'), icon: <Award size={16} /> },
    { id: 'planner', label: t(lang, 'typePlanner'), icon: <CalendarDays size={16} /> },
    { id: 'pdf', label: t(lang, 'typePdf'), icon: <FileUp size={16} /> },
    { id: 'whiteboard', label: t(lang, 'typeWhiteboard'), icon: <LayoutGrid size={16} /> },
    { id: 'textdoc', label: t(lang, 'typeTextDoc'), icon: <FileType size={16} /> },
    { id: 'studyset', label: t(lang, 'typeStudySet'), icon: <Layers size={16} /> },
    { id: 'folder', label: t(lang, 'typeFolder'), icon: <FolderPlus size={16} /> },
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby="new-doc-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={handleClose}
    >
      <div className="dialog-header">
        <h1 id="new-doc-dialog-title">{t(lang, 'newDialogTitle')}</h1>
        <button
          type="button"
          className="tool-btn"
          onClick={handleClose}
          aria-label={t(lang, 'close')}
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Kind pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="btn-secondary"
                aria-pressed={kind === tab.id}
                onClick={() => {
                  setKind(tab.id);
                  if (tab.id === 'planner') {
                    setCoverId('five-year-linen');
                    setPaperColor('cream');
                    setTemplateId('planner-year-2027');
                  }
                }}
                style={
                  kind === tab.id
                    ? {
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                        fontWeight: 700,
                      }
                    : undefined
                }
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <label className="field-label">
            <span>{t(lang, 'docNameLabel')}</span>
            <input
              id="new-doc-title-input"
              name="docTitle"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'planner'
                  ? 'Mi Planner 2027'
                  : kind === 'folder'
                    ? 'Matemáticas, Trabajo...'
                    : 'Apuntes...'
              }
              autoFocus
            />
          </label>

          {kind === 'exam' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <label className="field-label">
                  <span>Nivel</span>
                  <select className="field-select" value={examLevel} onChange={(e) => setExamLevel(e.target.value as ExamLevel)}>
                    <option value="IGCSE">IGCSE</option>
                    <option value="AS">AS Level</option>
                    <option value="A-Level">A-Level</option>
                  </select>
                </label>
                <label className="field-label">
                  <span>Junta examinadora</span>
                  <select className="field-select" value={examBoard} onChange={(e) => setExamBoard(e.target.value as ExamBoard)}>
                    <option value="Pearson Edexcel">Pearson Edexcel</option>
                    <option value="Cambridge (CAIE)">Cambridge (CAIE)</option>
                    <option value="AQA">AQA</option>
                    <option value="OCR">OCR</option>
                    <option value="OxfordAQA">OxfordAQA</option>
                    <option value="WJEC / Eduqas">WJEC / Eduqas</option>
                    <option value="IB">IB</option>
                    <option value="Other">Otra</option>
                  </select>
                </label>
                <label className="field-label">
                  <span>Asignatura</span>
                  <input className="field-input" value={examSubject} onChange={(e) => setExamSubject(e.target.value)} placeholder="Chemistry, Maths, Physics..." />
                </label>
                <label className="field-label">
                  <span>Código de papel (opcional)</span>
                  <input className="field-input" value={examPaperCode} onChange={(e) => setExamPaperCode(e.target.value)} placeholder="ej. 9701/22/M/J/23" />
                </label>
                <label className="field-label">
                  <span>Tiempo oficial (min)</span>
                  <input type="number" min={10} max={240} className="field-input" value={examDurationMinutes} onChange={(e) => setExamDurationMinutes(Number(e.target.value) || 60)} />
                </label>
                <label className="field-label">
                  <span>Puntuación máxima</span>
                  <input type="number" min={10} max={300} className="field-input" value={examMaxMarks} onChange={(e) => setExamMaxMarks(Number(e.target.value) || 80)} />
                </label>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="field-label" style={{ border: '1.5px dashed var(--border-strong)', borderRadius: 12, padding: 12, alignItems: 'center', textAlign: 'center', cursor: 'pointer', background: 'var(--bg-app)' }}>
                  <Upload size={18} style={{ color: 'var(--accent)' }} />
                  <span style={{ fontSize: 12 }}>{pdfFile ? `Examen: ${pdfFile.name}` : 'PDF del Examen (opcional)'}</span>
                  <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setPdfFile(e.target.files?.[0])} />
                </label>
                <label className="field-label" style={{ border: '1.5px dashed var(--border-strong)', borderRadius: 12, padding: 12, alignItems: 'center', textAlign: 'center', cursor: 'pointer', background: 'var(--bg-app)' }}>
                  <Upload size={18} style={{ color: '#16A34A' }} />
                  <span style={{ fontSize: 12 }}>{markSchemeFile ? `MS: ${markSchemeFile.name}` : 'PDF Mark Scheme (opcional)'}</span>
                  <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setMarkSchemeFile(e.target.files?.[0])} />
                </label>
              </div>
            </div>
          )}

          {kind === 'pdf' && (
            <label
              className="field-label"
              style={{
                border: '2px dashed var(--border-strong)',
                borderRadius: 14,
                padding: 24,
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                cursor: 'pointer',
                background: 'var(--bg-app)',
              }}
            >
              <Upload size={26} style={{ color: 'var(--accent)' }} />
              <span style={{ color: 'var(--text-primary)' }}>
                {pdfFile ? pdfFile.name : t(lang, 'choosePdfFile')}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setPdfFile(f);
                  if (f && !title) setTitle(f.name.replace(/\.pdf$/i, ''));
                }}
              />
            </label>
          )}

          {kind === 'folder' && (
            <div className="field-label">
              <span>{t(lang, 'folderColor')}</span>
              <div style={{ display: 'flex', gap: 10 }}>
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={folderColor === c}
                    onClick={() => setFolderColor(c)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: c,
                      border: folderColor === c ? '3px solid var(--accent)' : '2px solid rgba(0,0,0,0.12)',
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {(kind === 'notebook' || kind === 'planner') && (
            <>
              <div className="field-label">
                <span>{t(lang, 'coverStyle')}</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 10 }}>
                  {COVER_OPTIONS.map((cov) => (
                    <button
                      key={cov.id}
                      type="button"
                      onClick={() => setCoverId(cov.id)}
                      aria-pressed={coverId === cov.id}
                      title={lang === 'es' ? cov.labelEs : cov.labelEn}
                      style={{
                        padding: 3,
                        borderRadius: 10,
                        border: coverId === cov.id ? '2.5px solid var(--accent)' : '1.5px solid var(--border-subtle)',
                        background: 'var(--bg-app)',
                        aspectRatio: '3 / 4',
                      }}
                    >
                      <NotebookCover coverId={cov.id} title={title || 'Maria'} />
                    </button>
                  ))}
                  <label
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      padding: 6,
                      borderRadius: 10,
                      border: coverId === 'custom' ? '2.5px solid var(--accent)' : '1.5px dashed var(--border-strong)',
                      background: 'var(--bg-app)',
                      aspectRatio: '3 / 4',
                      cursor: 'pointer',
                      fontSize: 10.5,
                      textAlign: 'center',
                    }}
                  >
                    <Upload size={16} />
                    <span>{t(lang, 'customCover')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, alignItems: 'end' }}>
                <label className="field-label">
                  <span>{t(lang, 'paperTemplate')}</span>
                  <select
                    id="new-doc-template-select"
                    name="paperTemplate"
                    className="field-select"
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as PaperTemplateId)}
                  >
                    {PAPER_TEMPLATE_LIST.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {t(lang, `tpl_${tp.id}` as TranslationKey)}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="field-label">
                  <span>{t(lang, 'paperColor')}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['white', 'cream', 'dark'] as PaperColor[]).map((pc) => (
                      <button
                        key={pc}
                        type="button"
                        className="btn-secondary"
                        aria-pressed={paperColor === pc}
                        onClick={() => setPaperColor(pc)}
                        style={{
                          padding: '0 10px',
                          borderColor: paperColor === pc ? 'var(--accent)' : undefined,
                          background:
                            pc === 'white' ? '#FFFFFF' : pc === 'cream' ? '#FAF5E8' : '#1C2029',
                          color: pc === 'dark' ? '#F8FAFC' : '#1E293B',
                        }}
                      >
                        {t(lang, pc === 'white' ? 'paperWhite' : pc === 'cream' ? 'paperCream' : 'paperDark')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {kind === 'whiteboard' && (
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              {t(lang, 'wbHint')}
            </p>
          )}
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn-secondary" onClick={handleClose}>
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={busy || (kind === 'pdf' && !pdfFile)}
          >
            {busy ? '...' : t(lang, 'create')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
