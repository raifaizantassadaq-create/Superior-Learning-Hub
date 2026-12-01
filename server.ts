import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type Model } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const PREFERRED_MODEL_PRIORITY = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

const ALLOWED_GEMINI_MODELS = new Set<string>(PREFERRED_MODEL_PRIORITY);

const QUIZ_BATCH_FOCUS_ANGLES = [
  'core definitions, terminology, and foundational principles',
  'mechanisms, step-by-step processes, and cause-and-effect relationships',
  'applied scenarios, calculations, and real-world problem solving',
  'comparisons, trade-offs, edge cases, and common misconceptions',
  'experimental interpretation, analysis, and synthesis across subtopics',
  'advanced implications, failure modes, and exam-style conceptual traps',
];

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;
let cachedDiscoveredModels: string[] | null = null;
let cachedModelsApiKey: string | undefined;
let cachedWorkingModel: string | null = null;

function readSanitizedGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = readSanitizedGeminiKey();
  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured. Please add GEMINI_API_KEY or VITE_GEMINI_API_KEY in Settings > Secrets to use the AI Study Assistant and Practice Quiz Generator.'
    );
  }
  if (!cachedGeminiClient || cachedApiKey !== apiKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
          'x-goog-api-key': apiKey,
        },
      },
    });
    cachedApiKey = apiKey;
    cachedDiscoveredModels = null;
    cachedModelsApiKey = undefined;
    cachedWorkingModel = null;
  }
  return cachedGeminiClient;
}

function normalizeModelId(name: string): string {
  return name.replace(/^models\//i, '').trim().toLowerCase();
}

function isEligibleModelId(id: string): boolean {
  return ALLOWED_GEMINI_MODELS.has(id);
}

function supportsGenerateContent(model: Model): boolean {
  const actions =
    model.supportedActions ??
    (model as Model & { supportedGenerationMethods?: string[] }).supportedGenerationMethods;
  if (Array.isArray(actions) && actions.length > 0) {
    return actions.some((action) => action.toLowerCase() === 'generatecontent');
  }
  return true;
}

function sortModelsByPriority(models: string[]): string[] {
  const unique = Array.from(new Set(models));
  const priorityIndex = new Map<string, number>(
    PREFERRED_MODEL_PRIORITY.map((name, idx) => [name.toLowerCase(), idx])
  );

  return unique.sort((a, b) => {
    const aIdx = priorityIndex.get(a.toLowerCase());
    const bIdx = priorityIndex.get(b.toLowerCase());
    if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
    if (aIdx !== undefined) return -1;
    if (bIdx !== undefined) return 1;

    const aIsFlash = /flash|hydrogen/i.test(a) ? 0 : 1;
    const bIsFlash = /flash|hydrogen/i.test(b) ? 0 : 1;
    if (aIsFlash !== bIsFlash) return aIsFlash - bIsFlash;

    return b.localeCompare(a);
  });
}

/**
 * Minimizes internal reasoning latency per model family:
 * - Gemini 2.5 series: thinkingBudget: 0
 * - Gemini 3.1 Flash Lite: ThinkingLevel.MINIMAL
 * - Gemini 3 / Gemini 4 series: ThinkingLevel.LOW
 * Automatically falls back without thinkingConfig if a model rejects it.
 */
function buildLowLatencyThinkingConfig(
  model: string
): { thinkingBudget?: number; thinkingLevel?: ThinkingLevel } | undefined {
  const lower = model.toLowerCase();
  if (lower.startsWith('gemini-2.5-')) {
    return { thinkingBudget: 0 };
  }
  if (lower.includes('3.1-flash-lite')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (lower.startsWith('gemini-3') || lower.startsWith('gemini-4')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return { thinkingBudget: 0 };
}

function isThinkingConfigRejection(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  return (
    (lower.includes('thinking') || lower.includes('thinkingbudget') || lower.includes('thinkinglevel')) &&
    (lower.includes('400') || lower.includes('invalid') || lower.includes('not support') || lower.includes('unsupported'))
  );
}

async function discoverAvailableModels(ai: GoogleGenAI, forceRefresh = false): Promise<string[]> {
  const apiKey = readSanitizedGeminiKey();
  if (!forceRefresh && cachedDiscoveredModels && cachedModelsApiKey === apiKey) {
    return cachedDiscoveredModels;
  }

  try {
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const discovered: string[] = [];

    for await (const model of pager) {
      if (!model?.name) continue;
      const id = normalizeModelId(model.name);
      if (!isEligibleModelId(id)) continue;
      if (!supportsGenerateContent(model)) continue;
      discovered.push(id);
    }

    const sorted =
      discovered.length > 0 ? sortModelsByPriority(discovered) : [...PREFERRED_MODEL_PRIORITY];

    cachedDiscoveredModels = sorted;
    cachedModelsApiKey = apiKey;
    return sorted;
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    console.error('[Gemini Model Discovery] Failed to list models, using priority fallback:', raw);
    const fallback = [...PREFERRED_MODEL_PRIORITY];
    cachedDiscoveredModels = fallback;
    cachedModelsApiKey = apiKey;
    return fallback;
  }
}

function extractExactGoogleApiError(raw: string): {
  parsedStatus?: number;
  googleMessage?: string;
  googleStatus?: string;
} {
  const trimmed = raw.trim();
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
      };
      if (parsed?.error && typeof parsed.error === 'object') {
        return {
          parsedStatus: typeof parsed.error.code === 'number' ? parsed.error.code : undefined,
          googleMessage:
            typeof parsed.error.message === 'string' ? parsed.error.message.trim() : undefined,
          googleStatus:
            typeof parsed.error.status === 'string' ? parsed.error.status.trim() : undefined,
        };
      }
      if (typeof parsed?.message === 'string') {
        return { googleMessage: parsed.message.trim() };
      }
    } catch {
      // Ignore non-JSON error payloads
    }
  }
  return {};
}

function formatGeminiError(err: unknown): {
  status: number;
  message: string;
  rawError: string;
  code: string;
  retryable: boolean;
} {
  const errObj = err as { status?: number; code?: number; message?: string } | null;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();
  const extracted = extractExactGoogleApiError(raw);

  const numericStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
        ? errObj.code
        : extracted.parsedStatus;

  if (raw.includes('Gemini API key is not configured')) {
    return {
      status: 500,
      message: `HTTP 500: ${raw}`,
      rawError: raw,
      code: 'MISSING_API_KEY',
      retryable: false,
    };
  }

  let status = numericStatus && numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500;
  let code = extracted.googleStatus || 'UPSTREAM_ERROR';
  let retryable = false;

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED')
  ) {
    status = status === 401 ? 401 : 403;
    code = 'AUTH_ERROR';
  } else if (
    status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE_LIMIT')
  ) {
    status = 429;
    code = 'RATE_LIMIT';
    retryable = true;
  } else if (
    status === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('HIGH DEMAND')
  ) {
    status = 503;
    code = 'SERVICE_UNAVAILABLE';
    retryable = true;
  } else if (status === 404 || upper.includes('NOT_FOUND')) {
    status = 404;
    code = 'MODEL_NOT_FOUND';
  } else if (status === 400 || upper.includes('INVALID_ARGUMENT')) {
    status = 400;
    code = 'INVALID_ARGUMENT';
  }

  const detail = extracted.googleMessage || raw.trim() || 'Unknown Gemini API error';
  const statusTag = extracted.googleStatus ? ` (${extracted.googleStatus})` : '';
  const message = detail.startsWith(`HTTP ${status}`)
    ? detail
    : `HTTP ${status}${statusTag}: ${detail}`;

  return {
    status,
    message,
    rawError: raw,
    code,
    retryable,
  };
}

interface ChatAttachmentInput {
  name?: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
  attachments?: ChatAttachmentInput[];
}

interface StudyContextInput {
  mode?: 'ask' | 'summarize' | 'explain' | 'exam-prep';
  speed?: 'standard' | 'fast';
  voiceLanguage?: 'auto' | 'ur' | 'en';
  course?: string;
  notes?: string;
}

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function buildChatRequestPayload(body: {
  messages?: ChatTurnInput[];
  mode?: 'ask' | 'summarize' | 'explain' | 'exam-prep';
  speed?: 'standard' | 'fast';
  studyContext?: StudyContextInput;
}):
  | { error: string }
  | {
      trimmedMessages: Array<{ role: 'user' | 'model'; parts: GeminiContentPart[] }>;
      systemInstruction: string;
    } {
  const { messages, mode, speed, studyContext } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: 'Please provide at least one message.' };
  }

  // Keep conversation history trimmed to the last 8 messages for fast inference
  const recentMessages = messages.slice(-8);
  const attachmentTurnIndices = recentMessages
    .map((m, idx) => (Array.isArray(m.attachments) && m.attachments.length > 0 ? idx : -1))
    .filter((idx) => idx >= 0);
  const inlineAllowedIndices = new Set(attachmentTurnIndices.slice(-2));

  const trimmedMessages = recentMessages
    .map((m, idx) => {
      if (!m || (m.role !== 'user' && m.role !== 'model')) return null;

      const parts: GeminiContentPart[] = [];
      const cleanText = typeof m.text === 'string' ? m.text.trim().slice(0, 6000) : '';
      const attachments = Array.isArray(m.attachments) ? m.attachments.slice(0, 5) : [];

      if (attachments.length > 0) {
        if (inlineAllowedIndices.has(idx)) {
          for (const att of attachments) {
            if (!att || typeof att.mimeType !== 'string') continue;
            const cleanMimeType = att.mimeType.split(';')[0].trim().toLowerCase();
            const safeName = typeof att.name === 'string' ? att.name.slice(0, 120) : 'attachment';
            if (
              (cleanMimeType.startsWith('image/') ||
                cleanMimeType.startsWith('audio/') ||
                cleanMimeType === 'application/pdf') &&
              typeof att.base64Data === 'string' &&
              att.base64Data.length > 0
            ) {
              parts.push({
                inlineData: {
                  mimeType: cleanMimeType,
                  data: att.base64Data,
                },
              });
            } else if (typeof att.textContent === 'string' && att.textContent.trim().length > 0) {
              parts.push({
                text: `[Attached file: ${safeName}]\n${att.textContent.trim().slice(0, 10000)}`,
              });
            }
          }
        } else {
          const hasAudio = attachments.some(
            (att) => typeof att?.mimeType === 'string' && att.mimeType.startsWith('audio/')
          );
          const names = attachments
            .map((att) => (typeof att?.name === 'string' ? att.name : 'file'))
            .join(', ');
          parts.push({
            text: hasAudio
              ? `[Previously sent voice note and attachments: ${names}]`
              : `[Previously attached study materials: ${names}]`,
          });
        }
      }

      const hasAudioAttachment = attachments.some(
        (att) => typeof att?.mimeType === 'string' && att.mimeType.toLowerCase().startsWith('audio/')
      );
      const hasVisualOrDocAttachment = attachments.some(
        (att) =>
          typeof att?.mimeType === 'string' &&
          (att.mimeType.toLowerCase().startsWith('image/') ||
            att.mimeType.toLowerCase() === 'application/pdf' ||
            Boolean(att.textContent))
      );

      if (cleanText.length > 0) {
        parts.push({ text: cleanText });
      } else if (parts.length > 0) {
        if (hasAudioAttachment && hasVisualOrDocAttachment) {
          parts.push({
            text: "Listen carefully to the student's voice message (Urdu, Roman Urdu, or English) and answer their question using the attached study image/file as context.",
          });
        } else if (hasAudioAttachment) {
          parts.push({
            text: "Listen carefully to the student's voice message (which may be spoken in Urdu, Roman Urdu, English, or mixed Urdu-English) and respond directly and helpfully in the matching language.",
          });
        } else {
          parts.push({
            text: 'Please analyze the attached study material and explain or summarize the key concepts clearly.',
          });
        }
      }

      if (parts.length === 0) return null;
      return { role: m.role, parts };
    })
    .filter(
      (entry): entry is { role: 'user' | 'model'; parts: GeminiContentPart[] } => entry !== null
    );

  if (trimmedMessages.length === 0) {
    return { error: 'Message content or attachment cannot be empty.' };
  }

  const resolvedMode = studyContext?.mode ?? mode ?? 'ask';
  const resolvedSpeed = studyContext?.speed ?? speed ?? 'standard';
  const resolvedVoiceLang = studyContext?.voiceLanguage ?? 'auto';

  const modeInstructions: Record<string, string> = {
    ask: 'Answer clearly and rigorously for a university student. Use clean bullet points, key definitions, and short worked examples when helpful.',
    summarize:
      'Synthesize the provided notes or topic into a structured study sheet with: 1) Core Takeaways, 2) Key Terms & Definitions, and 3) 2 Quick Self-Check Questions.',
    explain:
      'Break down the concept step-by-step from intuition to formal academic precision. Include an analogy, formal notation or mechanism, and one common exam pitfall to avoid.',
    'exam-prep':
      'Build a focused university exam preparation plan: 1) High-yield topics to prioritize, 2) A day-by-day or session-by-session study schedule, and 3) Active recall drills and sample exam prompts.',
  };

  const languageInstructions: Record<'auto' | 'ur' | 'en', string> = {
    auto: ' You seamlessly understand spoken and written Urdu (اردو), Roman Urdu, and English—including code-switched Urdu+English audio voice notes. Detect the language the student spoke or wrote and reply clearly in that same language (reply in clear Urdu script اردو if they spoke Urdu, Roman Urdu if they wrote Roman Urdu, or English if they spoke/wrote English).',
    ur: ' You seamlessly understand Urdu (اردو), Roman Urdu, and English audio or text. Reply clearly in natural Urdu script (اردو), keeping standard scientific or technical terms easy to follow.',
    en: ' You seamlessly understand Urdu (اردو), Roman Urdu, and English audio or text. Always reply clearly in English.',
  };

  const speedGuidance =
    resolvedSpeed === 'fast'
      ? ' Keep your response concise, direct, and scannable for rapid revision.'
      : '';

  const extraContext =
    studyContext?.course || studyContext?.notes
      ? `\nStudent context: ${[
          studyContext.course ? `Course: ${studyContext.course.slice(0, 120)}` : '',
          studyContext.notes ? `Notes: ${studyContext.notes.slice(0, 1500)}` : '',
        ]
          .filter(Boolean)
          .join(' | ')}`
      : '';

  const systemInstruction =
    'You are the Superior Learning Hub AI Study Assistant for university and college students. Maintain context across the conversation, be accurate, structured, and encouraging using clean Markdown. ' +
    (modeInstructions[resolvedMode] ?? modeInstructions.ask) +
    (languageInstructions[resolvedVoiceLang] ?? languageInstructions.auto) +
    speedGuidance +
    extraContext;

  return { trimmedMessages, systemInstruction };
}

async function resolveSelectedModel(ai: GoogleGenAI, requested?: unknown): Promise<string> {
  if (typeof requested === 'string') {
    const clean = normalizeModelId(requested);
    if (isEligibleModelId(clean)) {
      return clean;
    }
  }
  if (cachedWorkingModel) {
    return cachedWorkingModel;
  }
  const available = await discoverAvailableModels(ai);
  return available[0] ?? PREFERRED_MODEL_PRIORITY[0];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/ai/models', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const ai = getGeminiClient();
      const models = await discoverAvailableModels(ai, forceRefresh);
      res.json({
        models,
        workingModel: cachedWorkingModel,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      console.error('[Gemini /api/ai/models Error]', {
        status: formatted.status,
        code: formatted.code,
        rawError: formatted.rawError,
      });
      res.status(formatted.status).json({
        error: formatted.message,
        rawError: formatted.rawError,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  // Live SSE streaming endpoint for AI Study Assistant
  app.post('/api/ai/chat/stream', async (req, res) => {
    let selectedModel = '';
    let headersSent = false;
    let clientClosed = false;

    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    try {
      const payload = buildChatRequestPayload(req.body ?? {});
      if ('error' in payload) {
        res.status(400).json({ error: payload.error, code: 'BAD_REQUEST' });
        return;
      }

      const ai = getGeminiClient();
      selectedModel = await resolveSelectedModel(ai, (req.body as { model?: string })?.model);
      const thinkingConfig = buildLowLatencyThinkingConfig(selectedModel);

      const startStream = async (useThinkingConfig: boolean) =>
        ai.models.generateContentStream({
          model: selectedModel,
          contents: payload.trimmedMessages,
          config: {
            systemInstruction: payload.systemInstruction,
            ...(useThinkingConfig && thinkingConfig ? { thinkingConfig } : {}),
          },
        });

      let streamResult: AsyncGenerator<{ text?: string }>;
      try {
        streamResult = (await startStream(true)) as AsyncGenerator<{ text?: string }>;
      } catch (err) {
        if (thinkingConfig && isThinkingConfigRejection(err)) {
          streamResult = (await startStream(false)) as AsyncGenerator<{ text?: string }>;
        } else {
          throw err;
        }
      }

      // Pull the first chunk BEFORE committing SSE 200 headers so 404/503/429 failover cleanly
      let iterator = streamResult[Symbol.asyncIterator]();
      let firstStep: IteratorResult<{ text?: string }>;
      try {
        firstStep = await iterator.next();
      } catch (err) {
        if (thinkingConfig && isThinkingConfigRejection(err)) {
          const fallbackStream = (await startStream(false)) as AsyncGenerator<{ text?: string }>;
          iterator = fallbackStream[Symbol.asyncIterator]();
          firstStep = await iterator.next();
        } else {
          throw err;
        }
      }

      if (clientClosed) return;

      cachedWorkingModel = selectedModel;
      headersSent = true;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (eventPayload: Record<string, unknown>) => {
        if (!clientClosed && !res.writableEnded) {
          res.write(`data: ${JSON.stringify(eventPayload)}\n\n`);
        }
      };

      writeEvent({ type: 'meta', model: selectedModel });

      let emittedChars = 0;
      if (!firstStep.done) {
        const firstText = firstStep.value?.text ?? '';
        if (firstText) {
          emittedChars += firstText.length;
          writeEvent({ type: 'chunk', text: firstText });
        }
        while (!clientClosed) {
          const nextStep = await iterator.next();
          if (nextStep.done) break;
          const chunkText = nextStep.value?.text ?? '';
          if (chunkText) {
            emittedChars += chunkText.length;
            writeEvent({ type: 'chunk', text: chunkText });
          }
        }
      }

      if (!clientClosed) {
        if (emittedChars === 0) {
          writeEvent({
            type: 'error',
            error: 'Gemini returned an empty response. Please try rephrasing your question.',
            code: 'EMPTY_RESPONSE',
          });
        } else {
          writeEvent({ type: 'done', model: selectedModel });
        }
        res.end();
      }
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status === 404 && cachedWorkingModel === selectedModel) {
        cachedWorkingModel = null;
      }
      console.error('[Gemini /api/ai/chat/stream Error]', {
        model: selectedModel || 'unresolved',
        status: formatted.status,
        code: formatted.code,
        rawError: formatted.rawError,
      });

      if (!headersSent) {
        res.status(formatted.status).json({
          error: formatted.message,
          rawError: formatted.rawError,
          code: formatted.code,
          retryable: formatted.retryable,
        });
      } else if (!clientClosed && !res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: 'error',
            error: formatted.message,
            code: formatted.code,
            rawError: formatted.rawError,
          })}\n\n`
        );
        res.end();
      }
    }
  });

  // Non-streaming JSON fallback chat endpoint
  app.post('/api/ai/chat', async (req, res) => {
    let selectedModel = '';
    try {
      const payload = buildChatRequestPayload(req.body ?? {});
      if ('error' in payload) {
        res.status(400).json({ error: payload.error, code: 'BAD_REQUEST' });
        return;
      }

      const ai = getGeminiClient();
      selectedModel = await resolveSelectedModel(ai, (req.body as { model?: string })?.model);
      const thinkingConfig = buildLowLatencyThinkingConfig(selectedModel);

      let response;
      try {
        response = await ai.models.generateContent({
          model: selectedModel,
          contents: payload.trimmedMessages,
          config: {
            systemInstruction: payload.systemInstruction,
            ...(thinkingConfig ? { thinkingConfig } : {}),
          },
        });
      } catch (err) {
        if (thinkingConfig && isThinkingConfigRejection(err)) {
          response = await ai.models.generateContent({
            model: selectedModel,
            contents: payload.trimmedMessages,
            config: {
              systemInstruction: payload.systemInstruction,
            },
          });
        } else {
          throw err;
        }
      }

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try rephrasing your question.',
          rawError: 'Empty text returned by generateContent',
          code: 'EMPTY_RESPONSE',
          retryable: true,
        });
        return;
      }

      cachedWorkingModel = selectedModel;
      res.json({ reply, model: selectedModel });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status === 404 && cachedWorkingModel === selectedModel) {
        cachedWorkingModel = null;
      }
      console.error('[Gemini /api/ai/chat Error]', {
        model: selectedModel || 'unresolved',
        status: formatted.status,
        code: formatted.code,
        rawError: formatted.rawError,
      });
      res.status(formatted.status).json({
        error: formatted.message,
        rawError: formatted.rawError,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  app.post('/api/ai/quiz', async (req, res) => {
    let selectedModel = '';
    try {
      const {
        topic,
        difficulty,
        questionCount,
        count,
        model,
        avoidQuestions,
        batchIndex,
        totalBatches,
      } = req.body as {
        topic?: string;
        difficulty?: 'Beginner' | 'Intermediate' | 'Advanced';
        questionCount?: number;
        count?: number;
        model?: string;
        avoidQuestions?: string[];
        batchIndex?: number;
        totalBatches?: number;
      };

      const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 140) : '';
      if (!cleanTopic) {
        res
          .status(400)
          .json({ error: 'Please enter a study topic for your practice quiz.', code: 'BAD_REQUEST' });
        return;
      }

      const validDifficulty =
        difficulty === 'Beginner' || difficulty === 'Intermediate' || difficulty === 'Advanced'
          ? difficulty
          : 'Intermediate';

      const requestedCount = Math.min(
        25,
        Math.max(1, Math.round(Number(questionCount ?? count) || 5))
      );

      const safeAvoidList = Array.isArray(avoidQuestions)
        ? avoidQuestions
            .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
            .slice(-40)
            .map((q) => q.trim().slice(0, 100))
        : [];

      const batchNum = typeof batchIndex === 'number' && batchIndex > 0 ? batchIndex : 1;
      const angle = QUIZ_BATCH_FOCUS_ANGLES[(batchNum - 1) % QUIZ_BATCH_FOCUS_ANGLES.length];

      const batchFocusHint =
        typeof totalBatches === 'number' && totalBatches > 1
          ? ` Batch ${batchNum} of ${totalBatches}: focus specifically on ${angle} so questions do not overlap with other batches.`
          : '';

      const avoidClause =
        safeAvoidList.length > 0
          ? ` Do not repeat these questions:\n- ${safeAvoidList.join('\n- ')}`
          : '';

      const ai = getGeminiClient();
      selectedModel = await resolveSelectedModel(ai, model);
      const thinkingConfig = buildLowLatencyThinkingConfig(selectedModel);

      const quizContents = `Generate ${requestedCount} unique, concise ${validDifficulty}-level MCQs on "${cleanTopic}".${batchFocusHint} Keep stems brief (1 sentence), provide 4 concise options, set correctAnswer to the exact right option string, correctIndex (0-3), and give a crisp 1-sentence explanation (<=20 words).${avoidClause}`;

      const baseQuizConfig = {
        systemInstruction:
          'You are a university professor creating concise, accurate multiple-choice exams. Return strict compact JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Concise quiz title.',
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctAnswer: { type: Type.STRING },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctAnswer', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      };

      let response;
      try {
        response = await ai.models.generateContent({
          model: selectedModel,
          contents: quizContents,
          config: {
            ...baseQuizConfig,
            ...(thinkingConfig ? { thinkingConfig } : {}),
          },
        });
      } catch (err) {
        if (thinkingConfig && isThinkingConfigRejection(err)) {
          response = await ai.models.generateContent({
            model: selectedModel,
            contents: quizContents,
            config: baseQuizConfig,
          });
        } else {
          throw err;
        }
      }

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson) as {
        title?: string;
        questions?: Array<{
          question: string;
          options: string[];
          correctAnswer?: string;
          correctIndex?: number;
          explanation: string;
        }>;
      };

      if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        res.status(502).json({
          error: 'Quiz generation returned an invalid format. Please try again.',
          rawError: 'Parsed quiz JSON contained zero questions',
          code: 'EMPTY_RESPONSE',
          retryable: true,
        });
        return;
      }

      const normalized = {
        id: `quiz-${Date.now()}`,
        title: parsed.title || `${cleanTopic} Practice Quiz`,
        topic: cleanTopic,
        difficulty: validDifficulty,
        questions: parsed.questions.slice(0, requestedCount).map((q, idx) => {
          const options = Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [];
          const matchedByAnswer =
            typeof q.correctAnswer === 'string'
              ? options.findIndex(
                  (opt) => opt.trim().toLowerCase() === q.correctAnswer!.trim().toLowerCase()
                )
              : -1;
          const fallbackIdx = Math.min(
            Math.max(0, options.length - 1),
            Math.max(0, Number(q.correctIndex) || 0)
          );
          const correctIndex = matchedByAnswer >= 0 ? matchedByAnswer : fallbackIdx;
          return {
            id: `q-${idx + 1}`,
            question: String(q.question || ''),
            options,
            correctIndex,
            correctAnswer: options[correctIndex] ?? String(q.correctAnswer || ''),
            explanation: String(q.explanation || ''),
          };
        }),
      };

      cachedWorkingModel = selectedModel;
      res.json({ ...normalized, model: selectedModel });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status === 404 && cachedWorkingModel === selectedModel) {
        cachedWorkingModel = null;
      }
      console.error('[Gemini /api/ai/quiz Error]', {
        model: selectedModel || 'unresolved',
        status: formatted.status,
        code: formatted.code,
        rawError: formatted.rawError,
      });
      res.status(formatted.status).json({
        error: formatted.message,
        rawError: formatted.rawError,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Learning Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
