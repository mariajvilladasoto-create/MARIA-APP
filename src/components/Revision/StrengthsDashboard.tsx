import { AlertTriangle, BarChart3, CheckCircle2, Target } from 'lucide-react';
import type { DocumentItem, RevisionNote, TopicPerformanceRecord } from '../../types/models';

interface StrengthsDashboardProps {
  subject: string;
  performance: TopicPerformanceRecord[];
  revisionNotes: RevisionNote[];
  examDocuments: DocumentItem[];
  onPracticeWeakTopic: (topic: string) => void;
}

export function StrengthsDashboard({
  subject,
  performance,
  revisionNotes,
  examDocuments,
  onPracticeWeakTopic,
}: StrengthsDashboardProps) {
  const subjectPerf = performance.filter(
    (p) => p.subject.toLowerCase() === subject.toLowerCase()
  );

  // Combine tracked Target Test marks + confidence from Revision Notes & Exams
  const rows: Array<{ topic: string; pct: number; source: string }> = subjectPerf.map((p) => ({
    topic: p.topic,
    pct: p.totalMarks > 0 ? Math.round((p.earnedMarks / p.totalMarks) * 100) : 0,
    source: `${p.earnedMarks}/${p.totalMarks} marks · ${p.attempts} test(s)`,
  }));

  for (const n of revisionNotes.filter((x) => x.subject.toLowerCase() === subject.toLowerCase())) {
    if (!rows.some((r) => r.topic.toLowerCase() === n.topic.toLowerCase())) {
      rows.push({
        topic: n.topic,
        pct: n.confidence === 'mastered' ? 88 : n.confidence === 'regular' ? 60 : 32,
        source: 'Revision Note confidence',
      });
    }
  }

  for (const ex of examDocuments.filter(
    (d) => !d.trashedAt && d.examMeta?.status === 'completed' && d.examMeta.subject.toLowerCase().includes(subject.toLowerCase())
  )) {
    const m = ex.examMeta!;
    rows.push({
      topic: ex.title,
      pct: m.mastery === 'mastered' ? 85 : m.mastery === 'regular' ? 60 : 35,
      source: `Examen (${m.level} · ${m.board})`,
    });
  }

  rows.sort((a, b) => a.pct - b.pct);

  const avgPct = rows.length ? Math.round(rows.reduce((acc, r) => acc + r.pct, 0) / rows.length) : 0;
  const strongCount = rows.filter((r) => r.pct >= 75).length;
  const weakRows = rows.filter((r) => r.pct < 60);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="hub-stats-grid">
        <div className="hub-stat-card">
          <div className="hub-stat-label">Dominio promedio ({subject})</div>
          <div className="hub-stat-value" style={{ color: avgPct >= 75 ? '#15803D' : avgPct >= 50 ? '#B45309' : '#DC2626' }}>
            {rows.length ? `${avgPct}%` : '—'}
          </div>
        </div>
        <div className="hub-stat-card">
          <div className="hub-stat-label">🟢 Fortalezas (≥ 75%)</div>
          <div className="hub-stat-value" style={{ color: '#15803D' }}>{strongCount}</div>
        </div>
        <div className="hub-stat-card">
          <div className="hub-stat-label">🔴 Puntos débiles (&lt; 60%)</div>
          <div className="hub-stat-value" style={{ color: '#DC2626' }}>{weakRows.length}</div>
        </div>
      </div>

      {weakRows.length > 0 && (
        <div className="hub-card" style={{ background: 'rgba(220, 38, 38, 0.08)', borderColor: 'rgba(220, 38, 38, 0.35)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 14, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={15} /> Punto débil prioritario detectado: {weakRows[0].topic} ({weakRows[0].pct}%)
            </strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Crea un Target Test específico sobre este tema para subir tu nota al rango A*.
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            style={{ minHeight: 34, fontSize: 12.5 }}
            onClick={() => onPracticeWeakTopic(weakRows[0].topic)}
          >
            <Target size={14} /> Practicar punto débil
          </button>
        </div>
      )}

      <section className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 6 }}>
          <BarChart3 size={16} style={{ color: 'var(--accent)' }} /> Mapa de Fortalezas y Debilidades · {subject}
        </strong>
        {rows.length === 0 ? (
          <div className="empty-state" style={{ padding: 20 }}>
            <CheckCircle2 size={30} style={{ opacity: 0.45 }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              Completa un <strong>Target Test</strong> o clasifica un examen para ver tu análisis de fortalezas y debilidades aquí.
            </p>
          </div>
        ) : (
          rows.map((r, idx) => {
            const barColor = r.pct >= 75 ? '#16A34A' : r.pct >= 50 ? '#D97706' : '#DC2626';
            return (
              <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <strong>{r.topic}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{r.source}</span>
                    <strong style={{ color: barColor }}>{r.pct}%</strong>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ minHeight: 24, fontSize: 11, padding: '0 6px', color: 'var(--accent)' }}
                      onClick={() => onPracticeWeakTopic(r.topic)}
                    >
                      Practicar
                    </button>
                  </div>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-muted)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${r.pct}%`, background: barColor, transition: 'width 0.25s ease' }} />
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
