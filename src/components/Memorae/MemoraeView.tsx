import { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Circle,
  Download,
  Mic,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  MemoryBubble,
  ReminderItem,
  StickyColor,
  StudyPlan,
} from '../../types/models';
import { generateIcsCalendar, parseNaturalReminder } from '../../engine/memoraeEngine';
import { triggerBlobDownload } from '../../engine/pdfService';

interface MemoraeViewProps {
  reminders: ReminderItem[];
  bubbles: MemoryBubble[];
  studyPlans: StudyPlan[];
  onSaveReminder: (item: ReminderItem) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onSaveBubble: (bubble: MemoryBubble) => Promise<void>;
  onDeleteBubble: (id: string) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onNotify: (msg: string) => void;
}

type BoardFilter = 'today' | 'upcoming' | 'mock-exam' | 'recurring' | 'completed';

const BUBBLE_COLORS: Record<StickyColor, string> = {
  yellow: 'rgba(254, 240, 138, 0.45)',
  blue: 'rgba(186, 230, 253, 0.45)',
  green: 'rgba(187, 247, 208, 0.45)',
  pink: 'rgba(251, 207, 232, 0.45)',
  purple: 'rgba(221, 214, 254, 0.45)',
};

export function MemoraeView({
  reminders,
  bubbles,
  studyPlans,
  onSaveReminder,
  onDeleteReminder,
  onSaveBubble,
  onDeleteBubble,
  onOpenDocument,
  onNotify,
}: MemoraeViewProps) {
  const [quickText, setQuickText] = useState('');
  const [board, setBoard] = useState<BoardFilter>('today');
  const [listening, setListening] = useState(false);
  const [bubbleText, setBubbleText] = useState('');
  const [bubbleSearch, setBubbleSearch] = useState('');

  const now = Date.now();
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const endOfTodayMs = endOfToday.getTime();

  const stats = useMemo(() => {
    const active = reminders.filter((r) => !r.completed);
    const todayCount = active.filter((r) => r.dueAt <= endOfTodayMs).length;
    const mockCount = active.filter((r) => r.category === 'mock-exam').length;
    const doneCount = reminders.filter((r) => r.completed).length;
    const nearestPlan = [...studyPlans]
      .filter((p) => p.examDateISO)
      .sort((a, b) => a.examDateISO.localeCompare(b.examDateISO))[0];
    const daysToExam = nearestPlan
      ? Math.max(0, Math.ceil((new Date(`${nearestPlan.examDateISO}T00:00:00`).getTime() - now) / 86400000))
      : null;
    return { todayCount, mockCount, doneCount, daysToExam, nearestPlan };
  }, [reminders, studyPlans, endOfTodayMs, now]);

  const filteredReminders = useMemo(() => {
    const sorted = [...reminders].sort((a, b) => a.dueAt - b.dueAt);
    switch (board) {
      case 'today':
        return sorted.filter((r) => !r.completed && r.dueAt <= endOfTodayMs);
      case 'upcoming':
        return sorted.filter((r) => !r.completed);
      case 'mock-exam':
        return sorted.filter((r) => !r.completed && r.category === 'mock-exam');
      case 'recurring':
        return sorted.filter((r) => !r.completed && r.recurrence !== 'none');
      case 'completed':
        return sorted.filter((r) => r.completed);
    }
  }, [reminders, board, endOfTodayMs]);

  const filteredBubbles = useMemo(() => {
    const q = bubbleSearch.trim().toLowerCase();
    return bubbles
      .filter((b) => !q || b.content.toLowerCase().includes(q) || b.tags.some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [bubbles, bubbleSearch]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickText.trim();
    if (!raw) return;
    const parsed = parseNaturalReminder(raw, Date.now());
    const item: ReminderItem = {
      id: uuidv4(),
      title: parsed.title,
      dueAt: parsed.dueAt,
      recurrence: parsed.recurrence,
      priority: parsed.priority,
      category: parsed.category,
      completed: false,
      createdAt: Date.now(),
    };
    await onSaveReminder(item);
    setQuickText('');
    setBoard(item.dueAt <= endOfTodayMs ? 'today' : 'upcoming');
    onNotify(`🔔 Recordatorio programado para ${new Date(item.dueAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`);
  };

  const handleVoiceCapture = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify('Dictado de voz no disponible en este navegador; escribe tu recordatorio arriba.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = document.documentElement.lang || 'es-ES';
    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) setQuickText(transcript);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') {
      onNotify('Las notificaciones web no están disponibles en este navegador.');
      return;
    }
    const perm = await Notification.requestPermission();
    onNotify(perm === 'granted' ? '🔔 Alertas del navegador activadas.' : 'Permiso de notificaciones denegado.');
  };

  const handleExportIcs = () => {
    const ics = generateIcsCalendar(reminders);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    triggerBlobDownload(blob, `maria-memorae-${new Date().toISOString().slice(0, 10)}.ics`);
    onNotify('📅 Calendario .ics descargado (ábrelo con Apple Calendar, Google Calendar u Outlook).');
  };

  const handleAddBubble = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bubbleText.trim()) return;
    const colors: StickyColor[] = ['yellow', 'blue', 'green', 'pink', 'purple'];
    const bubble: MemoryBubble = {
      id: uuidv4(),
      content: bubbleText.trim(),
      tags: ['Memoria'],
      color: colors[bubbles.length % colors.length],
      createdAt: Date.now(),
    };
    await onSaveBubble(bubble);
    setBubbleText('');
    onNotify('💭 Burbuja de memoria guardada.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Daily Briefing Banner */}
      <section
        className="hub-card"
        style={{
          background: 'linear-gradient(135deg, var(--accent-soft), var(--bg-surface))',
          borderColor: 'var(--accent)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            ✨ Resumen Diario · Memorae
          </div>
          <h2 style={{ margin: '4px 0', fontSize: 18, fontWeight: 800 }}>
            Tienes {stats.todayCount} pendientes para hoy y {stats.mockCount} exámenes de prueba programados
          </h2>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {stats.daysToExam !== null && stats.nearestPlan
              ? `⏳ Faltan ${stats.daysToExam} días para tu examen de "${stats.nearestPlan.title}" (${stats.nearestPlan.examDateISO}).`
              : 'Crea un Plan de Estudio para ver tu cuenta regresiva oficial aquí.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" style={{ minHeight: 34, fontSize: 12.5 }} onClick={handleEnableNotifications}>
            <Bell size={14} /> Activar Alertas
          </button>
          <button type="button" className="btn-primary" style={{ minHeight: 34, fontSize: 12.5 }} onClick={handleExportIcs}>
            <Download size={14} /> Exportar Calendario (.ics)
          </button>
        </div>
      </section>

      {/* Natural Language Quick Capture */}
      <form onSubmit={handleQuickAdd} className="hub-card" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Sparkles size={18} style={{ color: '#7C3AED', flexShrink: 0 }} />
        <input
          id="memorae-quick-input"
          type="text"
          className="field-input"
          style={{ flex: '1 1 280px' }}
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder='Escribe como hablas: "Recuérdame mañana a las 18:00 hacer el mock de Biología IGCSE"'
        />
        <button
          type="button"
          className={listening ? 'btn-danger' : 'btn-secondary'}
          onClick={handleVoiceCapture}
          title="Dictar recordatorio por voz"
          style={{ minHeight: 38 }}
        >
          <Mic size={15} />
        </button>
        <button type="submit" className="btn-primary" style={{ minHeight: 38 }}>
          <Plus size={15} /> Recordar
        </button>
      </form>

      {/* Board Tabs */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(
          [
            { id: 'today', label: `Hoy (${stats.todayCount})` },
            { id: 'upcoming', label: `Todos los pendientes (${reminders.filter((r) => !r.completed).length})` },
            { id: 'mock-exam', label: `Exámenes de prueba (${stats.mockCount})` },
            { id: 'recurring', label: 'Recurrentes' },
            { id: 'completed', label: `Completados (${stats.doneCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="pencil-badge"
            aria-pressed={board === tab.id}
            onClick={() => setBoard(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Reminders List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filteredReminders.map((r) => {
          const isOverdue = !r.completed && r.dueAt < now;
          return (
            <div
              key={r.id}
              className="hub-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                borderColor: isOverdue ? 'var(--danger)' : undefined,
                opacity: r.completed ? 0.65 : 1,
              }}
            >
              <button
                type="button"
                className="tab-close-btn"
                onClick={() =>
                  onSaveReminder({
                    ...r,
                    completed: !r.completed,
                    completedAt: !r.completed ? Date.now() : null,
                  })
                }
                aria-label={r.completed ? 'Marcar pendiente' : 'Completar recordatorio'}
              >
                {r.completed ? <CheckCircle2 size={20} style={{ color: '#16A34A' }} /> : <Circle size={20} />}
              </button>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14, textDecoration: r.completed ? 'line-through' : 'none' }}>
                    {r.title}
                  </strong>
                  <span className="badge-pill" style={{ background: r.category === 'mock-exam' ? 'rgba(220,38,38,0.14)' : 'var(--accent-soft)', color: r.category === 'mock-exam' ? '#B91C1C' : 'var(--accent)' }}>
                    {r.category}
                  </span>
                  {r.recurrence !== 'none' && (
                    <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                      <Repeat size={10} /> {r.recurrence}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: isOverdue ? 'var(--danger)' : 'var(--text-secondary)', marginTop: 2 }}>
                  🕒 {new Date(r.dueAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  {r.subject ? ` · ${r.subject}` : ''}
                </div>
                {r.notes && (
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>{r.notes}</div>
                )}
              </div>

              {r.linkedDocId && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 30, fontSize: 12 }}
                  onClick={() => onOpenDocument(r.linkedDocId!)}
                >
                  Abrir examen
                </button>
              )}

              <button
                type="button"
                className="tab-close-btn"
                onClick={() => onDeleteReminder(r.id)}
                aria-label="Eliminar recordatorio"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}

        {filteredReminders.length === 0 && (
          <div className="empty-state" style={{ padding: '24px 16px' }}>
            <CalendarClock size={30} style={{ opacity: 0.45 }} />
            <p style={{ margin: 0 }}>Sin recordatorios en esta vista. Escribe arriba en lenguaje natural para crear uno.</p>
          </div>
        )}
      </div>

      {/* Memory Bubbles */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800 }}>💭 Burbujas de Memoria (Fórmulas, Tips y Enlaces)</h3>
          <input
            type="search"
            className="search-input"
            style={{ maxWidth: 240 }}
            value={bubbleSearch}
            onChange={(e) => setBubbleSearch(e.target.value)}
            placeholder="Buscar en tus memorias..."
          />
        </div>

        <form onSubmit={handleAddBubble} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            className="field-input"
            style={{ flex: 1 }}
            value={bubbleText}
            onChange={(e) => setBubbleText(e.target.value)}
            placeholder="Guarda una fórmula, regla del Mark Scheme o recordatorio rápido..."
          />
          <button type="submit" className="btn-secondary">Guardar burbuja</button>
        </form>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
          {filteredBubbles.map((b) => (
            <div
              key={b.id}
              className="hub-card"
              style={{ background: BUBBLE_COLORS[b.color] ?? 'var(--bg-surface)', position: 'relative' }}
            >
              <p style={{ margin: '0 24px 6px 0', fontSize: 13, lineHeight: 1.45 }}>{b.content}</p>
              <button
                type="button"
                className="tab-close-btn"
                style={{ position: 'absolute', top: 8, right: 8 }}
                onClick={() => onDeleteBubble(b.id)}
                aria-label="Eliminar burbuja"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
