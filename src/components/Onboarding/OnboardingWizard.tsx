import { useState } from 'react';
import { ArrowLeft, ArrowRight, Award, BookOpen, Check, GraduationCap, Plus, Sparkles } from 'lucide-react';
import type { ExamBoard, ExamLevel, Language, StudentProfile } from '../../types/models';
import { LANGUAGE_OPTIONS } from '../../i18n/translations';

const LEVEL_CARDS: Array<{ id: ExamLevel; title: string; subtitle: string; badge: string }> = [
  {
    id: 'IGCSE',
    title: 'IGCSE / GCSE',
    subtitle: 'Edexcel IGCSE, Cambridge 0580/0620/0625/0610, AQA & OCR GCSE.',
    badge: '14–16 años',
  },
  {
    id: 'AS',
    title: 'AS Level',
    subtitle: 'Primer año de Sixth Form / International AS (Edexcel IAL, Cambridge 9701/9702/9709).',
    badge: 'Año 12',
  },
  {
    id: 'A-Level',
    title: 'A-Level Completo',
    subtitle: 'Preparación completa A2 / Full A-Level (Edexcel, CAIE, AQA, OCR, Eduqas).',
    badge: 'Año 13',
  },
];

const BOARD_CARDS: Array<{ id: ExamBoard; label: string; desc: string }> = [
  { id: 'Pearson Edexcel', label: 'Pearson Edexcel', desc: 'GCSE, IGCSE, UK A-Level & International A-Level (IAL)' },
  { id: 'Cambridge (CAIE)', label: 'Cambridge (CAIE)', desc: 'IGCSE (0580, 0610, 0620, 0625) & International AS/A-Level' },
  { id: 'AQA', label: 'AQA', desc: 'GCSE & A-Level UK specifications' },
  { id: 'OCR', label: 'OCR (A / B MEI)', desc: 'OCR Gateway, Twenty First Century & A-Level A/B' },
  { id: 'OxfordAQA', label: 'OxfordAQA', desc: 'International GCSE & International AS/A-Level' },
  { id: 'WJEC / Eduqas', label: 'WJEC / Eduqas', desc: 'GCSE & A-Level specifications' },
  { id: 'IB', label: 'IB Diploma', desc: 'SL & HL International Baccalaureate' },
];

const PRESET_SUBJECTS = [
  'Mathematics',
  'Further Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Computer Science',
  'Psychology',
  'Business',
  'Geography',
  'History',
  'English Literature',
];

interface OnboardingWizardProps {
  initialProfile?: StudentProfile;
  initialLanguage: Language;
  isEditing?: boolean;
  onComplete: (profile: StudentProfile, language: Language) => void;
  onCancel?: () => void;
}

export function OnboardingWizard({
  initialProfile,
  initialLanguage,
  isEditing = false,
  onComplete,
  onCancel,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [level, setLevel] = useState<ExamLevel>(initialProfile?.level ?? 'IGCSE');
  const [board, setBoard] = useState<ExamBoard>(initialProfile?.board ?? 'Pearson Edexcel');
  const [subjects, setSubjects] = useState<string[]>(
    initialProfile?.subjects?.length ? initialProfile.subjects : ['Mathematics', 'Chemistry', 'Physics']
  );
  const [customSubject, setCustomSubject] = useState('');
  const [language, setLanguage] = useState<Language>(initialLanguage);

  const toggleSubject = (s: string) => {
    setSubjects((prev) =>
      prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s]
    );
  };

  const addCustomSubject = () => {
    const clean = customSubject.trim();
    if (!clean) return;
    if (!subjects.includes(clean)) setSubjects((prev) => [...prev, clean]);
    setCustomSubject('');
  };

  const handleFinish = () => {
    onComplete(
      {
        onboardingCompleted: true,
        level,
        board,
        subjects: subjects.length ? subjects : ['Mathematics'],
      },
      language
    );
  };

  return (
    <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="onboarding-card">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="./icons/icon-192.png" alt="MARIA APP" style={{ width: 40, height: 40, borderRadius: 10 }} />
            <div>
              <h1 id="onboarding-title" style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                {isEditing ? 'Cambiar perfil de examen' : 'Bienvenida a MARIA APP'}
              </h1>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Paso {step} de 3 · Personaliza tu temario Save My Exams, PMT y exámenes
              </div>
            </div>
          </div>
          {isEditing && onCancel && (
            <button type="button" className="btn-ghost" onClick={onCancel}>
              Cancelar
            </button>
          )}
        </div>

        {/* Step progress pills */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                height: 5,
                borderRadius: 99,
                background: n <= step ? 'var(--accent)' : 'var(--bg-muted)',
                transition: 'background 0.2s ease',
              }}
            />
          ))}
        </div>

        {/* STEP 1: LEVEL */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <GraduationCap size={20} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>
                ¿Qué titulación estás preparando?
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              {LEVEL_CARDS.map((c) => {
                const selected = level === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setLevel(c.id)}
                    className="onboarding-choice"
                    data-selected={selected ? 'true' : 'false'}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <span className="badge-pill">{c.badge}</span>
                      {selected && <Check size={16} style={{ color: 'var(--accent)' }} />}
                    </div>
                    <strong style={{ fontSize: 16, marginTop: 6 }}>{c.title}</strong>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{c.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: EXAM BOARD (PMT / SaveMyExams style) */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={20} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>
                ¿Qué tipo de examen / junta (Exam Board) vas a tomar?
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
              {BOARD_CARDS.map((b) => {
                const selected = board === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setBoard(b.id)}
                    className="onboarding-choice"
                    data-selected={selected ? 'true' : 'false'}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <strong style={{ fontSize: 14.5 }}>{b.label}</strong>
                      {selected && <Check size={16} style={{ color: 'var(--accent)' }} />}
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.35 }}>{b.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: SUBJECTS & LANGUAGE */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <BookOpen size={20} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>
                Elige tus asignaturas ({level} · {board})
              </h2>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {Array.from(new Set([...PRESET_SUBJECTS, ...subjects])).map((subj) => {
                const active = subjects.includes(subj);
                return (
                  <button
                    key={subj}
                    type="button"
                    className="pencil-badge"
                    aria-pressed={active}
                    onClick={() => toggleSubject(subj)}
                    style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }}
                  >
                    {active && <Check size={13} />}
                    <span>{subj}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="field-input"
                style={{ flex: 1 }}
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomSubject();
                  }
                }}
                placeholder="Añadir otra asignatura (ej. Spanish, Accounting, Law...)"
              />
              <button type="button" className="btn-secondary" onClick={addCustomSubject}>
                <Plus size={14} /> Añadir
              </button>
            </div>

            <label className="field-label">
              <span>Idioma preferido de la app</span>
              <select
                className="field-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName} ({opt.englishName})
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Footer navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
          {step > 1 ? (
            <button type="button" className="btn-secondary" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>
              <ArrowLeft size={15} /> Atrás
            </button>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
              Podrás cambiar esto luego en Ajustes
            </div>
          )}

          {step < 3 ? (
            <button type="button" className="btn-primary" onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}>
              <span>Siguiente</span> <ArrowRight size={15} />
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={handleFinish}>
              <Sparkles size={15} /> <span>Empezar con {level} · {board}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
