import type { QuizDeck } from '../types';

export type StudyMode = 'summarize' | 'explain' | 'exam-prep' | 'ask';
export type SpeedMode = 'standard' | 'fast';
export type QuizDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type VoiceLanguagePreference = 'auto' | 'ur' | 'en';

export interface StudyAttachment {
  id: string;
  name: string;
  mimeType: string;
  base64Data?: string;
  previewUrl?: string;
  audioUrl?: string;
  durationSec?: number;
  textContent?: string;
  sizeBytes?: number;
}

export interface StudyChatMessage {
  role: 'user' | 'model';
  text: string;
  attachments?: Array<{
    name: string;
    mimeType: string;
    base64Data?: string;
    textContent?: string;
  }>;
}

export interface StudyContext {
  mode?: StudyMode;
  speed?: SpeedMode;
  voiceLanguage?: VoiceLanguagePreference;
  course?: string;
  notes?: string;
}

export interface AskStudyOptions {
  onToken?: (fullText: string, delta: string) => void;
  signal?: AbortSignal;
}

export interface QuizGenerationProgress {
  completed: number;
  total: number;
  batchStart: number;
  batchEnd: number;
  batchIndex: number;
  totalBatches: number;
  activeBatches?: number;
}

export interface GenerateQuizParams {
  topic: string;
  difficulty: QuizDifficulty;
  questionCount: number;
  onProgress?: (progress: QuizGenerationProgress) => void;
}

export const MIN_QUIZ_QUESTIONS = 1;
export const MAX_QUIZ_QUESTIONS = 300;
const QUIZ_BATCH_SIZE = 20;
const QUIZ_CONCURRENCY = 3;
const MAX_CHAT_HISTORY_MESSAGES = 8;

const WORKING_MODEL_STORAGE_KEY = 'slh_working_gemini_model';
const REQUEST_TIMEOUT_MS = 30000;
const FAST_RETRY_DELAY_MS = 400;
const MAX_FAST_RETRIES = 1;
const GEMINI_REST_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const QUIZ_BATCH_FOCUS_ANGLES = [
  'core definitions, terminology, and foundational principles',
  'mechanisms, step-by-step processes, and cause-and-effect relationships',
  'applied scenarios, calculations, and real-world problem solving',
  'comparisons, trade-offs, edge cases, and common misconceptions',
  'experimental interpretation, analysis, and synthesis across subtopics',
  'advanced implications, failure modes, and exam-style conceptual traps',
];

/**
 * Primary and fallback Gemini models used across AI Study Assistant and
 * Practice Quiz Corner (Gemini 3.5 Flash family; no retired models).
 */
export const DIRECT_FAST_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
] as const;

const ALLOWED_MODEL_SET = new Set<string>(DIRECT_FAST_GEMINI_MODELS);

let cachedWorkingModel: string | null = readCachedWorkingModel();
const unavailableModels = new Set<string>();

function readTrimmedClientApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function readCachedWorkingModel(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const stored = window.localStorage.getItem(WORKING_MODEL_STORAGE_KEY)?.trim().toLowerCase();
    if (stored && ALLOWED_MODEL_SET.has(stored)) {
      return stored;
    }
    if (stored) {
      window.localStorage.removeItem(WORKING_MODEL_STORAGE_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedWorkingModel(model: string | null): void {
  const validModel = model && ALLOWED_MODEL_SET.has(model) ? model : null;
  cachedWorkingModel = validModel;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (validModel) {
      window.localStorage.setItem(WORKING_MODEL_STORAGE_KEY, validModel);
    } else {
      window.localStorage.removeItem(WORKING_MODEL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

class GeminiRequestError extends Error {
  status: number;
  code?: string;
  rawError?: string;
  retryable: boolean;
  isNonApiProxyMiss?: boolean;

  constructor(
    message: string,
    status: number,
    options?: {
      code?: string;
      rawError?: string;
      retryable?: boolean;
      isNonApiProxyMiss?: boolean;
    }
  ) {
    super(message);
    this.name = 'GeminiRequestError';
    this.status = status;
    this.code = options?.code;
    this.rawError = options?.rawError;
    this.retryable = Boolean(options?.retryable);
    this.isNonApiProxyMiss = Boolean(options?.isNonApiProxyMiss);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new GeminiRequestError(
        `HTTP 504: Request timed out after ${Math.round(timeoutMs / 1000)}s.`,
        504,
        { code: 'TIMEOUT', rawError: `Timeout after ${timeoutMs}ms`, retryable: true }
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function formatHttpError(status: number, detail: string, statusTag?: string): string {
  const cleanDetail = detail.trim();
  if (/^HTTP\s+\d{3}\b/i.test(cleanDetail)) {
    return cleanDetail;
  }
  const tag = statusTag ? ` (${statusTag})` : '';
  return `HTTP ${status}${tag}: ${cleanDetail || 'Request failed'}`;
}

async function parseErrorResponse(
  res: Response,
  fallback: string
): Promise<GeminiRequestError> {
  const status = res.status || 500;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  let rawText = '';

  try {
    rawText = await res.text();
  } catch {
    rawText = res.statusText || '';
  }

  if (rawText.trim()) {
    try {
      const data = JSON.parse(rawText) as {
        error?:
          | string
          | {
              code?: number;
              message?: string;
              status?: string;
            };
        message?: string;
        rawError?: string;
        code?: string;
        retryable?: boolean;
      };

      // Google REST API error format: { error: { code, message, status } }
      if (data?.error && typeof data.error === 'object') {
        const gMsg = String(data.error.message || fallback).trim();
        const gStatus = String(data.error.status || '').trim();
        const code =
          status === 401 || status === 403
            ? 'AUTH_ERROR'
            : status === 404
              ? 'MODEL_NOT_FOUND'
              : status === 429
                ? 'RATE_LIMIT'
                : status === 503
                  ? 'SERVICE_UNAVAILABLE'
                  : gStatus || 'UPSTREAM_ERROR';

        return new GeminiRequestError(formatHttpError(status, gMsg, gStatus), status, {
          code,
          rawError: rawText,
          retryable: status === 503 || status === 429,
        });
      }

      // Backend JSON format: { error: string, code, rawError, retryable }
      const backendMsg =
        typeof data?.error === 'string' && data.error.trim()
          ? data.error.trim()
          : typeof data?.message === 'string' && data.message.trim()
            ? data.message.trim()
            : fallback;

      const retryable =
        typeof data?.retryable === 'boolean'
          ? data.retryable
          : status === 503 || status === 429;

      return new GeminiRequestError(formatHttpError(status, backendMsg), status, {
        code: data?.code,
        rawError: data?.rawError ?? rawText,
        retryable,
      });
    } catch {
      // Non-JSON response (e.g., HTML 404 page from static host when /api/ai is missing)
    }
  }

  const isHtmlOrPlainMiss =
    (status === 404 || status === 405) &&
    !contentType.includes('application/json');

  const compactRaw = rawText
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  const detail = compactRaw || res.statusText || fallback;

  return new GeminiRequestError(formatHttpError(status, detail), status, {
    code: status === 404 ? 'ENDPOINT_NOT_FOUND' : undefined,
    rawError: rawText || `HTTP ${status} ${res.statusText}`.trim(),
    retryable: status === 503 || status === 429,
    isNonApiProxyMiss: isHtmlOrPlainMiss,
  });
}

export async function discoverAvailableGeminiModels(): Promise<string[]> {
  return [...DIRECT_FAST_GEMINI_MODELS];
}

function getDirectCandidateModels(): string[] {
  const ordered: string[] = [];
  if (
    cachedWorkingModel &&
    ALLOWED_MODEL_SET.has(cachedWorkingModel) &&
    !unavailableModels.has(cachedWorkingModel)
  ) {
    ordered.push(cachedWorkingModel);
  }
  for (const model of DIRECT_FAST_GEMINI_MODELS) {
    if (!unavailableModels.has(model) && !ordered.includes(model)) {
      ordered.push(model);
    }
  }
  return ordered.length > 0 ? ordered : [...DIRECT_FAST_GEMINI_MODELS];
}

function buildFinalUserErrorMessage(lastError: GeminiRequestError | null): string {
  if (lastError?.message) {
    return lastError.message;
  }
  return 'Unable to reach the Gemini study service right now. Please try again in a moment.';
}

async function executeWithFastModelFailover<T>(
  label: string,
  operation: (model: string) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const triedModels = new Set<string>();
  let lastRequestError: GeminiRequestError | null = null;

  const candidates = getDirectCandidateModels();

  for (const model of candidates) {
    if (signal?.aborted) {
      throw new Error('Request cancelled.');
    }
    if (triedModels.has(model)) continue;
    triedModels.add(model);

    for (let attempt = 0; attempt <= MAX_FAST_RETRIES; attempt += 1) {
      try {
        const result = await operation(model);
        writeCachedWorkingModel(model);
        return result;
      } catch (err) {
        if (signal?.aborted) {
          throw new Error('Request cancelled.');
        }

        if (err instanceof GeminiRequestError) {
          lastRequestError = err;
          console.error(`[Gemini ${label}] Model call failed`, {
            model,
            attempt: attempt + 1,
            status: err.status,
            code: err.code,
            message: err.message,
            rawError: err.rawError,
          });

          // Fail immediately on config, auth, or bad input errors with exact upstream message
          if (
            err.code === 'MISSING_API_KEY' ||
            err.code === 'AUTH_ERROR' ||
            err.code === 'BAD_REQUEST' ||
            err.status === 401 ||
            err.status === 403 ||
            err.status === 400
          ) {
            throw new Error(err.message);
          }

          // 404: try the fallback model immediately (e.g., gemini-3.5-flash)
          if (err.status === 404 || err.code === 'MODEL_NOT_FOUND') {
            unavailableModels.add(model);
            if (cachedWorkingModel === model) {
              writeCachedWorkingModel(null);
            }
            break;
          }

          // Timeout: move immediately to the fallback model
          if (err.code === 'TIMEOUT' || err.status === 504) {
            if (cachedWorkingModel === model) {
              writeCachedWorkingModel(null);
            }
            break;
          }

          // 503/429: 1 fast retry after 400ms, then try fallback model
          if (
            err.status === 503 ||
            err.status === 429 ||
            err.code === 'SERVICE_UNAVAILABLE' ||
            err.code === 'RATE_LIMIT'
          ) {
            if (attempt < MAX_FAST_RETRIES) {
              await sleep(FAST_RETRY_DELAY_MS);
              continue;
            }
            break;
          }

          break;
        }

        const errMessage = err instanceof Error ? err.message : String(err ?? 'Network error');
        lastRequestError = new GeminiRequestError(errMessage, 0, {
          code: 'NETWORK_ERROR',
          rawError: errMessage,
          retryable: true,
        });
        console.error(`[Gemini ${label}] Network error`, { model, attempt: attempt + 1, error: err });
        if (attempt < MAX_FAST_RETRIES) {
          await sleep(FAST_RETRY_DELAY_MS);
          continue;
        }
        break;
      }
    }
  }

  const finalMessage = buildFinalUserErrorMessage(lastRequestError);
  console.error(`[Gemini ${label}] All candidate models exhausted`, {
    attemptedModels: Array.from(triedModels),
    lastStatus: lastRequestError?.status,
    lastCode: lastRequestError?.code,
    lastMessage: lastRequestError?.message,
    lastRawError: lastRequestError?.rawError,
  });
  throw new Error(finalMessage);
}

type GeminiRestPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function buildDirectChatRestPayload(
  messages: StudyChatMessage[],
  studyContext: StudyContext
): {
  contents: Array<{ role: 'user' | 'model'; parts: GeminiRestPart[] }>;
  systemInstruction: { parts: Array<{ text: string }> };
} {
  const recentMessages = messages.slice(-MAX_CHAT_HISTORY_MESSAGES);
  const attachmentTurnIndices = recentMessages
    .map((m, idx) => (Array.isArray(m.attachments) && m.attachments.length > 0 ? idx : -1))
    .filter((idx) => idx >= 0);
  const inlineAllowedIndices = new Set(attachmentTurnIndices.slice(-2));

  const contents = recentMessages
    .map((m, idx) => {
      const parts: GeminiRestPart[] = [];
      const cleanText = typeof m.text === 'string' ? m.text.trim().slice(0, 6000) : '';
      const attachments = Array.isArray(m.attachments) ? m.attachments.slice(0, 5) : [];

      if (attachments.length > 0) {
        if (inlineAllowedIndices.has(idx)) {
          for (const att of attachments) {
            const cleanMimeType = (att.mimeType || '').split(';')[0].trim().toLowerCase();
            const safeName = (att.name || 'attachment').slice(0, 120);
            if (
              (cleanMimeType.startsWith('image/') ||
                cleanMimeType.startsWith('audio/') ||
                cleanMimeType === 'application/pdf') &&
              att.base64Data
            ) {
              parts.push({
                inlineData: {
                  mimeType: cleanMimeType,
                  data: att.base64Data,
                },
              });
            } else if (att.textContent?.trim()) {
              parts.push({
                text: `[Attached file: ${safeName}]\n${att.textContent.trim().slice(0, 10000)}`,
              });
            }
          }
        } else {
          const names = attachments.map((att) => att.name || 'file').join(', ');
          parts.push({ text: `[Previously attached study materials: ${names}]` });
        }
      }

      if (cleanText.length > 0) {
        parts.push({ text: cleanText });
      } else if (parts.length > 0) {
        const hasAudio = attachments.some((att) =>
          (att.mimeType || '').toLowerCase().startsWith('audio/')
        );
        parts.push({
          text: hasAudio
            ? "Listen carefully to the student's voice message (Urdu, Roman Urdu, or English) and respond directly in the matching language."
            : 'Please analyze the attached study material and explain or summarize the key concepts clearly.',
        });
      }

      return parts.length > 0 ? { role: m.role, parts } : null;
    })
    .filter(
      (entry): entry is { role: 'user' | 'model'; parts: GeminiRestPart[] } => entry !== null
    );

  const resolvedMode = studyContext.mode ?? 'ask';
  const resolvedSpeed = studyContext.speed ?? 'standard';
  const resolvedVoiceLang = studyContext.voiceLanguage ?? 'auto';

  const modeInstructions: Record<StudyMode, string> = {
    ask: 'Answer clearly and rigorously for a university student. Use clean bullet points, key definitions, and short worked examples when helpful.',
    summarize:
      'Synthesize the provided notes or topic into a structured study sheet with: 1) Core Takeaways, 2) Key Terms & Definitions, and 3) 2 Quick Self-Check Questions.',
    explain:
      'Break down the concept step-by-step from intuition to formal academic precision. Include an analogy, formal notation or mechanism, and one common exam pitfall to avoid.',
    'exam-prep':
      'Build a focused university exam preparation plan: 1) High-yield topics to prioritize, 2) A day-by-day or session-by-session study schedule, and 3) Active recall drills and sample exam prompts.',
  };

  const languageInstructions: Record<VoiceLanguagePreference, string> = {
    auto: ' You seamlessly understand spoken and written Urdu (اردو), Roman Urdu, and English. Detect the language and reply clearly in that same language.',
    ur: ' Reply clearly in natural Urdu script (اردو), keeping scientific or technical terms easy to follow.',
    en: ' Always reply clearly in English.',
  };

  const speedGuidance =
    resolvedSpeed === 'fast'
      ? ' Keep your response concise, direct, and scannable for rapid revision.'
      : '';

  const extraContext =
    studyContext.course || studyContext.notes
      ? `\nStudent context: ${[
          studyContext.course ? `Course: ${studyContext.course.slice(0, 120)}` : '',
          studyContext.notes ? `Notes: ${studyContext.notes.slice(0, 1500)}` : '',
        ]
          .filter(Boolean)
          .join(' | ')}`
      : '';

  const systemText =
    'You are the Superior Learning Hub AI Study Assistant for university and college students. Maintain context across the conversation, be accurate, structured, and encouraging using clean Markdown. ' +
    (modeInstructions[resolvedMode] ?? modeInstructions.ask) +
    (languageInstructions[resolvedVoiceLang] ?? languageInstructions.auto) +
    speedGuidance +
    extraContext;

  return {
    contents,
    systemInstruction: { parts: [{ text: systemText }] },
  };
}

function extractGeminiRestText(payload: any): string {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: any) => p && !p.thought && typeof p.text === 'string')
    .map((p: any) => p.text)
    .join('');
}

function isDirectThinkingConfigRejection(err: GeminiRequestError): boolean {
  const lower = `${err.message} ${err.rawError ?? ''}`.toLowerCase();
  return (
    err.status === 400 &&
    (lower.includes('thinking') ||
      lower.includes('thinkingbudget') ||
      lower.includes('thinking_budget') ||
      lower.includes('thinkingconfig'))
  );
}

async function askStudyAssistantDirectRest(
  model: string,
  apiKey: string,
  messages: StudyChatMessage[],
  studyContext: StudyContext,
  options: AskStudyOptions
): Promise<{ reply: string; model: string }> {
  const payload = buildDirectChatRestPayload(messages, studyContext);
  const url = `${GEMINI_REST_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  const doFetch = (includeThinking: boolean) =>
    fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...payload,
          ...(includeThinking
            ? {
                generationConfig: {
                  thinkingConfig: { thinkingBudget: 0 },
                },
              }
            : {}),
        }),
      },
      REQUEST_TIMEOUT_MS,
      options.signal
    );

  let response = await doFetch(true);

  if (!response.ok) {
    const firstErr = await parseErrorResponse(response, 'Gemini API request failed.');
    if (isDirectThinkingConfigRejection(firstErr)) {
      response = await doFetch(false);
      if (!response.ok) {
        throw await parseErrorResponse(response, 'Gemini API request failed.');
      }
    } else {
      throw firstErr;
    }
  }

  if (!response.body) {
    throw new GeminiRequestError(
      'HTTP 502: Gemini returned an empty response stream.',
      502,
      { code: 'EMPTY_RESPONSE', retryable: true }
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullReply = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        const dataLines = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .filter(Boolean);
        if (dataLines.length === 0) continue;
        const jsonStr = dataLines.join('\n');
        if (jsonStr === '[DONE]') continue;

        try {
          const parsed = JSON.parse(jsonStr);
          const delta = extractGeminiRestText(parsed);
          if (delta) {
            fullReply += delta;
            options.onToken?.(fullReply, delta);
          }
        } catch {
          // Ignore partial SSE JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const cleanReply = fullReply.trim();
  if (!cleanReply) {
    throw new GeminiRequestError(
      'HTTP 502: The AI assistant returned an empty response.',
      502,
      { code: 'EMPTY_RESPONSE', retryable: true }
    );
  }

  return { reply: cleanReply, model };
}

async function generateQuizBatchDirectRest(
  model: string,
  apiKey: string,
  params: {
    topic: string;
    difficulty: QuizDifficulty;
    batchCount: number;
    avoidQuestions: string[];
    batchIndex: number;
    totalBatches: number;
  }
): Promise<QuizDeck> {
  const batchNum = params.batchIndex > 0 ? params.batchIndex : 1;
  const angle = QUIZ_BATCH_FOCUS_ANGLES[(batchNum - 1) % QUIZ_BATCH_FOCUS_ANGLES.length];
  const batchFocusHint =
    params.totalBatches > 1
      ? ` Batch ${batchNum} of ${params.totalBatches}: focus specifically on ${angle} so questions do not overlap with other batches.`
      : '';
  const avoidClause =
    params.avoidQuestions.length > 0
      ? ` Do not repeat these questions:\n- ${params.avoidQuestions.slice(-40).join('\n- ')}`
      : '';

  const prompt = `Generate ${params.batchCount} unique, concise ${params.difficulty}-level MCQs on "${params.topic}".${batchFocusHint} Keep stems brief (1 sentence), provide 4 concise options, set correctAnswer to the exact right option string, correctIndex (0-3), and give a crisp 1-sentence explanation (<=20 words).${avoidClause}`;

  const url = `${GEMINI_REST_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const doFetch = (includeThinking: boolean) =>
    fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          systemInstruction: {
            parts: [
              {
                text: 'You are a university professor creating concise, accurate multiple-choice exams. Return strict compact JSON matching the schema.',
              },
            ],
          },
          generationConfig: {
            responseMimeType: 'application/json',
            ...(includeThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            responseSchema: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                questions: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      question: { type: 'STRING' },
                      options: { type: 'ARRAY', items: { type: 'STRING' } },
                      correctAnswer: { type: 'STRING' },
                      correctIndex: { type: 'INTEGER' },
                      explanation: { type: 'STRING' },
                    },
                    required: ['question', 'options', 'correctAnswer', 'correctIndex', 'explanation'],
                  },
                },
              },
              required: ['title', 'questions'],
            },
          },
        }),
      },
      REQUEST_TIMEOUT_MS
    );

  let response = await doFetch(true);

  if (!response.ok) {
    const firstErr = await parseErrorResponse(response, 'Gemini quiz API request failed.');
    if (isDirectThinkingConfigRejection(firstErr)) {
      response = await doFetch(false);
      if (!response.ok) {
        throw await parseErrorResponse(response, 'Gemini quiz API request failed.');
      }
    } else {
      throw firstErr;
    }
  }

  const rawPayload = await response.json();
  const rawText = extractGeminiRestText(rawPayload)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsed = JSON.parse(rawText) as {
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
    throw new GeminiRequestError(
      'HTTP 502: Quiz generation returned zero questions.',
      502,
      { code: 'EMPTY_RESPONSE', retryable: true }
    );
  }

  return {
    id: `quiz-${Date.now()}`,
    title: parsed.title || `${params.topic} Practice Quiz`,
    topic: params.topic,
    difficulty: params.difficulty,
    questions: parsed.questions.slice(0, params.batchCount).map((q, idx) => {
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
}

/**
 * Sends the last 8 conversation messages (+ optional multimodal attachments) to
 * the SSE streaming Gemini study tutor endpoint so tokens stream live into the UI.
 */
export async function askStudyAssistant(
  messages: StudyChatMessage[],
  studyContext: StudyContext = {},
  options: AskStudyOptions = {}
): Promise<{ reply: string; model: string }> {
  const trimmedHistory = messages.slice(-MAX_CHAT_HISTORY_MESSAGES);

  return executeWithFastModelFailover(
    'StudyAssistant',
    async (model) => {
      const response = await fetchWithTimeout(
        '/api/ai/chat/stream',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: trimmedHistory,
            mode: studyContext.mode ?? 'ask',
            speed: studyContext.speed ?? 'standard',
            studyContext,
            model,
          }),
        },
        REQUEST_TIMEOUT_MS,
        options.signal
      );

      if (!response.ok) {
        const parsedErr = await parseErrorResponse(
          response,
          'Unable to reach the AI Study Assistant right now.'
        );
        // If deployed on a pure static host without /api/ai, fall back directly to Gemini REST using x-goog-api-key
        const clientApiKey = readTrimmedClientApiKey();
        if (parsedErr.isNonApiProxyMiss && clientApiKey) {
          return askStudyAssistantDirectRest(
            model,
            clientApiKey,
            trimmedHistory,
            studyContext,
            options
          );
        }
        throw parsedErr;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/event-stream') || !response.body) {
        const data = (await response.json()) as {
          reply?: string;
          model?: string;
          error?: string;
        };
        if (!data.reply) {
          throw new GeminiRequestError(
            data.error || 'HTTP 502: The AI assistant returned an empty response.',
            502,
            { code: 'EMPTY_RESPONSE', rawError: 'Empty reply payload', retryable: true }
          );
        }
        options.onToken?.(data.reply, data.reply);
        return { reply: data.reply, model: data.model ?? model };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullReply = '';
      let resolvedModel = model;

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const dataLine = rawEvent
              .split('\n')
              .find((line) => line.startsWith('data:'));
            if (!dataLine) continue;

            const jsonStr = dataLine.slice(5).trim();
            if (!jsonStr) continue;

            const evt = JSON.parse(jsonStr) as {
              type?: 'meta' | 'chunk' | 'done' | 'error';
              text?: string;
              model?: string;
              error?: string;
              code?: string;
              rawError?: string;
            };

            if (evt.type === 'meta' && evt.model) {
              resolvedModel = evt.model;
            } else if (evt.type === 'chunk' && typeof evt.text === 'string' && evt.text.length > 0) {
              fullReply += evt.text;
              options.onToken?.(fullReply, evt.text);
            } else if (evt.type === 'done' && evt.model) {
              resolvedModel = evt.model;
            } else if (evt.type === 'error') {
              throw new GeminiRequestError(
                evt.error || 'HTTP 502: Streaming interrupted. Please try again.',
                502,
                { code: evt.code ?? 'STREAM_ERROR', rawError: evt.rawError, retryable: true }
              );
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      const cleanReply = fullReply.trim();
      if (!cleanReply) {
        throw new GeminiRequestError(
          'HTTP 502: The AI assistant returned an empty response. Please try again.',
          502,
          { code: 'EMPTY_RESPONSE', rawError: 'Empty SSE stream', retryable: true }
        );
      }

      return {
        reply: cleanReply,
        model: resolvedModel,
      };
    },
    options.signal
  );
}

function normalizeQuestionKey(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function generateQuizBatch(params: {
  topic: string;
  difficulty: QuizDifficulty;
  batchCount: number;
  avoidQuestions: string[];
  batchIndex: number;
  totalBatches: number;
}): Promise<QuizDeck> {
  return executeWithFastModelFailover('QuizGenerator', async (model) => {
    const response = await fetchWithTimeout(
      '/api/ai/quiz',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: params.topic,
          difficulty: params.difficulty,
          questionCount: params.batchCount,
          avoidQuestions: params.avoidQuestions,
          batchIndex: params.batchIndex,
          totalBatches: params.totalBatches,
          model,
        }),
      },
      REQUEST_TIMEOUT_MS
    );

    if (!response.ok) {
      const parsedErr = await parseErrorResponse(
        response,
        'Unable to generate practice quiz questions right now.'
      );
      const clientApiKey = readTrimmedClientApiKey();
      if (parsedErr.isNonApiProxyMiss && clientApiKey) {
        return generateQuizBatchDirectRest(model, clientApiKey, params);
      }
      throw parsedErr;
    }

    const data = (await response.json()) as QuizDeck & { error?: string };
    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      throw new GeminiRequestError(
        data.error || 'HTTP 502: Quiz generation returned no questions. Please try again.',
        502,
        { code: 'EMPTY_RESPONSE', rawError: 'Empty quiz questions payload', retryable: true }
      );
    }

    return data;
  });
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runner = async () => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  };

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runner()));
  return results;
}

/**
 * Generates a structured multiple-choice practice quiz (1 to 300 questions).
 * - Counts <= 25 run in a single fast low-latency call.
 * - Counts > 25 split into 20-question chunks executed concurrently (up to 3 in
 *   parallel via Promise.all worker pool) and merge cleanly without duplicates.
 */
export async function generatePracticeQuiz({
  topic,
  difficulty,
  questionCount,
  onProgress,
}: GenerateQuizParams): Promise<QuizDeck> {
  const targetCount = Math.min(
    MAX_QUIZ_QUESTIONS,
    Math.max(MIN_QUIZ_QUESTIONS, Math.round(questionCount || 5))
  );

  // Small quizzes (<= 25) finish in a single fast call
  if (targetCount <= 25) {
    onProgress?.({
      completed: 0,
      total: targetCount,
      batchStart: 1,
      batchEnd: targetCount,
      batchIndex: 1,
      totalBatches: 1,
      activeBatches: 1,
    });

    const singleDeck = await generateQuizBatch({
      topic,
      difficulty,
      batchCount: targetCount,
      avoidQuestions: [],
      batchIndex: 1,
      totalBatches: 1,
    });

    const normalizedQuestions = singleDeck.questions.slice(0, targetCount).map((q, idx) => ({
      ...q,
      id: `q-${idx + 1}`,
    }));

    onProgress?.({
      completed: normalizedQuestions.length,
      total: targetCount,
      batchStart: 1,
      batchEnd: targetCount,
      batchIndex: 1,
      totalBatches: 1,
      activeBatches: 0,
    });

    return {
      ...singleDeck,
      questions: normalizedQuestions,
    };
  }

  const chunkSizes: number[] = [];
  let remainingToPlan = targetCount;
  while (remainingToPlan > 0) {
    const size = Math.min(QUIZ_BATCH_SIZE, remainingToPlan);
    chunkSizes.push(size);
    remainingToPlan -= size;
  }

  const totalBatches = chunkSizes.length;
  const seenKeys = new Set<string>();
  const mergedQuestions: QuizDeck['questions'] = [];
  let deckTitle = `${topic} Practice Quiz`;
  let completedBatches = 0;

  const emitProgress = (batchIndex: number) => {
    const batchStart = Math.min(targetCount, mergedQuestions.length + 1);
    const batchEnd = Math.min(targetCount, mergedQuestions.length + QUIZ_BATCH_SIZE);
    onProgress?.({
      completed: mergedQuestions.length,
      total: targetCount,
      batchStart,
      batchEnd,
      batchIndex: Math.min(totalBatches, Math.max(1, batchIndex)),
      totalBatches,
      activeBatches: Math.min(QUIZ_CONCURRENCY, Math.max(0, totalBatches - completedBatches)),
    });
  };

  const mergeBatchDeck = (deck: QuizDeck, isFirstBatch: boolean) => {
    if (isFirstBatch && deck.title) {
      deckTitle = deck.title;
    }
    for (const q of deck.questions) {
      if (mergedQuestions.length >= targetCount) break;
      const key = normalizeQuestionKey(q.question || '');
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      mergedQuestions.push({
        ...q,
        id: `q-${mergedQuestions.length + 1}`,
      });
    }
  };

  emitProgress(1);

  let parallelStartIndex = 0;
  if (!cachedWorkingModel && chunkSizes.length > 1) {
    const firstDeck = await generateQuizBatch({
      topic,
      difficulty,
      batchCount: chunkSizes[0],
      avoidQuestions: [],
      batchIndex: 1,
      totalBatches,
    });
    mergeBatchDeck(firstDeck, true);
    completedBatches += 1;
    parallelStartIndex = 1;
    emitProgress(completedBatches + 1);
  }

  const remainingJobs = chunkSizes.slice(parallelStartIndex).map((size, idx) => ({
    size,
    batchIndex: parallelStartIndex + idx + 1,
  }));

  if (remainingJobs.length > 0) {
    await runWithConcurrency(remainingJobs, QUIZ_CONCURRENCY, async (job) => {
      const deck = await generateQuizBatch({
        topic,
        difficulty,
        batchCount: job.size,
        avoidQuestions: mergedQuestions.slice(-30).map((q) => q.question),
        batchIndex: job.batchIndex,
        totalBatches,
      });
      mergeBatchDeck(deck, job.batchIndex === 1);
      completedBatches += 1;
      emitProgress(completedBatches);
      return deck;
    });
  }

  if (mergedQuestions.length < targetCount) {
    const shortfall = Math.min(QUIZ_BATCH_SIZE, targetCount - mergedQuestions.length);
    emitProgress(totalBatches);
    try {
      const topUpDeck = await generateQuizBatch({
        topic,
        difficulty,
        batchCount: shortfall,
        avoidQuestions: mergedQuestions.slice(-40).map((q) => q.question),
        batchIndex: totalBatches + 1,
        totalBatches: totalBatches + 1,
      });
      mergeBatchDeck(topUpDeck, false);
    } catch {
      // Keep already generated questions if optional top-up fails
    }
  }

  if (mergedQuestions.length === 0) {
    throw new Error('Quiz generation returned no valid questions. Please try again.');
  }

  onProgress?.({
    completed: mergedQuestions.length,
    total: targetCount,
    batchStart: mergedQuestions.length,
    batchEnd: mergedQuestions.length,
    batchIndex: totalBatches,
    totalBatches,
    activeBatches: 0,
  });

  return {
    id: `quiz-${Date.now()}`,
    title: deckTitle,
    topic,
    difficulty,
    questions: mergedQuestions,
  };
}
