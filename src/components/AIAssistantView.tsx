import { useEffect, useRef, useState, type FormEvent } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Send,
  Zap,
} from 'lucide-react';
import type { StudyNote } from '../types';

type StudyMode = 'summarize' | 'explain' | 'exam-prep' | 'ask';
type SpeedMode = 'standard' | 'fast';

interface AssistantTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

interface AIAssistantViewProps {
  onSaveToNotes: (note: Omit<StudyNote, 'id' | 'updatedAt' | 'readTime'>) => void;
}

const STARTER_PROMPTS: Record<StudyMode, string[]> = {
  summarize: [
    'Summarize these lecture notes into a structured study sheet: Oxidative phosphorylation occurs along the inner mitochondrial membrane via Complexes I–IV, pumping protons into the intermembrane space to drive ATP synthase.',
    'Condense the key theorems of eigenvalues, diagonalization, and the Spectral Theorem into a 1-page review.',
  ],
  explain: [
    'Explain Bayes’ Theorem step-by-step using a diagnostic medical test example',
    'Walk me through dynamic programming memoization vs bottom-up tabulation',
  ],
  'exam-prep': [
    'Build a 5-day Exam Prep Plan for CS 301 covering Dynamic Programming, Greedy Proofs, and Shortest Paths',
    'Create a 3-day midterm study schedule for Macroeconomics IS-LM and Monetary Policy',
  ],
  ask: [
    'Compare Dijkstra and Bellman-Ford algorithms with time complexity and edge cases',
    'Explain the difference between SN1 and SN2 reaction mechanisms in Organic Chemistry',
  ],
};

const INITIAL_MESSAGES: AssistantTurn[] = [
  {
    id: 'welcome-ai',
    role: 'model',
    text: 'Welcome to the **Superior Learning Hub AI Study Assistant**. Choose a study preset above—**Summarize Notes**, **Explain Concept**, **Exam Prep Plan**, or **Ask Question**—and I will maintain context across our full study session.',
    timestamp: 'Just now',
  },
];

export function AIAssistantView({ onSaveToNotes }: AIAssistantViewProps) {
  const [mode, setMode] = useState<StudyMode>('summarize');
  const [speed, setSpeed] = useState<SpeedMode>('standard');
  const [messages, setMessages] = useState<AssistantTurn[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    setError(null);
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userTurn: AssistantTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: nowLabel,
    };

    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome-ai')
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages, mode, speed }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Failed to generate a response.');
      }

      const modelTurn: AssistantTurn = {
        id: `model-${Date.now()}`,
        role: 'model',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, modelTurn]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleCopy = (turn: AssistantTurn) => {
    void navigator.clipboard?.writeText(turn.text);
    setCopiedId(turn.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSaveNote = (turn: AssistantTurn, index: number) => {
    const precedingUser = messages
      .slice(0, index)
      .reverse()
      .find((m) => m.role === 'user');
    const title = precedingUser
      ? precedingUser.text.slice(0, 62) + (precedingUser.text.length > 62 ? '...' : '')
      : 'AI Study Guide';
    onSaveToNotes({
      title,
      course: 'AI Study Guide',
      folder: 'Computer Science',
      content: turn.text,
      bookmarked: true,
      source: 'AI Assistant',
    });
    setSavedId(turn.id);
    setTimeout(() => setSavedId(null), 2200);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            AI Study Assistant
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Multi-turn Gemini tutor for note summaries, conceptual breakdowns, and structured exam
            prep plans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Prompt Presets Segmented Control */}
          <div
            role="tablist"
            aria-label="Study assistant preset"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto"
          >
            {(
              [
                { id: 'summarize', label: 'Summarize Notes' },
                { id: 'explain', label: 'Explain Concept' },
                { id: 'exam-prep', label: 'Exam Prep Plan' },
                { id: 'ask', label: 'Ask Question' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                onClick={() => setMode(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSpeed((prev) => (prev === 'standard' ? 'fast' : 'standard'))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              speed === 'fast'
                ? 'bg-indigo-50 border-[#4338CA] text-[#4338CA]'
                : 'bg-white border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {speed === 'fast' ? 'Fast Mode' : 'Standard Tutor'}
          </button>

          <button
            type="button"
            onClick={() => {
              setMessages(INITIAL_MESSAGES);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* Main Conversation Surface */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl flex flex-col h-[calc(100vh-245px)] min-h-[520px] overflow-hidden">
        {/* Starter Prompts Row */}
        <div className="px-5 py-3 border-b border-slate-100 bg-[#F8FAFC] flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Preset prompts:
          </span>
          {STARTER_PROMPTS[mode].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void sendPrompt(prompt)}
              className="px-3 py-1.5 text-xs text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:border-indigo-300 hover:text-[#4338CA] transition-colors whitespace-nowrap shrink-0 max-w-xs truncate"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {messages.map((turn, idx) => {
            const isUser = turn.role === 'user';
            return (
              <div
                key={turn.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-xl px-4 py-3.5 text-sm ${
                    isUser
                      ? 'bg-[#4338CA] text-white'
                      : 'bg-[#F8FAFC] border border-[#E2E8F0] text-slate-800'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                  ) : (
                    <div className="study-markdown">
                      <Markdown>{turn.text}</Markdown>
                    </div>
                  )}
                </div>

                <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                  <span>{isUser ? 'You' : 'Gemini Study Tutor'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{turn.timestamp}</span>
                  {!isUser && turn.id !== 'welcome-ai' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopy(turn)}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 transition-colors"
                      >
                        {copiedId === turn.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveNote(turn, idx)}
                        className="inline-flex items-center gap-1 text-[#4338CA] hover:text-indigo-800 transition-colors font-medium"
                      >
                        {savedId === turn.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Saved to Library</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            <span>Save to Library</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-start">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3.5 text-sm text-slate-600 inline-flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#4338CA]" />
                <span>Generating study guidance with Gemini...</span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="max-w-2xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Unable to complete AI request</p>
                <p className="text-xs text-red-600 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-[#E2E8F0] bg-white flex items-end gap-3"
        >
          <div className="flex-1">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt(input);
                }
              }}
              placeholder={
                mode === 'summarize'
                  ? 'Paste lecture notes or textbook excerpts to summarize...'
                  : mode === 'explain'
                    ? 'Enter a theorem, proof, or mechanism to explain step-by-step...'
                    : mode === 'exam-prep'
                      ? 'Enter your exam subject, topics, and days remaining...'
                      : 'Ask any study question (Press Enter to send, Shift+Enter for new line)...'
              }
              aria-label="Study prompt"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:bg-white focus:outline-none resize-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-11 px-5 bg-[#4338CA] hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
