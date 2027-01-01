import { useEffect } from 'react';
import {
  Camera,
  Lock,
  MessageSquare,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B24]/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[86dvh] bg-white border border-[#E9D8EE] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E9D8EE] bg-[#FAF7FC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#8C1D7D]" />
            </div>
            <div className="min-w-0">
              <h2
                id="privacy-policy-title"
                className="font-display text-base sm:text-lg font-bold text-[#1E1B24] truncate"
              >
                Privacy Policy
              </h2>
              <p className="text-[11px] text-[#787086]">
                Superior Learning Hub (SLH) · Effective January 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#524B5E] hover:text-[#1E1B24] hover:bg-white border border-transparent hover:border-[#E9D8EE] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Policy Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5 text-sm text-[#524B5E] leading-relaxed">
          <p className="text-xs sm:text-sm text-[#524B5E]">
            Superior Learning Hub (&ldquo;SLH&rdquo;), developed by the{' '}
            <strong className="text-[#1E1B24]">Superior Learning Hub Team</strong>, is committed to
            protecting student privacy and giving you transparent control over device permissions
            and personal data.
          </p>

          {/* 1. Camera & Screen Sharing */}
          <section className="rounded-xl border border-[#E9D8EE] bg-[#FAF7FC]/75 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <Camera className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>1. Camera &amp; Screen Sharing Permissions</h3>
            </div>
            <p className="text-xs sm:text-sm">
              Camera access is only requested when you explicitly turn on your video in a{' '}
              <strong className="text-[#1E1B24]">Study Meet</strong> room or tap the camera button
              in the <strong className="text-[#1E1B24]">AI Study Assistant</strong> to photograph
              study notes or whiteboard problems.
            </p>
            <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
              <li>
                Live Study Meet camera feeds and Host screen shares are streamed directly between
                room participants (WebRTC) and are <strong>not recorded or stored</strong> on our
                servers.
              </li>
              <li>
                You can toggle your camera off at any time inside the room or revoke camera access
                in your Android or browser settings.
              </li>
            </ul>
          </section>

          {/* 2. Microphone & Voice Audio */}
          <section className="rounded-xl border border-[#E9D8EE] bg-[#FAF7FC]/75 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <Mic className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>2. Microphone &amp; Voice Audio</h3>
            </div>
            <p className="text-xs sm:text-sm">
              Microphone access is used strictly for live audio participation in{' '}
              <strong className="text-[#1E1B24]">Study Meet</strong> sessions and for optional
              Urdu/English voice questions recorded in the{' '}
              <strong className="text-[#1E1B24]">AI Study Assistant</strong>.
            </p>
            <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
              <li>
                We never listen in the background; audio capture runs only while unmuted in a Study
                Meet room or while actively recording a voice prompt.
              </li>
              <li>
                Voice notes sent to the AI Study Assistant are processed solely to generate your
                study reply and are not sold or shared with third-party advertisers.
              </li>
            </ul>
          </section>

          {/* 3. Chat & Messaging */}
          <section className="rounded-xl border border-[#E9D8EE] bg-[#FAF7FC]/75 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <MessageSquare className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>3. Student @username Chat &amp; Room Live Chat</h3>
            </div>
            <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
              <li>
                <strong className="text-[#1E1B24]">Direct Student Chat:</strong> Messages and study
                attachments exchanged with classmates by <code className="font-mono">@username</code>{' '}
                are transmitted over encrypted connections and stored securely in our database so
                your conversations remain synced across your devices.
              </li>
              <li>
                <strong className="text-[#1E1B24]">Study Meet Live Chat:</strong> In-room live chat
                messages are broadcast in real time to participants currently inside that meeting
                room and are cleared when you leave or end the room.
              </li>
            </ul>
          </section>

          {/* 4. AI Study Assistant & Quizzes */}
          <section className="rounded-xl border border-[#E9D8EE] bg-[#FAF7FC]/75 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <Sparkles className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>4. AI Study Assistant &amp; Practice Quiz Corner</h3>
            </div>
            <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
              <li>
                Prompts, uploaded study files (images, PDFs, notes), and voice questions submitted
                to the AI Study Assistant or Practice Quiz Corner are processed over HTTPS strictly
                to generate educational responses and multiple-choice questions.
              </li>
              <li>
                Your active AI conversation is stored locally on your device so you can resume where
                you left off; tapping <strong className="text-[#1E1B24]">New Chat</strong>{' '}
                immediately clears that saved session from your device.
              </li>
              <li>
                Please avoid submitting sensitive personal information (such as passwords, banking
                details, or government ID numbers) in AI prompts or public campus boards.
              </li>
            </ul>
          </section>

          {/* 5. Account Info, Security & Rights */}
          <section className="rounded-xl border border-[#E9D8EE] bg-[#FAF7FC]/75 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <Lock className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>5. Account Information, Security &amp; Data Controls</h3>
            </div>
            <p className="text-xs sm:text-sm">
              When you register, we collect your name, unique{' '}
              <code className="font-mono">@username</code>, email address, and optional academic
              profile details (university, major, bio, avatar) to personalize your workspace and let
              classmates connect with you. All network traffic is encrypted in transit (HTTPS/WSS).
            </p>
            <p className="text-xs sm:text-sm">
              We do <strong className="text-[#1E1B24]">not</strong> sell student data or display
              third-party ad trackers. You can update your profile anytime, clear local AI chat
              history via New Chat, or request account and data deletion by contacting our team.
            </p>
          </section>

          {/* 6. Contact */}
          <section className="rounded-xl border border-[#E9D8EE] bg-white p-4 space-y-1">
            <div className="flex items-center gap-2 text-[#1E1B24] font-semibold">
              <UserCheck className="w-4 h-4 text-[#8C1D7D] shrink-0" />
              <h3>6. Contact &amp; Privacy Requests</h3>
            </div>
            <p className="text-xs sm:text-sm">
              For privacy questions, permission inquiries, or account deletion requests, please reach
              out through the in-app Support form or contact the{' '}
              <strong className="text-[#1E1B24]">Superior Learning Hub Team</strong> (Team Head:{' '}
              <strong className="text-[#1E1B24]">Ra-ay Faizan Tassadaq</strong>).
            </p>
          </section>
        </div>

        {/* Sticky Mobile-Friendly Footer */}
        <div className="px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-[#E9D8EE] bg-white flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium shadow-xs shadow-[#8C1D7D]/20 transition-colors"
          >
            Close Policy
          </button>
        </div>
      </div>
    </div>
  );
}
