import { v4 as uuidv4 } from 'uuid';
import type {
  DocumentItem,
  ExamBoard,
  ExamLevel,
  StudyPlanSession,
} from '../types/models';

export interface GeneratePlanInput {
  subjects: string[];
  examDateISO: string;
  dailyMinutes: number;
  weakTopics?: string[];
  pendingExams?: DocumentItem[];
  startDate?: Date;
}

const ACTIVITIES: Array<StudyPlanSession['activity']> = [
  'revision',
  'topic-questions',
  'flashcards',
  'mock-exam',
];

export function generateStudyPlanSessions(input: GeneratePlanInput): StudyPlanSession[] {
  const subjects = input.subjects.map((s) => s.trim()).filter(Boolean);
  if (subjects.length === 0) return [];

  const start = input.startDate ? new Date(input.startDate) : new Date();
  start.setHours(0, 0, 0, 0);
  const examDate = new Date(`${input.examDateISO}T00:00:00`);
  const diffDays = Number.isNaN(examDate.getTime())
    ? 14
    : Math.max(3, Math.min(28, Math.ceil((examDate.getTime() - start.getTime()) / 86400000)));

  const sessions: StudyPlanSession[] = [];
  const blockMin = Math.max(25, Math.min(90, Math.round(input.dailyMinutes / 2)));
  const weakList = (input.weakTopics ?? []).filter(Boolean);
  const pending = (input.pendingExams ?? []).filter((d) => d.examMeta?.status !== 'completed');

  for (let day = 0; day < Math.min(diffDays, 14); day++) {
    const d = new Date(start.getTime() + day * 86400000);
    const dateISO = d.toISOString().slice(0, 10);
    const subj = subjects[day % subjects.length];
    const activity = ACTIVITIES[day % ACTIVITIES.length];

    let topic = `${subj} — Repaso de temario oficial`;
    let linkedDocId: string | undefined;

    if (activity === 'mock-exam') {
      const matchingExam = pending.find((ex) => {
        const exSubj = (ex.examMeta?.subject ?? '').toLowerCase();
        const sLower = subj.toLowerCase();
        return exSubj && (exSubj.includes(sLower) || sLower.includes(exSubj));
      });
      if (matchingExam) {
        topic = `Simulacro cronometrado: ${matchingExam.title}`;
        linkedDocId = matchingExam.id;
      } else {
        topic = `${subj} — Simulacro cronometrado (Past Paper + Mark Scheme)`;
      }
    } else if (weakList.length > 0 && day % 2 === 0) {
      topic = `Prioridad débil: ${weakList[day % weakList.length]}`;
    } else if (activity === 'topic-questions') {
      topic = `${subj} — Topic Questions (estilo Mark Scheme)`;
    } else if (activity === 'flashcards') {
      topic = `${subj} — Active Recall (Flashcards y fórmulas)`;
    }

    sessions.push({
      id: uuidv4(),
      dateISO,
      timeHHMM: day % 2 === 0 ? '17:00' : '18:00',
      subject: subj,
      topic,
      activity,
      durationMinutes: activity === 'mock-exam' ? Math.max(45, blockMin) : blockMin,
      completed: false,
      linkedDocId,
    });
  }

  return sessions;
}

export function buildRevisionNotePrompt(
  level: ExamLevel,
  board: ExamBoard,
  subject: string,
  topic: string,
  targetLanguage: string
): string {
  return `Actúa como autor senior de apuntes de revisión estilo Save My Exams para **${board} ${level} ${subject}**.
Tema exacto: **${topic}**.
Responde SIEMPRE en **${targetLanguage}** usando Markdown limpio con negritas en las palabras clave del Mark Scheme.

Estructura obligatoria:
### Definiciones clave (Mark Scheme)
(Lista con los términos exactos que otorgan puntos B1/M1)

### Explicación clara y fórmulas
(Conceptos esenciales, ecuaciones y pasos de resolución)

### Ejemplo resuelto tipo examen
(Un problema realista de ${level} resuelto paso a paso)

### Examiner Tips (Consejos del examinador)
(3 errores frecuentes que hacen perder puntos y cómo evitarlos)`;
}
