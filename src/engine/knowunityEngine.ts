import type { ExamBoard, ExamLevel, StudyGamification } from '../types/models';

export interface LevelInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export function computeLevelFromXp(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / 200) + 1;
  const currentLevelXp = safeXp % 200;
  const nextLevelXp = 200;
  const progressPct = Math.round((currentLevelXp / nextLevelXp) * 100);
  const title =
    level >= 10
      ? 'A* Grandmaster'
      : level >= 6
        ? 'Top Knower'
        : level >= 3
          ? 'A* Scholar'
          : 'Estudiante Activo';
  return { level, title, currentLevelXp, nextLevelXp, progressPct };
}

export function predictGradeFromScore(pct: number): { grade: string; label: string; color: string } {
  if (pct >= 88) return { grade: 'A* / 9', label: 'Nivel Excelencia (Solid)', color: '#15803D' };
  if (pct >= 75) return { grade: 'A / 8', label: 'Muy bien encaminado', color: '#16A34A' };
  if (pct >= 60) return { grade: 'B / 6-7', label: 'Buen progreso (Repasar detalles)', color: '#B45309' };
  if (pct >= 45) return { grade: 'C / 5', label: 'En desarrollo (Shaky)', color: '#D97706' };
  return { grade: 'Repasar', label: 'Prioridad alta de repaso', color: '#DC2626' };
}

export function updateStudyStreak(
  current: StudyGamification | undefined,
  earnedXp: number,
  todayISO = new Date().toISOString().slice(0, 10)
): StudyGamification {
  const base: StudyGamification = current ?? {
    xp: 0,
    streakDays: 0,
    quizzesCompleted: 0,
  };
  let nextStreak = base.streakDays || 1;
  if (base.lastStudyDateISO && base.lastStudyDateISO !== todayISO) {
    const prevDate = new Date(`${base.lastStudyDateISO}T00:00:00Z`).getTime();
    const curDate = new Date(`${todayISO}T00:00:00Z`).getTime();
    const diffDays = Math.round((curDate - prevDate) / 86400000);
    if (diffDays === 1) nextStreak = (base.streakDays || 0) + 1;
    else if (diffDays > 1) nextStreak = 1;
  } else if (!base.lastStudyDateISO) {
    nextStreak = Math.max(1, base.streakDays);
  }
  return {
    xp: base.xp + Math.max(0, earnedXp),
    streakDays: nextStreak,
    lastStudyDateISO: todayISO,
    quizzesCompleted: base.quizzesCompleted,
  };
}

export function buildQuizGeneratorPrompt(
  level: ExamLevel,
  board: ExamBoard,
  subject: string,
  topic: string,
  targetLanguage: string
): string {
  return `Crea un Quiz interactivo de 4 preguntas de opción múltiple (4 opciones cada una) para **${board} ${level} ${subject}** sobre el tema **${topic}** en **${targetLanguage}**.
Devuelve ÚNICAMENTE un JSON válido (sin texto adicional) con este formato:
[{"question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "Explicación clara con **negritas**"}]`;
}

export function buildKnowieTutorPrompt(
  mode: 'step-by-step' | 'direct' | 'voice-recall',
  level: ExamLevel,
  board: ExamBoard,
  subject: string,
  userMessage: string,
  targetLanguage: string
): string {
  if (mode === 'voice-recall') {
    return `Actúa como **Knowie Pro** (tutor de Voice Recall para ${board} ${level} ${subject}).
El alumno acaba de explicar de memoria en voz alta lo siguiente:
"${userMessage}"
Responde en **${targetLanguage}** con Markdown limpio:
### Lo que dominaste bien
(Conceptos correctos)
### Qué te faltó o debes precisar para el Mark Scheme
(Puntos clave omitidos)
### Pregunta rápida de seguimiento
(1 pregunta corta para reforzar memoria activa)`;
  }
  if (mode === 'direct') {
    return `Actúa como **Knowie Pro** en modo **Respuesta Directa y Concisa** para ${board} ${level} ${subject}. Responde en **${targetLanguage}** usando Markdown limpio (negritas y viñetas breves):
${userMessage}`;
  }
  return `Actúa como **Knowie Pro**, tutor particular 24/7 para ${board} ${level} ${subject}. Explica **paso a paso** con claridad didáctica (fórmulas, método M1/A1 y consejo de examen) en **${targetLanguage}** usando Markdown limpio:
${userMessage}`;
}
