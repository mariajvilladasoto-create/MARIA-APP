import type {
  DocumentItem,
  ExamMasteryRating,
  ExamMedalTier,
  ExamMetadata,
} from '../types/models';

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Awards a medal based on exam mode & official target time:
 * - Exam timer mode:
 *   - Gold: finished within 100% of official time (elapsedSeconds <= targetSeconds)
 *   - Silver: finished within +10% overtime (elapsedSeconds <= targetSeconds * 1.1)
 *   - Bronze: finished over +10% overtime
 * - Practice stopwatch mode:
 *   - Bronze: completed practice session
 */
export function calculateExamMedal(
  mode: 'exam' | 'practice',
  elapsedSeconds: number,
  targetSeconds: number
): ExamMedalTier {
  if (mode === 'practice') return 'bronze';
  if (targetSeconds <= 0) return 'bronze';
  if (elapsedSeconds <= targetSeconds) return 'gold';
  if (elapsedSeconds <= targetSeconds * 1.1) return 'silver';
  return 'bronze';
}

const MEDAL_RANK: Record<ExamMedalTier, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

export function bestMedal(a: ExamMedalTier, b: ExamMedalTier): ExamMedalTier {
  return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

export function medalInfo(tier: ExamMedalTier): { emoji: string; label: string; color: string } {
  switch (tier) {
    case 'gold':
      return { emoji: '🥇', label: 'Medalla de Oro · Tiempo oficial', color: '#D97706' };
    case 'silver':
      return { emoji: '🥈', label: 'Medalla de Plata · Muy cerca del tiempo', color: '#64748B' };
    case 'bronze':
      return { emoji: '🥉', label: 'Medalla de Bronce · Examen completado', color: '#B45309' };
    default:
      return { emoji: '—', label: 'Sin medalla aún', color: '#94A3B8' };
  }
}

export function masteryInfo(rating?: ExamMasteryRating): { emoji: string; label: string; bg: string; color: string } {
  switch (rating) {
    case 'mastered':
      return { emoji: '🟢', label: 'He sabido hacerlo', bg: 'rgba(22, 163, 74, 0.14)', color: '#15803D' };
    case 'regular':
      return { emoji: '🟡', label: 'Regular', bg: 'rgba(217, 119, 6, 0.15)', color: '#B45309' };
    case 'struggled':
      return { emoji: '🔴', label: 'No he sabido', bg: 'rgba(220, 38, 38, 0.14)', color: '#B91C1C' };
    default:
      return { emoji: '📋', label: 'No hecho', bg: 'rgba(100, 116, 139, 0.14)', color: '#475569' };
  }
}

export interface ExamStats {
  total: number;
  pending: number;
  completed: number;
  mastered: number;
  regular: number;
  struggled: number;
  gold: number;
  silver: number;
  bronze: number;
}

export function computeExamStats(docs: DocumentItem[]): ExamStats {
  const exams = docs.filter((d) => !d.trashedAt && d.examMeta);
  const stats: ExamStats = {
    total: exams.length,
    pending: 0,
    completed: 0,
    mastered: 0,
    regular: 0,
    struggled: 0,
    gold: 0,
    silver: 0,
    bronze: 0,
  };
  for (const d of exams) {
    const m = d.examMeta!;
    if (m.status === 'completed') {
      stats.completed++;
      if (m.mastery === 'mastered') stats.mastered++;
      else if (m.mastery === 'regular') stats.regular++;
      else if (m.mastery === 'struggled') stats.struggled++;
    } else {
      stats.pending++;
    }
    if (m.medal === 'gold') stats.gold++;
    else if (m.medal === 'silver') stats.silver++;
    else if (m.medal === 'bronze') stats.bronze++;
  }
  return stats;
}

export function buildMarkSchemeGradingPrompt(
  meta: ExamMetadata,
  studentText: string,
  attachedMarkSchemeText: string | undefined,
  targetLanguage: string
): string {
  const header = [
    `Nivel: **${meta.level}** · Junta examinadora: **${meta.board}** · Asignatura: **${meta.subject}**`,
    meta.paperCode ? `Código oficial del examen: **${meta.paperCode}**` : '',
    meta.yearSession ? `Convocatoria: **${meta.yearSession}**` : '',
    meta.maxMarks ? `Puntuación máxima: **${meta.maxMarks} marks**` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const msSection = attachedMarkSchemeText
    ? `\n### MARK SCHEME OFICIAL ADJUNTO POR EL ALUMNO:\n${attachedMarkSchemeText.slice(0, 12000)}\n`
    : `\nNo se adjuntó PDF del Mark Scheme: **busca en internet el Mark Scheme oficial** de ${meta.board} ${meta.level} ${meta.subject} ${meta.paperCode ?? ''} (y usa las preguntas visibles en las imágenes/texto adjunto para localizar exactamente cada apartado).\n`;

  return `Actúa como un examinador oficial senior de **${meta.board} (${meta.level})**. Responde SIEMPRE en **${targetLanguage}** usando Markdown limpio (negritas, subtítulos y listas).

${header}
${msSection}
### TRABAJO / RESPUESTAS DEL ALUMNO EXTRAÍDAS DEL EXAMEN:
${studentText || '(Revisa las capturas de pantalla adjuntas del examen anotado con Apple Pencil/texto).'}

Genera un informe completo con exactamente estas 4 secciones:

### 1. Mark Scheme Oficial (Criterios de Puntuación)
Muestra los puntos oficiales del Mark Scheme pregunta por pregunta (indicando marcas **M1 / A1 / B1** y palabras clave obligatorias).

### 2. Dónde fallaste o perdiste puntos
Analiza las respuestas del alumno y señala con precisión qué errores cometió, qué pasos faltaron o qué términos clave del Mark Scheme omitió.

### 3. Cómo corregirlo para obtener la Máxima Puntuación (Full Marks)
Escribe la respuesta modelo exacta mejorada paso a paso, incluyendo **command words**, unidades y **cifras significativas** requeridas por ${meta.board}.

### 4. Puntuación Estimada y Plan de Mejora
Indica una puntuación estimada (ej. \`X / ${meta.maxMarks ?? '?'}\`) y los 2-3 temas prioritarios que debe repasar.`;
}
