import type { AISettings, AISource, Flashcard } from '../types/models';
import { DEFAULT_GEMINI_MODEL, saveAISettings } from '../db/database';

export interface AIRequestPayload {
  prompt: string;
  imageDataUrl?: string; // PNG snapshot of page or lasso selection
  extraImageDataUrls?: string[]; // Additional page snapshots (e.g. multi-page exam)
  audioBase64?: string;
  audioMimeType?: string;
  contextText?: string;
  systemHint?: string;
  enableWebSearch?: boolean;
  targetLanguage?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface AIResponseWithMeta {
  text: string;
  sources: AISource[];
}

export interface AudioStudyPackResult {
  transcript: string;
  summary: string;
  outline: string;
  keyIdeas: string[];
  studyPackMarkdown: string;
}

export const AI_SETTINGS_UPDATED_EVENT = 'maria:ai-settings-updated';

export function hasActiveAIKey(settings: AISettings): boolean {
  if (settings.provider === 'gemini') return settings.geminiApiKey.trim().length > 5;
  return settings.openaiApiKey.trim().length > 5;
}

export function sanitizeMimeType(mime: string): string {
  const clean = (mime || '').split(';')[0].trim().toLowerCase();
  if (!clean) return 'audio/mp4';
  return clean;
}

export function extractApiErrorMessage(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Error desconocido del proveedor de IA.';
  try {
    const parsed = JSON.parse(trimmed) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'object' && parsed.error?.message) {
      return parsed.error.message;
    }
    if (typeof parsed.error === 'string' && parsed.error) {
      return parsed.error;
    }
    if (parsed.message) {
      return parsed.message;
    }
  } catch {
    // Plain text response
  }
  return trimmed.slice(0, 260);
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: sanitizeMimeType(match[1]), base64: match[2] };
  }
  return { mimeType: 'image/png', base64: dataUrl };
}

function rankGeminiModel(modelId: string): number {
  const m = modelId.toLowerCase();
  if (m === 'gemini-3.5-flash-lite') return 0;
  if (m.startsWith('gemini-3') && m.includes('flash-lite')) return 1;
  if (m.startsWith('gemini-3') && m.includes('flash')) return 2;
  if (m === 'gemini-flash-latest') return 3;
  if (m === 'gemini-flash-lite-latest') return 4;
  if (m.startsWith('gemini-3') && m.includes('pro')) return 5;
  if (m.includes('flash')) return 6;
  if (m.includes('pro')) return 7;
  return 10;
}

function isUsableGeminiTextModel(modelId: string): boolean {
  const m = modelId.toLowerCase();
  if (!m.startsWith('gemini-')) return false;
  if (
    m.includes('embedding') ||
    m.includes('aqa') ||
    m.includes('imagen') ||
    m.includes('veo') ||
    m.includes('tts') ||
    m.includes('whisper') ||
    m.includes('live') ||
    m.includes('robotics') ||
    m.includes('computer-use')
  ) {
    return false;
  }
  return true;
}

export async function listGeminiModels(apiKey: string): Promise<string[]> {
  const key = apiKey.trim();
  if (key.length <= 5) return [];
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gemini API ${res.status}: ${extractApiErrorMessage(errBody)}`);
  }
  const json = (await res.json()) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
  };
  const ids = (json.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, '').trim())
    .filter((id) => id && isUsableGeminiTextModel(id));

  const unique = Array.from(new Set(ids));
  unique.sort((a, b) => rankGeminiModel(a) - rankGeminiModel(b) || a.localeCompare(b));
  return unique;
}

async function invokeGeminiGenerateContent(
  apiKey: string,
  model: string,
  systemText: string,
  contents: Array<{ role: string; parts: Array<Record<string, unknown>> }>,
  enableWebSearch = false
): Promise<Response> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    system_instruction: { parts: [{ text: systemText }] },
    contents,
  };
  if (enableWebSearch) {
    body.tools = [{ google_search: {} }];
  }

  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function extractGeminiSources(json: Record<string, unknown>): AISource[] {
  const candidates = json.candidates as
    | Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>
    | undefined;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: AISource[] = [];
  for (const ch of chunks) {
    const uri = ch.web?.uri?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      title: ch.web?.title?.trim() || uri,
      url: uri,
    });
  }
  return sources;
}

function notifySettingsMigrated(next: AISettings): void {
  saveAISettings(next);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(AI_SETTINGS_UPDATED_EVENT, { detail: next }));
  }
}

export async function callAIWithMeta(
  settings: AISettings,
  req: AIRequestPayload
): Promise<AIResponseWithMeta> {
  if (!hasActiveAIKey(settings)) {
    throw new Error('NO_API_KEY');
  }

  const langDirective = req.targetLanguage
    ? ` Responde SIEMPRE en este idioma: ${req.targetLanguage}.`
    : ' Responde en el mismo idioma que usa el alumno.';

  const systemText =
    req.systemHint ||
    `Eres MARIA AI, tutora experta para exámenes internacionales IGCSE, AS Level y A-Level (Cambridge CAIE, Edexcel, AQA, OCR) y asistente de estudio. Usa el contenido de la hoja/documento si la pregunta se refiere a él, pero NO te limites a la hoja: responde cualquier pregunta general y busca en internet información actualizada, temarios y mark schemes oficiales cuando sea útil. Usa Markdown limpio con **negritas**, subtítulos y listas claras.${langDirective}`;

  const combinedPrompt = [
    req.contextText ? `Contexto de la hoja/documento actual:\n${req.contextText}\n---` : '',
    req.prompt,
  ]
    .filter(Boolean)
    .join('\n');

  if (settings.provider === 'gemini') {
    const apiKey = settings.geminiApiKey.trim();
    const initialModel = settings.geminiModel?.trim() || DEFAULT_GEMINI_MODEL;

    const userParts: Array<Record<string, unknown>> = [{ text: combinedPrompt }];
    if (req.imageDataUrl) {
      const { mimeType, base64 } = stripDataUrlPrefix(req.imageDataUrl);
      userParts.push({ inline_data: { mime_type: mimeType, data: base64 } });
    }
    if (req.extraImageDataUrls?.length) {
      for (const extra of req.extraImageDataUrls.slice(0, 4)) {
        const { mimeType, base64 } = stripDataUrlPrefix(extra);
        userParts.push({ inline_data: { mime_type: mimeType, data: base64 } });
      }
    }
    if (req.audioBase64 && req.audioMimeType) {
      userParts.push({
        inline_data: {
          mime_type: sanitizeMimeType(req.audioMimeType),
          data: req.audioBase64,
        },
      });
    }

    const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
    if (req.history?.length) {
      for (const h of req.history.slice(-8)) {
        contents.push({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        });
      }
    }
    contents.push({ role: 'user', parts: userParts });

    const wantsWeb = Boolean(req.enableWebSearch && !req.audioBase64);
    let usedModel = initialModel;
    let res = await invokeGeminiGenerateContent(apiKey, usedModel, systemText, contents, wantsWeb);

    // If web search tool caused a 400 on a model that doesn't support google_search, gracefully retry without tools
    if (wantsWeb && res.status === 400) {
      res = await invokeGeminiGenerateContent(apiKey, usedModel, systemText, contents, false);
    }

    // Auto-discovery fallback if a model returns 404 (deprecated / unavailable for new keys)
    if (res.status === 404) {
      let fallbackModel: string | null = null;
      try {
        const discovered = await listGeminiModels(apiKey);
        fallbackModel = discovered.find((id) => id !== usedModel) ?? null;
      } catch {
        // Fallback to well-known current defaults if list call fails
      }
      if (!fallbackModel) {
        const staticCandidates = [DEFAULT_GEMINI_MODEL, 'gemini-flash-latest'];
        fallbackModel = staticCandidates.find((id) => id !== usedModel) ?? null;
      }
      if (fallbackModel) {
        let retryRes = await invokeGeminiGenerateContent(
          apiKey,
          fallbackModel,
          systemText,
          contents,
          wantsWeb
        );
        if (wantsWeb && retryRes.status === 400) {
          retryRes = await invokeGeminiGenerateContent(
            apiKey,
            fallbackModel,
            systemText,
            contents,
            false
          );
        }
        if (retryRes.ok) {
          usedModel = fallbackModel;
          res = retryRes;
          notifySettingsMigrated({ ...settings, geminiModel: fallbackModel });
        } else {
          res = retryRes;
          usedModel = fallbackModel;
        }
      }
    }

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Gemini (${usedModel}) ${res.status}: ${extractApiErrorMessage(errBody)}`);
    }
    const json = (await res.json()) as Record<string, unknown> & {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const sources = extractGeminiSources(json);
    return { text: text.trim() || '(Sin respuesta de Gemini)', sources };
  }

  // OpenAI: try Responses API with web_search_preview when web search is enabled
  if (req.enableWebSearch && !req.imageDataUrl && !req.audioBase64) {
    try {
      const respRes = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.openaiApiKey.trim()}`,
        },
        body: JSON.stringify({
          model: settings.openaiModel || 'gpt-4o-mini',
          instructions: systemText,
          input: combinedPrompt,
          tools: [{ type: 'web_search_preview' }],
        }),
      });
      if (respRes.ok) {
        const respJson = (await respRes.json()) as {
          output_text?: string;
          output?: Array<{
            content?: Array<{
              text?: string;
              annotations?: Array<{ type?: string; title?: string; url?: string }>;
            }>;
          }>;
        };
        const sources: AISource[] = [];
        const seen = new Set<string>();
        let collected = respJson.output_text ?? '';
        for (const item of respJson.output ?? []) {
          for (const part of item.content ?? []) {
            if (!collected && part.text) collected += part.text;
            for (const ann of part.annotations ?? []) {
              if (ann.url && !seen.has(ann.url)) {
                seen.add(ann.url);
                sources.push({ title: ann.title || ann.url, url: ann.url });
              }
            }
          }
        }
        if (collected.trim()) {
          return { text: collected.trim(), sources };
        }
      }
    } catch {
      // Fallback to Chat Completions below
    }
  }

  // OpenAI Chat Completions
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: combinedPrompt }];
  if (req.imageDataUrl) {
    content.push({ type: 'image_url', image_url: { url: req.imageDataUrl } });
  }
  if (req.extraImageDataUrls?.length) {
    for (const extra of req.extraImageDataUrls.slice(0, 4)) {
      content.push({ type: 'image_url', image_url: { url: extra } });
    }
  }
  const messages: Array<Record<string, unknown>> = [{ role: 'system', content: systemText }];
  if (req.history?.length) {
    for (const h of req.history.slice(-8)) {
      messages.push({ role: h.role, content: h.text });
    }
  }
  messages.push({ role: 'user', content });

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.openaiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model: settings.openaiModel || 'gpt-4o-mini',
      messages,
    }),
  });
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`OpenAI API ${res.status}: ${extractApiErrorMessage(errBody)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return {
    text: json.choices?.[0]?.message?.content?.trim() || '(Sin respuesta de OpenAI)',
    sources: [],
  };
}

export async function callAI(settings: AISettings, req: AIRequestPayload): Promise<string> {
  const { text } = await callAIWithMeta(settings, req);
  return text;
}

export async function analyzeAudioStudyPack(
  settings: AISettings,
  audioBase64: string,
  audioMimeType: string,
  targetLanguage?: string
): Promise<AudioStudyPackResult> {
  const langNote = targetLanguage ? ` en ${targetLanguage}` : '';
  const raw = await callAI(settings, {
    audioBase64,
    audioMimeType,
    targetLanguage,
    prompt: `Analiza esta grabación de clase/estudio y genera un paquete de estudio completo${langNote} usando exactamente estas 4 secciones en Markdown limpio (con negritas en los conceptos clave):

### Transcripción
(Transcripción fiel y clara del audio)

### Resumen
(Resumen conciso de 1-2 párrafos)

### Esquema
(Esquema jerárquico estructurado con viñetas y sub-puntos)

### Ideas clave
(Lista de 4 a 6 ideas clave imprescindibles para examen)`,
  });

  const extractSection = (headingPattern: RegExp): string => {
    const m = raw.match(headingPattern);
    return m ? m[1].trim() : '';
  };

  const transcript = extractSection(/###\s*Transcripci[oó]n[^\n]*\n([\s\S]*?)(?=\n###\s|$)/i) || raw;
  const summary = extractSection(/###\s*Resumen[^\n]*\n([\s\S]*?)(?=\n###\s|$)/i);
  const outline = extractSection(/###\s*Esquema[^\n]*\n([\s\S]*?)(?=\n###\s|$)/i);
  const keyIdeasRaw = extractSection(/###\s*Ideas\s*clave[^\n]*\n([\s\S]*?)(?=\n###\s|$)/i);
  const keyIdeas = keyIdeasRaw
    .split('\n')
    .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
    .filter(Boolean);

  return {
    transcript,
    summary,
    outline,
    keyIdeas,
    studyPackMarkdown: raw,
  };
}

export async function generateFlashcardsWithAI(
  settings: AISettings,
  contextText: string,
  imageDataUrl?: string
): Promise<Array<Pick<Flashcard, 'frontText' | 'backText'>>> {
  const raw = await callAI(settings, {
    contextText,
    imageDataUrl,
    prompt:
      'Crea exactamente 5 tarjetas de estudio (flashcards) basadas en estas notas. Devuelve ÚNICAMENTE un JSON válido en forma de arreglo: [{"frontText": "...", "backText": "..."}] sin texto adicional ni markdown.',
  });
  const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(cleaned) as Array<{ frontText?: string; backText?: string }>;
  if (!Array.isArray(parsed)) throw new Error('Formato inesperado de IA');
  return parsed
    .filter((c) => c.frontText && c.backText)
    .slice(0, 8)
    .map((c) => ({ frontText: String(c.frontText), backText: String(c.backText) }));
}
