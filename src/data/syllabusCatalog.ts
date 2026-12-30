import type { ExamBoard, ExamLevel, TopicDifficulty, TopicQuestion } from '../types/models';

export interface SyllabusSubtopic {
  id: string;
  code: string;
  title: string;
  summaryMarkdown: string;
  keyFormulas: string[];
  examinerTips: string[];
  questions: Array<{
    id: string;
    difficulty: TopicDifficulty;
    marks: number;
    questionMarkdown: string;
    markSchemeMarkdown: string;
    modelAnswerMarkdown: string;
  }>;
}

export interface SyllabusUnit {
  id: string;
  code: string;
  title: string;
  subtopics: SyllabusSubtopic[];
}

export interface SubjectSyllabus {
  subject: string;
  units: SyllabusUnit[];
}

const CORE_SYLLABI: Record<string, SyllabusUnit[]> = {
  Mathematics: [
    {
      id: 'math-u1',
      code: 'Unit 1',
      title: 'Algebra, Quadratics & Functions',
      subtopics: [
        {
          id: 'math-quadratics',
          code: '1.1',
          title: 'Quadratic Equations & Discriminant',
          summaryMarkdown:
            '### Conceptos clave del temario\n- **Forma general:** `ax² + bx + c = 0` con `a ≠ 0`.\n- **Completar el cuadrado:** `a(x + p)² + q` permite leer directamente el **vértice** en `(-p, q)` y el valor mínimo/máximo.\n- **Discriminante (`Δ = b² - 4ac`):**\n  - `Δ > 0`: **dos raíces reales distintas**.\n  - `Δ = 0`: **una raíz real repetida** (tangente al eje x).\n  - `Δ < 0`: **sin raíces reales**.',
          keyFormulas: ['x = (-b ± √(b² - 4ac)) / 2a', 'Δ = b² - 4ac', 'a(x + p)² + q'],
          examinerTips: [
            'En Edexcel y CAIE, muestra siempre la sustitución en b² - 4ac para asegurar la marca de método (M1).',
            'Al resolver desigualdades cuadráticas, dibuja un boceto rápido de la parábola antes de escribir el intervalo.',
          ],
          questions: [
            {
              id: 'q-math-easy',
              difficulty: 'easy',
              marks: 3,
              questionMarkdown: 'Solve the quadratic equation **2x² - 7x - 15 = 0** by factorisation. **[3 marks]**',
              markSchemeMarkdown:
                '- **M1:** Attempt to factorise into `(2x ± a)(x ± b)` where `ab = ±15`.\n- **A1:** Correct factorisation `(2x + 3)(x - 5) = 0`.\n- **A1:** Both solutions `x = -1.5` (or `-3/2`) and `x = 5`.',
              modelAnswerMarkdown:
                'Buscamos dos números que multipliquen `2 × (-15) = -30` y sumen `-7`: son `-10` y `+3`.\n\n`2x² - 10x + 3x - 15 = 0` → `2x(x - 5) + 3(x - 5) = 0` → **(2x + 3)(x - 5) = 0**.\n\nPor tanto: **x = -3/2** o **x = 5**.',
            },
            {
              id: 'q-math-med',
              difficulty: 'medium',
              marks: 4,
              questionMarkdown:
                'The equation **kx² + 4x + (k - 3) = 0** has **two distinct real roots**. Find the range of possible values for **k**. **[4 marks]**',
              markSchemeMarkdown:
                '- **M1:** Use `b² - 4ac > 0` → `4² - 4(k)(k - 3) > 0`.\n- **A1:** Simplify to `k² - 3k - 4 < 0`.\n- **M1:** Critical values `(k - 4)(k + 1) = 0` → `k = 4, -1`.\n- **A1:** Correct interior region **-1 < k < 4** (with `k ≠ 0` noted for full rigour).',
              modelAnswerMarkdown:
                '`16 - 4k² + 12k > 0` → dividimos entre `-4` (invirtiendo el signo): `k² - 3k - 4 < 0` → `(k - 4)(k + 1) < 0`.\n\nValores críticos: `-1` y `4`. Rango final: **-1 < k < 4** (con `k ≠ 0`).',
            },
            {
              id: 'q-math-hard',
              difficulty: 'hard',
              marks: 5,
              questionMarkdown:
                'Express **3x² - 12x + 17** in the form **a(x + b)² + c**, and hence find the **maximum** value of `f(x) = 20 / (3x² - 12x + 17)` and the value of `x` at which it occurs. **[5 marks]**',
              markSchemeMarkdown:
                '- **B1:** `a = 3`.\n- **M1:** `3[(x - 2)² - 4] + 17`.\n- **A1:** `3(x - 2)² + 5`.\n- **M1:** Recognise denominator is minimised at `5` when `x = 2`.\n- **A1:** Maximum value of `f(x)` is **20 / 5 = 4** at **x = 2**.',
              modelAnswerMarkdown:
                '`3x² - 12x + 17 = 3(x² - 4x) + 17 = 3[(x - 2)² - 4] + 17 = 3(x - 2)² + 5`.\n\nComo `(x - 2)² ≥ 0`, el denominador tiene un mínimo de **5** en **x = 2**.\nPor tanto, el valor **máximo** de `f(x)` es `20 / 5 =` **4** cuando **x = 2**.',
            },
          ],
        },
        {
          id: 'math-calculus',
          code: '1.2',
          title: 'Differentiation, Tangents & Stationary Points',
          summaryMarkdown:
            '### Reglas esenciales de derivación\n- **Regla de la potencia:** Si `y = axⁿ`, entonces `dy/dx = anxⁿ⁻¹`.\n- **Puntos estacionarios:** Ocurren cuando `dy/dx = 0`.\n- **Criterio de la segunda derivada:**\n  - `d²y/dx² > 0` → **Mínimo local**.\n  - `d²y/dx² < 0` → **Máximo local**.',
          keyFormulas: ['d/dx (axⁿ) = anxⁿ⁻¹', 'y - y₁ = m(x - x₁)', 'm_normal = -1 / m_tangent'],
          examinerTips: [
            'Reescribe siempre fracciones y raíces como potencias (ej. 1/x² = x⁻², √x = x¹/²) ANTES de derivar.',
            'No confundas la pendiente de la tangente con la de la normal (m₁ × m₂ = -1).',
          ],
          questions: [
            {
              id: 'q-calc-easy',
              difficulty: 'easy',
              marks: 3,
              questionMarkdown: 'Given **y = 4x³ - 6x + 5**, find **dy/dx** and the gradient at **x = 2**. **[3 marks]**',
              markSchemeMarkdown:
                '- **M1:** Differentiate at least one term correctly.\n- **A1:** `dy/dx = 12x² - 6`.\n- **A1:** Substitute `x = 2`: `12(4) - 6 = 42`.',
              modelAnswerMarkdown: '`dy/dx = 12x² - 6`. En `x = 2`: `12(2)² - 6 = 48 - 6 =` **42**.',
            },
            {
              id: 'q-calc-med',
              difficulty: 'medium',
              marks: 5,
              questionMarkdown: 'Find the coordinates and nature of the stationary points of **y = x³ - 3x² - 9x + 4**. **[5 marks]**',
              markSchemeMarkdown:
                '- **M1:** `dy/dx = 3x² - 6x - 9 = 0`.\n- **A1:** `x = 3` and `x = -1`.\n- **A1:** Coordinates `(3, -23)` and `(-1, 9)`.\n- **M1:** Evaluate `d²y/dx² = 6x - 6`.\n- **A1:** `(3, -23)` is a **minimum** (`12 > 0`) and `(-1, 9)` is a **maximum** (`-12 < 0`).',
              modelAnswerMarkdown:
                '`dy/dx = 3(x² - 2x - 3) = 3(x - 3)(x + 1) = 0` → `x = 3, -1`.\n`d²y/dx² = 6x - 6`: en `x = 3` es `+12 > 0` (**mínimo en (3, -23)**); en `x = -1` es `-12 < 0` (**máximo en (-1, 9)**).',
            },
          ],
        },
      ],
    },
  ],
  Chemistry: [
    {
      id: 'chem-u1',
      code: 'Unit 1',
      title: 'Atomic Structure, Bonding & Energetics',
      subtopics: [
        {
          id: 'chem-bonding',
          code: '1.1',
          title: 'Ionic, Covalent, Metallic & Intermolecular Forces',
          summaryMarkdown:
            '### Definiciones exactas de Mark Scheme\n- **Ionic bonding:** **Electrostatic attraction** between **oppositely charged ions**.\n- **Covalent bonding:** **Electrostatic attraction** between a **shared pair of electrons** and the **nuclei** of the bonded atoms.\n- **Metallic bonding:** **Electrostatic attraction** between **positive metal ions (cations)** and a **sea of delocalised electrons**.\n- **Hydrogen bonding:** Entre un átomo de H unido a **N, O o F** y un **par solitario** en N, O o F.',
          keyFormulas: ['ΔH = Σ(bonds broken) - Σ(bonds formed)', 'q = mcΔT'],
          examinerTips: [
            'Menciona siempre "electrostatic attraction" para ganar la marca B1 en Edexcel, AQA y CAIE.',
            'Al explicar puntos de ebullición de moléculas simples (ej. H₂O, NH₃), indica que se vencen fuerzas intermoleculares, NUNCA enlaces covalentes.',
          ],
          questions: [
            {
              id: 'q-chem-easy',
              difficulty: 'easy',
              marks: 2,
              questionMarkdown: 'Explain why **sodium chloride (NaCl)** conducts electricity when molten but not when solid. **[2 marks]**',
              markSchemeMarkdown:
                '- **B1:** In solid state, ions are held in fixed positions in a giant ionic lattice and cannot move.\n- **B1:** When molten, ions are **free to move** and carry charge.',
              modelAnswerMarkdown:
                'En estado sólido los iones están fijos en la red iónica gigante y no pueden moverse. Al fundirse, los **iones quedan libres para moverse** y conducir la corriente eléctrica.',
            },
            {
              id: 'q-chem-med',
              difficulty: 'medium',
              marks: 3,
              questionMarkdown: 'Explain why the **first ionisation energy of aluminium** is lower than that of **magnesium**. **[3 marks]**',
              markSchemeMarkdown:
                '- **B1:** Outer electron in Al is removed from a **3p subshell** whereas in Mg it is from **3s**.\n- **B1:** The 3p subshell is **higher in energy / further from the nucleus**.\n- **B1:** Greater **shielding** by the 3s electrons, so less energy is needed to remove it.',
              modelAnswerMarkdown:
                'El electrón externo del Al está en el subnivel **3p** (el del Mg en **3s**), que tiene **mayor energía** y sufre **mayor apantallamiento** por los electrones 3s, por lo que requiere menos energía para ser arrancado.',
            },
            {
              id: 'q-chem-hard',
              difficulty: 'hard',
              marks: 4,
              questionMarkdown: 'Explain why **ice is less dense than liquid water** and why water has an unexpectedly high boiling point. **[4 marks]**',
              markSchemeMarkdown:
                '- **B1:** Water molecules form **hydrogen bonds** between O lone pairs and δ+ H atoms.\n- **B1:** Hydrogen bonds are **strong intermolecular forces** requiring lots of energy to overcome (high boiling point).\n- **B1:** In ice, hydrogen bonds hold molecules in a fixed **open tetrahedral lattice**.\n- **B1:** Molecules are **further apart** than in liquid water, giving lower density.',
              modelAnswerMarkdown:
                'El agua forma **enlaces de hidrógeno** (fuerzas intermoleculares fuertes) que requieren mucha energía para vencerse, elevando su punto de ebullición. En el hielo, estos enlaces mantienen las moléculas en una **red abierta fija** con mayor separación promedio que en el líquido, reduciendo su densidad.',
            },
          ],
        },
      ],
    },
  ],
  Physics: [
    {
      id: 'phys-u1',
      code: 'Unit 1',
      title: 'Mechanics, SUVAT & Fields',
      subtopics: [
        {
          id: 'phys-suvat-fields',
          code: '1.1',
          title: 'Newton’s Laws, SUVAT & Gravitational Fields',
          summaryMarkdown:
            '### Ecuaciones de cinemática (aceleración constante)\n- `v = u + at`\n- `s = ut + ½at²`\n- `v² = u² + 2as`\n\n### Campos Gravitatorios\n- **Ley de Newton:** `F = GMm / r²`.\n- **Intensidad de campo:** `g = GM / r²`.\n- **Órbita geoestacionaria:** Periodo = **24 h**, sobre el **ecuador**, sentido **oeste → este**.',
          keyFormulas: ['v² = u² + 2as', 'F = ma', 'F = GMm / r²', 'g = GM / r²'],
          examinerTips: [
            'Indica siempre la dirección positiva elegida antes de sustituir en SUVAT.',
            'Redondea el resultado final al número correcto de cifras significativas (normalmente 2 o 3 s.f.) e incluye unidades SI.',
          ],
          questions: [
            {
              id: 'q-phys-easy',
              difficulty: 'easy',
              marks: 3,
              questionMarkdown: 'A car accelerates uniformly from **4.0 m s⁻¹** to **22 m s⁻¹** over a distance of **65 m**. Calculate its acceleration. **[3 marks]**',
              markSchemeMarkdown:
                '- **M1:** Select `v² = u² + 2as`.\n- **M1:** `22² = 4.0² + 2(a)(65)` → `484 - 16 = 130a`.\n- **A1:** `a = 3.6 m s⁻²` (2 s.f.).',
              modelAnswerMarkdown: '`a = (22² - 4.0²) / (2 × 65) = 468 / 130 =` **3.6 m s⁻²**.',
            },
            {
              id: 'q-phys-hard',
              difficulty: 'hard',
              marks: 4,
              questionMarkdown: 'Derive Kepler’s Third Law **T² ∝ r³** for a satellite of mass `m` in a circular orbit of radius `r` around a planet of mass `M`. **[4 marks]**',
              markSchemeMarkdown:
                '- **B1:** Equate gravitational force to centripetal force: `GMm / r² = mv² / r` (or `mω²r`).\n- **B1:** Substitute `v = 2πr / T` (or `ω = 2π / T`).\n- **M1:** Rearrange to `T² = (4π² / GM) r³`.\n- **A1:** State that `4π² / GM` is constant, hence **T² ∝ r³**.',
              modelAnswerMarkdown:
                'Igualando fuerza gravitatoria y centrípeta: `GMm / r² = m(2πr / T)² / r` → `GM / r² = 4π²r / T²` → **`T² = (4π² / GM) r³`**. Como `4π² / GM` es constante, **T² ∝ r³**.',
            },
          ],
        },
      ],
    },
  ],
  Biology: [
    {
      id: 'bio-u1',
      code: 'Unit 1',
      title: 'Enzymes, Membranes & Photosynthesis',
      subtopics: [
        {
          id: 'bio-enzymes',
          code: '1.1',
          title: 'Enzymes, Active Site & Denaturation',
          summaryMarkdown:
            '### Claves del Mark Scheme en Enzimas\n- Las enzimas son **catalizadores biológicos** proteicos que reducen la **energía de activación**.\n- **Modelo Induced Fit:** El **sitio activo** es complementario al sustrato y se ajusta ligeramente formando un **complejo enzima-sustrato (ES)**.\n- **Desnaturalización:** Por encima de la temperatura óptima se rompen los **enlaces de hidrógeno / iónicos** de la **estructura terciaria**, cambiando la forma del **sitio activo** (ya no es complementario al sustrato).',
          keyFormulas: ['E + S ⇌ ES → E + P', 'Rate = 1 / time'],
          examinerTips: [
            'NUNCA digas que una enzima "muere" (dies) con el calor: las enzimas no están vivas, se **desnaturalizan (denature)**.',
            'Menciona siempre "fewer enzyme-substrate complexes formed per unit time" para asegurar todas las marcas.',
          ],
          questions: [
            {
              id: 'q-bio-med',
              difficulty: 'medium',
              marks: 4,
              questionMarkdown: 'Explain why increasing temperature above the optimum reduces the rate of an enzyme-controlled reaction. **[4 marks]**',
              markSchemeMarkdown:
                '- **B1:** Higher kinetic energy causes atoms in the enzyme to vibrate more.\n- **B1:** **Hydrogen / ionic bonds** maintaining the **tertiary structure** break.\n- **B1:** The **active site changes shape** (enzyme is **denatured**) and is no longer complementary to the substrate.\n- **B1:** **Fewer enzyme-substrate complexes** are formed per unit time.',
              modelAnswerMarkdown:
                'Al superar la temperatura óptima, la mayor vibración rompe los **enlaces de hidrógeno** que mantienen la **estructura terciaria**, alterando la forma del **sitio activo** (**desnaturalización**). El sustrato ya no es complementario y se forman **menos complejos enzima-sustrato** por unidad de tiempo.',
            },
          ],
        },
      ],
    },
  ],
};

export function getSyllabusForSubject(
  subject: string,
  level: ExamLevel,
  board: ExamBoard
): SyllabusUnit[] {
  const exact = CORE_SYLLABI[subject];
  if (exact) return exact;

  // Dynamic structured syllabus for any other subject (Economics, Computer Science, Psychology, etc.)
  return [
    {
      id: `${subject.toLowerCase()}-u1`,
      code: 'Unit 1',
      title: `${subject} — Core Foundations (${board} ${level})`,
      subtopics: [
        {
          id: `${subject.toLowerCase()}-t1`,
          code: '1.1',
          title: `Core Concepts & Key Definitions (${subject})`,
          summaryMarkdown: `### Temario oficial ${board} ${level} — ${subject}\nPulsa **✨ Generar Apunte Completo con IA** para crear apuntes detallados alineados al temario oficial de **${board} ${level}** con definiciones del Mark Scheme, ejemplos resueltos y *Examiner Tips*.`,
          keyFormulas: [`${board} · ${level}`],
          examinerTips: [
            `Alinea cada definición con las palabras clave (command words) de ${board}.`,
            'Practica preguntas Easy → Medium → Hard antes de hacer past papers completos.',
          ],
          questions: [
            {
              id: `q-${subject.toLowerCase()}-1`,
              difficulty: 'medium',
              marks: 4,
              questionMarkdown: `Outline two key principles from Unit 1 of **${board} ${level} ${subject}** and apply them to an exam-style scenario. **[4 marks]**`,
              markSchemeMarkdown:
                '- **B1 + B1:** Two accurate definitions/principles using official syllabus terminology.\n- **A1 + A1:** Clear application linked directly to the context given.',
              modelAnswerMarkdown:
                'Incluye primero las 2 definiciones oficiales con vocabulario técnico y después aplícalas explícitamente al caso planteado para obtener las 4 marcas completas.',
            },
          ],
        },
      ],
    },
  ];
}

export function buildTopicQuestionsPrompt(
  level: ExamLevel,
  board: ExamBoard,
  subject: string,
  topic: string,
  difficulty: TopicDifficulty,
  targetLanguage: string
): string {
  const diffLabel = difficulty === 'easy' ? 'Easy (Foundational)' : difficulty === 'medium' ? 'Medium (Exam Standard)' : 'Hard (A* / Grade 9 Challenge)';
  return `Crea 2 preguntas tipo examen oficial de **${board} ${level} ${subject}** sobre el tema **${topic}** con dificultad **${diffLabel}**, en **${targetLanguage}**.
Devuelve ÚNICAMENTE un JSON válido (sin texto adicional) con este formato:
[{"marks": 4, "questionMarkdown": "...", "markSchemeMarkdown": "- **M1:** ...\\n- **A1:** ...", "modelAnswerMarkdown": "..."}]`;
}

export function toTopicQuestionModel(
  raw: {
    id: string;
    difficulty: TopicDifficulty;
    marks: number;
    questionMarkdown: string;
    markSchemeMarkdown: string;
    modelAnswerMarkdown: string;
  },
  meta: { level: ExamLevel; board: ExamBoard; subject: string; unit: string; topic: string }
): TopicQuestion {
  return { ...raw, ...meta };
}
