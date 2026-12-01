const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const SUPPORTED_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'] as const;
type SupportedGeminiModel = (typeof SUPPORTED_MODELS)[number];

const QUIZ_BATCH_FOCUS_ANGLES = [
  'core definitions, terminology, and foundational principles',
  'mechanisms, step-by-step processes, and cause-and-effect relationships',
  'applied scenarios, calculations, and real-world problem solving',
  'comparisons, trade-offs, edge cases, and common misconceptions',
  'experimental interpretation, analysis, and synthesis across subtopics',
  'advanced implications, failure modes, and exam-style conceptual traps',
];

export const config = {
  api: {
    bodyParser: false,
  },
};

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

type GeminiRestPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface UpstreamErrorDetails {
  status: number;
  message: string;
  rawError: string;
  code: string;
  retryable: boolean;
}

function getEnv(key: string): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return (env?.[key] || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function getGeminiApiKey(): string {
  return getEnv('GEMINI_API_KEY') || getEnv('VITE_GEMINI_API_KEY');
}

function resolveModel(requested?: unknown): SupportedGeminiModel {
  if (typeof requested === 'string') {
    const clean = requested.replace(/^models\//i, '').trim().toLowerCase();
    const matched = SUPPORTED_MODELS.find((m) => m === clean);
    if (matched) return matched;
  }
  return SUPPORTED_MODELS[0];
}

function setCorsHeaders(req: any, res: any): void {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function resolveAction(req: any): string {
  const queryPath = req.query?.path;
  let rawPath = '';
  if (Array.isArray(queryPath) && queryPath.length > 0) {
    rawPath = queryPath.join('/');
  } else if (typeof queryPath === 'string' && queryPath.trim()) {
    rawPath = queryPath;
  } else {
    const rawUrl = typeof req.url === 'string' ? req.url : '/api/ai';
    const parsed = new URL(rawUrl, 'http://localhost');
    rawPath = parsed.pathname.replace(/^\/api\/ai\/?/, '');
  }
  return rawPath.replace(/^\/+|\/+$/g, '').toLowerCase();
}

async function readJsonBody(req: any): Promise<Record<string, any>> {
  if (req.body && typeof req.body === 'object' && !(req.body instanceof Uint8Array)) {
    return req.body as Record<string, any>;
  }
  if (typeof req.body === 'string') {
    return req.body.trim() ? (JSON.parse(req.body) as Record<string, any>) : {};
  }
  if (req.body instanceof Uint8Array) {
    const decoded = new TextDecoder().decode(req.body);
    return decoded.trim() ? (JSON.parse(decoded) as Record<string, any>) : {};
  }

  if (!req.readableEnded && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    for await (const chunk of req) {
      if (typeof chunk === 'string') {
        chunks.push(new TextEncoder().encode(chunk));
      } else if (chunk instanceof Uint8Array) {
        chunks.push(chunk);
      }
    }
    if (chunks.length > 0) {
      const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const decoded = new TextDecoder().decode(merged);
      return decoded.trim() ? (JSON.parse(decoded) as Record<string, any>) : {};
    }
  }

  return {};
}

async function parseGoogleErrorResponse(res: Response): Promise<UpstreamErrorDetails> {
  const status = res.status || 500;
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    rawText = res.statusText || '';
  }

  let googleMessage = '';
  let googleStatus = '';
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { code?: number; message?: string; status?: string };
      message?: string;
    };
    if (parsed?.error && typeof parsed.error === 'object') {
      googleMessage = String(parsed.error.message || '').trim();
      googleStatus = String(parsed.error.status || '').trim();
    } else if (typeof parsed?.message === 'string') {
      googleMessage = parsed.message.trim();
    }
  } catch {
    // Non-JSON upstream error body
  }

  const detail = googleMessage || rawText.trim().slice(0, 400) || res.statusText || 'Request failed';
  const statusTag = googleStatus ? ` (${googleStatus})` : '';
  const formattedMessage = `HTTP ${status}${statusTag}: ${detail}`;

  let code = googleStatus || 'UPSTREAM_ERROR';
  if (status === 401 || status === 403) code = 'AUTH_ERROR';
  else if (status === 404) code = 'MODEL_NOT_FOUND';
  else if (status === 429) code = 'RATE_LIMIT';
  else if (status === 503) code = 'SERVICE_UNAVAILABLE';
  else if (status === 400) code = 'INVALID_ARGUMENT';

  return {
    status,
    message: formattedMessage,
    rawError: rawText || detail,
    code,
    retryable: status === 429 || status === 503,
  };
}

function isThinkingConfigRejection(err: UpstreamErrorDetails): boolean {
  const lower = `${err.message} ${err.rawError}`.toLowerCase();
  return (
    err.status === 400 &&
    (lower.includes('thinking') ||
      lower.includes('thinkingbudget') ||
      lower.includes('thinking_budget') ||
      lower.includes('thinkingconfig'))
  );
}

function buildChatRequestPayload(body: {
  messages?: ChatTurnInput[];
  mode?: 'ask' | 'summarize' | 'explain' | 'exam-prep';
  speed?: 'standard' | 'fast';
  studyContext?: StudyContextInput;
}):
  | { error: string }
  | {
      trimmedMessages: Array<{ role: 'user' | 'model'; parts: GeminiRestPart[] }>;
      systemInstruction: string;
    } {
  const { messages, mode, speed, studyContext } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: 'Please provide at least one message.' };
  }

  const recentMessages = messages.slice(-8);
  const attachmentTurnIndices = recentMessages
    .map((m, idx) => (Array.isArray(m.attachments) && m.attachments.length > 0 ? idx : -1))
    .filter((idx) => idx >= 0);
  const inlineAllowedIndices = new Set(attachmentTurnIndices.slice(-2));

  const trimmedMessages = recentMessages
    .map((m, idx) => {
      if (!m || (m.role !== 'user' && m.role !== 'model')) return null;

      const parts: GeminiRestPart[] = [];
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
      (entry): entry is { role: 'user' | 'model'; parts: GeminiRestPart[] } => entry !== null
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

function extractTextFromGeminiPayload(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: any) => p && !p.thought && typeof p.text === 'string')
    .map((p: any) => p.text)
    .join('');
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function callGeminiRest(
  model: SupportedGeminiModel,
  endpoint: 'generateContent' | 'streamGenerateContent',
  apiKey: string,
  requestBody: Record<string, unknown>
): Promise<Response> {
  const suffix =
    endpoint === 'streamGenerateContent'
      ? ':streamGenerateContent?alt=sse'
      : ':generateContent';
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}${suffix}`;

  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'User-Agent': 'aistudio-build',
    },
    body: JSON.stringify(requestBody),
  });
}

async function handleChatStream(req: any, res: any, apiKey: string) {
  let body: Record<string, any>;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'BAD_REQUEST' });
  }

  const payload = buildChatRequestPayload(body);
  if ('error' in payload) {
    return res.status(400).json({ error: payload.error, code: 'BAD_REQUEST' });
  }

  const selectedModel = resolveModel(body.model);
  const buildBody = (includeThinking: boolean) => ({
    contents: payload.trimmedMessages,
    systemInstruction: {
      parts: [{ text: payload.systemInstruction }],
    },
    ...(includeThinking
      ? {
          generationConfig: {
            thinkingConfig: { thinkingBudget: 0 },
          },
        }
      : {}),
  });

  let upstreamRes = await callGeminiRest(
    selectedModel,
    'streamGenerateContent',
    apiKey,
    buildBody(true)
  );

  if (!upstreamRes.ok) {
    const firstErr = await parseGoogleErrorResponse(upstreamRes);
    if (isThinkingConfigRejection(firstErr)) {
      upstreamRes = await callGeminiRest(
        selectedModel,
        'streamGenerateContent',
        apiKey,
        buildBody(false)
      );
      if (!upstreamRes.ok) {
        const retryErr = await parseGoogleErrorResponse(upstreamRes);
        return res.status(retryErr.status).json({
          error: retryErr.message,
          rawError: retryErr.rawError,
          code: retryErr.code,
          retryable: retryErr.retryable,
        });
      }
    } else {
      return res.status(firstErr.status).json({
        error: firstErr.message,
        rawError: firstErr.rawError,
        code: firstErr.code,
        retryable: firstErr.retryable,
      });
    }
  }

  if (!upstreamRes.body) {
    return res.status(502).json({
      error: 'HTTP 502: Gemini stream returned an empty response body.',
      rawError: 'Empty upstream stream body',
      code: 'EMPTY_RESPONSE',
      retryable: true,
    });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const writeEvent = (eventPayload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(eventPayload)}\n\n`);
    }
  };

  writeEvent({ type: 'meta', model: selectedModel });

  const reader = upstreamRes.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';
  let emittedChars = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });

      const frames = sseBuffer.split(/\r?\n\r?\n/);
      sseBuffer = frames.pop() ?? '';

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
          const text = extractTextFromGeminiPayload(parsed);
          if (text) {
            emittedChars += text.length;
            writeEvent({ type: 'chunk', text });
          }
        } catch {
          // Ignore malformed partial SSE frames
        }
      }
    }

    if (sseBuffer.trim()) {
      const dataLines = sseBuffer
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .filter(Boolean);
      if (dataLines.length > 0) {
        try {
          const parsed = JSON.parse(dataLines.join('\n'));
          const text = extractTextFromGeminiPayload(parsed);
          if (text) {
            emittedChars += text.length;
            writeEvent({ type: 'chunk', text });
          }
        } catch {
          // Ignore trailing non-JSON fragment
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (emittedChars === 0) {
    writeEvent({
      type: 'error',
      error: 'Gemini returned an empty response. Please try rephrasing your question.',
      code: 'EMPTY_RESPONSE',
    });
  } else {
    writeEvent({ type: 'done', model: selectedModel });
  }
  return res.end();
}

async function handleChat(req: any, res: any, apiKey: string) {
  let body: Record<string, any>;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'BAD_REQUEST' });
  }

  const payload = buildChatRequestPayload(body);
  if ('error' in payload) {
    return res.status(400).json({ error: payload.error, code: 'BAD_REQUEST' });
  }

  const selectedModel = resolveModel(body.model);
  const buildBody = (includeThinking: boolean) => ({
    contents: payload.trimmedMessages,
    systemInstruction: {
      parts: [{ text: payload.systemInstruction }],
    },
    ...(includeThinking
      ? {
          generationConfig: {
            thinkingConfig: { thinkingBudget: 0 },
          },
        }
      : {}),
  });

  let upstreamRes = await callGeminiRest(
    selectedModel,
    'generateContent',
    apiKey,
    buildBody(true)
  );

  if (!upstreamRes.ok) {
    const firstErr = await parseGoogleErrorResponse(upstreamRes);
    if (isThinkingConfigRejection(firstErr)) {
      upstreamRes = await callGeminiRest(
        selectedModel,
        'generateContent',
        apiKey,
        buildBody(false)
      );
      if (!upstreamRes.ok) {
        const retryErr = await parseGoogleErrorResponse(upstreamRes);
        return res.status(retryErr.status).json({
          error: retryErr.message,
          rawError: retryErr.rawError,
          code: retryErr.code,
          retryable: retryErr.retryable,
        });
      }
    } else {
      return res.status(firstErr.status).json({
        error: firstErr.message,
        rawError: firstErr.rawError,
        code: firstErr.code,
        retryable: firstErr.retryable,
      });
    }
  }

  const data = await upstreamRes.json();
  const reply = extractTextFromGeminiPayload(data).trim();
  if (!reply) {
    return res.status(502).json({
      error: 'Gemini returned an empty response. Please try rephrasing your question.',
      rawError: 'Empty text returned by generateContent',
      code: 'EMPTY_RESPONSE',
      retryable: true,
    });
  }

  return res.status(200).json({ reply, model: selectedModel });
}

async function handleQuiz(req: any, res: any, apiKey: string) {
  let body: Record<string, any>;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'BAD_REQUEST' });
  }

  const {
    topic,
    difficulty,
    questionCount,
    count,
    model,
    avoidQuestions,
    batchIndex,
    totalBatches,
  } = body;

  const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 140) : '';
  if (!cleanTopic) {
    return res.status(400).json({
      error: 'Please enter a study topic for your practice quiz.',
      code: 'BAD_REQUEST',
    });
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
        .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(-40)
        .map((q: string) => q.trim().slice(0, 100))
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

  const selectedModel = resolveModel(model);

  const quizPrompt = `Generate ${requestedCount} unique, concise ${validDifficulty}-level MCQs on "${cleanTopic}".${batchFocusHint} Keep stems brief (1 sentence), provide 4 concise options, set correctAnswer to the exact right option string, correctIndex (0-3), and give a crisp 1-sentence explanation (<=20 words).${avoidClause}`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      title: {
        type: 'STRING',
        description: 'Concise quiz title.',
      },
      questions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            question: { type: 'STRING' },
            options: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
            correctAnswer: { type: 'STRING' },
            correctIndex: { type: 'INTEGER' },
            explanation: { type: 'STRING' },
          },
          required: ['question', 'options', 'correctAnswer', 'correctIndex', 'explanation'],
        },
      },
    },
    required: ['title', 'questions'],
  };

  const buildBody = (includeThinking: boolean) => ({
    contents: [{ role: 'user', parts: [{ text: quizPrompt }] }],
    systemInstruction: {
      parts: [
        {
          text: 'You are a university professor creating concise, accurate multiple-choice exams. Return strict compact JSON matching the schema.',
        },
      ],
    },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema,
      ...(includeThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });

  let upstreamRes = await callGeminiRest(
    selectedModel,
    'generateContent',
    apiKey,
    buildBody(true)
  );

  if (!upstreamRes.ok) {
    const firstErr = await parseGoogleErrorResponse(upstreamRes);
    if (isThinkingConfigRejection(firstErr)) {
      upstreamRes = await callGeminiRest(
        selectedModel,
        'generateContent',
        apiKey,
        buildBody(false)
      );
      if (!upstreamRes.ok) {
        const retryErr = await parseGoogleErrorResponse(upstreamRes);
        return res.status(retryErr.status).json({
          error: retryErr.message,
          rawError: retryErr.rawError,
          code: retryErr.code,
          retryable: retryErr.retryable,
        });
      }
    } else {
      return res.status(firstErr.status).json({
        error: firstErr.message,
        rawError: firstErr.rawError,
        code: firstErr.code,
        retryable: firstErr.retryable,
      });
    }
  }

  const data = await upstreamRes.json();
  const rawJson = stripJsonCodeFences(extractTextFromGeminiPayload(data));

  let parsed: {
    title?: string;
    questions?: Array<{
      question: string;
      options: string[];
      correctAnswer?: string;
      correctIndex?: number;
      explanation: string;
    }>;
  };

  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return res.status(502).json({
      error: 'HTTP 502: Gemini returned malformed JSON for quiz generation. Please try again.',
      rawError: rawJson.slice(0, 300),
      code: 'INVALID_JSON',
      retryable: true,
    });
  }

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    return res.status(502).json({
      error: 'HTTP 502: Quiz generation returned zero questions. Please try again.',
      rawError: 'Parsed quiz JSON contained zero questions',
      code: 'EMPTY_RESPONSE',
      retryable: true,
    });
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

  return res.status(200).json({ ...normalized, model: selectedModel });
}

export default async function handler(req: any, res: any) {
  setCorsHeaders(req, res);

  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return res.status(204).end();
  }

  const action = resolveAction(req);
  const apiKey = getGeminiApiKey();

  if (!apiKey) {
    return res.status(500).json({
      error:
        'HTTP 500: Gemini API key is not configured. Add GEMINI_API_KEY or VITE_GEMINI_API_KEY in Vercel Environment Variables / AI Studio Secrets.',
      rawError: 'Missing GEMINI_API_KEY and VITE_GEMINI_API_KEY',
      code: 'MISSING_API_KEY',
      retryable: false,
    });
  }

  try {
    if (action === 'models' && method === 'GET') {
      return res.status(200).json({
        models: [...SUPPORTED_MODELS],
        workingModel: SUPPORTED_MODELS[0],
      });
    }

    if (action === 'chat/stream' && method === 'POST') {
      return await handleChatStream(req, res, apiKey);
    }

    if (action === 'chat' && method === 'POST') {
      return await handleChat(req, res, apiKey);
    }

    if (action === 'quiz' && method === 'POST') {
      return await handleQuiz(req, res, apiKey);
    }

    return res.status(404).json({
      error: `HTTP 404: Unknown AI endpoint "/api/ai/${action}".`,
      code: 'UNKNOWN_ENDPOINT',
      retryable: false,
    });
  } catch (err: any) {
    const detail = err?.cause?.message || err?.message || 'Unexpected AI proxy error';
    return res.status(502).json({
      error: `HTTP 502: ${detail}`,
      rawError: detail,
      code: err?.cause?.code || 'PROXY_ERROR',
      retryable: true,
    });
  }
}
