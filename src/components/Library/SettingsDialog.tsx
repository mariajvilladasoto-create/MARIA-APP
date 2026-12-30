import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  PenTool,
  RefreshCw,
  Share,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { AISettings, AppSettings, Language, ThemeMode } from '../../types/models';
import { LANGUAGE_OPTIONS, t } from '../../i18n/translations';
import { callAI, listGeminiModels } from '../../services/aiClient';
import { attachDialogLightDismiss } from '../../utils/dialogHelpers';

const DEFAULT_GEMINI_OPTIONS = [
  { id: 'gemini-3.5-flash-lite', labelEs: 'gemini-3.5-flash-lite (Recomendado)', labelEn: 'gemini-3.5-flash-lite (Recommended)' },
  { id: 'gemini-flash-latest', labelEs: 'gemini-flash-latest (Auto reciente)', labelEn: 'gemini-flash-latest (Latest alias)' },
];

interface SettingsDialogProps {
  open: boolean;
  appSettings: AppSettings;
  aiSettings: AISettings;
  onClose: () => void;
  onUpdateAppSettings: (patch: Partial<AppSettings>) => void;
  onUpdateAISettings: (next: AISettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function SettingsDialog({
  open,
  appSettings,
  aiSettings,
  onClose,
  onUpdateAppSettings,
  onUpdateAISettings,
  onExportBackup,
  onImportBackup,
}: SettingsDialogProps) {
  const lang = appSettings.language;
  const ref = useRef<HTMLDialogElement>(null);
  const [localAI, setLocalAI] = useState<AISettings>(aiSettings);
  const [testStatus, setTestStatus] = useState<string>('');
  const [testOk, setTestOk] = useState<boolean>(false);
  const [testing, setTesting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectedModels, setDetectedModels] = useState<string[]>([]);
  const [storageInfo, setStorageInfo] = useState<string>('');

  useEffect(() => {
    setLocalAI(aiSettings);
  }, [aiSettings]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      if (navigator.storage?.estimate) {
        navigator.storage.estimate().then((est) => {
          const usedMB = ((est.usage ?? 0) / (1024 * 1024)).toFixed(1);
          const quotaMB = est.quota ? (est.quota / (1024 * 1024)).toFixed(0) : '?';
          setStorageInfo(`${usedMB} MB / ${quotaMB} MB`);
        }).catch(() => {});
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => attachDialogLightDismiss(ref.current), []);

  const handleSaveAI = (next: AISettings) => {
    setLocalAI(next);
    onUpdateAISettings(next);
  };

  const runTestConnection = async () => {
    setTesting(true);
    setTestStatus('');
    setTestOk(false);
    try {
      const reply = await callAI(localAI, { prompt: 'Responde únicamente: OK' });
      setTestOk(true);
      setTestStatus(lang === 'es' ? `Conectado: ${reply.slice(0, 60)}` : `Connected: ${reply.slice(0, 60)}`);
    } catch (err) {
      setTestOk(false);
      setTestStatus(err instanceof Error ? err.message : 'Error');
    } finally {
      setTesting(false);
    }
  };

  const runDetectModels = async () => {
    if (localAI.geminiApiKey.trim().length <= 5) {
      setTestOk(false);
      setTestStatus(lang === 'es' ? 'Primero pega tu Gemini API Key.' : 'Paste your Gemini API Key first.');
      return;
    }
    setDetecting(true);
    setTestStatus('');
    try {
      const models = await listGeminiModels(localAI.geminiApiKey);
      setDetectedModels(models);
      if (models.length > 0) {
        const best = models.includes(localAI.geminiModel) ? localAI.geminiModel : models[0];
        handleSaveAI({ ...localAI, geminiModel: best });
        setTestOk(true);
        setTestStatus(
          lang === 'es'
            ? `${models.length} modelos detectados · activo: ${best}`
            : `${models.length} models detected · active: ${best}`
        );
      } else {
        setTestOk(false);
        setTestStatus(lang === 'es' ? 'No se encontraron modelos activos.' : 'No active models found.');
      }
    } catch (err) {
      setTestOk(false);
      setTestStatus(err instanceof Error ? err.message : 'Error');
    } finally {
      setDetecting(false);
    }
  };

  const geminiModelOptions = Array.from(
    new Set([
      ...DEFAULT_GEMINI_OPTIONS.map((o) => o.id),
      ...detectedModels,
      ...(localAI.geminiModel ? [localAI.geminiModel] : []),
    ])
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="settings-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-header">
        <h1 id="settings-dialog-title">{t(lang, 'settingsTitle')}</h1>
        <button type="button" className="tool-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Safari PWA Install Guide */}
        <section
          style={{
            padding: 14,
            borderRadius: 14,
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent)',
            display: 'flex',
            gap: 12,
            alignItems: 'flex-start',
          }}
        >
          <Share size={22} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: 14.5, fontWeight: 700, color: 'var(--accent)' }}>
              {t(lang, 'settingsSafariInstallTitle')}
            </h2>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: 'var(--text-primary)' }}>
              {t(lang, 'settingsSafariInstallDesc')}
            </p>
          </div>
        </section>

        {/* Apple Pencil */}
        <section>
          <h2 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <PenTool size={15} /> {t(lang, 'settingsPencilSection')}
          </h2>

          <div className="toggle-row">
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{t(lang, 'settingsPalmRejection')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t(lang, 'settingsPalmRejectionDesc')}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={appSettings.applePencilOnly}
              className="toggle-switch"
              onClick={() => onUpdateAppSettings({ applePencilOnly: !appSettings.applePencilOnly })}
              aria-label={t(lang, 'settingsPalmRejection')}
            />
          </div>

          <div className="toggle-row">
            <div style={{ fontSize: 14, fontWeight: 600 }}>{t(lang, 'settingsAutoAdvance')}</div>
            <button
              type="button"
              role="switch"
              aria-checked={appSettings.autoAdvanceZoom}
              className="toggle-switch"
              onClick={() => onUpdateAppSettings({ autoAdvanceZoom: !appSettings.autoAdvanceZoom })}
              aria-label={t(lang, 'settingsAutoAdvance')}
            />
          </div>

          <div className="toggle-row">
            <label htmlFor="pressure-range" style={{ fontSize: 14, fontWeight: 600 }}>
              {t(lang, 'settingsPressure')}: {appSettings.pressureSensitivity.toFixed(1)}×
            </label>
            <input
              id="pressure-range"
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={appSettings.pressureSensitivity}
              onChange={(e) => onUpdateAppSettings({ pressureSensitivity: parseFloat(e.target.value) })}
              style={{ width: 150 }}
            />
          </div>
        </section>

        {/* Appearance & Language */}
        <section>
          <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700 }}>{t(lang, 'settingsAppearance')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field-label">
              <span>{t(lang, 'settingsTheme')}</span>
              <select
                id="settings-theme-select"
                name="theme"
                className="field-select"
                value={appSettings.theme}
                onChange={(e) => onUpdateAppSettings({ theme: e.target.value as ThemeMode })}
              >
                <option value="system">{t(lang, 'themeSystem')}</option>
                <option value="light">{t(lang, 'themeLight')}</option>
                <option value="dark">{t(lang, 'themeDark')}</option>
              </select>
            </label>

            <label className="field-label">
              <span>{t(lang, 'settingsLanguage')}</span>
              <select
                id="settings-language-select"
                name="language"
                className="field-select"
                value={appSettings.language}
                onChange={(e) => onUpdateAppSettings({ language: e.target.value as Language })}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName} ({opt.englishName})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field-label" style={{ marginTop: 10 }}>
            <span>{t(lang, 'settingsCustomAiLang')}</span>
            <input
              id="settings-custom-ai-lang"
              name="customAiLanguage"
              type="text"
              className="field-input"
              placeholder="Auto · o escribe cualquier idioma (Català, 한국어, Русский, हिन्दी...)"
              value={appSettings.customAiLanguage ?? ''}
              onChange={(e) => onUpdateAppSettings({ customAiLanguage: e.target.value })}
            />
            <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--text-tertiary)' }}>
              {t(lang, 'settingsCustomAiLangHint')}
            </span>
          </label>
        </section>

        {/* AI Settings (BYOK local) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runTestConnection();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={15} /> {t(lang, 'settingsAISection')}
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {t(lang, 'settingsAIKeyHint')}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field-label">
              <span>{t(lang, 'settingsAIProvider')}</span>
              <select
                id="ai-provider-select"
                name="aiProvider"
                className="field-select"
                value={localAI.provider}
                onChange={(e) =>
                  handleSaveAI({ ...localAI, provider: e.target.value as 'gemini' | 'openai' })
                }
              >
                <option value="gemini">Google Gemini (Visión + Audio)</option>
                <option value="openai">OpenAI (GPT-4o Vision)</option>
              </select>
            </label>

            <label className="field-label">
              <span>{t(lang, 'settingsAIModel')}</span>
              {localAI.provider === 'gemini' ? (
                <select
                  id="ai-model-gemini"
                  name="aiModelGemini"
                  className="field-select"
                  value={localAI.geminiModel}
                  onChange={(e) => handleSaveAI({ ...localAI, geminiModel: e.target.value })}
                >
                  {geminiModelOptions.map((id) => {
                    const preset = DEFAULT_GEMINI_OPTIONS.find((o) => o.id === id);
                    const label = preset ? (lang === 'es' ? preset.labelEs : preset.labelEn) : id;
                    return (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <select
                  id="ai-model-openai"
                  name="aiModelOpenai"
                  className="field-select"
                  value={localAI.openaiModel}
                  onChange={(e) => handleSaveAI({ ...localAI, openaiModel: e.target.value })}
                >
                  <option value="gpt-4o-mini">gpt-4o-mini</option>
                  <option value="gpt-4o">gpt-4o</option>
                </select>
              )}
            </label>
          </div>

          <label className="field-label">
            <span>{localAI.provider === 'gemini' ? 'Gemini API Key' : 'OpenAI API Key'}</span>
            <input
              id="ai-api-key-input"
              name="aiApiKey"
              type="password"
              className="field-input"
              autoComplete="off"
              placeholder={localAI.provider === 'gemini' ? 'AIza...' : 'sk-...'}
              value={localAI.provider === 'gemini' ? localAI.geminiApiKey : localAI.openaiApiKey}
              onChange={(e) =>
                handleSaveAI(
                  localAI.provider === 'gemini'
                    ? { ...localAI, geminiApiKey: e.target.value }
                    : { ...localAI, openaiApiKey: e.target.value }
                )
              }
            />
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="btn-secondary"
              disabled={testing || detecting}
            >
              <CheckCircle2 size={15} />
              <span>{testing ? '...' : t(lang, 'settingsTestConnection')}</span>
            </button>
            {localAI.provider === 'gemini' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={detecting || testing}
                onClick={runDetectModels}
              >
                <RefreshCw size={14} />
                <span>{detecting ? '...' : lang === 'es' ? 'Detectar modelos' : 'Detect models'}</span>
              </button>
            )}
            {testStatus && (
              <span style={{ fontSize: 12.5, color: testOk ? 'var(--success)' : 'var(--danger)' }}>
                {testStatus}
              </span>
            )}
          </div>
        </form>

        {/* Storage & Backup */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <HardDrive size={15} /> {t(lang, 'settingsStorage')}
          </h2>
          {storageInfo && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              IndexedDB local: <strong>{storageInfo}</strong>
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onExportBackup}>
              <Download size={15} />
              <span>{t(lang, 'settingsExportBackup')}</span>
            </button>
            <label className="btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={15} />
              <span>{t(lang, 'settingsImportBackup')}</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </section>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn-primary" onClick={onClose}>
          {t(lang, 'done')}
        </button>
      </div>
    </dialog>
  );
}
