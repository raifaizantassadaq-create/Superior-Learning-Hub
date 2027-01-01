import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Crown,
  Hand,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquareShare,
  Mic,
  MicOff,
  MonitorOff,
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
  buildMeetingChatInviteText,
  buildMeetingShareUrl,
  generateMeetingCode,
  isRoomHostedByMe,
  markRoomHostedByMe,
  normalizeMeetingCode,
} from '../lib/studyMeet';
import {
  StudyMeetRoomController,
  type StudyMeetChatMessage,
  type StudyMeetParticipant,
  type StudyMeetRoomState,
} from '../lib/studyMeetRtc';
import type { PeerContact, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface RecentMeetingRecord {
  code: string;
  topic: string;
  joinedAt: string;
  wasHost: boolean;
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

/**
 * Lightweight video element wrapper that cleanly binds a MediaStream without flicker.
 */
function StreamVideo({
  stream,
  muted = false,
  mirrored = false,
  fit = 'cover',
  className = '',
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  fit?: 'cover' | 'contain';
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {
        // Autoplay fallback handled by browser user gesture
      });
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} ${
        mirrored ? '-scale-x-100' : ''
      } ${className}`}
    />
  );
}

/**
 * Hidden audio element for remote participants whose camera is off so their voice plays cleanly.
 */
function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

function createPeerSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `peer-${crypto.randomUUID().slice(0, 10)}`;
  }
  return `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);
  const [recentMeetings, setRecentMeetings] = useState<RecentMeetingRecord[]>([]);

  // Active meeting room identity
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() =>
    initialRoomCode ? normalizeMeetingCode(initialRoomCode) : null
  );
  const [activeTopic, setActiveTopic] = useState<string>(initialTopic);
  const [isHost, setIsHost] = useState<boolean>(() => {
    if (!initialRoomCode) return false;
    const normalized = normalizeMeetingCode(initialRoomCode);
    return normalized ? isRoomHostedByMe(normalized) : false;
  });

  // Live room state & media state
  const [selfPeerId] = useState<string>(() => createPeerSessionId());
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'local'>(
    'connecting'
  );
  const [participants, setParticipants] = useState<StudyMeetParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [roomState, setRoomState] = useState<StudyMeetRoomState>({
    hostPeerId: null,
    hostUsername: null,
    hostFullName: null,
    screenSharingPeerId: null,
    screenSharingUsername: null,
    updatedAt: 0,
  });

  // Local media controls
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [localCamStream, setLocalCamStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [confirmEndAll, setConfirmEndAll] = useState(false);

  // In-room Live Chat state
  const [liveChatOpen, setLiveChatOpen] = useState(false);
  const [roomChatMessages, setRoomChatMessages] = useState<StudyMeetChatMessage[]>([]);
  const [roomChatDraft, setRoomChatDraft] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Copy & Send-in-Chat UI state
  const [copiedTarget, setCopiedTarget] = useState<'lobby' | 'room' | null>(null);
  const [chatShareOpen, setChatShareOpen] = useState<'lobby' | 'room' | null>(null);
  const [selectedSharePeerId, setSelectedSharePeerId] = useState<string>(() => peers[0]?.id ?? '');
  const [sendingShare, setSendingShare] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Refs for instant, leak-free media & WebRTC cleanup
  const controllerRef = useRef<StudyMeetRoomController | null>(null);
  const audioTrackRef = useRef<MediaStreamTrack | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenSharingRef = useRef(false);
  const liveChatOpenRef = useRef(false);
  const roomChatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    screenSharingRef.current = screenSharing;
  }, [screenSharing]);

  useEffect(() => {
    liveChatOpenRef.current = liveChatOpen;
    if (liveChatOpen) {
      setUnreadChatCount(0);
    }
  }, [liveChatOpen]);

  useEffect(() => {
    if (liveChatOpen) {
      roomChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [roomChatMessages.length, liveChatOpen]);

  // Keep a valid default peer selected for Send Link in Chat
  useEffect(() => {
    if (!selectedSharePeerId && peers.length > 0) {
      setSelectedSharePeerId(peers[0].id);
    }
  }, [peers, selectedSharePeerId]);

  const stopAllLocalMedia = useCallback(() => {
    if (audioTrackRef.current) {
      try {
        audioTrackRef.current.stop();
      } catch {
        // Ignore
      }
      audioTrackRef.current = null;
    }
    if (videoTrackRef.current) {
      try {
        videoTrackRef.current.stop();
      } catch {
        // Ignore
      }
      videoTrackRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      screenStreamRef.current = null;
    }
    setLocalCamStream(null);
    setLocalScreenStream(null);
    setMicOn(false);
    setCamOn(false);
    setScreenSharing(false);
  }, []);

  const syncOutboundTracks = useCallback(() => {
    const tracks: MediaStreamTrack[] = [];
    if (audioTrackRef.current && audioTrackRef.current.readyState === 'live') {
      tracks.push(audioTrackRef.current);
    }

    // Prioritize Host's active screen share track on WebRTC video channel when presenting
    const screenVideoTrack = screenStreamRef.current?.getVideoTracks()[0];
    if (screenVideoTrack && screenVideoTrack.readyState === 'live') {
      tracks.push(screenVideoTrack);
    } else if (videoTrackRef.current && videoTrackRef.current.readyState === 'live') {
      tracks.push(videoTrackRef.current);
    }

    const outbound = tracks.length > 0 ? new MediaStream(tracks) : null;
    void controllerRef.current?.setOutboundMediaStream(outbound);
  }, []);

  const recordRecentMeeting = useCallback((code: string, topic: string, wasHost: boolean) => {
    const label = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setRecentMeetings((prev) => [
      { code, topic: topic.trim() || 'Live Study Session', joinedAt: label, wasHost },
      ...prev.filter((item) => item.code !== code).slice(0, 4),
    ]);
  }, []);

  const enterMeetingRoom = useCallback(
    (code: string, topic = '', forceHost?: boolean) => {
      const normalized = normalizeMeetingCode(code);
      if (!normalized) return;
      const resolvedHost = typeof forceHost === 'boolean' ? forceHost : isRoomHostedByMe(normalized);
      if (resolvedHost) {
        markRoomHostedByMe(normalized);
      }
      setJoinError(null);
      setLobbyNotice(null);
      setMediaNotice(null);
      setChatShareOpen(null);
      setShareFeedback(null);
      setConfirmEndAll(false);
      setParticipantsOpen(false);
      setLiveChatOpen(false);
      setRoomChatMessages([]);
      setRoomChatDraft('');
      setUnreadChatCount(0);
      setIsHost(resolvedHost);
      setActiveTopic(topic.trim());
      // Immediately render local participant tile on room entry (zero wait on network/media)
      setParticipants([
        {
          peerId: selfPeerId,
          userId: currentUser.id ?? selfPeerId,
          fullName: currentUser.fullName || 'Student',
          username: currentUser.username || '@student',
          avatar: currentUser.avatar || '',
          isHost: resolvedHost,
          micOn: false,
          camOn: false,
          screenSharing: false,
          handRaised: false,
          joinedAt: Date.now(),
        },
      ]);
      setActiveRoomCode(normalized);
      recordRecentMeeting(normalized, topic, resolvedHost);
    },
    [
      currentUser.avatar,
      currentUser.fullName,
      currentUser.id,
      currentUser.username,
      recordRecentMeeting,
      selfPeerId,
    ]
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

  const exitRoomCleanly = useCallback(
    (notice?: string) => {
      if (controllerRef.current) {
        controllerRef.current.destroy();
        controllerRef.current = null;
      }
      stopAllLocalMedia();
      setRemoteStreams({});
      setParticipants([]);
      setHandRaised(false);
      setParticipantsOpen(false);
      setConfirmEndAll(false);
      setLiveChatOpen(false);
      setRoomChatMessages([]);
      setRoomChatDraft('');
      setUnreadChatCount(0);
      setChatShareOpen(null);
      setMediaNotice(null);
      setActiveRoomCode(null);
      if (notice) {
        setLobbyNotice(notice);
      }
    },
    [stopAllLocalMedia]
  );

  // Connect to Supabase Realtime + WebRTC room and initialize lightweight local media
  useEffect(() => {
    if (!activeRoomCode) return;
    let cancelled = false;

    const initialSelf: StudyMeetParticipant = {
      peerId: selfPeerId,
      userId: currentUser.id ?? selfPeerId,
      fullName: currentUser.fullName || 'Student',
      username: currentUser.username || '@student',
      avatar: currentUser.avatar || '',
      isHost,
      micOn: false,
      camOn: false,
      screenSharing: false,
      handRaised: false,
      joinedAt: Date.now(),
    };

    const controller = new StudyMeetRoomController(activeRoomCode, initialSelf, {
      onParticipantsChange: (next) => {
        if (!cancelled) setParticipants(next);
      },
      onRemoteStreamChange: (peerId, stream) => {
        if (cancelled) return;
        setRemoteStreams((prev) => {
          if (!stream) {
            if (!(peerId in prev)) return prev;
            const copy = { ...prev };
            delete copy[peerId];
            return copy;
          }
          return { ...prev, [peerId]: stream };
        });
      },
      onRoomStateChange: (nextState) => {
        if (!cancelled) setRoomState(nextState);
      },
      onChatMessage: (incomingMsg) => {
        if (cancelled) return;
        setRoomChatMessages((prev) => {
          if (prev.some((m) => m.id === incomingMsg.id)) return prev;
          return [...prev, incomingMsg];
        });
        if (!liveChatOpenRef.current && incomingMsg.senderPeerId !== selfPeerId) {
          setUnreadChatCount((count) => count + 1);
        }
      },
      onMeetingEndedByHost: (hostUsername) => {
        if (!cancelled) {
          exitRoomCleanly(`Meeting ended by Host (${hostUsername}).`);
        }
      },
      onConnectionStatusChange: (status) => {
        if (!cancelled) setConnectionStatus(status);
      },
    });

    controllerRef.current = controller;
    controller.start();

    // Non-blocking initial media setup for all participants (cameras open by default):
    // Try audio + video first; gracefully fall back to audio-only or muted without blocking join
    const initLocalMedia = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setMediaNotice('Camera & microphone are unavailable in this browser. You can still view the room.');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const aTrack = stream.getAudioTracks()[0] ?? null;
        const vTrack = stream.getVideoTracks()[0] ?? null;
        audioTrackRef.current = aTrack;
        videoTrackRef.current = vTrack;
        if (vTrack) {
          setLocalCamStream(new MediaStream([vTrack]));
        }
        setMicOn(Boolean(aTrack));
        setCamOn(Boolean(vTrack));
        controller.updateLocalParticipant({
          micOn: Boolean(aTrack),
          camOn: Boolean(vTrack),
        });
        syncOutboundTracks();
        return;
      } catch {
        // Fallback to audio-only when no camera is available or camera permission is denied
      }

      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (cancelled) {
          audioStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const aTrack = audioStream.getAudioTracks()[0] ?? null;
        audioTrackRef.current = aTrack;
        setMicOn(Boolean(aTrack));
        setCamOn(false);
        controller.updateLocalParticipant({ micOn: Boolean(aTrack), camOn: false });
        syncOutboundTracks();
        if (!cancelled) {
          setMediaNotice('Joined with audio only — no camera detected or permission not granted. Tap Camera anytime to retry.');
        }
      } catch {
        if (!cancelled) {
          setMediaNotice('Camera & mic are off. Tap Mic or Camera anytime to grant permission.');
        }
      }
    };

    void initLocalMedia();

    return () => {
      cancelled = true;
      controller.destroy();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      stopAllLocalMedia();
      setRemoteStreams({});
    };
  }, [
    activeRoomCode,
    currentUser.avatar,
    currentUser.fullName,
    currentUser.id,
    currentUser.username,
    exitRoomCleanly,
    isHost,
    selfPeerId,
    stopAllLocalMedia,
    syncOutboundTracks,
  ]);

  const handleToggleMic = async () => {
    setMediaNotice(null);
    if (audioTrackRef.current && audioTrackRef.current.readyState === 'live') {
      const next = !micOn;
      audioTrackRef.current.enabled = next;
      setMicOn(next);
      controllerRef.current?.updateLocalParticipant({ micOn: next });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Microphone access is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const aTrack = stream.getAudioTracks()[0] ?? null;
      if (!aTrack) return;
      audioTrackRef.current = aTrack;
      setMicOn(true);
      controllerRef.current?.updateLocalParticipant({ micOn: true });
      syncOutboundTracks();
    } catch {
      setMediaNotice('Allow microphone access in your browser to unmute.');
    }
  };

  const handleToggleCamera = async () => {
    setMediaNotice(null);

    if (camOn) {
      if (videoTrackRef.current) {
        try {
          videoTrackRef.current.stop();
        } catch {
          // Ignore
        }
        videoTrackRef.current = null;
      }
      setLocalCamStream(null);
      setCamOn(false);
      controllerRef.current?.updateLocalParticipant({ camOn: false });
      syncOutboundTracks();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Camera access is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' },
      });
      const vTrack = stream.getVideoTracks()[0] ?? null;
      if (!vTrack) {
        setMediaNotice('No camera was detected on this device.');
        return;
      }
      videoTrackRef.current = vTrack;
      setLocalCamStream(new MediaStream([vTrack]));
      setCamOn(true);
      controllerRef.current?.updateLocalParticipant({ camOn: true });
      syncOutboundTracks();
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMediaNotice('No camera found on this device. You can continue with audio.');
      } else {
        setMediaNotice('Camera permission denied. Allow camera access in your browser to turn on video.');
      }
    }
  };

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setScreenSharing(false);
    controllerRef.current?.updateLocalParticipant({ screenSharing: false });
    if (isHost) {
      controllerRef.current?.updateRoomStateAsHost({
        screenSharingPeerId: null,
        screenSharingUsername: null,
      });
    }
    syncOutboundTracks();
  }, [isHost, syncOutboundTracks]);

  const handleToggleScreenShare = async () => {
    if (!isHost) {
      setMediaNotice('Only the Meeting Host can share their screen.');
      return;
    }
    setMediaNotice(null);

    if (screenSharingRef.current) {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice('Screen sharing is not supported on this device/browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24 } },
        audio: false,
      });
      const displayTrack = displayStream.getVideoTracks()[0];
      if (!displayTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      displayTrack.onended = () => {
        stopScreenShare();
      };

      screenStreamRef.current = displayStream;
      setLocalScreenStream(displayStream);
      setScreenSharing(true);
      controllerRef.current?.updateLocalParticipant({ screenSharing: true });
      controllerRef.current?.updateRoomStateAsHost({
        screenSharingPeerId: selfPeerId,
        screenSharingUsername: currentUser.username,
      });
      syncOutboundTracks();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return;
      }
      setMediaNotice('Could not start screen sharing. Please try again.');
    }
  };

  const handleToggleRaiseHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    controllerRef.current?.updateLocalParticipant({ handRaised: next });
  };

  const handleSendRoomChat = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = roomChatDraft.trim();
    if (!trimmed) return;
    setRoomChatDraft('');

    const broadcastMsg = controllerRef.current?.sendChatMessage(trimmed);
    const localMsg: StudyMeetChatMessage = broadcastMsg ?? {
      id: `mchat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderPeerId: selfPeerId,
      senderName: currentUser.fullName || 'Student',
      senderUsername: currentUser.username || '@student',
      isHost,
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      createdAt: Date.now(),
    };

    setRoomChatMessages((prev) =>
      prev.some((m) => m.id === localMsg.id) ? prev : [...prev, localMsg]
    );
  };

  const handleConfirmEndForAll = () => {
    if (!isHost) return;
    controllerRef.current?.endMeetingForAll();
    exitRoomCleanly('You ended the meeting for all participants.');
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
    }, 2200);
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
      window.setTimeout(() => setShareFeedback(null), 3500);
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
    setLobbyNotice(null);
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
    enterMeetingRoom(normalized, '', isRoomHostedByMe(normalized));
  };

  // Identify active screen share stream (either local Host screen or remote Host screen)
  const activeScreenShare = useMemo(() => {
    if (screenSharing && localScreenStream) {
      return {
        stream: localScreenStream,
        presenterUsername: currentUser.username,
        isLocal: true,
      };
    }
    if (roomState.screenSharingPeerId && roomState.screenSharingPeerId !== selfPeerId) {
      const stream = remoteStreams[roomState.screenSharingPeerId] ?? null;
      return {
        stream,
        presenterUsername: roomState.screenSharingUsername || roomState.hostUsername || 'Host',
        isLocal: false,
      };
    }
    return null;
  }, [
    currentUser.username,
    localScreenStream,
    remoteStreams,
    roomState.hostUsername,
    roomState.screenSharingPeerId,
    roomState.screenSharingUsername,
    screenSharing,
    selfPeerId,
  ]);

  // ============================================================================
  // ACTIVE POPUP-FREE MULTI-PARTICIPANT STUDY MEET ROOM
  // ============================================================================
  if (activeRoomCode) {
    const hostIsSharingRemote = Boolean(
      !isHost && roomState.screenSharingPeerId && roomState.screenSharingPeerId !== selfPeerId
    );
    const tileGridCols =
      participants.length <= 1
        ? 'grid-cols-1 max-w-2xl mx-auto w-full'
        : participants.length === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

    return (
      <div className="-mt-4 -mb-4 -mx-2 sm:m-0 h-[calc(100dvh-4.2rem)] sm:h-auto flex flex-col sm:space-y-4 min-w-0">
        {/* Main Room Card */}
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.05] overflow-hidden flex flex-col flex-1 min-h-0 min-w-0">
          {/* Compact Single-Row Top Meeting Bar (Touch-Friendly, No Overlapping Floating Bars) */}
          <div className="px-2.5 sm:px-4 py-2 border-b border-[#E9D8EE] bg-white flex items-center justify-between gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] shrink-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-amber-500'
                  }`}
                />
                {activeRoomCode}
              </span>

              {isHost && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#8C1D7D]/10 text-[#8C1D7D] border border-[#8C1D7D]/20 shrink-0">
                  <Crown className="w-3 h-3" />
                  <span>Host</span>
                </span>
              )}

              {activeTopic && (
                <span className="hidden md:inline text-xs font-medium text-[#524B5E] truncate">
                  · {activeTopic}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Compact Copy Link */}
              <button
                type="button"
                onClick={() => void handleCopyInviteLink(activeRoomCode, 'room')}
                title="Copy meeting link"
                aria-label="Copy meeting link"
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  copiedTarget === 'room'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-[#F4EEF8] border-[#E9D8EE] text-[#8C1D7D] hover:bg-[#ECE0F4]'
                }`}
              >
                {copiedTarget === 'room' ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Copy Link</span>
                  </>
                )}
              </button>

              {/* Compact Send in Chat */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setChatShareOpen((prev) => (prev === 'room' ? null : 'room'))}
                  title="Send meeting link in chat"
                  aria-label="Send meeting link in chat"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <MessageSquareShare className="w-4 h-4 text-[#8C1D7D] shrink-0" />
                  <span className="hidden sm:inline">Send in Chat</span>
                </button>

                {chatShareOpen === 'room' && (
                  <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white text-[#1E1B24] border border-[#E9D8EE] rounded-2xl shadow-xl p-3.5 z-40 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1E1B24]">
                        Send Invite in @username Chat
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
                        Add a classmate by @username in Student Chat first, or use Copy Link above.
                      </p>
                    ) : (
                      <>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {peers.map((peer) => {
                            const selected = peer.id === selectedSharePeerId;
                            return (
                              <button
                                key={peer.id}
                                type="button"
                                onClick={() => setSelectedSharePeerId(peer.id)}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left transition-colors ${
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

              {/* Compact Leave Button */}
              <button
                type="button"
                onClick={() => exitRoomCleanly()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white text-xs font-medium transition-all whitespace-nowrap"
              >
                <PhoneOff className="w-4 h-4 shrink-0" />
                <span>Leave</span>
              </button>
            </div>
          </div>

          {/* Inline End Meeting for All Confirmation (Host Only) */}
          {isHost && confirmEndAll && (
            <div className="px-3 sm:px-4 py-2 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-red-800">
                End this Study Meet room for all participants?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmEndAll(false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[#524B5E] hover:bg-red-100/50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEndForAll}
                  className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium"
                >
                  End for All
                </button>
              </div>
            </div>
          )}

          {/* Contextual Room Status Strip (Host Screen Share / Non-Blocking Media Info) */}
          {(hostIsSharingRemote || mediaNotice) && (
            <div className="px-3 sm:px-4 py-1.5 bg-[#FAF7FC] border-b border-[#F1E6F5] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {hostIsSharingRemote && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#8C1D7D] text-white font-medium">
                    <MonitorUp className="w-3 h-3 shrink-0" />
                    <span>
                      Host ({roomState.screenSharingUsername || 'Host'}) is sharing screen
                    </span>
                  </span>
                )}
                {mediaNotice && (
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{mediaNotice}</span>
                  </span>
                )}
              </div>

              {mediaNotice && (
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  onClick={() => setMediaNotice(null)}
                  className="p-0.5 text-[#787086] hover:text-[#1E1B24]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Responsive Video Stage + Collapsible In-Room Live Chat Layout */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-[#14111A]">
            {/* Primary Video & Screen-Share Stage */}
            <div className="flex-1 min-w-0 min-h-0 sm:min-h-[55dvh] lg:min-h-[60dvh] p-2.5 sm:p-4 flex flex-col gap-2.5 sm:gap-3 overflow-y-auto">
              {/* Screen-Share Priority Layout: Enlarged Primary Stage */}
              {activeScreenShare && (
                <div className="flex-1 min-h-[38dvh] sm:min-h-[50dvh] lg:min-h-[54dvh] w-full rounded-2xl overflow-hidden bg-[#0C0A10] border border-[#8C1D7D]/55 flex flex-col">
                  <div className="px-3 py-1.5 bg-[#1E1929] border-b border-white/10 flex items-center justify-between gap-2 text-xs text-white shrink-0">
                    <span className="inline-flex items-center gap-1.5 font-medium truncate">
                      <MonitorUp className="w-3.5 h-3.5 text-[#E5A7DC] shrink-0" />
                      <span className="truncate">
                        {activeScreenShare.isLocal
                          ? 'You (Host) are sharing your screen'
                          : `Host (${activeScreenShare.presenterUsername}) is sharing screen`}
                      </span>
                    </span>
                    {activeScreenShare.isLocal && (
                      <button
                        type="button"
                        onClick={stopScreenShare}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium shrink-0"
                      >
                        Stop Sharing
                      </button>
                    )}
                  </div>
                  <div className="flex-1 min-h-0 w-full bg-black flex items-center justify-center">
                    {activeScreenShare.stream ? (
                      <StreamVideo
                        stream={activeScreenShare.stream}
                        muted
                        fit="contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-white/70 text-xs">
                        <Loader2 className="w-5 h-5 animate-spin text-[#E5A7DC]" />
                        <span>Connecting to Host screen share...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Participant Cards: Touch-Scrollable Minimized Strip when Screen Sharing or 3+ Members */}
              {(() => {
                const useMinimizedCards = Boolean(activeScreenShare) || participants.length > 2;
                const containerClasses = activeScreenShare
                  ? 'shrink-0 overflow-x-auto no-scrollbar sm:overflow-x-visible sm:max-h-[160px] sm:overflow-y-auto pr-0.5'
                  : participants.length > 2
                    ? 'flex-1 max-h-[56dvh] overflow-y-auto pr-0.5'
                    : 'flex-1 flex flex-col justify-center';
                const gridClasses = activeScreenShare
                  ? 'flex snap-x snap-mandatory gap-2 pb-0.5 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:pb-0'
                  : participants.length > 2
                    ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5'
                    : `grid ${tileGridCols} gap-2.5 sm:gap-3`;

                return (
                  <div className={containerClasses}>
                    <div className={gridClasses}>
                      {participants.map((participant) => {
                        const isLocal = participant.peerId === selfPeerId;
                        const remoteStream = isLocal
                          ? null
                          : (remoteStreams[participant.peerId] ?? null);
                        const tileVideoStream = isLocal ? localCamStream : remoteStream;
                        const showLiveVideo = Boolean(
                          participant.camOn &&
                            tileVideoStream &&
                            tileVideoStream.getVideoTracks().some((t) => t.readyState === 'live') &&
                            !(
                              !isLocal &&
                              roomState.screenSharingPeerId === participant.peerId
                            )
                        );

                        return (
                          <div
                            key={participant.peerId}
                            className={`relative overflow-hidden bg-[#1E1929] border transition-colors ${
                              activeScreenShare
                                ? 'w-28 shrink-0 snap-start h-[76px] sm:w-auto sm:h-[96px] rounded-xl'
                                : useMinimizedCards
                                  ? 'h-[112px] sm:h-[142px] rounded-xl'
                                  : 'aspect-video min-h-[175px] sm:min-h-[220px] rounded-2xl'
                            } ${
                              participant.handRaised
                                ? 'border-amber-400/80 ring-1 ring-amber-400/40'
                                : participant.isHost
                                  ? 'border-[#8C1D7D]/50'
                                  : 'border-white/10'
                            }`}
                          >
                            {/* Ensure remote audio always plays even when camera is off */}
                            {!isLocal && remoteStream && !showLiveVideo && (
                              <RemoteAudio stream={remoteStream} />
                            )}

                            {showLiveVideo ? (
                              <StreamVideo
                                stream={tileVideoStream}
                                muted={isLocal}
                                mirrored={isLocal}
                                fit="cover"
                              />
                            ) : useMinimizedCards ? (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-center pb-5">
                                <Avatar
                                  src={participant.avatar}
                                  name={participant.fullName}
                                  size="sm"
                                />
                                {!activeScreenShare && (
                                  <p className="text-[11px] font-medium text-white/90 truncate max-w-full">
                                    {participant.fullName}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 px-4 text-center">
                                <div className="ring-2 ring-[#8C1D7D]/45 rounded-full p-0.5">
                                  <Avatar
                                    src={participant.avatar}
                                    name={participant.fullName}
                                    size="lg"
                                  />
                                </div>
                                <div className="min-w-0 max-w-full">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {participant.fullName}
                                    {isLocal ? ' (You)' : ''}
                                  </p>
                                  <p className="text-xs font-mono text-[#E5A7DC] truncate">
                                    {participant.username}
                                  </p>
                                </div>
                                <span className="text-[11px] text-white/55">Camera off</span>
                              </div>
                            )}

                            {/* Top-right Hand Raised Indicator */}
                            {participant.handRaised && (
                              <div
                                className={`absolute inline-flex items-center gap-1 rounded-full bg-amber-400 text-[#1E1B24] font-semibold shadow-sm ${
                                  useMinimizedCards
                                    ? 'top-1.5 right-1.5 px-1.5 py-0.5 text-[10px]'
                                    : 'top-2.5 right-2.5 px-2 py-0.5 text-[11px]'
                                }`}
                              >
                                <Hand className="w-2.5 h-2.5" />
                                {!activeScreenShare && <span>Hand</span>}
                              </div>
                            )}

                            {/* Bottom Identity & Mic Overlay */}
                            <div
                              className={`absolute flex items-center justify-between gap-1.5 pointer-events-none ${
                                useMinimizedCards
                                  ? 'bottom-1.5 left-1.5 right-1.5'
                                  : 'bottom-2.5 left-2.5 right-2.5'
                              }`}
                            >
                              <div
                                className={`inline-flex items-center gap-1 rounded-md bg-[#14111A]/85 backdrop-blur-xs text-white max-w-[80%] min-w-0 ${
                                  useMinimizedCards
                                    ? 'px-1.5 py-0.5 text-[10px]'
                                    : 'px-2.5 py-1 text-xs rounded-lg'
                                }`}
                              >
                                {participant.isHost && (
                                  <Crown className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                                )}
                                <span className="truncate font-medium">
                                  {participant.username}
                                  {isLocal ? ' (You)' : ''}
                                </span>
                              </div>
                              <span
                                className={`rounded-md flex items-center justify-center shrink-0 ${
                                  useMinimizedCards ? 'w-5 h-5' : 'w-7 h-7 rounded-lg'
                                } ${
                                  participant.micOn
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-red-500/25 text-red-200'
                                }`}
                              >
                                {participant.micOn ? (
                                  <Mic className={useMinimizedCards ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />
                                ) : (
                                  <MicOff
                                    className={useMinimizedCards ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'}
                                  />
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Compact Collapsible Participants Drawer inside Stage */}
              {participantsOpen && (
                <div className="shrink-0 rounded-xl bg-[#1E1929] border border-white/10 p-3 text-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">
                      Participants ({participants.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => setParticipantsOpen(false)}
                      className="p-1 text-white/60 hover:text-white rounded-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {participants.map((p) => (
                      <div
                        key={p.peerId}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={p.avatar} name={p.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium truncate">
                              {p.fullName}
                              {p.peerId === selfPeerId ? ' (You)' : ''}
                            </p>
                            <p className="text-[11px] font-mono text-[#E5A7DC] truncate">
                              {p.username}
                              {p.isHost ? ' · Host' : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-white/70">
                          {p.micOn ? (
                            <Mic className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <MicOff className="w-3.5 h-3.5 text-red-400" />
                          )}
                          {p.camOn ? (
                            <Video className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <VideoOff className="w-3.5 h-3.5 text-white/40" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Collapsible In-Room Live Chat Drawer (Bottom Sheet on Mobile, Side Panel on Desktop) */}
            {liveChatOpen && (
              <aside
                aria-label="In-room live chat"
                className="w-full lg:w-80 xl:w-88 h-[38dvh] max-h-[340px] lg:h-auto lg:max-h-none border-t lg:border-t-0 lg:border-l border-[#E9D8EE] bg-white flex flex-col shrink-0 min-h-0"
              >
                <div className="px-3.5 py-2 border-b border-[#F1E6F5] bg-white flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare className="w-4 h-4 text-[#8C1D7D] shrink-0" />
                    <h3 className="text-xs font-semibold text-[#1E1B24] truncate">
                      Room Live Chat
                    </h3>
                    <span className="text-[11px] font-mono text-[#8E849D]">
                      ({roomChatMessages.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close live chat"
                    onClick={() => setLiveChatOpen(false)}
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[#787086] hover:text-[#1E1B24] hover:bg-[#FAF7FC] rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-[130px] overflow-y-auto overflow-x-hidden p-3 space-y-2.5 bg-[#FAF7FC]">
                  {roomChatMessages.length === 0 ? (
                    <div className="h-full min-h-[100px] flex flex-col items-center justify-center text-center px-4">
                      <p className="text-xs font-medium text-[#524B5E]">
                        No messages in this room yet
                      </p>
                      <p className="text-[11px] text-[#8E849D] mt-0.5">
                        Send a quick question or link without interrupting the session.
                      </p>
                    </div>
                  ) : (
                    roomChatMessages.map((msg) => {
                      const isMine = msg.senderPeerId === selfPeerId;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col min-w-0 ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-[#787086]">
                            {msg.isHost && (
                              <Crown className="w-2.5 h-2.5 text-[#8C1D7D] shrink-0" />
                            )}
                            <span className="font-mono font-medium text-[#8C1D7D]">
                              {isMine ? 'You' : msg.senderUsername}
                            </span>
                            <span className="tabular-nums text-[#8E849D]">{msg.timestamp}</span>
                          </div>
                          <div
                            className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed break-words [overflow-wrap:anywhere] ${
                              isMine
                                ? 'bg-[#8C1D7D] text-white'
                                : 'bg-white border border-[#E9D8EE] text-[#1E1B24]'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={roomChatEndRef} />
                </div>

                <form
                  onSubmit={handleSendRoomChat}
                  className="p-2 border-t border-[#E9D8EE] bg-white flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={roomChatDraft}
                    onChange={(e) => setRoomChatDraft(e.target.value)}
                    placeholder="Message everyone in room..."
                    aria-label="Room live chat message"
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-[16px] md:text-xs bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!roomChatDraft.trim()}
                    aria-label="Send live chat message"
                    className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] active:scale-[0.98] disabled:opacity-50 text-white transition-all shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </aside>
            )}
          </div>

          {/* Touch-Friendly Bottom Controls Bar (44px+ Mobile Targets & Safe-Area Inset) */}
          <div className="shrink-0 px-2.5 sm:px-4 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:py-2.5 sm:pb-2.5 border-t border-[#E9D8EE] bg-white flex flex-wrap items-center justify-center sm:justify-between gap-1.5 sm:gap-2">
            {/* Primary Media & Host Permission Controls */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {/* Mic Toggle */}
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  micOn
                    ? 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                    : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100/70'
                }`}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{micOn ? 'Mic' : 'Muted'}</span>
              </button>

              {/* Camera Toggle (Open for all participants by default) */}
              <button
                type="button"
                onClick={() => void handleToggleCamera()}
                title={camOn ? 'Turn off camera' : 'Turn on camera'}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  camOn
                    ? 'bg-[#F4EEF8] border-[#8C1D7D]/50 text-[#8C1D7D]'
                    : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                }`}
              >
                {camOn ? (
                  <>
                    <Video className="w-4 h-4" />
                    <span>Cam On</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="w-4 h-4" />
                    <span>Camera</span>
                  </>
                )}
              </button>

              {/* Screen Share (Active for Host ONLY; Locked for Participants) */}
              {isHost ? (
                <button
                  type="button"
                  onClick={() => void handleToggleScreenShare()}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                    screenSharing
                      ? 'bg-[#8C1D7D] border-[#8C1D7D] text-white'
                      : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                  }`}
                >
                  {screenSharing ? (
                    <>
                      <MonitorOff className="w-4 h-4" />
                      <span>Stop Share</span>
                    </>
                  ) : (
                    <>
                      <MonitorUp className="w-4 h-4 text-[#8C1D7D]" />
                      <span>Share</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Only the Meeting Host can share their screen"
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border cursor-not-allowed whitespace-nowrap ${
                    hostIsSharingRemote
                      ? 'bg-[#F4EEF8] border-[#8C1D7D]/30 text-[#8C1D7D]'
                      : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#8E849D]'
                  }`}
                >
                  {hostIsSharingRemote ? (
                    <>
                      <MonitorUp className="w-3.5 h-3.5" />
                      <span>Host Sharing</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Share (Host only)</span>
                      <span className="sm:hidden">Host Share</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Secondary Room Controls (Live Chat, Raise Hand, Participants, Host End for All) */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {/* Live Chat Toggle with Unread Badge */}
              <button
                type="button"
                onClick={() => setLiveChatOpen((prev) => !prev)}
                aria-expanded={liveChatOpen}
                className={`relative inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  liveChatOpen
                    ? 'bg-[#F4EEF8] border-[#8C1D7D]/50 text-[#8C1D7D]'
                    : 'bg-white border-[#E9D8EE] text-[#1E1B24] hover:border-[#8C1D7D]/40'
                }`}
              >
                <MessageSquare className="w-4 h-4 text-[#8C1D7D]" />
                <span>Chat</span>
                {unreadChatCount > 0 && !liveChatOpen && (
                  <span className="ml-0.5 px-1.5 py-0.5 min-w-[18px] text-[10px] font-mono font-bold rounded-full bg-[#8C1D7D] text-white leading-none text-center tabular-nums">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleRaiseHand}
                aria-label={handRaised ? 'Lower hand' : 'Raise hand'}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  handRaised
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/40'
                }`}
              >
                <Hand className="w-4 h-4" />
                <span className="hidden sm:inline">{handRaised ? 'Lower Hand' : 'Raise Hand'}</span>
              </button>

              <button
                type="button"
                onClick={() => setParticipantsOpen((prev) => !prev)}
                aria-label="Toggle participants list"
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all whitespace-nowrap ${
                  participantsOpen
                    ? 'bg-[#F4EEF8] border-[#8C1D7D]/40 text-[#8C1D7D]'
                    : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/40'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>{participants.length}</span>
              </button>

              {isHost && (
                <button
                  type="button"
                  onClick={() => setConfirmEndAll((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium bg-red-50 hover:bg-red-100 active:scale-[0.98] border border-red-200 text-red-700 transition-all whitespace-nowrap"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>End All</span>
                </button>
              )}
            </div>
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
            Launch fast, popup-free study rooms with Host screen sharing and instant video, or join
            a classmate&apos;s room by code or shared link.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E9D8EE] text-xs text-[#524B5E] shadow-2xs shrink-0">
          <Video className="w-3.5 h-3.5 text-[#8C1D7D]" />
          <span>Joining as</span>
          <span className="font-mono font-semibold text-[#8C1D7D]">{currentUser.username}</span>
        </div>
      </div>

      {lobbyNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] text-xs text-[#524B5E] flex items-center justify-between gap-3"
        >
          <span>{lobbyNotice}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setLobbyNotice(null)}
            className="p-1 text-[#787086] hover:text-[#1E1B24] rounded-lg"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
                  Generate a room code as the Meeting Host with screen sharing and instant invite
                  links.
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
                className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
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
                    <p className="text-[11px] font-medium text-[#787086]">
                      Meeting Room Ready · You are Host
                    </p>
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
                    onClick={() => enterMeetingRoom(createdCode, meetingTopic, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-xs font-medium rounded-xl shadow-xs transition-colors whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Enter as Host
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
              <Crown className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Host screen sharing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Open participant cameras
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Instant WebRTC rooms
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
                  ) or paste a shared Study Meet link to join right away.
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
                    className="flex-1 px-3.5 py-2.5 text-base sm:text-sm font-mono bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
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
                          {item.wasHost ? ' · Host' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => enterMeetingRoom(item.code, item.topic, item.wasHost)}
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
            <strong className="text-[#1E1B24]">Quick Join:</strong> Enter any room code or paste a
            shared Study Meet link to enter immediately. All participants can toggle their camera
            and mic freely, while only the Host can share their screen.
          </div>
        </section>
      </div>
    </div>
  );
}
