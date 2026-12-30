import { describe, expect, it } from 'vitest';
import { buildRevisionNotePrompt, generateStudyPlanSessions } from '../engine/studyPlanEngine';

describe('studyPlanEngine', () => {
  it('generates structured day-by-day study plan sessions prioritizing weak topics', () => {
    const sessions = generateStudyPlanSessions({
      subjects: ['Chemistry', 'Mathematics'],
      examDateISO: '2027-01-20',
      dailyMinutes: 90,
      weakTopics: ['Enzymes & Transport'],
      startDate: new Date('2027-01-01T00:00:00Z'),
    });
    expect(sessions.length).toBeGreaterThanOrEqual(7);
    expect(sessions.some((s) => s.topic.includes('Enzymes & Transport'))).toBe(true);
    expect(sessions.every((s) => s.durationMinutes >= 25)).toBe(true);
  });

  it('builds a SaveMyExams-style revision note prompt', () => {
    const prompt = buildRevisionNotePrompt(
      'A-Level',
      'Cambridge (CAIE)',
      'Physics',
      'Gravitational Fields',
      'English'
    );
    expect(prompt).toContain('A-Level');
    expect(prompt).toContain('Gravitational Fields');
    expect(prompt).toContain('Examiner Tips');
  });
});
