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
const REQUEST_TIMEOUT_MS = 15000;
const FAST_RETRY_DELAY_MS = 400;
const MAX_FAST_RETRIES = 1;

/**
 * Direct low-latency model order tried immediately without waiting for
 * ai.models.list(). Discovered models are only queried lazily if all direct
 * candidates fail.
 */
export const DIRECT_FAST_GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

let cachedWorkingModel: string | null = readCachedWorkingModel();
let cachedDiscoveredModels: string[] | null = null;
let discoveryPromise: Promise<string[]> | null = null;
const unavailableModels = new Set<string>();

function readCachedWorkingModel(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const stored = window.localStorage.getItem(WORKING_MODEL_STORAGE_KEY)?.trim();
    return stored && /^gemini-[a-z0-9._-]+$/i.test(stored) ? stored : null;
  } catch {
    return null;
  }
}

function writeCachedWorkingModel(model: string | null): void {
  cachedWorkingModel = model;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (model) {
      window.localStorage.setItem(WORKING_MODEL_STORAGE_KEY, model);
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

  constructor(
    message: string,
    status: number,
    options?: { code?: string; rawError?: string; retryable?: boolean }
  ) {
    super(message);
    this.name = 'GeminiRequestError';
    this.status = status;
    this.code = options?.code;
    this.rawError = options?.rawError;
    this.retryable = Boolean(options?.retryable);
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
        `Request timed out after ${Math.round(timeoutMs / 1000)}s.`,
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

async function parseErrorResponse(
  res: Response,
  fallback: string
): Promise<GeminiRequestError> {
  try {
    const data = (await res.json()) as {
      error?: string;
      rawError?: string;
      code?: string;
      retryable?: boolean;
    };
    const message =
      data?.error && typeof data.error === 'string' ? data.error : fallback;
    const retryable =
      typeof data?.retryable === 'boolean'
        ? data.retryable
        : res.status === 503 || res.status === 429;
    return new GeminiRequestError(message, res.status, {
      code: data?.code,
      rawError: data?.rawError ?? message,
      retryable,
    });
  } catch {
    return new GeminiRequestError(fallback, res.status, {
      rawError: `HTTP ${res.status} ${res.statusText}`.trim(),
      retryable: res.status === 503 || res.status === 429,
    });
  }
}

/**
 * Lazily queries /api/ai/models (ai.models.list()) ONLY if direct fast models
 * fail or if explicitly requested, preventing discovery latency on normal calls.
 */
export async function discoverAvailableGeminiModels(forceRefresh = false): Promise<string[]> {
  if (!forceRefresh && cachedDiscoveredModels && cachedDiscoveredModels.length > 0) {
    return cachedDiscoveredModels;
  }
  if (!forceRefresh && discoveryPromise) {
    return discoveryPromise;
  }

  discoveryPromise = (async () => {
    try {
      const response = await fetchWithTimeout(
        forceRefresh ? '/api/ai/models?refresh=true' : '/api/ai/models',
        { method: 'GET' },
        10000
      );

      if (!response.ok) {
        const err = await parseErrorResponse(response, 'Failed to list available Gemini models.');
        console.error('[Gemini Discovery Error]', {
          status: err.status,
          code: err.code,
          rawError: err.rawError,
        });
        if (err.code === 'MISSING_API_KEY' || err.code === 'AUTH_ERROR' || err.status === 403) {
          throw err;
        }
        return [...DIRECT_FAST_GEMINI_MODELS];
      }

      const data = (await response.json()) as {
        models?: string[];
        workingModel?: string | null;
      };

      const models =
        Array.isArray(data.models) && data.models.length > 0
          ? data.models
          : [...DIRECT_FAST_GEMINI_MODELS];

      cachedDiscoveredModels = models;
      if (data.workingModel && !unavailableModels.has(data.workingModel)) {
        writeCachedWorkingModel(data.workingModel);
      }
      return models;
    } catch (err) {
      if (err instanceof GeminiRequestError && err.status === 403) {
        throw err;
      }
      console.error('[Gemini Discovery Error]', err);
      return [...DIRECT_FAST_GEMINI_MODELS];
    } finally {
      discoveryPromise = null;
    }
  })();

  return discoveryPromise;
}

function getDirectCandidateModels(): string[] {
  const ordered: string[] = [];
  if (cachedWorkingModel && !unavailableModels.has(cachedWorkingModel)) {
    ordered.push(cachedWorkingModel);
  }
  for (const model of DIRECT_FAST_GEMINI_MODELS) {
    if (!unavailableModels.has(model) && !ordered.includes(model)) {
      ordered.push(model);
    }
  }
  if (cachedDiscoveredModels) {
    for (const model of cachedDiscoveredModels) {
      if (!unavailableModels.has(model) && !ordered.includes(model)) {
        ordered.push(model);
      }
    }
  }
  return ordered.length > 0 ? ordered : [...DIRECT_FAST_GEMINI_MODELS];
}

function buildFinalUserErrorMessage(
  lastError: GeminiRequestError | null,
  sawHighDemand: boolean,
  sawRateLimit: boolean,
  sawTimeout: boolean,
  sawNotFound: boolean
): string {
  if (sawHighDemand) {
    return 'Gemini is temporarily experiencing high demand (503). Please wait a few seconds and try again.';
  }
  if (sawTimeout) {
    return 'The AI request took longer than expected and timed out. Please try again.';
  }
  if (sawRateLimit) {
    return 'Gemini API rate limit reached (429). Please wait a moment and try again.';
  }
  if (sawNotFound) {
    return 'No compatible Gemini model responded for this API key (404). Please verify your key in Settings > Secrets.';
  }
  if (lastError?.message) {
    return lastError.message;
  }
  return 'Unable to reach the Gemini study service right now. Please try again in a moment.';
}

/**
 * Executes a Gemini operation with zero upfront discovery delay:
 * 1) Tries the localStorage-cached working model first.
 * 2) Tries fast low-latency direct models with a 15s timeout and at most 1 fast
 *    400ms retry on 503/429.
 * 3) Only calls ai.models.list() lazily if every direct model failed.
 */
async function executeWithFastModelFailover<T>(
  label: string,
  operation: (model: string) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const triedModels = new Set<string>();
  const state: {
    lastRequestError: GeminiRequestError | null;
    sawHighDemand: boolean;
    sawRateLimit: boolean;
    sawTimeout: boolean;
    sawNotFound: boolean;
  } = {
    lastRequestError: null,
    sawHighDemand: false,
    sawRateLimit: false,
    sawTimeout: false,
    sawNotFound: false,
  };

  const tryCandidates = async (candidates: string[]): Promise<{ ok: true; value: T } | { ok: false }> => {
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
          return { ok: true, value: result };
        } catch (err) {
          if (signal?.aborted) {
            throw new Error('Request cancelled.');
          }

          if (err instanceof GeminiRequestError) {
            state.lastRequestError = err;
            console.error(`[Gemini ${label}] Model call failed`, {
              model,
              attempt: attempt + 1,
              status: err.status,
              code: err.code,
              rawError: err.rawError,
            });

            // Immediate fail on config, auth, or bad input errors
            if (
              err.code === 'MISSING_API_KEY' ||
              err.code === 'AUTH_ERROR' ||
              err.code === 'BAD_REQUEST' ||
              err.status === 403 ||
              err.status === 400
            ) {
              throw new Error(err.message);
            }

            // 404: cache as unavailable and immediately try next model (0ms delay)
            if (err.status === 404 || err.code === 'MODEL_NOT_FOUND') {
              state.sawNotFound = true;
              unavailableModels.add(model);
              if (cachedWorkingModel === model) {
                writeCachedWorkingModel(null);
              }
              break;
            }

            // 15s Timeout: move immediately to the next faster backup model
            if (err.code === 'TIMEOUT' || err.status === 504) {
              state.sawTimeout = true;
              if (cachedWorkingModel === model) {
                writeCachedWorkingModel(null);
              }
              break;
            }

            // 503/429: at most 1 fast retry after 400ms, then immediately try next model
            if (err.status === 503 || err.code === 'SERVICE_UNAVAILABLE') {
              state.sawHighDemand = true;
              if (attempt < MAX_FAST_RETRIES) {
                await sleep(FAST_RETRY_DELAY_MS);
                continue;
              }
              break;
            }

            if (err.status === 429 || err.code === 'RATE_LIMIT') {
              state.sawRateLimit = true;
              if (attempt < MAX_FAST_RETRIES) {
                await sleep(FAST_RETRY_DELAY_MS);
                continue;
              }
              break;
            }

            break;
          }

          console.error(`[Gemini ${label}] Network error`, { model, attempt: attempt + 1, error: err });
          if (attempt < MAX_FAST_RETRIES) {
            await sleep(FAST_RETRY_DELAY_MS);
            continue;
          }
          break;
        }
      }
    }

    return { ok: false };
  };

  // Phase 1: Cached working model + direct fast models (zero discovery overhead)
  const directOutcome = await tryCandidates(getDirectCandidateModels());
  if (directOutcome.ok) {
    return directOutcome.value;
  }

  // Phase 2: Lazy discovery fallback only if all direct models failed
  const discovered = await discoverAvailableGeminiModels();
  const remainingDiscovered = discovered.filter(
    (m) => !triedModels.has(m) && !unavailableModels.has(m)
  );
  if (remainingDiscovered.length > 0) {
    const discoveredOutcome = await tryCandidates(remainingDiscovered);
    if (discoveredOutcome.ok) {
      return discoveredOutcome.value;
    }
  }

  const finalMessage = buildFinalUserErrorMessage(
    state.lastRequestError,
    state.sawHighDemand,
    state.sawRateLimit,
    state.sawTimeout,
    state.sawNotFound
  );
  console.error(`[Gemini ${label}] All candidate models exhausted`, {
    attemptedModels: Array.from(triedModels),
    lastStatus: state.lastRequestError?.status,
    lastCode: state.lastRequestError?.code,
    lastRawError: state.lastRequestError?.rawError,
  });
  throw new Error(finalMessage);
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
        throw await parseErrorResponse(
          response,
          'Unable to reach the AI Study Assistant right now.'
        );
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
            data.error || 'The AI assistant returned an empty response.',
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
                evt.error || 'Streaming interrupted. Please try again.',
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
          'The AI assistant returned an empty response. Please try again.',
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
      throw await parseErrorResponse(
        response,
        'Unable to generate practice quiz questions right now.'
      );
    }

    const data = (await response.json()) as QuizDeck & { error?: string };
    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      throw new GeminiRequestError(
        data.error || 'Quiz generation returned no questions. Please try again.',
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

  // Warm the cached working model with the first batch if none is cached yet so parallel workers reuse it immediately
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

  // If no working model is cached yet, run batch 1 first so it locks in slh_working_gemini_model
  // before fanning out remaining batches 3-wide in parallel.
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

  // Single fast top-up batch if deduplication removed a few overlapping questions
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
