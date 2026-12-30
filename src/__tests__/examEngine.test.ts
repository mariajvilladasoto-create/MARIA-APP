import { describe, expect, it } from 'vitest';
import {
  bestMedal,
  buildMarkSchemeGradingPrompt,
  calculateExamMedal,
  computeExamStats,
  formatDuration,
} from '../engine/examEngine';
import type { DocumentItem } from '../types/models';

describe('examEngine', () => {
  it('awards Gold within official time, Silver within +10%, Bronze overtime or practice', () => {
    expect(calculateExamMedal('exam', 4200, 4500)).toBe('gold');
    expect(calculateExamMedal('exam', 4500, 4500)).toBe('gold');
    expect(calculateExamMedal('exam', 4800, 4500)).toBe('silver');
    expect(calculateExamMedal('exam', 5200, 4500)).toBe('bronze');
    expect(calculateExamMedal('practice', 1200, 4500)).toBe('bronze');
    expect(bestMedal('bronze', 'gold')).toBe('gold');
  });

  it('formats durations properly in MM:SS and HH:MM:SS', () => {
    expect(formatDuration(125)).toBe('02:05');
    expect(formatDuration(3661)).toBe('01:01:01');
  });

  it('computes pending, completed mastery buckets, and medal counts', () => {
    const base = {
      folderId: null,
      coverId: 'minimal-blue' as const,
      favorite: false,
      createdAt: 1,
      updatedAt: 1,
      trashedAt: null,
      outlines: [],
    };
    const docs: DocumentItem[] = [
      {
        ...base,
        id: '1',
        title: 'Pending Exam',
        type: 'exam',
        examMeta: { level: 'IGCSE', board: 'Cambridge (CAIE)', subject: 'Maths', durationMinutes: 90, status: 'pending', medal: 'none', attempts: [] },
      },
      {
        ...base,
        id: '2',
        title: 'Mastered Exam',
        type: 'exam',
        examMeta: { level: 'AS', board: 'Cambridge (CAIE)', subject: 'Chem', durationMinutes: 75, status: 'completed', mastery: 'mastered', medal: 'gold', attempts: [] },
      },
      {
        ...base,
        id: '3',
        title: 'Regular Exam',
        type: 'exam',
        examMeta: { level: 'A-Level', board: 'AQA', subject: 'Physics', durationMinutes: 120, status: 'completed', mastery: 'regular', medal: 'silver', attempts: [] },
      },
      {
        ...base,
        id: '4',
        title: 'Struggled Exam',
        type: 'exam',
        examMeta: { level: 'IGCSE', board: 'Pearson Edexcel', subject: 'Bio', durationMinutes: 75, status: 'completed', mastery: 'struggled', medal: 'bronze', attempts: [] },
      },
    ];
    const stats = computeExamStats(docs);
    expect(stats).toEqual({
      total: 4,
      pending: 1,
      completed: 3,
      mastered: 1,
      regular: 1,
      struggled: 1,
      gold: 1,
      silver: 1,
      bronze: 1,
    });
  });

  it('builds a Mark Scheme examiner prompt referencing level, board, and paper code', () => {
    const prompt = buildMarkSchemeGradingPrompt(
      {
        level: 'AS',
        board: 'Cambridge (CAIE)',
        subject: 'Chemistry',
        paperCode: '9701/22/M/J/23',
        durationMinutes: 75,
        maxMarks: 60,
        status: 'pending',
        medal: 'none',
        attempts: [],
      },
      'Q1: 3p subshell is higher in energy',
      undefined,
      'Español (Spanish)'
    );
    expect(prompt).toContain('9701/22/M/J/23');
    expect(prompt).toContain('Cambridge (CAIE)');
    expect(prompt).toContain('Full Marks');
  });
});
