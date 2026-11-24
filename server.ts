import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to use AI Study Assistant and Quiz Generation.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached on the Gemini API. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to reach Gemini right now. Please try again shortly.',
  };
}

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { messages, mode, speed } = req.body as {
        messages?: ChatTurnInput[];
        mode?: 'ask' | 'summarize' | 'explain' | 'exam-prep';
        speed?: 'standard' | 'fast';
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Please provide at least one message.' });
        return;
      }

      const trimmedMessages = messages
        .slice(-14)
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .map((m) => ({
          role: m.role,
          parts: [{ text: m.text.trim().slice(0, 8000) }],
        }));

      if (trimmedMessages.length === 0) {
        res.status(400).json({ error: 'Message content cannot be empty.' });
        return;
      }

      const modeInstructions: Record<string, string> = {
        ask: 'Answer clearly and rigorously for a university student. Use clean bullet points, key definitions, and short worked examples when helpful.',
        summarize:
          'Synthesize the provided notes or topic into a structured study sheet with: 1) Core Takeaways, 2) Key Terms & Definitions, and 3) 2 Quick Self-Check Questions.',
        explain:
          'Break down the concept step-by-step from intuition to formal academic precision. Include an analogy, formal notation or mechanism, and one common exam pitfall to avoid.',
        'exam-prep':
          'Build a focused university exam preparation plan: 1) High-yield topics to prioritize, 2) A day-by-day or session-by-session study schedule, and 3) Active recall drills and sample exam prompts.',
      };

      const systemInstruction =
        'You are the Superior Learning Hub AI Study Assistant for university and college students. Maintain context across the conversation, be accurate, structured, and encouraging using clean Markdown. ' +
        (modeInstructions[mode ?? 'ask'] ?? modeInstructions.ask);

      const useFastModel = speed === 'fast';
      const selectedModel = useFastModel ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: selectedModel,
        contents: trimmedMessages,
        config: {
          systemInstruction,
          ...(useFastModel
            ? {}
            : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try rephrasing your question.' });
        return;
      }

      res.json({ reply, model: selectedModel });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/quiz', async (req, res) => {
    try {
      const { topic, difficulty, count } = req.body as {
        topic?: string;
        difficulty?: 'Beginner' | 'Intermediate' | 'Advanced';
        count?: number;
      };

      const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 140) : '';
      if (!cleanTopic) {
        res.status(400).json({ error: 'Please enter a study topic for your practice quiz.' });
        return;
      }

      const validDifficulty =
        difficulty === 'Beginner' || difficulty === 'Intermediate' || difficulty === 'Advanced'
          ? difficulty
          : 'Intermediate';

      const questionCount = Math.min(8, Math.max(3, Number(count) || 5));

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a ${validDifficulty}-level university practice quiz on "${cleanTopic}" with exactly ${questionCount} multiple-choice questions. Each question must have 4 plausible options, a single correctIndex (0 to 3), and a concise 1-2 sentence explanation.`,
        config: {
          systemInstruction:
            'You are a university professor crafting clear, accurate multiple-choice practice exams. Return strict JSON matching the requested schema.',
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson) as {
        title?: string;
        questions?: Array<{
          question: string;
          options: string[];
          correctIndex: number;
          explanation: string;
        }>;
      };

      if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        res.status(502).json({ error: 'Quiz generation returned an invalid format. Please try again.' });
        return;
      }

      const normalized = {
        id: `quiz-${Date.now()}`,
        title: parsed.title || `${cleanTopic} Practice Quiz`,
        topic: cleanTopic,
        difficulty: validDifficulty,
        questions: parsed.questions.slice(0, questionCount).map((q, idx) => ({
          id: `q-${idx + 1}`,
          question: String(q.question || ''),
          options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
          correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
          explanation: String(q.explanation || ''),
        })),
      };

      res.json(normalized);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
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
