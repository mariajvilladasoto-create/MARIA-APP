import { describe, expect, it } from 'vitest';
import {
  getOfficialPapersForProfile,
  getPmtPastPapersHubUrl,
  getPmtRevisionBoardUrl,
} from '../data/pmtCatalog';

describe('pmtCatalog (verified physicsandmathstutor.com URLs)', () => {
  it('resolves exact PMT past paper hub URLs including A-Level Maths exception', () => {
    expect(getPmtPastPapersHubUrl('Mathematics', 'A-Level')).toBe(
      'https://www.physicsandmathstutor.com/a-level-maths-papers/'
    );
    expect(getPmtPastPapersHubUrl('Physics', 'A-Level')).toBe(
      'https://www.physicsandmathstutor.com/past-papers/a-level-physics/'
    );
    expect(getPmtPastPapersHubUrl('Chemistry', 'IGCSE')).toBe(
      'https://www.physicsandmathstutor.com/past-papers/gcse-chemistry/'
    );
  });

  it('resolves exact PMT revision & Questions-by-Topic URLs per board', () => {
    expect(getPmtRevisionBoardUrl('Mathematics', 'IGCSE', 'Pearson Edexcel')).toBe(
      'https://www.physicsandmathstutor.com/maths-revision/gcse-questions-edexcel-igcse/'
    );
    expect(getPmtRevisionBoardUrl('Chemistry', 'A-Level', 'Pearson Edexcel')).toBe(
      'https://www.physicsandmathstutor.com/chemistry-revision/a-level-edexcel/'
    );
    expect(getPmtRevisionBoardUrl('Chemistry', 'IGCSE', 'Cambridge (CAIE)')).toBe(
      'https://www.physicsandmathstutor.com/chemistry-revision/igcse-cie/'
    );
  });

  it('returns official Edexcel A-Level Maths papers with exact durations, marks, and PMT links', () => {
    const papers = getOfficialPapersForProfile('Mathematics', 'A-Level', 'Pearson Edexcel');
    expect(papers.length).toBe(3);
    expect(papers[0].paperCode).toBe('9MA0/01');
    expect(papers[0].durationMinutes).toBe(120);
    expect(papers[0].maxMarks).toBe(100);
    expect(papers[0].pmtUrl).toBe('https://www.physicsandmathstutor.com/maths-revision/a-level-edexcel/papers/');
  });

  it('returns official CAIE IGCSE Chemistry papers with verified PMT URLs', () => {
    const papers = getOfficialPapersForProfile('Chemistry', 'IGCSE', 'Cambridge (CAIE)');
    expect(papers.length).toBe(2);
    expect(papers[0].pmtUrl).toBe('https://www.physicsandmathstutor.com/past-papers/gcse-chemistry/cie-igcse-paper-4/');
  });
});
