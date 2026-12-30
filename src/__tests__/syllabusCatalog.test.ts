import { describe, expect, it } from 'vitest';
import { buildTopicQuestionsPrompt, getSyllabusForSubject } from '../data/syllabusCatalog';

describe('syllabusCatalog (Save My Exams × PMT)', () => {
  it('returns structured units, revision notes, and Easy/Medium/Hard topic questions for core subjects', () => {
    const math = getSyllabusForSubject('Mathematics', 'A-Level', 'Pearson Edexcel');
    expect(math.length).toBeGreaterThan(0);
    const quad = math[0].subtopics[0];
    expect(quad.keyFormulas.length).toBeGreaterThan(0);
    expect(quad.examinerTips.length).toBeGreaterThan(0);
    const diffs = new Set(quad.questions.map((q) => q.difficulty));
    expect(diffs.has('easy')).toBe(true);
    expect(diffs.has('medium')).toBe(true);
    expect(diffs.has('hard')).toBe(true);
  });

  it('generates a dynamic syllabus fallback for any custom subject and exam board', () => {
    const econ = getSyllabusForSubject('Economics', 'AS', 'OCR');
    expect(econ.length).toBe(1);
    expect(econ[0].title).toContain('OCR');
    expect(econ[0].subtopics[0].questions.length).toBeGreaterThan(0);
  });

  it('builds a board-specific topic questions AI prompt', () => {
    const prompt = buildTopicQuestionsPrompt('IGCSE', 'Pearson Edexcel', 'Physics', 'Forces', 'hard', 'Español');
    expect(prompt).toContain('Pearson Edexcel');
    expect(prompt).toContain('IGCSE');
    expect(prompt).toContain('Hard');
  });
});
