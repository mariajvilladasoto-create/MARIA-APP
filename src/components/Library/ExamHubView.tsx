import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, ExternalLink, Landmark, Loader2, Plus, Sparkles, Upload, Zap } from 'lucide-react';
import type {
  DocumentItem,
  ExamLevel,
  ExamMasteryRating,
  Language,
  StudentProfile,
} from '../../types/models';
import { t } from '../../i18n/translations';
import { computeExamStats, formatDuration, masteryInfo, medalInfo } from '../../engine/examEngine';
import {
  getOfficialPapersForProfile,
  getPmtPastPapersHubUrl,
  type DirectOfficialSession,
  type OfficialPaperSpec,
} from '../../data/pmtCatalog';

interface ExamHubViewProps {
  lang: Language;
  studentProfile: StudentProfile;
  documents: DocumentItem[];
  onOpenDocument: (docId: string) => void;
  onCreateExam: (prefill?: OfficialPaperSpec) => void;
  onOpenDirectOfficialExam: (paper: OfficialPaperSpec, session: DirectOfficialSession) => Promise<void>;
  onUpdateExamMastery: (doc: DocumentItem, status: 'pending' | 'completed', mastery?: ExamMasteryRating) => void;
}

export function ExamHubView({
  lang,
  studentProfile,
  documents,
  onOpenDocument,
  onCreateExam,
  onOpenDirectOfficialExam,
  onUpdateExamMastery,
}: ExamHubViewProps) {
  const [levelFilter, setLevelFilter] = useState<'ALL' | ExamLevel>('ALL');
  const [tab, setTab] = useState<'official' | 'pending' | 'completed'>('official');
  const [masteryFilter, setMasteryFilter] = useState<'ALL' | ExamMasteryRating>('ALL');
  const [loadingPaperId, setLoadingPaperId] = useState<string | null>(null);
  const [selectedSessionIdx, setSelectedSessionIdx] = useState<Record<string, number>>({});
  const subjects = studentProfile.subjects.length
    ? studentProfile.subjects
    : ['Mathematics', 'Chemistry', 'Physics', 'Biology'];
  const [officialSubject, setOfficialSubject] = useState<string>(subjects[0]);
  const safeSubject = subjects.includes(officialSubject) ? officialSubject : subjects[0];

  const officialPapers = useMemo(
    () => getOfficialPapersForProfile(safeSubject, studentProfile.level, studentProfile.board),
    [safeSubject, studentProfile.level, studentProfile.board]
  );
  const pmtHubUrl = getPmtPastPapersHubUrl(safeSubject, studentProfile.level);

  const exams = useMemo(
    () =>
      documents
        .filter((d) => !d.trashedAt && d.examMeta)
        .filter((d) => levelFilter === 'ALL' || d.examMeta!.level === levelFilter)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [documents, levelFilter]
  );

  const stats = useMemo(() => computeExamStats(documents), [documents]);

  const pendingExams = exams.filter((d) => d.examMeta!.status !== 'completed');
  const completedExams = exams.filter((d) => d.examMeta!.status === 'completed');
  const filteredCompleted = completedExams.filter(
    (d) => masteryFilter === 'ALL' || d.examMeta!.mastery === masteryFilter
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Medal Cabinet & Stats */}
      <div className="hub-stats-grid">
        <div className="hub-stat-card">
          <div className="hub-stat-label">Medallero</div>
          <div className="hub-stat-value" style={{ fontSize: 20 }}>
            🥇 {stats.gold} &nbsp; 🥈 {stats.silver} &nbsp; 🥉 {stats.bronze}
          </div>
        </div>
        <div className="hub-stat-card">
          <div className="hub-stat-label">{t(lang, 'examPending')}</div>
          <div className="hub-stat-value">{stats.pending}</div>
        </div>
        <div className="hub-stat-card">
          <div className="hub-stat-label">🟢 {t(lang, 'examMastered')}</div>
          <div className="hub-stat-value" style={{ color: '#15803D' }}>{stats.mastered}</div>
        </div>
        <div className="hub-stat-card">
          <div className="hub-stat-label">🟡 {t(lang, 'examRegular')} / 🔴 {t(lang, 'examStruggled')}</div>
          <div className="hub-stat-value" style={{ color: '#B45309' }}>
            {stats.regular} / <span style={{ color: '#B91C1C' }}>{stats.struggled}</span>
          </div>
        </div>
      </div>

      {/* Controls row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={tab === 'official' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('official')}
            style={{ minHeight: 36 }}
          >
            <Landmark size={15} /> Exámenes Oficiales (PMT)
          </button>
          <button
            type="button"
            className={tab === 'pending' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('pending')}
            style={{ minHeight: 36 }}
          >
            <Clock size={15} /> {t(lang, 'examPending')} ({pendingExams.length})
          </button>
          <button
            type="button"
            className={tab === 'completed' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('completed')}
            style={{ minHeight: 36 }}
          >
            <CheckCircle2 size={15} /> {t(lang, 'examCompleted')} ({completedExams.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {tab !== 'official' &&
            (['ALL', 'IGCSE', 'AS', 'A-Level'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className="pencil-badge"
                aria-pressed={levelFilter === lvl}
                onClick={() => setLevelFilter(lvl)}
              >
                {lvl === 'ALL' ? 'Todos' : lvl}
              </button>
            ))}
          <button type="button" className="btn-primary" onClick={() => onCreateExam()} style={{ minHeight: 36 }}>
            <Plus size={15} /> Subir Examen Oficial
          </button>
        </div>
      </div>

      {/* OFFICIAL PMT CATALOG TAB */}
      {tab === 'official' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="hub-card" style={{ background: 'linear-gradient(135deg, var(--accent-soft), var(--bg-surface))', borderColor: 'var(--accent)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>
                🏛️ Exámenes Oficiales Reales · {studentProfile.level} · {studentProfile.board}
              </strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Abre el papel oficial (<code>QP</code> + <code>MS</code>) en Physics &amp; Maths Tutor y cárgalo en 1 clic con el tiempo oficial y marks ya configurados.
              </div>
            </div>
            <a href={pmtHubUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ minHeight: 34, fontSize: 12.5, textDecoration: 'none' }}>
              <ExternalLink size={14} /> Ver todos en PMT ({safeSubject})
            </a>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {subjects.map((s) => (
              <button
                key={s}
                type="button"
                className="pencil-badge"
                aria-pressed={safeSubject === s}
                onClick={() => setOfficialSubject(s)}
                style={{ minHeight: 32 }}
              >
                {s}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
            {officialPapers.map((p) => (
              <article key={p.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge-pill">{p.paperCode}</span>
                  <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                    ⏱️ {p.durationMinutes} min · {p.maxMarks} marks
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{p.title}</h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Sesiones oficiales: <strong>{p.sessions.join(' · ')}</strong>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  <span className="badge-pill" style={{ background: 'rgba(0,122,255,0.12)', color: '#007AFF' }}>QP Oficial</span>
                  <span className="badge-pill" style={{ background: 'rgba(22,163,74,0.14)', color: '#15803D' }}>MS Oficial</span>
                  {p.hasModelAnswers && <span className="badge-pill" style={{ background: 'rgba(124,58,237,0.14)', color: '#7C3AED' }}>Model Answers</span>}
                  {p.hasVideoSolutions && <span className="badge-pill" style={{ background: 'rgba(220,38,38,0.14)', color: '#B91C1C' }}>Video Solutions</span>}
                </div>
                {p.formulaSheetNote && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>📐 Incluye: {p.formulaSheetNote}</div>
                )}

                {p.directSessions && p.directSessions.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
                    <select
                      className="field-select"
                      aria-label={`Sesión oficial ${p.paperCode}`}
                      style={{ minHeight: 34, padding: '0 8px', fontSize: 12 }}
                      value={selectedSessionIdx[p.id] ?? 0}
                      onChange={(e) => setSelectedSessionIdx((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                    >
                      {p.directSessions.map((ds, idx) => (
                        <option key={ds.label} value={idx}>{ds.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={loadingPaperId === p.id}
                      style={{ flex: 1, minHeight: 34, fontSize: 12, background: '#16A34A' }}
                      onClick={async () => {
                        const sess = p.directSessions![selectedSessionIdx[p.id] ?? 0];
                        setLoadingPaperId(p.id);
                        try {
                          await onOpenDirectOfficialExam(p, sess);
                        } finally {
                          setLoadingPaperId(null);
                        }
                      }}
                    >
                      {loadingPaperId === p.id ? <Loader2 size={13} /> : <Zap size={13} />}
                      <span>{loadingPaperId === p.id ? 'Descargando QP + MS...' : 'Abrir Examen Oficial ahora'}</span>
                    </button>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4, flexWrap: 'wrap' }}>
                  <a
                    href={p.pmtUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                    style={{ flex: 1, minHeight: 32, fontSize: 11.5, textDecoration: 'none', justifyContent: 'center' }}
                  >
                    <ExternalLink size={12} /> Ver en PMT
                  </a>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ flex: 1, minHeight: 32, fontSize: 11.5 }}
                    onClick={() => onCreateExam(p)}
                  >
                    <Upload size={12} /> Subir PDF propio
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Sub-filter for Completed Exams (He sabido hacerlo / Regular / No he sabido) */}
      {tab === 'completed' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>Clasificación:</span>
          {(
            [
              { id: 'ALL', label: `Todos (${completedExams.length})` },
              { id: 'mastered', label: `🟢 ${t(lang, 'examMastered')} (${completedExams.filter((d) => d.examMeta!.mastery === 'mastered').length})` },
              { id: 'regular', label: `🟡 ${t(lang, 'examRegular')} (${completedExams.filter((d) => d.examMeta!.mastery === 'regular').length})` },
              { id: 'struggled', label: `🔴 ${t(lang, 'examStruggled')} (${completedExams.filter((d) => d.examMeta!.mastery === 'struggled').length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className="pencil-badge"
              aria-pressed={masteryFilter === f.id}
              onClick={() => setMasteryFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Exam Cards (Pending / Completed) */}
      {tab !== 'official' && (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
        {(tab === 'pending' ? pendingExams : filteredCompleted).map((doc) => {
          const meta = doc.examMeta!;
          const mInfo = masteryInfo(meta.status === 'completed' ? meta.mastery : undefined);
          const med = medalInfo(meta.medal);
          const lastAttempt = meta.attempts[meta.attempts.length - 1];
          return (
            <article key={doc.id} className="hub-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge-pill">{meta.level}</span>
                  <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                    {meta.board}
                  </span>
                </div>
                {meta.medal !== 'none' && (
                  <span title={med.label} style={{ fontSize: 20, lineHeight: 1 }}>
                    {med.emoji}
                  </span>
                )}
              </div>

              <h3 style={{ margin: '6px 0 2px', fontSize: 15.5, fontWeight: 800 }}>{doc.title}</h3>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {meta.subject}
                {meta.paperCode ? ` · ${meta.paperCode}` : ''} · ⏱️ {meta.durationMinutes} min
                {meta.maxMarks ? ` · ${meta.maxMarks} marks` : ''}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <span className="badge-pill" style={{ background: mInfo.bg, color: mInfo.color }}>
                  {mInfo.emoji} {mInfo.label}
                </span>
                {lastAttempt && (
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                    Último: {formatDuration(lastAttempt.elapsedSeconds)}
                    {lastAttempt.estimatedScore ? ` · ${lastAttempt.estimatedScore}` : ''}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ flex: 1, minHeight: 34, fontSize: 12.5 }}
                  onClick={() => onOpenDocument(doc.id)}
                >
                  {meta.status === 'pending' ? 'Abrir y empezar examen' : 'Abrir / Ver Mark Scheme'}
                </button>
              </div>

              {/* Quick status/mastery reclassification */}
              <div style={{ display: 'flex', gap: 4, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ fontSize: 11, minHeight: 26, padding: '0 6px' }}
                  onClick={() => onUpdateExamMastery(doc, 'completed', 'mastered')}
                >
                  🟢 He sabido
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ fontSize: 11, minHeight: 26, padding: '0 6px' }}
                  onClick={() => onUpdateExamMastery(doc, 'completed', 'regular')}
                >
                  🟡 Regular
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ fontSize: 11, minHeight: 26, padding: '0 6px' }}
                  onClick={() => onUpdateExamMastery(doc, 'completed', 'struggled')}
                >
                  🔴 No he sabido
                </button>
                {meta.status === 'completed' && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ fontSize: 11, minHeight: 26, padding: '0 6px', marginLeft: 'auto' }}
                    onClick={() => onUpdateExamMastery(doc, 'pending', undefined)}
                  >
                    Mover a No hecho
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      )}

      {tab !== 'official' && (tab === 'pending' ? pendingExams : filteredCompleted).length === 0 && (
        <div className="empty-state" style={{ padding: '36px 20px' }}>
          <Award size={38} style={{ opacity: 0.45 }} />
          <h3>No hay exámenes en esta categoría</h3>
          <p>Importa un past paper PDF o elige uno en Exámenes Oficiales (PMT) para cronometrarlo y corregirlo con Mark Scheme.</p>
          <button type="button" className="btn-primary" onClick={() => onCreateExam()}>
            <Sparkles size={15} /> Subir Examen Oficial
          </button>
        </div>
      )}
    </div>
  );
}
