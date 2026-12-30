import { useState } from 'react';
import {
  Calculator,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  ScanText,
  Send,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { AISettings, AISource, Flashcard, Language } from '../../types/models';
import { resolveAiLanguageLabel, t } from '../../i18n/translations';
import { callAIWithMeta, generateFlashcardsWithAI, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView, markdownToPlainText } from '../common/MarkdownView';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  sources?: AISource[];
}

interface AIPanelProps {
  lang: Language;
  customAiLanguage?: string;
  aiSettings: AISettings;
  onClose: () => void;
  onOpenSettings: () => void;
  onCaptureContext: () => Promise<{ text: string; imageDataUrl: string }>;
  onInsertTextToPage: (text: string) => void;
  onCreateDeckFromCards: (cards: Array<Pick<Flashcard, 'frontText' | 'backText'>>) => void;
}

export function AIPanel({
  lang,
  customAiLanguage,
  aiSettings,
  onClose,
  onOpenSettings,
  onCaptureContext,
  onInsertTextToPage,
  onCreateDeckFromCards,
}: AIPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [webSearch, setWebSearch] = useState(true);
  const [includePage, setIncludePage] = useState(true);

  const keyReady = hasActiveAIKey(aiSettings);
  const targetLanguage = resolveAiLanguageLabel(lang, customAiLanguage);

  const runPrompt = async (userPrompt: string, asCards = false, forcePage = false) => {
    if (!keyReady) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: t(lang, 'aiNoKeyHint') },
      ]);
      return;
    }
    setLoading(true);
    const historySnapshot = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((m) => [...m, { role: 'user', text: userPrompt }]);
    try {
      const shouldCapture = forcePage || includePage || asCards;
      const ctx = shouldCapture ? await onCaptureContext() : { text: '', imageDataUrl: '' };
      if (asCards) {
        const cards = await generateFlashcardsWithAI(aiSettings, ctx.text, ctx.imageDataUrl);
        onCreateDeckFromCards(cards);
        setMessages((m) => [
          ...m,
          { role: 'assistant', text: `**¡Listo!** Se crearon **${cards.length} flashcards** en Sets de Estudio.` },
        ]);
      } else {
        const reply = await callAIWithMeta(aiSettings, {
          prompt: userPrompt,
          contextText: shouldCapture ? ctx.text : undefined,
          imageDataUrl: shouldCapture ? ctx.imageDataUrl : undefined,
          enableWebSearch: webSearch,
          targetLanguage,
          history: historySnapshot,
        });
        setMessages((m) => [
          ...m,
          { role: 'assistant', text: reply.text, sources: reply.sources },
        ]);
      }
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: `Error: ${err instanceof Error ? err.message : String(err)}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside className="side-drawer right" aria-label={t(lang, 'aiTitle')}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} style={{ color: '#7C3AED' }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 800 }}>{t(lang, 'aiTitle')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
              {keyReady
                ? `${aiSettings.provider.toUpperCase()} · ${aiSettings.provider === 'gemini' ? aiSettings.geminiModel : aiSettings.openaiModel}`
                : 'BYOK Local · IGCSE / AS / A-Level'}
            </div>
          </div>
        </div>
        <button type="button" className="tab-close-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>

      {/* Mode toggles: Web Search + Current Page */}
      <div style={{ display: 'flex', gap: 6, padding: '8px 12px', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="pencil-badge"
          aria-pressed={webSearch}
          onClick={() => setWebSearch((v) => !v)}
          title="Permite a la IA buscar en internet información actualizada, temarios y mark schemes"
        >
          <Globe size={13} aria-hidden="true" />
          <span>{t(lang, 'aiWebSearch')}</span>
        </button>
        <button
          type="button"
          className="pencil-badge"
          aria-pressed={includePage}
          onClick={() => setIncludePage((v) => !v)}
          title="Incluye la hoja actual como contexto (apágalo para preguntas generales sin leer la hoja)"
        >
          <FileText size={13} aria-hidden="true" />
          <span>{t(lang, 'aiIncludePage')}</span>
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!keyReady && (
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--accent-soft)', border: '1px solid var(--accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>{t(lang, 'aiNoKeyTitle')}</strong>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.4, color: 'var(--text-secondary)' }}>
              {t(lang, 'aiNoKeyHint')}
            </p>
            <button type="button" className="btn-primary" style={{ alignSelf: 'flex-start', minHeight: 32, fontSize: 12 }} onClick={onOpenSettings}>
              <Settings size={14} /> {t(lang, 'aiOpenSettings')}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }} disabled={loading} onClick={() => runPrompt('Resume de forma clara y estructurada con negritas todo el contenido de esta página (incluyendo escritura a mano).', false, true)}>
            <FileText size={13} /> {t(lang, 'aiQuickSummarize')}
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }} disabled={loading} onClick={() => runPrompt('Transcribe exactamente todo el texto manuscrito e impreso visible en esta página.', false, true)}>
            <ScanText size={13} /> {t(lang, 'aiQuickOCR')}
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }} disabled={loading} onClick={() => runPrompt('Identifica cualquier ecuación o problema matemático escrito en la página y resuélvelo paso a paso al estilo Mark Scheme (M1/A1).', false, true)}>
            <Calculator size={13} /> {t(lang, 'aiQuickMath')}
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }} disabled={loading} onClick={() => runPrompt('Reescribe y mejora la claridad, estructura y vocabulario técnico IGCSE/A-Level de los apuntes de esta página.', false, true)}>
            <Wand2 size={13} /> {t(lang, 'aiQuickImprove')}
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }} disabled={loading} onClick={() => runPrompt('Generar flashcards', true, true)}>
            <Layers size={13} /> {t(lang, 'aiQuickCards')}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          {messages.map((m, i) => (
            <div
              key={i}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                fontSize: 13,
                lineHeight: 1.5,
                alignSelf: m.role === 'user' ? 'flex-end' : 'stretch',
                background: m.role === 'user' ? 'var(--accent)' : 'var(--bg-surface)',
                color: m.role === 'user' ? 'var(--accent-contrast)' : 'var(--text-primary)',
                border: m.role === 'assistant' ? '1px solid var(--border-subtle)' : 'none',
              }}
            >
              {m.role === 'assistant' ? (
                <MarkdownView content={m.text} />
              ) : (
                <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
              )}

              {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                  {m.sources.slice(0, 5).map((src, si) => (
                    <a
                      key={si}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="source-chip"
                    >
                      <Globe size={11} aria-hidden="true" />
                      <span>{src.title.slice(0, 32)}</span>
                      <ExternalLink size={10} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}

              {m.role === 'assistant' && m.text.length > 0 && !m.text.startsWith('Error:') && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 26, fontSize: 11.5, padding: '0 8px', color: 'var(--accent)' }}
                    onClick={() => onInsertTextToPage(markdownToPlainText(m.text))}
                  >
                    + Insertar en página
                  </button>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              {t(lang, 'aiThinking')}
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const q = prompt.trim();
          if (!q || loading) return;
          setPrompt('');
          runPrompt(q);
        }}
        style={{ display: 'flex', gap: 6, padding: 10, borderTop: '1px solid var(--border-subtle)' }}
      >
        <input
          id="ai-prompt-input"
          name="aiPrompt"
          type="text"
          className="field-input"
          placeholder={t(lang, 'aiPromptPlaceholder')}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          style={{ flex: 1, fontSize: 13 }}
        />
        <button type="submit" className="btn-primary" disabled={loading} aria-label={t(lang, 'aiSend')} style={{ minHeight: 36, padding: '0 12px' }}>
          <Send size={15} />
        </button>
      </form>
    </aside>
  );
}
