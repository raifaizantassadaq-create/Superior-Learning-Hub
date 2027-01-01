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
  Languages,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Send,
  Trash2,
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
  type VoiceLanguagePreference,
} from '../services/geminiService';
import type { StudyNote } from '../types';
import { CameraCaptureModal } from './CameraCaptureModal';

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
const MAX_VOICE_DURATION_SEC = 120;
const WAVEFORM_BAR_COUNT = 12;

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

const LANGUAGE_OPTIONS: Array<{
  id: VoiceLanguagePreference;
  label: string;
  title: string;
}> = [
  { id: 'auto', label: 'Auto', title: 'Auto (Urdu + English)' },
  { id: 'ur', label: 'اردو', title: 'Urdu (اردو)' },
  { id: 'en', label: 'English', title: 'English' },
];

const SINGLE_CHAT_STORAGE_KEY = 'slh_single_ai_chat_v1';

const INITIAL_MESSAGES: AssistantTurn[] = [
  {
    id: 'welcome-ai',
    role: 'model',
    text: 'Welcome to the **Superior Learning Hub AI Study Assistant**. Ask by typing, record a direct **Urdu or English voice message**, snap a photo of your notes, attach a PDF, or paste a screenshot (`Ctrl+V`).',
    timestamp: 'Just now',
  },
];

function sanitizeAttachmentsForStorage(
  attachments?: StudyAttachment[],
  compact = false
): StudyAttachment[] | undefined {
  if (!attachments || attachments.length === 0) return undefined;
  return attachments.map((att) => ({
    id: att.id,
    name: att.name,
    mimeType: att.mimeType,
    durationSec: att.durationSec,
    sizeBytes: att.sizeBytes,
    previewUrl:
      !compact &&
      att.previewUrl &&
      att.previewUrl.startsWith('data:image/') &&
      att.previewUrl.length <= 120_000
        ? att.previewUrl
        : undefined,
    textContent:
      !compact && att.textContent ? att.textContent.slice(0, 8_000) : undefined,
  }));
}

function loadSingleSavedChat(): AssistantTurn[] {
  if (typeof window === 'undefined') return INITIAL_MESSAGES;
  try {
    const raw = window.localStorage.getItem(SINGLE_CHAT_STORAGE_KEY);
    if (!raw) return INITIAL_MESSAGES;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_MESSAGES;

    const validTurns: AssistantTurn[] = parsed
      .filter((item): item is AssistantTurn => {
        if (!item || typeof item !== 'object') return false;
        const candidate = item as Record<string, unknown>;
        return (
          typeof candidate.id === 'string' &&
          (candidate.role === 'user' || candidate.role === 'model') &&
          typeof candidate.text === 'string' &&
          typeof candidate.timestamp === 'string'
        );
      })
      .filter((turn) => !(turn.role === 'model' && !turn.text.trim()))
      .map((turn) => ({
        id: turn.id,
        role: turn.role,
        text: turn.text,
        timestamp: turn.timestamp,
        attachments: Array.isArray(turn.attachments)
          ? sanitizeAttachmentsForStorage(turn.attachments)
          : undefined,
      }));

    return validTurns.length > 0 ? validTurns : INITIAL_MESSAGES;
  } catch {
    return INITIAL_MESSAGES;
  }
}

function saveSingleChatToStorage(turns: AssistantTurn[]): void {
  if (typeof window === 'undefined') return;
  try {
    const persistable = turns.filter((turn) => !(turn.role === 'model' && !turn.text.trim()));
    if (
      persistable.length === 0 ||
      (persistable.length === 1 && persistable[0].id === 'welcome-ai')
    ) {
      window.localStorage.removeItem(SINGLE_CHAT_STORAGE_KEY);
      return;
    }

    const payload = persistable.map((turn) => ({
      id: turn.id,
      role: turn.role,
      text: turn.text,
      timestamp: turn.timestamp,
      attachments: sanitizeAttachmentsForStorage(turn.attachments, false),
    }));

    try {
      window.localStorage.setItem(SINGLE_CHAT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Fallback if localStorage quota is tight: persist without inline previews/text blobs
      const compactPayload = persistable.map((turn) => ({
        id: turn.id,
        role: turn.role,
        text: turn.text,
        timestamp: turn.timestamp,
        attachments: sanitizeAttachmentsForStorage(turn.attachments, true),
      }));
      window.localStorage.setItem(SINGLE_CHAT_STORAGE_KEY, JSON.stringify(compactPayload));
    }
  } catch {
    // Ignore storage unavailability (e.g., private browsing quota restrictions)
  }
}

function clearSingleChatFromStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SINGLE_CHAT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds?: number): string {
  const safe = Math.max(0, Math.round(seconds ?? 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function containsUrduScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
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

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to encode recorded audio.'));
    reader.readAsDataURL(blob);
  });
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

function optimizeImageFile(
  file: File
): Promise<{ dataUrl: string; mimeType: string; base64Data: string }> {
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

function VoiceNotePlayer({ attachment }: { attachment: StudyAttachment }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(attachment.durationSec ?? 0);

  const togglePlayback = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      void el.play().catch(() => {
        setPlaying(false);
      });
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/15 border border-white/25 min-w-[210px]">
      {attachment.audioUrl && (
        <audio
          ref={audioRef}
          src={attachment.audioUrl}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
            }
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        />
      )}
      <button
        type="button"
        onClick={togglePlayback}
        disabled={!attachment.audioUrl}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className="w-8 h-8 rounded-full bg-white text-[#8C1D7D] hover:bg-[#FAF7FC] flex items-center justify-center shrink-0 transition-colors"
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-white inline-flex items-center gap-1.5">
            <Mic className="w-3 h-3" />
            Voice Message
          </span>
          <span className="font-mono text-[11px] text-white/85 tabular-nums">
            {playing ? formatDuration(currentTime) : formatDuration(duration)}
          </span>
        </div>
        <div className="w-full h-1 bg-white/25 rounded-full overflow-hidden">
          <div
            className="h-full bg-white rounded-full transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function AIAssistantView({ onSaveToNotes }: AIAssistantViewProps) {
  const [mode, setMode] = useState<StudyMode>('summarize');
  const [speed, setSpeed] = useState<SpeedMode>('standard');
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguagePreference>('auto');
  const [messages, setMessages] = useState<AssistantTurn[]>(() => loadSingleSavedChat());
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<StudyAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [streamingTurnId, setStreamingTurnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [helperNotice, setHelperNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  // Direct audio recording state (MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => 25)
  );
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const recordingTimerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const waveformRafRef = useRef<number | null>(null);
  const createdAudioUrlsRef = useRef<string[]>([]);

  // Voice read-aloud state
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  // Camera & lightbox modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const hasMountedRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const el = promptTextareaRef.current;
    if (!el) return;
    if (isMobileViewport) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 110)}px`;
    } else {
      el.style.height = '';
    }
  }, [input, isMobileViewport]);

  const showNotice = useCallback((message: string, durationMs = 4200) => {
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

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (waveformRafRef.current) {
      window.cancelAnimationFrame(waveformRafRef.current);
      waveformRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {
        // Ignore close error
      });
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setWaveformLevels(Array.from({ length: WAVEFORM_BAR_COUNT }, () => 25));
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.ondataavailable = null;
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    cleanupRecordingResources();
  }, [cleanupRecordingResources]);

  // Load available speechSynthesis voices (including Urdu ur-PK/ur-IN & English)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  // Persist ONLY the single active AI conversation whenever messages update
  useEffect(() => {
    saveSingleChatToStorage(messages);
  }, [messages]);

  // Keep view scrolled cleanly to the latest message on initial restore and updates
  useEffect(() => {
    const behavior: ScrollBehavior = hasMountedRef.current ? 'smooth' : 'auto';
    hasMountedRef.current = true;
    endRef.current?.scrollIntoView({ behavior });
  }, [messages, loading]);

  // Clean up recording streams, speech synthesis, active streams, object URLs, and timers on unmount
  useEffect(() => {
    return () => {
      cancelVoiceRecording();
      stopSpeechOutput();
      streamAbortRef.current?.abort();
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
      createdAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdAudioUrlsRef.current = [];
    };
  }, [cancelVoiceRecording, stopSpeechOutput]);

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
          await fileToStudyAttachment(
            file,
            `pasted-screenshot-${stamp}${i > 0 ? `-${i + 1}` : ''}.${ext}`
          )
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
        processed.length === 1
          ? 'Pasted image attached.'
          : `${processed.length} pasted images attached.`
      );
    }
  };

  const sendPrompt = useCallback(
    async (promptText: string, attachedItems: StudyAttachment[]) => {
      const clean = promptText.trim();
      if ((!clean && attachedItems.length === 0) || loading) return;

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
          { mode, speed, voiceLanguage },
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
    },
    [loading, messages, mode, speed, voiceLanguage]
  );

  const stopAndSendVoiceRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupRecordingResources();
      return;
    }

    const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
    const currentStagedAttachments = [...attachments];
    const currentTypedPrompt = input;

    recorder.onstop = async () => {
      const rawMime = recorder.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
      const ext = cleanMime.includes('mp4')
        ? 'm4a'
        : cleanMime.includes('ogg')
          ? 'ogg'
          : 'webm';
      const blob = new Blob(audioChunksRef.current, { type: cleanMime });
      audioChunksRef.current = [];
      mediaRecorderRef.current = null;
      cleanupRecordingResources();

      if (blob.size < 400) {
        showNotice('Voice recording was too short. Hold and speak for at least a second.', 3500);
        return;
      }

      try {
        const base64Data = await blobToBase64(blob);
        const audioUrl = URL.createObjectURL(blob);
        createdAudioUrlsRef.current.push(audioUrl);

        const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
        const voiceAttachment: StudyAttachment = {
          id: `voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `voice-note-${stamp}.${ext}`,
          mimeType: cleanMime,
          base64Data,
          audioUrl,
          durationSec,
          sizeBytes: blob.size,
        };

        void sendPrompt(currentTypedPrompt, [...currentStagedAttachments, voiceAttachment]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to process voice recording.');
      }
    };

    try {
      recorder.stop();
    } catch {
      cleanupRecordingResources();
    }
  }, [attachments, cleanupRecordingResources, input, sendPrompt, showNotice]);

  const startVoiceRecording = async () => {
    if (loading || isRecording) return;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showNotice(
        'Direct voice recording is not supported in this browser. Please use Chrome, Edge, or Safari.',
        5000
      );
      return;
    }

    stopSpeechOutput();
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMime = pickSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);

      // Live audio waveform visualization via Web Audio API
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const tickWaveform = () => {
            if (!audioContextRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            const bars: number[] = [];
            const step = Math.max(1, Math.floor(dataArray.length / WAVEFORM_BAR_COUNT));
            for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
              const val = dataArray[i * step] ?? 0;
              bars.push(Math.max(18, Math.min(100, Math.round((val / 255) * 100))));
            }
            setWaveformLevels(bars);
            waveformRafRef.current = window.requestAnimationFrame(tickWaveform);
          };
          waveformRafRef.current = window.requestAnimationFrame(tickWaveform);
        }
      } catch {
        // Waveform visualization is optional; recording still works normally
      }

      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_VOICE_DURATION_SEC) {
          stopAndSendVoiceRecording();
        }
      }, 250);

      recorder.start(250);
    } catch (err) {
      cleanupRecordingResources();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        showNotice(
          'Microphone permission was denied. Allow microphone access in your browser to send voice messages.',
          5000
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        showNotice('No microphone was found on this device.', 4500);
      } else {
        showNotice('Unable to start audio recording. Please check your microphone and try again.', 4500);
      }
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
    const availableVoices =
      voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices();

    const isUrduReply =
      containsUrduScript(cleanSpeechText) ||
      (voiceLanguage === 'ur' && !/^[A-Za-z0-9\s.,!?'"():;/-]+$/.test(cleanSpeechText));

    if (isUrduReply) {
      const urduVoice =
        availableVoices.find((v) => v.lang.toLowerCase() === 'ur-pk') ||
        availableVoices.find((v) => v.lang.toLowerCase() === 'ur-in') ||
        availableVoices.find((v) => v.lang.toLowerCase().startsWith('ur')) ||
        availableVoices.find((v) => v.name.toLowerCase().includes('urdu'));

      utterance.lang = urduVoice?.lang || 'ur-PK';
      if (urduVoice) {
        utterance.voice = urduVoice;
      }
    } else {
      const englishVoice =
        availableVoices.find((v) => v.lang.toLowerCase() === 'en-us') ||
        availableVoices.find((v) => v.lang.toLowerCase() === 'en-gb') ||
        availableVoices.find((v) => v.lang.toLowerCase().startsWith('en'));

      utterance.lang = englishVoice?.lang || 'en-US';
      if (englishVoice) {
        utterance.voice = englishVoice;
      }
    }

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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input, attachments);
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
    const hasVoice = precedingUser?.attachments?.some((a) => a.mimeType.startsWith('audio/'));
    const rawTitle =
      precedingUser?.text ||
      (hasVoice ? 'Voice Study Session' : precedingUser?.attachments?.[0]?.name) ||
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

  const canSubmit = !loading && !isRecording && (Boolean(input.trim()) || attachments.length > 0);

  const handleResetChat = () => {
    streamAbortRef.current?.abort();
    cancelVoiceRecording();
    stopSpeechOutput();
    createdAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    createdAudioUrlsRef.current = [];
    clearSingleChatFromStorage();
    setMessages(INITIAL_MESSAGES);
    setInput('');
    setAttachments([]);
    setStreamingTurnId(null);
    setLoading(false);
    setError(null);
    showNotice('Started a new chat', 2600);
  };

  return (
    <div className="-mt-5 -mb-6 -mx-2 md:m-0 h-[calc(100dvh-4.2rem)] md:h-auto flex flex-col md:block overflow-hidden md:overflow-visible md:space-y-6 min-w-0">
      {/* Desktop Header & Controls (md+ unchanged) */}
      <div className="hidden md:flex flex-col xl:flex-row xl:items-end justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
            AI Study Assistant
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Multi-turn Gemini tutor supporting direct Urdu & English voice messages, read-aloud
            replies, live camera capture, PDF/photo uploads, and clipboard screenshot paste.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          {/* Prompt Presets Segmented Control */}
          <div
            role="tablist"
            aria-label="Study assistant preset"
            className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] border border-[#E9D8EE]/80 rounded-xl overflow-x-auto max-w-full"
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
                className={`px-3 py-1.5 text-xs rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 ${
                  mode === item.id
                    ? 'bg-white text-[#8C1D7D] font-semibold ring-1 ring-[#E9D8EE]/80 shadow-xs'
                    : 'font-medium text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSpeed((prev) => (prev === 'standard' ? 'fast' : 'standard'))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-all duration-150 whitespace-nowrap shrink-0 ${
              speed === 'fast'
                ? 'bg-[#F4EEF8] border-[#8C1D7D]/60 text-[#8C1D7D] shadow-2xs'
                : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {speed === 'fast' ? 'Fast Mode' : 'Standard Tutor'}
          </button>

          <button
            type="button"
            onClick={handleResetChat}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-all duration-150 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* Main Conversation Surface */}
      <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] flex flex-col flex-1 min-h-0 md:flex-none md:h-[calc(100dvh-235px)] md:min-h-[560px] overflow-hidden min-w-0">
        {/* Compact Single-Row Mobile Top Toolbar (< 768px) */}
        <div className="md:hidden px-2.5 py-1.5 border-b border-[#F1E6F5] bg-white flex items-center justify-between gap-1.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setSpeed((prev) => (prev === 'standard' ? 'fast' : 'standard'))}
            className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] font-medium rounded-lg border active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
              speed === 'fast'
                ? 'bg-[#F4EEF8] border-[#8C1D7D]/60 text-[#8C1D7D]'
                : 'bg-white border-[#E9D8EE] text-[#524B5E]'
            }`}
          >
            <Zap className="w-3 h-3 shrink-0" />
            <span>{speed === 'fast' ? 'Fast' : 'Standard Tutor'}</span>
          </button>

          <div
            role="radiogroup"
            aria-label="Voice and reply language preference"
            className="inline-flex items-center gap-0.5 p-0.5 bg-[#F4EEF8] border border-[#E9D8EE] rounded-lg shrink-0"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={voiceLanguage === opt.id}
                title={opt.title}
                onClick={() => setVoiceLanguage(opt.id)}
                className={`min-h-[32px] px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  voiceLanguage === opt.id
                    ? 'bg-white text-[#8C1D7D] shadow-xs'
                    : 'text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleResetChat}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-lg hover:border-[#8C1D7D]/40 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Starter Prompts Row */}
        <div className="px-3 md:px-5 py-2 md:py-3 border-b border-[#F1E6F5] bg-[#FAF7FC]/85 flex items-center overflow-x-auto no-scrollbar gap-2 whitespace-nowrap shrink-0">
          <span className="hidden md:inline text-xs font-medium text-[#787086] whitespace-nowrap shrink-0">
            Preset prompts:
          </span>
          {STARTER_PROMPTS[mode].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading || isRecording}
              onClick={() => void sendPrompt(prompt, [])}
              className="px-3 py-1 md:py-1.5 text-xs text-[#524B5E] bg-white border border-[#E9D8EE] rounded-full md:rounded-xl hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#FAF7FC] shadow-2xs transition-all duration-150 whitespace-nowrap shrink-0 md:max-w-xs md:truncate"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Message Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-2 md:p-6 space-y-4 md:space-y-5">
          {messages.map((turn, idx) => {
            const isUser = turn.role === 'user';
            const turnVoiceNotes =
              turn.attachments?.filter((a) => a.mimeType.startsWith('audio/')) ?? [];
            const turnImages = turn.attachments?.filter((a) => a.previewUrl) ?? [];
            const turnFiles =
              turn.attachments?.filter(
                (a) => !a.previewUrl && !a.mimeType.startsWith('audio/')
              ) ?? [];

            return (
              <div
                key={turn.id}
                className={`flex flex-col min-w-0 max-w-full ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`min-w-0 max-w-[94%] sm:max-w-3xl rounded-2xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-sm break-words [overflow-wrap:anywhere] overflow-x-hidden shadow-xs ${
                    isUser
                      ? 'bg-[#8C1D7D] text-white shadow-[#8C1D7D]/15'
                      : 'bg-[#FAF7FC] border border-[#E9D8EE] text-[#1E1B24] shadow-[#8C1D7D]/[0.03]'
                  }`}
                >
                  {isUser ? (
                    <div className="space-y-2.5">
                      {turnVoiceNotes.length > 0 && (
                        <div className="space-y-2">
                          {turnVoiceNotes.map((voiceAtt) => (
                            <VoiceNotePlayer key={voiceAtt.id} attachment={voiceAtt} />
                          ))}
                        </div>
                      )}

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
                        <p dir="auto" className="whitespace-pre-wrap leading-relaxed">
                          {turn.text}
                        </p>
                      ) : turnVoiceNotes.length === 0 ? (
                        <p className="text-xs text-white/85 italic">
                          Attached {turn.attachments?.length ?? 1} study{' '}
                          {(turn.attachments?.length ?? 1) === 1 ? 'item' : 'items'} for analysis
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div dir="auto" className="study-markdown min-w-0 max-w-full">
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
            <div className="flex items-start" role="status" aria-live="polite">
              <div className="w-full max-w-md bg-[#FAF7FC] border border-[#E9D8EE] rounded-2xl px-4 py-4 shadow-xs shadow-[#8C1D7D]/[0.03] space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#524B5E]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8C1D7D]" />
                  <span>Preparing study response...</span>
                </div>
                <div className="space-y-2 animate-pulse" aria-hidden="true">
                  <div className="h-2.5 bg-[#ECE0F4] rounded-full w-11/12" />
                  <div className="h-2.5 bg-[#ECE0F4] rounded-full w-4/5" />
                  <div className="h-2.5 bg-[#ECE0F4] rounded-full w-2/3" />
                </div>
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
        <div className="shrink-0 sticky bottom-0 z-10 border-t border-[#E9D8EE] bg-white pb-[env(safe-area-inset-bottom)]">
          {/* Helper Notice */}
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

              {!input.trim() && !isRecording && (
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

          {/* Desktop Language Preference & Voice Controls Bar (moved to top toolbar on < 768px) */}
          <div className="hidden md:flex px-4 pt-3 flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs text-[#787086] min-w-0">
              <Languages className="w-3.5 h-3.5 text-[#8C1D7D] shrink-0" />
              <span className="whitespace-nowrap">Voice & Reply Language:</span>
              <div
                role="radiogroup"
                aria-label="Voice and reply language preference"
                className="inline-flex items-center gap-0.5 p-0.5 bg-[#F4EEF8] border border-[#E9D8EE] rounded-lg"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={voiceLanguage === opt.id}
                    title={opt.title}
                    onClick={() => setVoiceLanguage(opt.id)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      voiceLanguage === opt.id
                        ? 'bg-white text-[#8C1D7D] shadow-xs'
                        : 'text-[#524B5E] hover:text-[#1E1B24]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <span className="text-[11px] text-[#8E849D] hidden sm:inline">
              Speak directly in Urdu or English · Paste screenshots with Ctrl+V
            </span>
          </div>

          {/* Direct Voice Recording Bar OR Standard Input Row */}
          {isRecording ? (
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-[#FAF7FC] border border-[#8C1D7D]/40">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
                </span>

                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1E1B24]">
                    Recording voice message
                    {voiceLanguage === 'ur'
                      ? ' (اردو)'
                      : voiceLanguage === 'en'
                        ? ' (English)'
                        : ' (Urdu / English)'}
                  </p>
                  <p className="text-[11px] text-[#787086]">
                    Tap Send Voice to send directly to Gemini
                  </p>
                </div>

                {/* Live Audio Waveform */}
                <div
                  aria-hidden="true"
                  className="hidden sm:flex items-center gap-1 h-7 ml-auto px-2"
                >
                  {waveformLevels.map((level, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[#8C1D7D] transition-all duration-75"
                      style={{ height: `${Math.max(18, level)}%` }}
                    />
                  ))}
                </div>

                <span className="font-mono text-xs font-semibold text-[#8C1D7D] tabular-nums ml-auto sm:ml-0 shrink-0">
                  {formatDuration(recordingSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-end">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  className="h-11 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-xl transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={stopAndSendVoiceRecording}
                  className="h-11 px-5 inline-flex items-center gap-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Voice</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="px-2.5 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:p-4 md:pt-2.5 flex flex-row items-end gap-1.5 md:gap-2.5 min-w-0"
            >
              {/* Multimodal & Direct Voice Action Buttons (44px tall touch targets on mobile & desktop) */}
              <div className="flex items-center gap-1 md:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  disabled={loading}
                  title="Capture photo with camera"
                  aria-label="Capture photo with camera"
                  className="h-11 w-10 md:h-11 md:w-11 inline-flex items-center justify-center rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8] active:scale-[0.98] disabled:opacity-50 transition-all duration-150"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                  title="Attach photo, PDF, or text file"
                  aria-label="Attach photo, PDF, or text file"
                  className="h-11 w-10 md:h-11 md:w-11 inline-flex items-center justify-center rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-[#524B5E] hover:border-[#8C1D7D]/50 hover:text-[#8C1D7D] hover:bg-[#F4EEF8] active:scale-[0.98] disabled:opacity-50 transition-all duration-150"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void startVoiceRecording()}
                  disabled={loading}
                  title="Record & send direct Urdu / English voice message"
                  aria-label="Record direct voice message"
                  className="h-11 w-10 md:h-11 md:w-11 inline-flex items-center justify-center rounded-xl border border-[#E9D8EE] bg-[#FAF7FC] text-[#8C1D7D] hover:border-[#8C1D7D] hover:bg-[#F4EEF8] active:scale-[0.98] disabled:opacity-50 transition-all duration-150"
                >
                  <Mic className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 flex items-end gap-1.5 md:gap-2.5 min-w-0">
                <div className="flex-1 min-w-0 flex">
                  <textarea
                    ref={promptTextareaRef}
                    rows={isMobileViewport ? 1 : 2}
                    dir="auto"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onPaste={(e) => void handlePaste(e)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendPrompt(input, attachments);
                      }
                    }}
                    placeholder={
                      isMobileViewport
                        ? 'Ask anything or upload notes...'
                        : attachments.length > 0
                          ? 'Add an optional question (Urdu or English) or tap the mic to ask by voice...'
                          : voiceLanguage === 'ur'
                            ? 'اردو یا Roman Urdu میں سوال لکھیں، یا مائیک دبا کر براہ راست وائس میسج بھیجیں...'
                            : mode === 'summarize'
                              ? 'Paste notes, drop a screenshot (Ctrl+V), or record a voice question...'
                              : mode === 'explain'
                                ? 'Enter a theorem, paste a diagram (Ctrl+V), or tap Mic to ask in Urdu/English...'
                                : mode === 'exam-prep'
                                  ? 'Enter your exam subject, attach a syllabus PDF, or ask by voice...'
                                  : 'Type in English or Urdu, paste a screenshot (Ctrl+V), or tap Mic to send a voice note...'
                    }
                    aria-label="Study prompt"
                    className="w-full min-h-[44px] max-h-[110px] md:min-h-[58px] md:max-h-32 text-[16px] md:text-sm leading-snug py-2.5 px-3 md:px-3.5 bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:bg-white focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none resize-none transition-all duration-150"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  aria-label="Send message"
                  className="h-11 w-11 md:w-auto md:px-5 bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 inline-flex items-center justify-center md:gap-2 whitespace-nowrap shrink-0"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden md:inline">Send</span>
                </button>
              </div>
            </form>
          )}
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
