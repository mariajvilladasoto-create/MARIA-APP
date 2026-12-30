import { describe, expect, it } from 'vitest';
import {
  buildKnowieTutorPrompt,
  buildQuizGeneratorPrompt,
  computeLevelFromXp,
  predictGradeFromScore,
  updateStudyStreak,
} from '../engine/knowunityEngine';

describe('knowunityEngine (Knowunity Pro)', () => {
  it('computes student level and XP progress accurately', () => {
    const lv1 = computeLevelFromXp(120);
    expect(lv1.level).toBe(1);
    expect(lv1.progressPct).toBe(60);

    const lv4 = computeLevelFromXp(650);
    expect(lv4.level).toBe(4);
    expect(lv4.title).toBe('A* Scholar');
  });

  it('predicts IGCSE/A-Level grades from quiz percentage', () => {
    expect(predictGradeFromScore(92).grade).toBe('A* / 9');
    expect(predictGradeFromScore(78).grade).toBe('A / 8');
    expect(predictGradeFromScore(40).grade).toBe('Repasar');
  });

  it('increments daily streak on consecutive day and resets after gap', () => {
    const day2 = updateStudyStreak(
      { xp: 100, streakDays: 2, lastStudyDateISO: '2026-12-28', quizzesCompleted: 1 },
      40,
      '2026-12-29'
    );
    expect(day2.xp).toBe(140);
    expect(day2.streakDays).toBe(3);

    const afterGap = updateStudyStreak(
      { xp: 140, streakDays: 3, lastStudyDateISO: '2026-12-20', quizzesCompleted: 1 },
      20,
      '2026-12-29'
    );
    expect(afterGap.streakDays).toBe(1);
  });

  it('builds Knowie Pro prompts for step-by-step, voice-recall, and quiz generation', () => {
    const quizP = buildQuizGeneratorPrompt('A-Level', 'Pearson Edexcel', 'Chemistry', 'Alkenes', 'Español');
    expect(quizP).toContain('Pearson Edexcel');
    expect(quizP).toContain('Alkenes');

    const voiceP = buildKnowieTutorPrompt('voice-recall', 'IGCSE', 'Cambridge (CAIE)', 'Biology', 'Enzymes denature', 'Español');
    expect(voiceP).toContain('Voice Recall');
    expect(voiceP).toContain('Enzymes denature');
  });
});
