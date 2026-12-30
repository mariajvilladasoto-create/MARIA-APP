import type {
  ReminderCategory,
  ReminderItem,
  ReminderPriority,
  ReminderRecurrence,
} from '../types/models';

export interface ParsedReminderDraft {
  title: string;
  dueAt: number;
  recurrence: ReminderRecurrence;
  priority: ReminderPriority;
  category: ReminderCategory;
}

const WEEKDAY_MAP: Record<string, number> = {
  domingo: 0, sunday: 0,
  lunes: 1, monday: 1,
  martes: 2, tuesday: 2,
  miércoles: 3, miercoles: 3, wednesday: 3,
  jueves: 4, thursday: 4,
  viernes: 5, friday: 5,
  sábado: 6, sabado: 6, saturday: 6,
};

/**
 * Deterministic natural-language parser (Spanish & English) inspired by Memorae.
 * Works offline without any API key!
 */
export function parseNaturalReminder(rawInput: string, nowMs = Date.now()): ParsedReminderDraft {
  const text = rawInput.trim();
  const lower = text.toLowerCase();
  const base = new Date(nowMs);
  const target = new Date(nowMs);

  let recurrence: ReminderRecurrence = 'none';
  if (/(cada\s+d[ií]a|todos\s+los\s+d[ií]as|diariamente|every\s+day|daily)/i.test(lower)) {
    recurrence = 'daily';
  } else if (
    /(cada\s+semana|semanalmente|every\s+week|weekly|cada\s+(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday))/i.test(
      lower
    )
  ) {
    recurrence = 'weekly';
  }

  let daySet = false;
  // Relative "en X horas" / "in X hours"
  const inHours = lower.match(/(?:en|in)\s+(\d+)\s*(?:h|hora|horas|hour|hours)\b/i);
  const inMins = lower.match(/(?:en|in)\s+(\d+)\s*(?:min|mins|minuto|minutos|minute|minutes)\b/i);
  const inDays = lower.match(/(?:en|in)\s+(\d+)\s*(?:d[ií]a|d[ií]as|day|days)\b/i);

  if (inHours) {
    target.setTime(nowMs + Number(inHours[1]) * 3600 * 1000);
    daySet = true;
  } else if (inMins) {
    target.setTime(nowMs + Number(inMins[1]) * 60 * 1000);
    daySet = true;
  } else if (inDays) {
    target.setDate(base.getDate() + Number(inDays[1]));
    target.setHours(18, 0, 0, 0);
    daySet = true;
  } else if (/pasado\s+ma[ñn]ana|day\s+after\s+tomorrow/i.test(lower)) {
    target.setDate(base.getDate() + 2);
    target.setHours(18, 0, 0, 0);
    daySet = true;
  } else if (/ma[ñn]ana|tomorrow/i.test(lower)) {
    target.setDate(base.getDate() + 1);
    target.setHours(18, 0, 0, 0);
    daySet = true;
  } else if (/\bhoy\b|\btoday\b/i.test(lower)) {
    target.setHours(Math.min(22, base.getHours() + 2), 0, 0, 0);
    daySet = true;
  } else {
    // Check weekday mention
    for (const [word, dayNum] of Object.entries(WEEKDAY_MAP)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(lower)) {
        const delta = (dayNum - base.getDay() + 7) % 7 || 7;
        target.setDate(base.getDate() + delta);
        target.setHours(18, 0, 0, 0);
        daySet = true;
        break;
      }
    }
  }

  // Explicit time: "a las 18:30", "at 9:00", "a las 7pm", "18:00"
  const timeMatch = lower.match(/(?:a\s+las|at)?\s*\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (timeMatch && !inHours && !inMins && !inDays) {
    const rawH = Number(timeMatch[1]);
    const rawM = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const ampm = timeMatch[3]?.toLowerCase();
    const hasExplicitClockMarker = Boolean(timeMatch[2] || ampm || /(?:a\s+las|at)\s+\d{1,2}/i.test(lower));
    if (hasExplicitClockMarker && rawH >= 0 && rawH <= 23 && rawM >= 0 && rawM <= 59) {
      let h = rawH;
      if (ampm === 'pm' && h < 12) h += 12;
      if (ampm === 'am' && h === 12) h = 0;
      target.setHours(h, rawM, 0, 0);
      if (!daySet && target.getTime() <= nowMs) {
        target.setDate(target.getDate() + 1);
      }
      daySet = true;
    }
  }

  if (!daySet) {
    // Default: 2 hours from now
    target.setTime(nowMs + 2 * 3600 * 1000);
  }

  // Category detection
  let category: ReminderCategory = 'task';
  if (/(examen|exam|mock|simulacro|past\s*paper|prueba|test|paper\s*\d)/i.test(lower)) {
    category = 'mock-exam';
  } else if (/(repasar|repaso|estudiar|revision|apuntes|flashcard|tema|study)/i.test(lower)) {
    category = 'revision';
  } else if (/(entrega|entregar|deadline|fecha\s*l[ií]mite|due)/i.test(lower)) {
    category = 'deadline';
  }

  // Priority detection
  let priority: ReminderPriority = 'medium';
  if (/(urgente|importante|urgent|important|examen|mock|simulacro|deadline)/i.test(lower)) {
    priority = 'high';
  } else if (/(cuando\s+pueda|opcional|low|baja)/i.test(lower)) {
    priority = 'low';
  }

  // Clean title prefix & leading temporal expressions
  const rawCleaned = text
    .replace(/^(recu[eé]rdame|recordarme|remind\s+me(\s+to)?|av[ií]same(\s+de)?)\s+/i, '')
    .replace(
      /^(pasado\s+ma[ñn]ana|ma[ñn]ana|hoy|tomorrow|today|cada\s+(d[ií]a|semana|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|todos\s+los\s+d[ií]as|every\s+\w+)\s+/i,
      ''
    )
    .replace(/^(?:a\s+las|at)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s+/i, '')
    .trim();
  const cleanedTitle = rawCleaned
    ? rawCleaned.charAt(0).toUpperCase() + rawCleaned.slice(1)
    : text;

  return {
    title: cleanedTitle,
    dueAt: target.getTime(),
    recurrence,
    priority,
    category,
  };
}

function toIcsTimestamp(ms: number): string {
  const d = new Date(ms);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(str: string): string {
  return (str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

export function generateIcsCalendar(reminders: ReminderItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MARIA-APP//Memorae Study Reminders//ES',
    'CALSCALE:GREGORIAN',
  ];

  for (const r of reminders.filter((x) => !x.completed)) {
    const start = toIcsTimestamp(r.dueAt);
    const end = toIcsTimestamp(r.dueAt + 45 * 60 * 1000);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${r.id}@maria-app.local`);
    lines.push(`DTSTAMP:${toIcsTimestamp(Date.now())}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${end}`);
    lines.push(`SUMMARY:${escapeIcsText(r.title)}`);
    if (r.notes) lines.push(`DESCRIPTION:${escapeIcsText(r.notes)}`);
    if (r.recurrence === 'daily') lines.push('RRULE:FREQ=DAILY');
    if (r.recurrence === 'weekly') lines.push('RRULE:FREQ=WEEKLY');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
