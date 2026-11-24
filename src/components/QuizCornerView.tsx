import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { SAMPLE_QUIZZES } from '../data/mockData';
import type { QuizDeck } from '../types';

interface QuizCornerViewProps {
  onQuizComplete: (scorePct: number) => void;
}

const QUICK_TOPICS = [
  'Data Structures & Graphs',
  'Macroeconomic Policy',
  'Cellular Biology & ATP',
  'Linear Algebra Eigenvalues',
  'Organic Chemistry Mechanisms',
];

export function QuizCornerView({ onQuizComplete }: QuizCornerViewProps) {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate'
  );
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeDeck, setActiveDeck] = useState<QuizDeck | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const startDeck = (deck: QuizDeck) => {
    setActiveDeck(deck);
    setCurrentIdx(0);
    setAnswers({});
    setSubmitted(false);
    setError(null);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic || generating) return;

    setGenerating(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          difficulty,
          count: questionCount,
        }),
      });
      const data = (await res.json()) as QuizDeck & { error?: string };
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Unable to generate quiz questions.');
      }
      startDeck(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
  };

  const handleFinishQuiz = () => {
    if (!activeDeck) return;
    const correct = activeDeck.questions.filter(
      (q) => answers[q.id] === q.correctIndex
    ).length;
    const pct = Math.round((correct / activeDeck.questions.length) * 100);
    setSubmitted(true);
    onQuizComplete(pct);
  };

  if (activeDeck) {
    const total = activeDeck.questions.length;
    const answeredCount = Object.keys(answers).length;
    const currentQ = activeDeck.questions[currentIdx];

    if (submitted) {
      const correctCount = activeDeck.questions.filter(
        (q) => answers[q.id] === q.correctIndex
      ).length;
      const scorePct = Math.round((correctCount / total) * 100);

      return (
        <div className="space-y-6 max-w-4xl">
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-mono text-slate-500">
                {activeDeck.topic} · {activeDeck.difficulty}
              </p>
              <h1 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                {activeDeck.title}
              </h1>
              <p className="text-sm text-slate-600 mt-2">
                You answered{' '}
                <strong className="text-slate-900 tabular-nums">
                  {correctCount} of {total}
                </strong>{' '}
                questions correctly. Review each explanation below.
              </p>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="text-right">
                <p className="text-xs text-slate-500">Final Score</p>
                <p className="font-display text-4xl font-bold text-[#4338CA] tabular-nums">
                  {scorePct}%
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-[#4338CA] flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => startDeck(activeDeck)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-4 h-4" />
              Retake Quiz
            </button>
            <button
              type="button"
              onClick={() => setActiveDeck(null)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg"
            >
              Generate Another Quiz
            </button>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-200/80">
            {activeDeck.questions.map((q, idx) => {
              const userPick = answers[q.id];
              const isCorrect = userPick === q.correctIndex;
              return (
                <div key={q.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                      {idx + 1}. {q.question}
                    </h3>
                    {isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
                        <XCircle className="w-4 h-4" />
                        Incorrect
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {q.options.map((opt, optIdx) => {
                      const isRightOption = optIdx === q.correctIndex;
                      const isUserWrong = optIdx === userPick && !isRightOption;
                      return (
                        <div
                          key={optIdx}
                          className={`px-3.5 py-2.5 rounded-lg border ${
                            isRightOption
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
                              : isUserWrong
                                ? 'bg-red-50 border-red-200 text-red-800'
                                : 'bg-[#F8F9FC] border-slate-200/80 text-slate-600'
                          }`}
                        >
                          <span className="font-mono mr-2">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    <strong className="text-slate-800">Explanation:</strong> {q.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    const selectedForCurrent = answers[currentQ.id];

    return (
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">
              {activeDeck.topic} · {activeDeck.difficulty}
            </p>
            <h1 className="font-display text-2xl font-semibold text-slate-900 mt-0.5">
              {activeDeck.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setActiveDeck(null)}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Exit Quiz
          </button>
        </div>

        {/* Question Progress Bar */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 text-xs text-slate-500 tabular-nums">
            <span>
              Question <strong className="text-slate-900">{currentIdx + 1}</strong> of {total}
            </span>
            <span>
              {answeredCount} of {total} answered
            </span>
          </div>

          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#4338CA] transition-all duration-200"
              style={{ width: `${((currentIdx + 1) / total) * 100}%` }}
            />
          </div>

          <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
            {currentQ.question}
          </h2>

          <div className="space-y-2.5">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedForCurrent === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectOption(currentQ.id, idx)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-colors flex items-start gap-3 ${
                    isSelected
                      ? 'bg-indigo-50/70 border-[#4338CA] text-slate-900 font-medium'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-md font-mono text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-[#4338CA] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="leading-relaxed">{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>

            {currentIdx < total - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(total - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg"
              >
                Next Question
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={answeredCount < total}
                onClick={handleFinishQuiz}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 disabled:opacity-50 rounded-lg"
              >
                Submit & Score Quiz
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          Practice Quiz Corner
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate custom multiple-choice practice exams on any university topic with instant grading.
        </p>
      </div>

      {/* AI Quiz Generator Card */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Generate AI Practice Quiz
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Enter any course topic or exam unit to build a fresh Gemini-generated multiple-choice test.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Study Topic or Course Unit
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Operating Systems Deadlocks & Semaphores"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-[#4338CA] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Difficulty</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    difficulty === lvl
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lvl.slice(0, 3) === 'Int' ? 'Mid' : lvl.slice(0, 3) === 'Adv' ? 'Adv' : 'Intro'}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Questions</label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:border-[#4338CA] focus:outline-none"
            >
              <option value={3}>3 questions</option>
              <option value={5}>5 questions</option>
              <option value={8}>8 questions</option>
            </select>
          </div>

          <div className="lg:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={generating || !topic.trim()}
              className="w-full h-[42px] px-4 bg-[#4338CA] hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Building...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate</span>
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Suggested topics:</span>
          {QUICK_TOPICS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTopic(item)}
              className="px-2.5 py-1 text-xs text-slate-600 bg-[#F8F9FC] border border-slate-200 rounded-md hover:border-indigo-300 hover:text-[#4338CA] transition-colors"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {/* Instant Practice Decks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Ready-to-Take Practice Decks
          </h2>
          <span className="text-xs text-slate-500">Instant start · No wait</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SAMPLE_QUIZZES.map((deck) => (
            <div
              key={deck.id}
              className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between gap-5"
            >
              <div>
                <p className="text-xs text-slate-500 tabular-nums">
                  {deck.topic} · {deck.difficulty} · {deck.questions.length} questions
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 mt-1.5">
                  {deck.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Covers exam-style conceptual problems with instant scoring and detailed answer
                  explanations.
                </p>
              </div>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => startDeck(deck)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#4338CA] bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Start Practice Quiz
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
