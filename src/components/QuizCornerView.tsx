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
import {
  generatePracticeQuiz,
  MAX_QUIZ_QUESTIONS,
  MIN_QUIZ_QUESTIONS,
  QUIZ_BATCH_SIZE,
  QUIZ_SINGLE_CALL_MAX,
  type GeneratedQuizResult,
  type QuizGenerationProgress,
} from '../services/geminiService';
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

const QUICK_COUNTS = [5, 15, 30, 50, 100] as const;

export function QuizCornerView({ onQuizComplete }: QuizCornerViewProps) {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate'
  );
  const [questionCountInput, setQuestionCountInput] = useState('10');
  const [countError, setCountError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<QuizGenerationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [partialResult, setPartialResult] = useState<GeneratedQuizResult | null>(null);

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
    setPartialResult(null);
  };

  const handleCountChange = (value: string) => {
    setQuestionCountInput(value);
    if (!value.trim()) {
      setCountError(null);
      return;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < MIN_QUIZ_QUESTIONS || parsed > MAX_QUIZ_QUESTIONS) {
      setCountError(
        `Enter a whole number between ${MIN_QUIZ_QUESTIONS} and ${MAX_QUIZ_QUESTIONS}.`
      );
    } else {
      setCountError(null);
    }
  };

  const handleCountBlur = () => {
    const trimmed = questionCountInput.trim();
    if (!trimmed) {
      setQuestionCountInput('10');
      setCountError(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(
        MAX_QUIZ_QUESTIONS,
        Math.max(MIN_QUIZ_QUESTIONS, Math.round(parsed))
      );
      if (clamped !== parsed) {
        setQuestionCountInput(String(clamped));
        setCountError(null);
      }
    }
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic || generating) return;

    const trimmedCount = questionCountInput.trim();
    let resolvedCount = 10;

    if (trimmedCount === '') {
      resolvedCount = 10;
      setQuestionCountInput('10');
      setCountError(null);
    } else {
      const parsed = Number(trimmedCount);
      if (
        !Number.isFinite(parsed) ||
        !Number.isInteger(parsed) ||
        parsed < MIN_QUIZ_QUESTIONS ||
        parsed > MAX_QUIZ_QUESTIONS
      ) {
        setCountError(
          `Please enter a whole number between ${MIN_QUIZ_QUESTIONS} and ${MAX_QUIZ_QUESTIONS} questions.`
        );
        return;
      }
      resolvedCount = parsed;
      setCountError(null);
    }

    setGenerating(true);
    setError(null);
    setPartialResult(null);
    const totalBatches =
      resolvedCount <= QUIZ_SINGLE_CALL_MAX ? 1 : Math.ceil(resolvedCount / QUIZ_BATCH_SIZE);
    setProgress({
      completed: 0,
      total: resolvedCount,
      batchStart: 1,
      batchEnd: Math.min(
        resolvedCount <= QUIZ_SINGLE_CALL_MAX ? resolvedCount : QUIZ_BATCH_SIZE,
        resolvedCount
      ),
      batchIndex: 1,
      totalBatches,
      activeBatches: 1,
    });

    try {
      const generatedDeck = await generatePracticeQuiz({
        topic: cleanTopic,
        difficulty,
        questionCount: resolvedCount,
        onProgress: (nextProgress) => setProgress(nextProgress),
      });

      if (generatedDeck.partialWarning && generatedDeck.questions.length > 0) {
        setPartialResult(generatedDeck);
      } else {
        startDeck(generatedDeck);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setGenerating(false);
      setProgress(null);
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
          <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="text-xs font-mono text-[#787086]">
                {activeDeck.topic} · {activeDeck.difficulty}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-1">
                {activeDeck.title}
              </h1>
              <p className="text-sm text-[#524B5E] mt-2">
                You answered{' '}
                <strong className="text-[#1E1B24] tabular-nums">
                  {correctCount} of {total}
                </strong>{' '}
                questions correctly. Review each explanation below.
              </p>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="text-right">
                <p className="text-xs font-medium text-[#787086]">Final Score</p>
                <p className="font-display text-4xl font-bold text-[#8C1D7D] tracking-tight tabular-nums">
                  {scorePct}%
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => startDeck(activeDeck)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] shadow-2xs transition-all duration-150 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Retake Quiz
            </button>
            <button
              type="button"
              onClick={() => setActiveDeck(null)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
            >
              Generate Another Quiz
            </button>
          </div>

          <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] divide-y divide-[#F1E6F5] overflow-hidden">
            {activeDeck.questions.map((q, idx) => {
              const userPick = answers[q.id];
              const isCorrect = userPick === q.correctIndex;
              return (
                <div key={q.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="text-sm font-semibold text-[#1E1B24] leading-snug">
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
                          className={`px-3.5 py-2.5 rounded-xl border ${
                            isRightOption
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
                              : isUserWrong
                                ? 'bg-red-50 border-red-200 text-red-800'
                                : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#524B5E]'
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

                  <p className="text-xs text-[#524B5E] leading-relaxed pt-1">
                    <strong className="text-[#1E1B24]">Explanation:</strong> {q.explanation}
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#787086]">
              {activeDeck.topic} · {activeDeck.difficulty}
            </p>
            <h1 className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-0.5">
              {activeDeck.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setActiveDeck(null)}
            className="px-3.5 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] shadow-2xs transition-all duration-150 whitespace-nowrap shrink-0"
          >
            Exit Quiz
          </button>
        </div>

        {/* Question Progress Bar */}
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#787086] tabular-nums">
            <span>
              Question <strong className="text-[#1E1B24]">{currentIdx + 1}</strong> of {total}
            </span>
            <div className="flex items-center gap-3">
              {total > 15 && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[#787086]">
                  <span>Jump to</span>
                  <input
                    type="number"
                    min={1}
                    max={total}
                    value={currentIdx + 1}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      if (Number.isInteger(next) && next >= 1 && next <= total) {
                        setCurrentIdx(next - 1);
                      }
                    }}
                    aria-label="Jump to question number"
                    className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-[#FAF7FC] border border-[#E9D8EE] rounded-lg text-[#1E1B24] focus:bg-white focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none"
                  />
                </label>
              )}
              <span>
                {answeredCount} of {total} answered
              </span>
            </div>
          </div>

          <div className="w-full h-1.5 bg-[#F4EEF8] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#8C1D7D] rounded-full transition-all duration-200"
              style={{ width: `${((currentIdx + 1) / total) * 100}%` }}
            />
          </div>

          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1E1B24] leading-snug break-words">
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
                  className={`w-full min-h-[52px] text-left px-4 py-3.5 rounded-xl border text-sm transition-all duration-150 flex items-start gap-3 ${
                    isSelected
                      ? 'bg-[#F4EEF8] border-[#8C1D7D] ring-1 ring-[#8C1D7D]/20 text-[#1E1B24] font-medium shadow-2xs'
                      : 'bg-white border-[#E9D8EE] hover:border-[#8C1D7D]/45 hover:bg-[#FAF7FC] text-[#1E1B24]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-md font-mono text-xs flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? 'bg-[#8C1D7D] text-white'
                        : 'bg-[#F4EEF8] text-[#524B5E]'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="leading-relaxed break-words min-w-0 flex-1">{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#F1E6F5] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2.5 text-sm font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] disabled:opacity-40 transition-all duration-150 whitespace-nowrap"
            >
              Previous
            </button>

            {currentIdx < total - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(total - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
              >
                Next Question
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={answeredCount < total}
                onClick={handleFinishQuiz}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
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
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
          Practice Quiz Corner
        </h1>
        <p className="text-sm text-[#787086] mt-1">
          Generate custom multiple-choice practice exams on any university topic with instant grading.
        </p>
      </div>

      {/* AI Quiz Generator Card */}
      <section className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
          Generate AI Practice Quiz
        </h2>
        <p className="text-xs text-[#787086] mt-1">
          Enter any course topic or exam unit to build a fresh Gemini-generated multiple-choice test.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {partialResult?.partialWarning && !generating && (
          <div
            role="status"
            className="mt-4 p-4 rounded-xl border border-amber-200 bg-amber-50/90 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-amber-950">
                  Generated {partialResult.partialWarning.generatedCount} of{' '}
                  {partialResult.partialWarning.requestedCount} questions
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Batch {partialResult.partialWarning.failedBatch}/
                  {partialResult.partialWarning.totalBatches} hit a temporary server error after
                  automatic retries. You can start right away with the{' '}
                  {partialResult.questions.length} ready questions or try generating again.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startDeck(partialResult)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
              >
                Start with {partialResult.questions.length} Questions
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPartialResult(null)}
                className="px-3 py-2 text-xs font-medium text-amber-900 bg-white/80 hover:bg-white border border-amber-200 rounded-xl transition-colors whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#524B5E] mb-1.5">
              Study Topic or Course Unit
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Operating Systems Deadlocks & Semaphores"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-[#524B5E] mb-1.5">Difficulty</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4EEF8] border border-[#E9D8EE]/80 rounded-xl">
              {(['Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`py-1.5 text-xs rounded-lg transition-all duration-150 whitespace-nowrap ${
                    difficulty === lvl
                      ? 'bg-white text-[#8C1D7D] font-semibold ring-1 ring-[#E9D8EE]/80 shadow-xs'
                      : 'font-medium text-[#524B5E] hover:text-[#1E1B24]'
                  }`}
                >
                  {lvl.slice(0, 3) === 'Int' ? 'Mid' : lvl.slice(0, 3) === 'Adv' ? 'Adv' : 'Intro'}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="quiz-question-count"
              className="flex items-center justify-between text-xs font-medium text-[#524B5E] mb-1.5"
            >
              <span>Questions</span>
              <span className="text-[11px] font-normal text-[#8E849D] tabular-nums">1–300</span>
            </label>
            <input
              id="quiz-question-count"
              type="number"
              inputMode="numeric"
              min={MIN_QUIZ_QUESTIONS}
              max={MAX_QUIZ_QUESTIONS}
              step={1}
              value={questionCountInput}
              onChange={(e) => handleCountChange(e.target.value)}
              onBlur={handleCountBlur}
              disabled={generating}
              placeholder="10"
              aria-invalid={Boolean(countError)}
              className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#FAF7FC] border rounded-xl text-[#1E1B24] focus:bg-white focus:ring-2 focus:outline-none transition-all duration-150 ${
                countError
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15'
                  : 'border-[#E9D8EE] focus:border-[#8C1D7D] focus:ring-[#8C1D7D]/15'
              }`}
            />
          </div>

          <div className="lg:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={generating || !topic.trim() || Boolean(countError)}
              className="w-full h-[42px] px-4 bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 text-white text-sm font-medium rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span className="tabular-nums">
                    {progress && progress.totalBatches > 1
                      ? `Batch ${progress.batchIndex}/${progress.totalBatches}`
                      : 'Building...'}
                  </span>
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

        {countError && (
          <p role="alert" className="mt-2.5 text-xs text-red-600 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{countError}</span>
          </p>
        )}

        {/* Quick-Fill Question Count Presets */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#787086]">Quick count:</span>
          {QUICK_COUNTS.map((preset) => {
            const isSelected = Number(questionCountInput) === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={generating}
                onClick={() => {
                  setQuestionCountInput(String(preset));
                  setCountError(null);
                }}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-[#F4EEF8] border-[#8C1D7D] text-[#8C1D7D] font-semibold'
                    : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D]'
                }`}
              >
                {preset}
              </button>
            );
          })}
          <span className="text-[11px] text-[#8E849D]">
            or type any exact count up to {MAX_QUIZ_QUESTIONS}
          </span>
        </div>

        {/* Live Batched Generation Progress + Skeleton Preview */}
        {generating && progress && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 p-4 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-[#1E1B24]">
                <Loader2 className="w-4 h-4 animate-spin text-[#8C1D7D] shrink-0" />
                <span>
                  {progress.statusMessage
                    ? progress.statusMessage
                    : progress.totalBatches > 1
                      ? `Generating batch ${progress.batchIndex}/${progress.totalBatches} (${progress.batchStart}–${progress.batchEnd} of ${progress.total})...`
                      : `Generating ${progress.total} practice ${progress.total === 1 ? 'question' : 'questions'}...`}
                </span>
              </div>
              <span className="font-mono tabular-nums text-[#787086]">
                {progress.totalBatches > 1
                  ? `${progress.completed}/${progress.total} ready · batch ${progress.batchIndex}/${progress.totalBatches}`
                  : `${progress.total} MCQs`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-[#ECE0F4] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#8C1D7D] rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(
                    8,
                    Math.min(100, Math.round((progress.completed / progress.total) * 100))
                  )}%`,
                }}
              />
            </div>
            <div className="pt-2 space-y-2 animate-pulse" aria-hidden="true">
              <div className="h-3 bg-[#ECE0F4] rounded-full w-3/4" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="h-8 bg-white border border-[#E9D8EE]/80 rounded-lg" />
                <div className="h-8 bg-white border border-[#E9D8EE]/80 rounded-lg" />
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-[#F1E6F5] flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#787086]">Suggested topics:</span>
          {QUICK_TOPICS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTopic(item)}
              className="px-2.5 py-1 text-xs text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] rounded-lg hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8]/60 transition-all duration-150"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {/* Instant Practice Decks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
            Ready-to-Take Practice Decks
          </h2>
          <span className="text-xs text-[#787086] shrink-0">Instant start · No wait</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SAMPLE_QUIZZES.map((deck) => (
            <div
              key={deck.id}
              className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.03] hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] p-6 flex flex-col justify-between gap-5 transition-all duration-150"
            >
              <div>
                <p className="text-xs text-[#787086] tabular-nums">
                  {deck.topic} · {deck.difficulty} · {deck.questions.length} questions
                </p>
                <h3 className="font-display text-base font-semibold text-[#1E1B24] mt-1.5">
                  {deck.title}
                </h3>
                <p className="text-xs text-[#524B5E] mt-1.5 leading-relaxed">
                  Covers exam-style conceptual problems with instant scoring and detailed answer
                  explanations.
                </p>
              </div>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => startDeck(deck)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] rounded-xl transition-all duration-150 whitespace-nowrap"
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
