import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Hand,
  Link2,
  Loader2,
  Maximize2,
  MessageSquareShare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Plus,
  RefreshCw,
  Send,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  buildDirectJitsiIframeUrl,
  buildJitsiRoomName,
  buildMeetingChatInviteText,
  buildMeetingShareUrl,
  generateMeetingCode,
  normalizeMeetingCode,
} from '../lib/studyMeet';
import type { PeerContact, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface JitsiExternalAPIInstance {
  executeCommand: (command: string, ...args: unknown[]) => void;
  addListener: (event: string, listener: (...args: unknown[]) => void) => void;
  getNumberOfParticipants?: () => number;
  getIFrame?: () => HTMLIFrameElement | null;
  dispose: () => void;
}

type JitsiExternalAPIConstructor = new (
  domain: string,
  options: Record<string, unknown>
) => JitsiExternalAPIInstance;

declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiExternalAPIConstructor;
  }
}

let jitsiScriptPromise: Promise<JitsiExternalAPIConstructor> | null = null;

function loadJitsiExternalApi(): Promise<JitsiExternalAPIConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.JitsiMeetExternalAPI) {
    return Promise.resolve(window.JitsiMeetExternalAPI);
  }
  if (jitsiScriptPromise) return jitsiScriptPromise;

  jitsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-jitsi-external-api="true"]'
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.JitsiMeetExternalAPI) resolve(window.JitsiMeetExternalAPI);
        else reject(new Error('JitsiMeetExternalAPI unavailable after script load'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load Jitsi API')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://meet.jit.si/external_api.js';
    script.async = true;
    script.dataset.jitsiExternalApi = 'true';
    script.onload = () => {
      if (window.JitsiMeetExternalAPI) {
        resolve(window.JitsiMeetExternalAPI);
      } else {
        jitsiScriptPromise = null;
        reject(new Error('JitsiMeetExternalAPI did not initialize'));
      }
    };
    script.onerror = () => {
      jitsiScriptPromise = null;
      reject(new Error('Failed to load meet.jit.si External API'));
    };
    document.head.appendChild(script);
  });

  return jitsiScriptPromise;
}

interface RecentMeetingRecord {
  code: string;
  topic: string;
  joinedAt: string;
}

interface StudyMeetViewProps {
  currentUser: StudentProfile;
  peers: PeerContact[];
  initialRoomCode?: string | null;
  initialTopic?: string;
  onClearInitialRoom?: () => void;
  onSendMeetLinkInChat: (peerId: string, text: string) => Promise<void> | void;
  onNavigateToChatWithPeer?: (username: string) => void;
}

export function StudyMeetView({
  currentUser,
  peers,
  initialRoomCode,
  initialTopic = '',
  onClearInitialRoom,
  onSendMeetLinkInChat,
  onNavigateToChatWithPeer,
}: StudyMeetViewProps) {
  // Lobby state
  const [meetingTopic, setMeetingTopic] = useState(initialTopic);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [recentMeetings, setRecentMeetings] = useState<RecentMeetingRecord[]>([]);

  // Active meeting room state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() =>
    initialRoomCode ? normalizeMeetingCode(initialRoomCode) : null
  );
  const [activeTopic, setActiveTopic] = useState<string>(initialTopic);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Jitsi External API vs direct iframe fallback state
  const [jitsiMode, setJitsiMode] = useState<'loading' | 'api' | 'iframe'>('loading');
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [participantCount, setParticipantCount] = useState(1);

  // Copy & Send-in-Chat UI state
  const [copiedTarget, setCopiedTarget] = useState<'lobby' | 'room' | null>(null);
  const [chatShareOpen, setChatShareOpen] = useState<'lobby' | 'room' | null>(null);
  const [selectedSharePeerId, setSelectedSharePeerId] = useState<string>(() => peers[0]?.id ?? '');
  const [sendingShare, setSendingShare] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const roomCardRef = useRef<HTMLDivElement>(null);
  const jitsiMountRef = useRef<HTMLDivElement>(null);
  const jitsiApiRef = useRef<JitsiExternalAPIInstance | null>(null);

  // Keep a valid default peer selected for Send Link in Chat
  useEffect(() => {
    if (!selectedSharePeerId && peers.length > 0) {
      setSelectedSharePeerId(peers[0].id);
    }
  }, [peers, selectedSharePeerId]);

  const recordRecentMeeting = useCallback((code: string, topic: string) => {
    const label = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setRecentMeetings((prev) => [
      { code, topic: topic.trim() || 'Live Study Session', joinedAt: label },
      ...prev.filter((item) => item.code !== code).slice(0, 4),
    ]);
  }, []);

  const enterMeetingRoom = useCallback(
    (code: string, topic = '') => {
      const normalized = normalizeMeetingCode(code);
      if (!normalized) return;
      setJoinError(null);
      setChatShareOpen(null);
      setShareFeedback(null);
      setActiveRoomCode(normalized);
      setActiveTopic(topic.trim());
      recordRecentMeeting(normalized, topic);
    },
    [recordRecentMeeting]
  );

  // Auto-enter when opened with an incoming room code (e.g. from ?meet=... URL or chat button)
  useEffect(() => {
    if (!initialRoomCode) return;
    const normalized = normalizeMeetingCode(initialRoomCode);
    if (normalized) {
      enterMeetingRoom(normalized, initialTopic);
    }
    onClearInitialRoom?.();
  }, [initialRoomCode, initialTopic, enterMeetingRoom, onClearInitialRoom]);

  const handleLeaveCall = useCallback(() => {
    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.dispose();
      } catch {
        // Ignore dispose errors
      }
      jitsiApiRef.current = null;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setIsFullscreen(false);
    setActiveRoomCode(null);
    setChatShareOpen(null);
    setAudioMuted(false);
    setVideoMuted(false);
    setScreenSharing(false);
    setHandRaised(false);
    setParticipantsOpen(false);
    setParticipantCount(1);
  }, []);

  // Mount Jitsi Meet External API (with clean iframe fallback) whenever activeRoomCode changes
  useEffect(() => {
    if (!activeRoomCode) return;
    let cancelled = false;

    setJitsiMode('loading');
    setAudioMuted(false);
    setVideoMuted(false);
    setScreenSharing(false);
    setHandRaised(false);
    setParticipantsOpen(false);
    setParticipantCount(1);

    const mountNode = jitsiMountRef.current;
    if (mountNode) {
      mountNode.innerHTML = '';
    }

    const roomName = buildJitsiRoomName(activeRoomCode);
    const displayName = currentUser.username || currentUser.fullName || 'Student';

    loadJitsiExternalApi()
      .then((JitsiAPI) => {
        if (cancelled || !jitsiMountRef.current) return;

        const api = new JitsiAPI('meet.jit.si', {
          roomName,
          parentNode: jitsiMountRef.current,
          width: '100%',
          height: '100%',
          userInfo: {
            displayName,
            email: currentUser.email || undefined,
          },
          configOverwrite: {
            prejoinPageEnabled: false,
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            disableDeepLinking: true,
            enableWelcomePage: false,
            enableClosePage: false,
            subject: activeTopic || `Study Meet · ${activeRoomCode}`,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
            MOBILE_APP_PROMO: false,
            TOOLBAR_BUTTONS: [
              'microphone',
              'camera',
              'desktop',
              'participants-pane',
              'raisehand',
              'chat',
              'tileview',
              'fullscreen',
              'settings',
              'hangup',
            ],
          },
        });

        // Ensure iframe permits camera, mic, and screen sharing cleanly
        const frame = api.getIFrame?.();
        if (frame) {
          frame.setAttribute(
            'allow',
            'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write'
          );
          frame.setAttribute('allowfullscreen', 'true');
          frame.style.border = '0';
          frame.style.width = '100%';
          frame.style.height = '100%';
        }

        jitsiApiRef.current = api;
        setJitsiMode('api');

        const syncParticipants = () => {
          try {
            const count = api.getNumberOfParticipants?.();
            if (typeof count === 'number' && count >= 1) {
              setParticipantCount(count);
            }
          } catch {
            // Ignore participant count read error
          }
        };

        api.addListener('videoConferenceJoined', () => {
          syncParticipants();
        });
        api.addListener('participantJoined', () => {
          syncParticipants();
        });
        api.addListener('participantLeft', () => {
          syncParticipants();
        });
        api.addListener('audioMuteStatusChanged', (evt: unknown) => {
          const payload = evt as { muted?: boolean } | undefined;
          if (typeof payload?.muted === 'boolean') setAudioMuted(payload.muted);
        });
        api.addListener('videoMuteStatusChanged', (evt: unknown) => {
          const payload = evt as { muted?: boolean } | undefined;
          if (typeof payload?.muted === 'boolean') setVideoMuted(payload.muted);
        });
        api.addListener('screenSharingStatusChanged', (evt: unknown) => {
          const payload = evt as { on?: boolean } | undefined;
          if (typeof payload?.on === 'boolean') setScreenSharing(payload.on);
        });
        api.addListener('raiseHandUpdated', (evt: unknown) => {
          const payload = evt as { handRaised?: number | boolean } | undefined;
          if (payload && 'handRaised' in payload) {
            setHandRaised(Boolean(payload.handRaised));
          }
        });
        api.addListener('participantsPaneToggled', (evt: unknown) => {
          const payload = evt as { open?: boolean } | undefined;
          if (typeof payload?.open === 'boolean') setParticipantsOpen(payload.open);
        });
        api.addListener('readyToClose', () => {
          if (!cancelled) handleLeaveCall();
        });
        api.addListener('videoConferenceLeft', () => {
          if (!cancelled) handleLeaveCall();
        });
      })
      .catch(() => {
        if (!cancelled) {
          setJitsiMode('iframe');
        }
      });

    return () => {
      cancelled = true;
      if (jitsiApiRef.current) {
        try {
          jitsiApiRef.current.dispose();
        } catch {
          // Ignore dispose errors
        }
        jitsiApiRef.current = null;
      }
    };
  }, [activeRoomCode, activeTopic, currentUser.email, currentUser.fullName, currentUser.username, handleLeaveCall]);

  // Sync browser Fullscreen state changes (e.g. user presses Esc)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (roomCardRef.current?.requestFullscreen) {
          await roomCardRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to fixed viewport full-screen overlay cleanly
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore
        }
      }
    }
  };

  const handleCopyInviteLink = async (code: string, target: 'lobby' | 'room') => {
    const url = buildMeetingShareUrl(code);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setCopiedTarget(target);
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev));
    }, 2400);
  };

  const handleSendInviteToSelectedPeer = async (code: string, topic?: string) => {
    const peer = peers.find((p) => p.id === selectedSharePeerId) ?? peers[0];
    if (!peer) {
      setShareFeedback('Add a classmate by @username in Student Chat first to send links.');
      return;
    }
    setSendingShare(true);
    setShareFeedback(null);
    try {
      const inviteMessage = buildMeetingChatInviteText(code, currentUser.username, topic);
      await onSendMeetLinkInChat(peer.id, inviteMessage);
      setShareFeedback(`Invite link sent to ${peer.fullName} (${peer.username})`);
      window.setTimeout(() => setShareFeedback(null), 4000);
    } catch {
      setShareFeedback('Could not send invite link right now. Please try again.');
    } finally {
      setSendingShare(false);
    }
  };

  const handleCreateNewMeeting = () => {
    const code = generateMeetingCode();
    setCreatedCode(code);
    setShareFeedback(null);
    setChatShareOpen(null);
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeMeetingCode(joinInput);
    if (!normalized) {
      setJoinError('Enter a valid room code (e.g. SLH-4K9M2P) or paste a Study Meet link.');
      return;
    }
    setJoinInput('');
    enterMeetingRoom(normalized);
  };

  const executeJitsiCommand = (command: string, ...args: unknown[]) => {
    try {
      jitsiApiRef.current?.executeCommand(command, ...args);
    } catch {
      // Ignore command errors
    }
  };

  const activeShareUrl = useMemo(
    () => (activeRoomCode ? buildMeetingShareUrl(activeRoomCode) : ''),
    [activeRoomCode]
  );

  const activeDirectIframeUrl = useMemo(
    () =>
      activeRoomCode
        ? buildDirectJitsiIframeUrl(
            activeRoomCode,
            currentUser.username || currentUser.fullName || 'Student'
          )
        : '',
    [activeRoomCode, currentUser.fullName, currentUser.username]
  );

  // ============================================================================
  // ACTIVE MULTI-PARTICIPANT STUDY MEET ROOM
  // ============================================================================
  if (activeRoomCode) {
    return (
      <div className="space-y-4">
        {!isFullscreen && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
                Study Meet · Live Room
              </h1>
              <p className="text-sm text-[#787086] mt-0.5">
                Multi-student video classroom & group study session joined as{' '}
                <span className="font-mono font-medium text-[#8C1D7D]">{currentUser.username}</span>
              </p>
            </div>
          </div>
        )}

        <div
          ref={roomCardRef}
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 bg-[#14111A] flex flex-col'
              : 'bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.05] overflow-hidden flex flex-col'
          }
        >
          {/* Card Top Bar with Floating Copy Meeting Link Badge & Send in Chat */}
          <div
            className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
              isFullscreen
                ? 'bg-[#1B1724] border-white/10 text-white'
                : 'bg-white border-[#E9D8EE] text-[#1E1B24]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#8C1D7D] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Video className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2
                    className={`text-sm font-semibold truncate ${
                      isFullscreen ? 'text-white' : 'text-[#1E1B24]'
                    }`}
                  >
                    {activeTopic || 'Study Meet Live Session'}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {activeRoomCode}
                  </span>
                </div>
                <p
                  className={`text-xs truncate ${
                    isFullscreen ? 'text-white/70' : 'text-[#787086]'
                  }`}
                >
                  Display Name: <span className="font-mono">{currentUser.username}</span>
                  {jitsiMode === 'api' && (
                    <span className="ml-2">
                      · {participantCount}{' '}
                      {participantCount === 1 ? 'participant' : 'participants'}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Floating Copy Meeting Link Badge */}
              <button
                type="button"
                onClick={() => void handleCopyInviteLink(activeRoomCode, 'room')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all whitespace-nowrap ${
                  copiedTarget === 'room'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : isFullscreen
                      ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                      : 'bg-[#F4EEF8] border-[#E9D8EE] text-[#8C1D7D] hover:bg-[#ECE0F4]'
                }`}
              >
                {copiedTarget === 'room' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Meeting Link</span>
                  </>
                )}
              </button>

              {/* Send Link in Chat Toggle */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setChatShareOpen((prev) => (prev === 'room' ? null : 'room'))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    isFullscreen
                      ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                      : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC]'
                  }`}
                >
                  <MessageSquareShare className="w-3.5 h-3.5 text-[#8C1D7D]" />
                  <span>Send in Chat</span>
                </button>

                {chatShareOpen === 'room' && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white text-[#1E1B24] border border-[#E9D8EE] rounded-2xl shadow-xl p-4 z-40 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1E1B24]">
                        Invite Classmate via @username Chat
                      </p>
                      <button
                        type="button"
                        aria-label="Close invite popover"
                        onClick={() => setChatShareOpen(null)}
                        className="p-1 text-[#787086] hover:text-[#1E1B24] rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {peers.length === 0 ? (
                      <p className="text-xs text-[#787086]">
                        No classmates added yet. Add a peer by @username in Student Chat, or copy
                        the meeting link above.
                      </p>
                    ) : (
                      <>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {peers.map((peer) => {
                            const selected = peer.id === selectedSharePeerId;
                            return (
                              <button
                                key={peer.id}
                                type="button"
                                onClick={() => setSelectedSharePeerId(peer.id)}
                                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                  selected
                                    ? 'bg-[#F4EEF8] ring-1 ring-[#E9D8EE]'
                                    : 'hover:bg-[#FAF7FC]'
                                }`}
                              >
                                <Avatar src={peer.avatar} name={peer.fullName} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-[#1E1B24] truncate">
                                    {peer.fullName}
                                  </p>
                                  <p className="text-[11px] font-mono text-[#8C1D7D] truncate">
                                    {peer.username}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={sendingShare}
                          onClick={() =>
                            void handleSendInviteToSelectedPeer(activeRoomCode, activeTopic)
                          }
                          className="w-full py-2 px-3 rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-60 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          {sendingShare ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Send Meeting Link</span>
                        </button>
                      </>
                    )}

                    {shareFeedback && (
                      <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        {shareFeedback}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Full-Screen Toggle */}
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                className={`p-2 rounded-xl border transition-colors ${
                  isFullscreen
                    ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                    : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:text-[#8C1D7D] hover:bg-[#FAF7FC]'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              {/* Leave Call Button */}
              <button
                type="button"
                onClick={handleLeaveCall}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>Leave Call</span>
              </button>
            </div>
          </div>

          {/* Embedded Multi-Participant Jitsi Meet Container */}
          <div
            className={`relative w-full bg-[#14111A] ${
              isFullscreen ? 'flex-1 min-h-0' : 'h-[62vh] min-h-[460px] lg:h-[68vh] lg:min-h-[540px]'
            }`}
          >
            {/* Floating Copy Invite Link Pill Overlay inside top of video stage */}
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[92%]">
              <button
                type="button"
                onClick={() => void handleCopyInviteLink(activeRoomCode, 'room')}
                className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1B1724]/85 hover:bg-[#1B1724] text-white border border-white/15 backdrop-blur-md shadow-lg text-xs transition-colors"
              >
                <Link2 className="w-3.5 h-3.5 text-[#E5A7DC] shrink-0" />
                <span className="font-mono font-medium truncate max-w-[160px] sm:max-w-[260px]">
                  {activeRoomCode}
                </span>
                <span className="text-white/40">|</span>
                <span className="font-medium text-[#F4D3EF] inline-flex items-center gap-1 shrink-0">
                  {copiedTarget === 'room' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy Link
                    </>
                  )}
                </span>
              </button>
            </div>

            {jitsiMode === 'loading' && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#14111A] text-white px-4 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#D48EC9]" />
                <div>
                  <p className="text-sm font-medium">Connecting to Study Meet Room...</p>
                  <p className="text-xs text-white/60 mt-1 font-mono">
                    {buildJitsiRoomName(activeRoomCode)}
                  </p>
                </div>
              </div>
            )}

            {/* Jitsi External API Mount Target */}
            <div
              ref={jitsiMountRef}
              className={`w-full h-full ${jitsiMode === 'iframe' ? 'hidden' : 'block'}`}
            />

            {/* Direct Iframe Fallback if External API script cannot load */}
            {jitsiMode === 'iframe' && (
              <iframe
                title={`Study Meet Room ${activeRoomCode}`}
                src={activeDirectIframeUrl}
                allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write"
                allowFullScreen
                className="w-full h-full border-0"
              />
            )}
          </div>

          {/* Synchronized Quick Control Bar (External API Controls + Share URL Strip) */}
          <div
            className={`px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 ${
              isFullscreen
                ? 'bg-[#1B1724] border-white/10 text-white'
                : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#1E1B24]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span
                className={`hidden md:inline font-mono truncate max-w-[260px] ${
                  isFullscreen ? 'text-white/65' : 'text-[#787086]'
                }`}
                title={activeShareUrl}
              >
                {activeShareUrl}
              </span>
            </div>

            {jitsiMode === 'api' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => executeJitsiCommand('toggleAudio')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    audioMuted
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : isFullscreen
                        ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  {audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{audioMuted ? 'Unmute' : 'Mute'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => executeJitsiCommand('toggleVideo')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    videoMuted
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : isFullscreen
                        ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  {videoMuted ? (
                    <VideoOff className="w-3.5 h-3.5" />
                  ) : (
                    <Video className="w-3.5 h-3.5" />
                  )}
                  <span>{videoMuted ? 'Start Video' : 'Camera'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => executeJitsiCommand('toggleShareScreen')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    screenSharing
                      ? 'bg-[#8C1D7D] border-[#8C1D7D] text-white'
                      : isFullscreen
                        ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  <MonitorUp className="w-3.5 h-3.5" />
                  <span>{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => executeJitsiCommand('toggleParticipantsPane', !participantsOpen)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    participantsOpen
                      ? 'bg-[#F4EEF8] border-[#8C1D7D]/40 text-[#8C1D7D]'
                      : isFullscreen
                        ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Participants ({participantCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => executeJitsiCommand('toggleRaiseHand')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    handRaised
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : isFullscreen
                        ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>{handRaised ? 'Lower Hand' : 'Raise Hand'}</span>
                </button>
              </div>
            ) : (
              <p className={`text-xs ${isFullscreen ? 'text-white/65' : 'text-[#787086]'}`}>
                Use the in-room toolbar for Mic, Camera, Screen Share, Participants, and Raise Hand.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // STUDY MEET LOBBY (CREATE NEW MEETING + JOIN MEETING)
  // ============================================================================
  const createdShareUrl = createdCode ? buildMeetingShareUrl(createdCode) : '';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
            Study Meet · Live Class & Group Room
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Launch multi-student online classes with screen sharing, or join a classmate&apos;s room
            by code or shared link.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E9D8EE] text-xs text-[#524B5E] shadow-2xs shrink-0">
          <Video className="w-3.5 h-3.5 text-[#8C1D7D]" />
          <span>Joining as</span>
          <span className="font-mono font-semibold text-[#8C1D7D]">{currentUser.username}</span>
        </div>
      </div>

      {/* Primary Two-Action Grid: Create New Meeting & Join Meeting */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Action Card 1: Create New Meeting */}
        <section className="bg-white border border-[#E9D8EE] rounded-2xl p-6 shadow-sm shadow-[#8C1D7D]/[0.04] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0">
                <Video className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
                  Create New Meeting
                </h2>
                <p className="text-xs text-[#787086] mt-0.5 leading-relaxed">
                  Generate a unique Study Meet room ID and shareable link for group revision or
                  live classes.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="study-meet-topic"
                className="block text-xs font-medium text-[#524B5E] mb-1.5"
              >
                Session Title (Optional)
              </label>
              <input
                id="study-meet-topic"
                type="text"
                value={meetingTopic}
                onChange={(e) => setMeetingTopic(e.target.value)}
                placeholder="e.g., CS 301 Dynamic Programming Live Class"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
              />
            </div>

            {!createdCode ? (
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCreateNewMeeting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Create New Meeting
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#FAF7FC] border border-[#E9D8EE] space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-[#787086]">Meeting Room Ready</p>
                    <p className="font-mono text-base font-bold text-[#8C1D7D] mt-0.5">
                      {createdCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateNewMeeting}
                    title="Generate new room code"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 rounded-lg transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    New Code
                  </button>
                </div>

                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E9D8EE]">
                  <Link2 className="w-3.5 h-3.5 text-[#8C1D7D] shrink-0" />
                  <span className="text-xs font-mono text-[#524B5E] truncate flex-1">
                    {createdShareUrl}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => enterMeetingRoom(createdCode, meetingTopic)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-xs font-medium rounded-xl shadow-xs transition-colors whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Enter Meeting Room
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink(createdCode, 'lobby')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                      copiedTarget === 'lobby'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                    }`}
                  >
                    {copiedTarget === 'lobby' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#8C1D7D]" />
                        Copy Invite Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setChatShareOpen((prev) => (prev === 'lobby' ? null : 'lobby'))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] border border-[#E9D8EE] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MessageSquareShare className="w-3.5 h-3.5" />
                    Send Link in Chat
                  </button>
                </div>

                {/* Inline Peer Picker for Send Link in Chat */}
                {chatShareOpen === 'lobby' && (
                  <div className="pt-3 border-t border-[#E9D8EE] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#1E1B24]">
                        Choose @username classmate to invite
                      </p>
                      <button
                        type="button"
                        onClick={() => setChatShareOpen(null)}
                        className="text-xs text-[#787086] hover:text-[#1E1B24]"
                      >
                        Close
                      </button>
                    </div>
                    {peers.length === 0 ? (
                      <p className="text-xs text-[#787086]">
                        No contacts in Student Chat yet. Copy the invite link or add a classmate by
                        @username first.
                      </p>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          aria-label="Select classmate to send meeting link"
                          value={selectedSharePeerId}
                          onChange={(e) => setSelectedSharePeerId(e.target.value)}
                          className="flex-1 px-3 py-2 text-xs bg-white border border-[#E9D8EE] rounded-xl text-[#1E1B24] focus:border-[#8C1D7D] focus:outline-none"
                        >
                          {peers.map((peer) => (
                            <option key={peer.id} value={peer.id}>
                              {peer.fullName} ({peer.username})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={sendingShare}
                          onClick={() =>
                            void handleSendInviteToSelectedPeer(createdCode, meetingTopic)
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-60 text-white text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          {sendingShare ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          Send Now
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {shareFeedback && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    <span>{shareFeedback}</span>
                    {onNavigateToChatWithPeer &&
                      peers.find((p) => p.id === selectedSharePeerId) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = peers.find((p) => p.id === selectedSharePeerId);
                            if (target) onNavigateToChatWithPeer(target.username);
                          }}
                          className="font-semibold underline whitespace-nowrap"
                        >
                          Open Chat
                        </button>
                      )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#F1E6F5] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#787086]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Multi-student video & audio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MonitorUp className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Screen sharing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Hand className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Raise hand & participants
            </span>
          </div>
        </section>

        {/* Action Card 2: Join Meeting */}
        <section className="bg-white border border-[#E9D8EE] rounded-2xl p-6 shadow-sm shadow-[#8C1D7D]/[0.04] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0">
                <Link2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1E1B24]">Join Meeting</h2>
                <p className="text-xs text-[#787086] mt-0.5 leading-relaxed">
                  Enter a room code (e.g., <span className="font-mono text-[#8C1D7D]">SLH-4K9M2P</span>
                  ) or paste any shared Study Meet link to join the exact same live session.
                </p>
              </div>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="study-meet-join-input"
                  className="block text-xs font-medium text-[#524B5E] mb-1.5"
                >
                  Meeting Code or Invite Link
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="study-meet-join-input"
                    type="text"
                    value={joinInput}
                    onChange={(e) => {
                      setJoinInput(e.target.value);
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="SLH-4K9M2P or paste ?meet=... link"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-colors whitespace-nowrap"
                  >
                    <Video className="w-4 h-4" />
                    Join Meeting
                  </button>
                </div>
              </div>

              {joinError && (
                <p role="alert" className="text-xs text-red-600">
                  {joinError}
                </p>
              )}
            </form>

            {/* Recent Sessions for Fast Re-Join */}
            {recentMeetings.length > 0 && (
              <div className="pt-2 space-y-2">
                <p className="text-xs font-semibold text-[#524B5E]">Recent Study Rooms</p>
                <div className="space-y-1.5">
                  {recentMeetings.map((item) => (
                    <div
                      key={item.code}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E1B24] truncate">
                          {item.topic}
                        </p>
                        <p className="text-[11px] font-mono text-[#8C1D7D]">
                          {item.code} · {item.joinedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => enterMeetingRoom(item.code, item.topic)}
                        className="px-3 py-1.5 text-xs font-medium text-[#8C1D7D] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Rejoin
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#F4EEF8]/70 border border-[#E9D8EE] text-xs text-[#524B5E] leading-relaxed">
            <strong className="text-[#1E1B24]">Tip:</strong> When a classmate shares a Study Meet
            link inside <span className="font-mono text-[#8C1D7D]">@username</span> chat, click{' '}
            <strong>Join Study Meet</strong> directly on the message card to enter their room
            instantly.
          </div>
        </section>
      </div>
    </div>
  );
}
