import { useEffect, useRef, useState } from 'react';
import { FilePlus2, Mic, Play, Sparkles, Square, Trash2, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { AISettings, AudioClip, Language } from '../../types/models';
import { resolveAiLanguageLabel, t } from '../../i18n/translations';
import { db } from '../../db/database';
import { analyzeAudioStudyPack, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView, markdownToPlainText } from '../common/MarkdownView';

interface AudioRecorderBarProps {
  lang: Language;
  customAiLanguage?: string;
  documentId: string;
  activePageId: string;
  pageNumber: number;
  clips: AudioClip[];
  aiSettings: AISettings;
  onClipsChanged: () => void;
  onInsertTextToPage?: (text: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function getSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      // ignore
    }
  }
  return '';
}

export function AudioRecorderBar({
  lang,
  customAiLanguage,
  documentId,
  activePageId,
  pageNumber,
  clips,
  aiSettings,
  onClipsChanged,
  onInsertTextToPage,
  onClose,
  onNotify,
}: AudioRecorderBarProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const autoAnalyzeRef = useRef(autoAnalyze);
  autoAnalyzeRef.current = autoAnalyze;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (playingUrl) URL.revokeObjectURL(playingUrl);
    };
  }, [playingUrl]);

  const analyzeClip = async (clip: AudioClip) => {
    if (!hasActiveAIKey(aiSettings) || aiSettings.provider !== 'gemini') {
      onNotify('Configura una API Key de Google Gemini en Ajustes → IA para generar transcripción, resumen, esquema e ideas clave.');
      return;
    }
    setAnalyzingId(clip.id);
    try {
      const rec = await db.blobs.get(clip.blobId);
      if (!rec) return;
      const bytes = new Uint8Array(rec.data);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const b64 = btoa(bin);
      const targetLanguage = resolveAiLanguageLabel(lang, customAiLanguage);
      const pack = await analyzeAudioStudyPack(aiSettings, b64, clip.mimeType, targetLanguage);
      await db.audioClips.update(clip.id, {
        transcript: pack.transcript,
        summary: pack.summary,
        outline: pack.outline,
        keyIdeas: pack.keyIdeas,
        studyPackMarkdown: pack.studyPackMarkdown,
      });
      onClipsChanged();
      onNotify('Paquete de estudio generado: Transcripción, Resumen, Esquema e Ideas clave.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al analizar audio');
    } finally {
      setAnalyzingId(null);
    }
  };

  const startRec = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        onNotify('Grabación de audio no disponible en este navegador.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMime();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const finalMime = rec.mimeType || mimeType || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const arrayBuf = await blob.arrayBuffer();
        const blobId = uuidv4();
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        await db.blobs.put({ id: blobId, mimeType: finalMime, data: arrayBuf });
        const clip: AudioClip = {
          id: uuidv4(),
          documentId,
          pageId: activePageId,
          title: `Audio pág. ${pageNumber} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
          blobId,
          mimeType: finalMime,
          durationSec,
          createdAt: Date.now(),
        };
        await db.audioClips.put(clip);
        onClipsChanged();
        onNotify('Audio guardado en esta página.');

        if (autoAnalyzeRef.current && hasActiveAIKey(aiSettings) && aiSettings.provider === 'gemini') {
          await analyzeClip(clip);
        }
      };
      startTimeRef.current = Date.now();
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed(Math.round((Date.now() - startTimeRef.current) / 1000));
      }, 500);
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      onNotify('Permiso de micrófono denegado en el navegador.');
    }
  };

  const stopRec = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    recorderRef.current?.stop();
    setRecording(false);
  };

  const playClip = async (clip: AudioClip) => {
    const rec = await db.blobs.get(clip.blobId);
    if (!rec) return;
    if (playingUrl) URL.revokeObjectURL(playingUrl);
    const url = URL.createObjectURL(new Blob([rec.data], { type: rec.mimeType }));
    setPlayingUrl(url);
  };

  const deleteClip = async (clip: AudioClip) => {
    await db.blobs.delete(clip.blobId);
    await db.audioClips.delete(clip.id);
    onClipsChanged();
  };

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 14px',
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        zIndex: 18,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {recording ? (
          <button type="button" className="btn-danger" onClick={stopRec} style={{ minHeight: 34 }}>
            <Square size={14} fill="currentColor" />
            <span>{t(lang, 'audioStop')} ({fmt(elapsed)})</span>
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={startRec} style={{ minHeight: 34 }}>
            <Mic size={15} />
            <span>{t(lang, 'audioStart')}</span>
          </button>
        )}
        {recording && <span className="rec-dot" aria-label="Grabando" />}

        <button
          type="button"
          className="pencil-badge"
          aria-pressed={autoAnalyze}
          onClick={() => setAutoAnalyze((v) => !v)}
          title="Al detener la grabación genera automáticamente Transcripción, Resumen, Esquema e Ideas clave"
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>{t(lang, 'audioAutoAnalyze')}</span>
        </button>

        {playingUrl && (
          <audio controls autoPlay src={playingUrl} style={{ height: 32, maxWidth: 260 }} />
        )}

        <button type="button" className="tab-close-btn" onClick={onClose} style={{ marginLeft: 'auto' }} aria-label={t(lang, 'close')}>
          <X size={16} />
        </button>
      </div>

      {clips.length === 0 ? (
        <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
          {t(lang, 'audioEmpty')} · Al terminar genera automáticamente <strong>Transcripción, Resumen, Esquema e Ideas clave</strong>.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
          {clips.map((c) => {
            const md = c.studyPackMarkdown || c.transcript;
            return (
              <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 10, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, flexWrap: 'wrap' }}>
                  <button type="button" className="tool-btn" style={{ minInlineSize: 28, minBlockSize: 28 }} onClick={() => playClip(c)} aria-label="Play">
                    <Play size={13} />
                  </button>
                  <strong style={{ flex: 1, minWidth: 120 }}>{c.title} · {fmt(c.durationSec)}</strong>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 26, fontSize: 11, padding: '0 8px' }}
                    disabled={analyzingId === c.id}
                    onClick={() => analyzeClip(c)}
                  >
                    <Sparkles size={12} /> {analyzingId === c.id ? 'Analizando...' : 'Transcribir + Resumen + Esquema'}
                  </button>
                  {md && onInsertTextToPage && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ minHeight: 26, fontSize: 11, padding: '0 8px', color: 'var(--accent)' }}
                      onClick={() => onInsertTextToPage(markdownToPlainText(md))}
                    >
                      <FilePlus2 size={12} /> Insertar
                    </button>
                  )}
                  <button type="button" className="tab-close-btn" onClick={() => deleteClip(c)} aria-label={t(lang, 'delete')}>
                    <Trash2 size={13} />
                  </button>
                </div>
                {md && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-primary)', paddingLeft: 10, borderLeft: '3px solid var(--accent)' }}>
                    <MarkdownView content={md} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
