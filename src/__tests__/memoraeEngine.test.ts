import { describe, expect, it } from 'vitest';
import { generateIcsCalendar, parseNaturalReminder } from '../engine/memoraeEngine';
import type { ReminderItem } from '../types/models';

describe('memoraeEngine', () => {
  it('parses Spanish natural language mock exam reminder with time and tomorrow', () => {
    const now = new Date('2026-12-29T10:00:00').getTime();
    const parsed = parseNaturalReminder(
      'Recuérdame mañana a las 18:30 hacer el mock de Biología IGCSE',
      now
    );
    const due = new Date(parsed.dueAt);
    expect(due.getDate()).toBe(30);
    expect(due.getHours()).toBe(18);
    expect(due.getMinutes()).toBe(30);
    expect(parsed.category).toBe('mock-exam');
    expect(parsed.priority).toBe('high');
    expect(parsed.title).toContain('mock de Biología IGCSE');
  });

  it('parses weekly recurring revision reminder', () => {
    const now = new Date('2026-12-29T10:00:00').getTime();
    const parsed = parseNaturalReminder('Cada martes repasar Organic Chemistry a las 17:00', now);
    expect(parsed.recurrence).toBe('weekly');
    expect(parsed.category).toBe('revision');
  });

  it('generates valid RFC 5545 .ics calendar content', () => {
    const items: ReminderItem[] = [
      {
        id: 'rem-1',
        title: 'Mock IGCSE Maths 0580',
        dueAt: new Date('2026-12-30T18:00:00Z').getTime(),
        recurrence: 'weekly',
        priority: 'high',
        category: 'mock-exam',
        completed: false,
        createdAt: Date.now(),
      },
    ];
    const ics = generateIcsCalendar(items);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:Mock IGCSE Maths 0580');
    expect(ics).toContain('RRULE:FREQ=WEEKLY');
    expect(ics).toContain('END:VCALENDAR');
  });
});
