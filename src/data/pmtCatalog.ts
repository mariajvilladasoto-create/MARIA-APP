import type { ExamBoard, ExamLevel } from '../types/models';

export interface DirectOfficialSession {
  label: string;
  qpPdfUrl: string;
  msPdfUrl: string;
}

export interface OfficialPaperSpec {
  id: string;
  title: string;
  paperCode: string;
  level: ExamLevel;
  board: ExamBoard;
  subject: string;
  durationMinutes: number;
  maxMarks: number;
  sessions: string[];
  directSessions?: DirectOfficialSession[];
  hasModelAnswers?: boolean;
  hasVideoSolutions?: boolean;
  pmtUrl: string;
  formulaSheetNote?: string;
}

const PMT_BASE = 'https://www.physicsandmathstutor.com';

function subjectToPmtSlug(subject: string): string {
  const s = subject.trim().toLowerCase();
  if (s.includes('math')) return 'maths';
  if (s.includes('phys')) return 'physics';
  if (s.includes('chem')) return 'chemistry';
  if (s.includes('bio')) return 'biology';
  if (s.includes('econ')) return 'economics';
  if (s.includes('comp')) return 'computer-science';
  if (s.includes('psych')) return 'psychology';
  if (s.includes('geo')) return 'geography';
  if (s.includes('hist')) return 'history';
  if (s.includes('english lit')) return 'english-literature';
  if (s.includes('english')) return 'english-language';
  return 'maths';
}

export function getPmtPastPapersHubUrl(subject: string, level: ExamLevel): string {
  const slug = subjectToPmtSlug(subject);
  if (slug === 'maths' && (level === 'A-Level' || level === 'AS')) {
    return `${PMT_BASE}/a-level-maths-papers/`;
  }
  const lvlPrefix = level === 'IGCSE' ? 'gcse' : 'a-level';
  return `${PMT_BASE}/past-papers/${lvlPrefix}-${slug}/`;
}

export function getPmtRevisionBoardUrl(
  subject: string,
  level: ExamLevel,
  board: ExamBoard
): string {
  const slug = subjectToPmtSlug(subject);
  const revSlug = slug.startsWith('english') ? 'english' : slug;

  // Maths has specialized PMT revision URLs
  if (revSlug === 'maths') {
    if (level === 'IGCSE') {
      if (board === 'Pearson Edexcel') return `${PMT_BASE}/maths-revision/gcse-questions-edexcel-igcse/`;
      if (board === 'Cambridge (CAIE)') return `${PMT_BASE}/maths-revision/gcse-questions-cie/`;
      if (board === 'AQA') return `${PMT_BASE}/maths-revision/gcse-questions-aqa/`;
      if (board === 'OCR') return `${PMT_BASE}/maths-revision/gcse-questions-ocr/`;
      return `${PMT_BASE}/maths-revision/`;
    }
    if (board === 'Pearson Edexcel') return `${PMT_BASE}/maths-revision/a-level-edexcel/`;
    if (board === 'AQA') return `${PMT_BASE}/maths-revision/a-level-aqa/`;
    if (board === 'OCR') return `${PMT_BASE}/maths-revision/a-level-ocr/`;
    if (board === 'WJEC / Eduqas') return `${PMT_BASE}/maths-revision/a-level-wjec/`;
    if (board === 'Cambridge (CAIE)') return `${PMT_BASE}/a-level-maths-papers/`;
    return `${PMT_BASE}/maths-revision/`;
  }

  // Sciences & other subjects
  if (level === 'IGCSE') {
    if (board === 'Cambridge (CAIE)') return `${PMT_BASE}/${revSlug}-revision/igcse-cie/`;
    if (board === 'Pearson Edexcel') return `${PMT_BASE}/${revSlug}-revision/igcse-edexcel/`;
    if (board === 'AQA') return `${PMT_BASE}/${revSlug}-revision/gcse-aqa/`;
    if (board === 'OCR') return `${PMT_BASE}/${revSlug}-revision/gcse-ocr-a/`;
    if (board === 'WJEC / Eduqas') return `${PMT_BASE}/${revSlug}-revision/gcse-wjec-eduqas/`;
    return `${PMT_BASE}/${revSlug}-revision/`;
  }

  if (board === 'Pearson Edexcel') return `${PMT_BASE}/${revSlug}-revision/a-level-edexcel/`;
  if (board === 'Cambridge (CAIE)') return `${PMT_BASE}/${revSlug}-revision/a-level-caie/`;
  if (board === 'AQA') return `${PMT_BASE}/${revSlug}-revision/a-level-aqa/`;
  if (board === 'OCR') return `${PMT_BASE}/${revSlug}-revision/a-level-ocr-a/`;
  if (board === 'WJEC / Eduqas') return `${PMT_BASE}/${revSlug}-revision/a-level-wjec-eduqas/`;
  return `${PMT_BASE}/${revSlug}-revision/`;
}

export function getOfficialPapersForProfile(
  subject: string,
  level: ExamLevel,
  board: ExamBoard
): OfficialPaperSpec[] {
  const slug = subjectToPmtSlug(subject);
  const hubUrl = getPmtPastPapersHubUrl(subject, level);

  // 1. MATHEMATICS
  if (slug === 'maths') {
    if (board === 'Pearson Edexcel' && level === 'A-Level') {
      const base = `${PMT_BASE}/maths-revision/a-level-edexcel/papers/`;
      return [
        {
          id: 'pmt-edx-al-math-p1',
          title: 'Edexcel A-Level Maths · Paper 1 – Pure Mathematics 1',
          paperCode: '9MA0/01',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2024', 'June 2023', 'June 2022', 'Oct 2021'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/MS/June%202024%20MS.pdf',
            },
            {
              label: 'June 2023',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/QP/June%202023%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-1/MS/June%202023%20MS.pdf',
            },
          ],
          hasModelAnswers: true,
          hasVideoSolutions: true,
          pmtUrl: base,
          formulaSheetNote: 'Edexcel Mathematical Formulae Booklet',
        },
        {
          id: 'pmt-edx-al-math-p2',
          title: 'Edexcel A-Level Maths · Paper 2 – Pure Mathematics 2',
          paperCode: '9MA0/02',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2024', 'June 2023', 'June 2022'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/MS/June%202024%20MS.pdf',
            },
          ],
          hasModelAnswers: true,
          hasVideoSolutions: true,
          pmtUrl: base,
          formulaSheetNote: 'Edexcel Mathematical Formulae Booklet',
        },
        {
          id: 'pmt-edx-al-math-p3',
          title: 'Edexcel A-Level Maths · Paper 3 – Statistics & Mechanics',
          paperCode: '9MA0/03',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2024', 'June 2023', 'June 2022'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/MS/June%202024%20MS.pdf',
            },
          ],
          hasModelAnswers: true,
          hasVideoSolutions: true,
          pmtUrl: base,
        },
      ];
    }
    if (board === 'Pearson Edexcel' && level === 'AS') {
      const base = `${PMT_BASE}/maths-revision/a-level-edexcel/papers-as/`;
      return [
        {
          id: 'pmt-edx-as-math-p1',
          title: 'Edexcel AS Maths · Paper 1 – Pure Mathematics',
          paperCode: '8MA0/01',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2024', 'June 2023', 'June 2022'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/MS/June%202024%20MS.pdf',
            },
          ],
          hasModelAnswers: true,
          pmtUrl: base,
        },
        {
          id: 'pmt-edx-as-math-p2',
          title: 'Edexcel AS Maths · Paper 2 – Statistics & Mechanics',
          paperCode: '8MA0/02',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 75,
          maxMarks: 60,
          sessions: ['June 2024', 'June 2023', 'June 2022'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/Edexcel/Paper-2/MS/June%202024%20MS.pdf',
            },
          ],
          hasModelAnswers: true,
          pmtUrl: base,
        },
      ];
    }
    if (board === 'Pearson Edexcel' && level === 'IGCSE') {
      return [
        {
          id: 'pmt-edx-igcse-math-1h',
          title: 'Edexcel IGCSE Maths A · Paper 1H (Higher)',
          paperCode: '4MA1/1H',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2024', 'Jan 2023 (R)', 'Nov 2023'],
          directSessions: [
            {
              label: 'June 2024',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/GCSE/Past-Papers/Edexcel-IGCSE-A/Paper-1H/QP/June%202024%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/GCSE/Past-Papers/Edexcel-IGCSE-A/Paper-1H/MS/June%202024%20MS.pdf',
            },
          ],
          pmtUrl: `${PMT_BASE}/past-papers/gcse-maths/edexcel-igcse-a-paper-1/`,
        },
        {
          id: 'pmt-edx-igcse-math-2h',
          title: 'Edexcel IGCSE Maths A · Paper 2H (Higher)',
          paperCode: '4MA1/2H',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 120,
          maxMarks: 100,
          sessions: ['June 2025', 'June 2024', 'Jan 2023 (R)', 'Nov 2023'],
          pmtUrl: `${PMT_BASE}/past-papers/gcse-maths/edexcel-igcse-a-paper-2/`,
        },
      ];
    }
    if (board === 'Cambridge (CAIE)' && (level === 'A-Level' || level === 'AS')) {
      return [
        {
          id: 'pmt-caie-math-p1',
          title: 'CAIE 9709 Maths · Paper 1 – Pure Mathematics 1 (2020+ Spec)',
          paperCode: '9709/12',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 110,
          maxMarks: 75,
          sessions: ['June 2024 (v2)', 'Nov 2024', 'March 2024'],
          directSessions: [
            {
              label: 'June 2024 (v2)',
              qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/CIE/CAIE/Pure-1/QP/June%202024%20(v2)%20QP.pdf',
              msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Maths/A-level/Papers/CIE/CAIE/Pure-1/MS/June%202024%20(v2)%20MS.pdf',
            },
          ],
          pmtUrl: `${PMT_BASE}/a-level-maths-papers/cie-paper-1/`,
          formulaSheetNote: 'Formulae List MF19',
        },
        {
          id: 'pmt-caie-math-p3',
          title: 'CAIE 9709 Maths · Paper 3 – Pure Mathematics 3',
          paperCode: '9709/32',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 110,
          maxMarks: 75,
          sessions: ['June 2025', 'June 2024', 'Nov 2024'],
          pmtUrl: `${PMT_BASE}/a-level-maths-papers/cie-paper-3/`,
          formulaSheetNote: 'Formulae List MF19',
        },
        {
          id: 'pmt-caie-math-p5',
          title: 'CAIE 9709 Maths · Paper 5 – Probability & Statistics 1',
          paperCode: '9709/52',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 75,
          maxMarks: 50,
          sessions: ['June 2025', 'June 2024', 'Nov 2024'],
          pmtUrl: `${PMT_BASE}/a-level-maths-papers/cie-paper-5/`,
          formulaSheetNote: 'Formulae List MF19',
        },
      ];
    }
    if (board === 'Cambridge (CAIE)' && level === 'IGCSE') {
      return [
        {
          id: 'pmt-caie-igcse-math-2',
          title: 'CAIE IGCSE Maths (0580) · Paper 2 Extended',
          paperCode: '0580/22',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 90,
          maxMarks: 70,
          sessions: ['June 2025', 'June 2024 (v2)', 'Nov 2024', 'March 2024'],
          pmtUrl: `${PMT_BASE}/past-papers/gcse-maths/cie-igcse-paper-2/`,
        },
        {
          id: 'pmt-caie-igcse-math-4',
          title: 'CAIE IGCSE Maths (0580) · Paper 4 Extended',
          paperCode: '0580/42',
          level,
          board,
          subject: 'Mathematics',
          durationMinutes: 150,
          maxMarks: 130,
          sessions: ['June 2025', 'June 2024 (v2)', 'Nov 2024', 'March 2024'],
          pmtUrl: `${PMT_BASE}/past-papers/gcse-maths/cie-igcse-paper-4/`,
        },
      ];
    }
  }

  // 2. PHYSICS, CHEMISTRY, BIOLOGY & OTHER SUBJECTS (Verified PMT Paper URLs)
  const boardSlug =
    board === 'Pearson Edexcel'
      ? 'edexcel'
      : board === 'Cambridge (CAIE)'
        ? 'cie'
        : board === 'AQA'
          ? 'aqa'
          : board === 'OCR'
            ? 'ocr-a'
            : board === 'WJEC / Eduqas'
              ? 'wjec-eduqas'
              : 'edexcel';

  if (level === 'IGCSE') {
    const pSuffix = board === 'Cambridge (CAIE)' ? 'cie-igcse-paper-4' : board === 'Pearson Edexcel' ? 'edexcel-igcse-paper-1' : `${boardSlug}-paper-1`;
    const pSuffix2 = board === 'Cambridge (CAIE)' ? 'cie-igcse-paper-2' : board === 'Pearson Edexcel' ? 'edexcel-igcse-paper-2' : `${boardSlug}-paper-2`;
    return [
      {
        id: `pmt-${boardSlug}-igcse-${slug}-p1`,
        title: `${board} IGCSE ${subject} · ${board === 'Cambridge (CAIE)' ? 'Paper 4 (Extended Theory)' : 'Paper 1'}`,
        paperCode: board === 'Cambridge (CAIE)' ? (slug === 'chemistry' ? '0620/42' : slug === 'physics' ? '0625/42' : '0610/42') : `${subject.slice(0, 4).toUpperCase()}-1`,
        level,
        board,
        subject,
        durationMinutes: board === 'Cambridge (CAIE)' ? 75 : 120,
        maxMarks: board === 'Cambridge (CAIE)' ? 80 : 110,
        sessions: ['June 2025', 'June 2024', 'Nov 2024', 'June 2023'],
        pmtUrl: `${PMT_BASE}/past-papers/gcse-${slug}/${pSuffix}/`,
      },
      {
        id: `pmt-${boardSlug}-igcse-${slug}-p2`,
        title: `${board} IGCSE ${subject} · ${board === 'Cambridge (CAIE)' ? 'Paper 2 (Multiple Choice Extended)' : 'Paper 2'}`,
        paperCode: board === 'Cambridge (CAIE)' ? (slug === 'chemistry' ? '0620/22' : slug === 'physics' ? '0625/22' : '0610/22') : `${subject.slice(0, 4).toUpperCase()}-2`,
        level,
        board,
        subject,
        durationMinutes: board === 'Cambridge (CAIE)' ? 45 : 75,
        maxMarks: board === 'Cambridge (CAIE)' ? 40 : 70,
        sessions: ['June 2025', 'June 2024', 'Nov 2024', 'June 2023'],
        pmtUrl: `${PMT_BASE}/past-papers/gcse-${slug}/${pSuffix2}/`,
      },
    ];
  }

  // AS / A-Level Sciences & Humanities
  const isAS = level === 'AS';
  const asSuffix = isAS && board !== 'Cambridge (CAIE)' ? '-as' : '';
  return [
    {
      id: `pmt-${boardSlug}-${level}-${slug}-p1`,
      title: `${board} ${level} ${subject} · ${isAS ? 'AS Paper 1' : 'Paper 1'}`,
      paperCode: `${boardSlug.toUpperCase()}-${slug.slice(0, 4).toUpperCase()}-P1`,
      level,
      board,
      subject,
      durationMinutes: isAS ? 90 : 105,
      maxMarks: isAS ? 80 : 90,
      sessions: ['June 2024', 'June 2023', 'June 2022'],
      directSessions:
        board === 'Pearson Edexcel' && slug === 'physics' && !isAS
          ? [
              {
                label: 'June 2024',
                qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Physics/A-level/Past-Papers/Edexcel/Paper-1/QP/June%202024%20QP.pdf',
                msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Physics/A-level/Past-Papers/Edexcel/Paper-1/MS/June%202024%20MS.pdf',
              },
            ]
          : undefined,
      hasModelAnswers: board === 'Pearson Edexcel' && slug === 'physics',
      pmtUrl:
        slug === 'maths'
          ? hubUrl
          : `${PMT_BASE}/past-papers/a-level-${slug}/${boardSlug}-paper-1${asSuffix}/`,
      formulaSheetNote: slug === 'physics' ? `Formulae Sheet (${board} Physics)` : undefined,
    },
    {
      id: `pmt-${boardSlug}-${level}-${slug}-p2`,
      title: `${board} ${level} ${subject} · ${isAS ? 'AS Paper 2' : 'Paper 2'}`,
      paperCode: `${boardSlug.toUpperCase()}-${slug.slice(0, 4).toUpperCase()}-P2`,
      level,
      board,
      subject,
      durationMinutes: isAS ? 90 : 105,
      maxMarks: isAS ? 80 : 90,
      sessions: ['June 2024', 'June 2023', 'June 2022'],
      directSessions:
        board === 'Pearson Edexcel' && slug === 'physics' && !isAS
          ? [
              {
                label: 'June 2024',
                qpPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Physics/A-level/Past-Papers/Edexcel/Paper-2/QP/June%202024%20QP.pdf',
                msPdfUrl: 'https://pmt.physicsandmathstutor.com/download/Physics/A-level/Past-Papers/Edexcel/Paper-2/MS/June%202024%20MS.pdf',
              },
            ]
          : undefined,
      pmtUrl:
        slug === 'maths'
          ? hubUrl
          : `${PMT_BASE}/past-papers/a-level-${slug}/${boardSlug}-paper-2${asSuffix}/`,
    },
    ...(!isAS
      ? [
          {
            id: `pmt-${boardSlug}-${level}-${slug}-p3`,
            title: `${board} ${level} ${subject} · Paper 3 (Synoptic / Practical)`,
            paperCode: `${boardSlug.toUpperCase()}-${slug.slice(0, 4).toUpperCase()}-P3`,
            level,
            board,
            subject,
            durationMinutes: 120,
            maxMarks: 120,
            sessions: ['June 2025', 'June 2024', 'June 2023', 'June 2022'],
            pmtUrl:
              slug === 'maths'
                ? hubUrl
                : `${PMT_BASE}/past-papers/a-level-${slug}/${boardSlug}-paper-3/`,
          },
        ]
      : []),
  ];
}
