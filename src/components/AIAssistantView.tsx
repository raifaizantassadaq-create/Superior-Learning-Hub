import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
} from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  BookmarkPlus,
  Camera,
  Check,
  Copy,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  askStudyAssistant,
  type SpeedMode,
  type StudyAttachment,
  type StudyMode,
} from '../services/geminiService';
import type { StudyNote } from '../types';
import { CameraCaptureModal } from './CameraCaptureModal';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface AssistantTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  attachments?: StudyAttachment[];
}

interface AIAssistantViewProps {
  onSaveToNotes: (note: Omit<StudyNote, 'id' | 'updatedAt' | 'readTime'>) => void;
}

const MAX_ATTACHMENTS_PER_MESSAGE = 5;
const MAX_IMAGE_DIMENSION = 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;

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

const ATTACHMENT_QUICK_PROMPTS = [
  'Explain this diagram step-by-step',
  'Summarize these notes into key takeaways',
  'Solve and walk through this problem',
];

const INITIAL_MESSAGES: AssistantTurn[] = [
  {
    id: 'welcome-ai',
    role: 'model',
    text: 'Welcome to the **Superior Learning Hub AI Study Assistant**. Choose a study preset above—**Summarize Notes**, **Explain Concept**, **Exam Prep Plan**, or **Ask Question**—or speak, snap a photo of your notes, attach a PDF, or paste a screenshot (`Ctrl+V`).',
    timestamp: 'Just now',
  },
];

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, '')
    .replace(/^\s*[-+•]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsText(file);
  });
}

function optimizeImageFile(file: File): Promise<{ dataUrl: string; mimeType: string; base64Data: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          const scale = MAX_IMAGE_DIMENSION / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Image processing failed.');
        }

        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, 0.8);
        const base64Data = dataUrl.split(',')[1] ?? '';
        resolve({ dataUrl, mimeType: outputMime, base64Data });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

async function fileToStudyAttachment(file: File, fallbackName?: string): Promise<StudyAttachment> {
  const safeName = file.name?.trim() || fallbackName || `attachment-${Date.now()}`;
  const mimeType = file.type || (safeName.toLowerCase().endsWith('.txt') ? 'text/plain' : '');

  if (mimeType.startsWith('image/')) {
    const { dataUrl, mimeType: finalMime, base64Data } = await optimizeImageFile(file);
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: safeName,
      mimeType: finalMime,
      base64Data,
      previewUrl: dataUrl,
      sizeBytes: Math.round((base64Data.length * 3) / 4),
    };
  }

  if (mimeType === 'application/pdf' || safeName.toLowerCase().endsWith('.pdf')) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`"${safeName}" exceeds the 10 MB PDF attachment limit.`);
    }
    const dataUrl = await readFileAsDataUrl(file);
    const base64Data = dataUrl.split(',')[1] ?? '';
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: safeName,
      mimeType: 'application/pdf',
      base64Data,
      sizeBytes: file.size,
    };
  }

  if (mimeType === 'text/plain' || safeName.toLowerCase().endsWith('.txt')) {
    if (file.size > MAX_TEXT_BYTES) {
      throw new Error(`"${safeName}" exceeds the 2 MB text file limit.`);
    }
    const textContent = await readFileAsText(file);
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: safeName,
      mimeType: 'text/plain',
      textContent,
      sizeBytes: file.size,
    };
  }

  throw new Error(`"${safeName}" is not supported. Please attach an image, PDF, or text file.`);
}

export function AIAssistantView({ onSaveToNotes }: AIAssistantViewProps) {
  const [mode, setMode] = useState<StudyMode>('summarize');
  const [speed, setSpeed] = useState<SpeedMode>('standard');
  const [messages, setMessages] = useState<AssistantTurn[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<StudyAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [streamingTurnId, setStreamingTurnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [helperNotice, setHelperNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  // Voice input state
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceBaseInputRef = useRef('');

  // Voice read-aloud state
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Camera & lightbox modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  const showNotice = useCallback((message: string, durationMs = 4000) => {
    setHelperNotice(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setHelperNotice(null);
      noticeTimerRef.current = null;
    }, durationMs);
  }, []);

  const stopSpeechOutput = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const stopVoiceInput = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Clean up speech recognition, speech synthesis, active streams, and timers on unmount
  useEffect(() => {
    return () => {
      stopVoiceInput();
      stopSpeechOutput();
      streamAbortRef.current?.abort();
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [stopVoiceInput, stopSpeechOutput]);

  // Close image preview lightbox on Escape
  useEffect(() => {
    if (!previewImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImage]);

  const appendAttachments = useCallback(
    (incoming: StudyAttachment[], sourceNote?: string) => {
      if (incoming.length === 0) return;
      setAttachments((prev) => {
        const availableSlots = Math.max(0, MAX_ATTACHMENTS_PER_MESSAGE - prev.length);
        if (availableSlots === 0) {
          showNotice(`You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`);
          return prev;
        }
        const accepted = incoming.slice(0, availableSlots);
        if (incoming.length > availableSlots) {
          showNotice(
            `Attached ${accepted.length} file${accepted.length > 1 ? 's' : ''} (maximum ${MAX_ATTACHMENTS_PER_MESSAGE} per message).`
          );
        } else if (sourceNote) {
          showNotice(sourceNote, 2600);
        }
        return [...prev, ...accepted];
      });
    },
    [showNotice]
  );

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const processed: StudyAttachment[] = [];
    const failures: string[] = [];

    for (const file of files) {
      try {
        processed.push(await fileToStudyAttachment(file));
      } catch (err) {
        failures.push(err instanceof Error ? err.message : `Could not attach ${file.name}.`);
      }
    }

    if (processed.length > 0) {
      appendAttachments(processed);
    }
    if (failures.length > 0) {
      showNotice(failures[0], 5000);
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((item) => item.type.startsWith('image/'));
    if (imageItems.length === 0) return;

    // Preserve text paste if text is also present, only prevent default for pure image pastes
    const hasPlainText = Boolean(e.clipboardData?.getData('text/plain'));
    if (!hasPlainText) {
      e.preventDefault();
    }

    const processed: StudyAttachment[] = [];
    for (let i = 0; i < imageItems.length; i += 1) {
      const file = imageItems[i].getAsFile();
      if (!file) continue;
      try {
        const ext = file.type.split('/')[1] || 'png';
        const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
        processed.push(
          await fileToStudyAttachment(file, `pasted-screenshot-${stamp}${i > 0 ? `-${i + 1}` : ''}.${ext}`)
        );
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : 'Unable to attach pasted image.',
          4000
        );
      }
    }

    if (processed.length > 0) {
      appendAttachments(
        processed,
        processed.length === 1 ? 'Pasted image attached.' : `${processed.length} pasted images attached.`
      );
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }

    const win = window as WindowWithSpeechRecognition;
    const SpeechRecognitionAPI = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      showNotice(
        'Voice dictation is not supported in this browser. Try Chrome, Edge, or Safari.',
        5000
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      voiceBaseInputRef.current = input.trim();
      let finalCombined = '';

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalCombined = `${finalCombined} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }

        const nextInput = [voiceBaseInputRef.current, finalCombined].filter(Boolean).join(' ').trim();
        if (finalCombined) {
          setInput(nextInput);
        }
        setInterimTranscript(interim);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          showNotice(
            'Microphone access was denied. Allow microphone permissions in your browser to use voice input.',
            5000
          );
        } else if (event.error === 'no-speech') {
          showNotice('No speech detected. Tap the microphone again whenever you are ready.', 3500);
        } else if (event.error !== 'aborted') {
          showNotice(`Voice input stopped (${event.error}). Please try again.`, 4000);
        }
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      setInterimTranscript('');
      recognition.start();
    } catch {
      setIsListening(false);
      setInterimTranscript('');
      showNotice('Could not start voice dictation. Please check microphone permissions.', 4500);
    }
  };

  const handleToggleSpeak = (turn: AssistantTurn) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showNotice('Voice read-aloud is not supported in this browser.', 4000);
      return;
    }

    if (speakingId === turn.id) {
      stopSpeechOutput();
      return;
    }

    window.speechSynthesis.cancel();
    const cleanSpeechText = stripMarkdownForSpeech(turn.text);
    if (!cleanSpeechText) return;

    const utterance = new SpeechSynthesisUtterance(cleanSpeechText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onend = () => {
      setSpeakingId((current) => (current === turn.id ? null : current));
    };
    utterance.onerror = () => {
      setSpeakingId((current) => (current === turn.id ? null : current));
    };

    setSpeakingId(turn.id);
    window.speechSynthesis.speak(utterance);
  };

  const sendPrompt = async (promptText: string, attachedItems: StudyAttachment[] = attachments) => {
    const clean = promptText.trim();
    if ((!clean && attachedItems.length === 0) || loading) return;

    if (isListening) {
      stopVoiceInput();
    }

    setError(null);
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const outgoingAttachments = [...attachedItems];

    const userTurn: AssistantTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: nowLabel,
      attachments: outgoingAttachments.length > 0 ? outgoingAttachments : undefined,
    };

    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInput('');
    setAttachments([]);
    setLoading(true);

    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;
    const modelTurnId = `model-${Date.now()}`;
    let hasInsertedStreamTurn = false;

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome-ai')
        .slice(-8)
        .map((m) => ({
          role: m.role,
          text: m.text,
          attachments: m.attachments?.map((att) => ({
            name: att.name,
            mimeType: att.mimeType,
            base64Data: att.base64Data,
            textContent: att.textContent,
          })),
        }));

      const data = await askStudyAssistant(
        apiMessages,
        { mode, speed },
        {
          signal: controller.signal,
          onToken: (partialText) => {
            if (!hasInsertedStreamTurn) {
              hasInsertedStreamTurn = true;
              setStreamingTurnId(modelTurnId);
              const initialStreamTurn: AssistantTurn = {
                id: modelTurnId,
                role: 'model',
                text: partialText,
                timestamp: new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              };
              setMessages((prev) => [...prev, initialStreamTurn]);
            } else {
              setMessages((prev) =>
                prev.map((turn) =>
                  turn.id === modelTurnId ? { ...turn, text: partialText } : turn
                )
              );
            }
          },
        }
      );

      if (!hasInsertedStreamTurn) {
        const modelTurn: AssistantTurn = {
          id: modelTurnId,
          role: 'model',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, modelTurn]);
      } else {
        setMessages((prev) =>
          prev.map((turn) =>
            turn.id === modelTurnId ? { ...turn, text: data.reply } : turn
          )
        );
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Unable to reach Gemini right now.');
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setStreamingTurnId(null);
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const combinedInput = [input.trim(), interimTranscript.trim()].filter(Boolean).join(' ');
    void sendPrompt(combinedInput, attachments);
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
    const rawTitle =
      precedingUser?.text ||
      precedingUser?.attachments?.[0]?.name ||
      'AI Study Guide';
    const title = rawTitle.slice(0, 62) + (rawTitle.length > 62 ? '...' : '');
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

  const canSubmit = !loading && (Boolean(input.trim()) || Boolean(interimTranscript.trim()) || attachments.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
            AI Study Assistant
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Multi-turn Gemini tutor with voice input, read-aloud explanations, live camera capture,
            PDF/photo uploads, and clipboard screenshot paste.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Prompt Presets Segmented Control */}
          <div
            role="tablist"
            aria-label="Study assistant preset"
            className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl overflow-x-auto"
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
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  mode === item.id
                    ? 'bg-white text-[#8C1D7D] shadow-xs'
                    : 'text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSpeed((prev) => (prev === 'standard' ? 'fast' : 'standard'))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
              speed === 'fast'
                ? 'bg-[#F4EEF8] border-[#8C1D7D] text-[#8C1D7D]'
                : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:bg-[#FAF7FC]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {speed === 'fast' ? 'Fast Mode' : 'Standard Tutor'}
          </button>

          <button
            type="button"
            onClick={() => {
              streamAbortRef.current?.abort();
              stopVoiceInput();
              stopSpeechOutput();
              setMessages(INITIAL_MESSAGES);
              setAttachments([]);
              setStreamingTurnId(null);
              setLoading(false);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* Main Conversation Surface */}
      <div className="bg-white border border-[#E9D8EE] rounded-2xl flex flex-col h-[calc(100vh-245px)] min-h-[540px] overflow-hidden">
        {/* Starter Prompts Row */}
        <div className="px-5 py-3 border-b border-[#F1E6F5] bg-[#FAF7FC] flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-medium text-[#787086] whitespace-nowrap shrink-0">
            Preset prompts:
          </span>
          {STARTER_PROMPTS[mode].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void sendPrompt(prompt, [])}
              className="px-3 py-1.5 text-xs text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] transition-colors whitespace-nowrap shrink-0 max-w-xs truncate"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {messages.map((turn, idx) => {
            const isUser = turn.role === 'user';
            const turnImages = turn.attachments?.filter((a) => a.previewUrl) ?? [];
            const turnFiles = turn.attachments?.filter((a) => !a.previewUrl) ?? [];

            return (
              <div
                key={turn.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3.5 text-sm ${
                    isUser
                      ? 'bg-[#8C1D7D] text-white'
                      : 'bg-[#FAF7FC] border border-[#E9D8EE] text-[#1E1B24]'
                  }`}
                >
                  {isUser ? (
                    <div className="space-y-2.5">
                      {turnImages.length > 0 && (
                        <div
                          className={`grid gap-2 ${
                            turnImages.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                          }`}
                        >
                          {turnImages.map((img) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() =>
                                setPreviewImage({ url: img.previewUrl!, name: img.name })
                              }
                              className="group relative block rounded-xl overflow-hidden border border-white/20 bg-black/10 text-left focus:outline-none focus:ring-2 focus:ring-white/60"
                            >
                              <img
                                src={img.previewUrl}
                                alt={img.name}
                                className="max-h-56 w-full object-cover group-hover:opacity-95 transition-opacity"
                              />
                              <span className="block px-2.5 py-1 text-[11px] text-white/90 bg-black/35 truncate">
                                {img.name}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {turnFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {turnFiles.map((file) => (
                            <div
                              key={file.id}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 border border-white/20 text-xs text-white"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="max-w-[180px] truncate font-medium">
                                {file.name}
                              </span>
                              {file.sizeBytes ? (
                                <span className="text-white/75 text-[11px]">
                                  {formatFileSize(file.sizeBytes)}
                                </span>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}

                      {turn.text ? (
                        <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                      ) : (
                        <p className="text-xs text-white/85 italic">
                          Attached {turn.attachments?.length ?? 1} study{' '}
                          {(turn.attachments?.length ?? 1) === 1 ? 'item' : 'items'} for analysis
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="study-markdown">
                      <Markdown>{turn.text}</Markdown>
                      {streamingTurnId === turn.id && (
                        <span
                          aria-hidden="true"
                          className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#8C1D7D] rounded-xs animate-pulse"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#8E849D] tabular-nums">
                  <span>{isUser ? 'You' : 'Gemini Study Tutor'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{streamingTurnId === turn.id ? 'Streaming...' : turn.timestamp}</span>
                  {!isUser && streamingTurnId !== turn.id && (
                    <button
                      type="button"
                      onClick={() => handleToggleSpeak(turn)}
                      className={`inline-flex items-center gap-1 transition-colors font-medium ${
                        speakingId === turn.id
                          ? 'text-[#8C1D7D]'
                          : 'text-[#787086] hover:text-[#1E1B24]'
                      }`}
                    >
                      {speakingId === turn.id ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  )}
                  {!isUser && turn.id !== 'welcome-ai' && streamingTurnId !== turn.id && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopy(turn)}
                        className="inline-flex items-center gap-1 text-[#787086] hover:text-[#1E1B24] transition-colors"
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
                        className="inline-flex items-center gap-1 text-[#8C1D7D] hover:text-[#7A186D] transition-colors font-medium"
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

          {loading && !streamingTurnId && (
            <div className="flex items-start">
              <div className="bg-[#FAF7FC] border border-[#E9D8EE] rounded-2xl px-4 py-3.5 text-sm text-[#524B5E] inline-flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#8C1D7D]" />
                <span>Connecting to Gemini...</span>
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

        {/* Composer Area */}
        <div className="border-t border-[#E9D8EE] bg-white">
          {/* Voice Listening Banner */}
          {isListening && (
            <div className="px-4 py-2.5 bg-[#FAF7FC] border-b border-[#F1E6F5] flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#8C1D7D] opacity-70" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#8C1D7D]" />
                </span>
                <span className="font-medium text-[#8C1D7D] shrink-0">Listening...</span>
                <span className="text-[#524B5E] truncate italic">
                  {interimTranscript || 'Speak your study question clearly'}
                </span>
              </div>
              <button
                type="button"
                onClick={stopVoiceInput}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#E9D8EE] text-[#524B5E] hover:text-[#8C1D7D] font-medium shrink-0"
              >
                Stop
              </button>
            </div>
          )}

          {/* Subtle Helper Notice (Unsupported browser / paste confirmation / limits) */}
          {helperNotice && (
            <div className="px-4 py-2 bg-[#F4EEF8] border-b border-[#E9D8EE] flex items-center justify-between gap-2 text-xs text-[#524B5E]">
              <span>{helperNotice}</span>
              <button
                type="button"
                onClick={() => setHelperNotice(null)}
                aria-label="Dismiss notice"
                className="p-0.5 text-[#787086] hover:text-[#1E1B24]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Staged Attachments Preview Bar */}
          {attachments.length > 0 && (
            <div className="px-4 pt-3 pb-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {attachments.map((att) =>
                  att.previewUrl ? (
                    <div
                      key={att.id}
                      className="relative group rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] p-1 flex items-center gap-2 pr-7"
                    >
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-12 h-12 rounded-lg object-cover border border-[#E9D8EE] shrink-0 cursor-pointer"
                        onClick={() => setPreviewImage({ url: att.previewUrl!, name: att.name })}
                      />
                      <div className="min-w-0 max-w-[140px]">
                        <p className="text-xs font-medium text-[#1E1B24] truncate">{att.name}</p>
                        <p className="text-[11px] text-[#787086]">
                          {formatFileSize(att.sizeBytes) || 'Image'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Remove ${att.name}`}
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-md bg-white border border-[#E9D8EE] text-[#787086] hover:text-red-600 hover:border-red-200 flex items-center justify-center transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={att.id}
                      className="relative inline-flex items-center gap-2 pl-2.5 pr-7 py-2 rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-xs"
                    >
                      <div className="w-7 h-7 rounded-lg bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 max-w-[160px]">
                        <p className="font-medium text-[#1E1B24] truncate">{att.name}</p>
                        <p className="text-[11px] text-[#787086]">
                          {att.mimeType === 'application/pdf' ? 'PDF' : 'Text'}
                          {att.sizeBytes ? ` · ${formatFileSize(att.sizeBytes)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Remove ${att.name}`}
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-md bg-white border border-[#E9D8EE] text-[#787086] hover:text-red-600 hover:border-red-200 flex items-center justify-center transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )
                )}
              </div>

              {!input.trim() && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#8E849D] mr-1">Quick prompt:</span>
                  {ATTACHMENT_QUICK_PROMPTS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setInput(suggestion)}
                      className="px-2.5 py-1 text-[11px] font-medium text-[#8C1D7D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-lg hover:bg-[#F4EEF8] transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Hidden File / Photo Picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf,text/plain"
            multiple
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {/* Input Row */}
          <form onSubmit={handleSubmit} className="p-4 flex flex-col sm:flex-row sm:items-end gap-2.5">
            {/* Multimodal & Voice Action Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                disabled={loading}
                title="Capture photo with camera"
                aria-label="Capture photo with camera"
                className="h-11 w-11 inline-flex items-center justify-center rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8] disabled:opacity-50 transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                title="Attach photo, PDF, or text file"
                aria-label="Attach photo, PDF, or text file"
                className="h-11 w-11 inline-flex items-center justify-center rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8] disabled:opacity-50 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleVoiceInput}
                disabled={loading}
                title={isListening ? 'Stop voice dictation' : 'Voice dictation'}
                aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                aria-pressed={isListening}
                className={`h-11 w-11 inline-flex items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
                  isListening
                    ? 'bg-[#8C1D7D] border-[#8C1D7D] text-white shadow-sm'
                    : 'border-[#E9D8EE] bg-[#FAF7FC] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex-1 flex items-end gap-2.5">
              <div className="flex-1">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={(e) => void handlePaste(e)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      const combinedInput = [input.trim(), interimTranscript.trim()]
                        .filter(Boolean)
                        .join(' ');
                      void sendPrompt(combinedInput, attachments);
                    }
                  }}
                  placeholder={
                    attachments.length > 0
                      ? 'Add an optional prompt (e.g., "Explain this diagram") or press Send...'
                      : mode === 'summarize'
                        ? 'Paste notes, drop a screenshot (Ctrl+V), or ask to summarize...'
                        : mode === 'explain'
                          ? 'Enter a theorem, proof, or paste a diagram screenshot (Ctrl+V)...'
                          : mode === 'exam-prep'
                            ? 'Enter your exam subject, topics, or attach a syllabus PDF...'
                            : 'Ask a study question, speak, or paste an image (Ctrl+V)...'
                  }
                  aria-label="Study prompt"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:bg-white focus:outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className="h-11 px-5 bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Live Camera Capture Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(captured) => appendAttachments([captured], 'Photo captured and attached.')}
        onFallbackUpload={() => fileInputRef.current?.click()}
      />

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewImage.name}`}
          className="fixed inset-0 z-50 bg-[#1E1B24]/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="max-w-3xl w-full bg-white border border-[#E9D8EE] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#F1E6F5] flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#1E1B24] truncate">{previewImage.name}</p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Close image preview"
                className="p-1.5 rounded-lg text-[#787086] hover:text-[#1E1B24] hover:bg-[#FAF7FC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#FAF7FC] flex items-center justify-center">
              <img
                src={previewImage.url}
                alt={previewImage.name}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
