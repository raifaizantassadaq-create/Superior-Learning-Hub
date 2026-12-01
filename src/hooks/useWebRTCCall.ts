import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchProfilePeerById,
  isValidUuid,
  sendCallSignalToSupabase,
  subscribeToIncomingCallSignals,
} from '../services/supabaseService';
import type { CallSignalRecord, PeerContact, StudentProfile } from '../types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export interface ActiveCallSession {
  peer: PeerContact;
  type: 'audio' | 'video';
  state: 'calling' | 'connecting' | 'connected' | 'demo';
  statusNote?: string | null;
}

export interface IncomingCallSession {
  callerId: string;
  peer: PeerContact;
  type: 'audio' | 'video';
}

interface UseWebRTCCallOptions {
  currentUser: StudentProfile;
  isSupabaseAuthenticated: boolean;
  peers: PeerContact[];
}

export function useWebRTCCall({
  currentUser,
  isSupabaseAuthenticated,
  peers,
}: UseWebRTCCallOptions) {
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const incomingCallRef = useRef<IncomingCallSession | null>(null);
  const peersRef = useRef<PeerContact[]>(peers);

  activeCallRef.current = activeCall;
  incomingCallRef.current = incomingCall;
  peersRef.current = peers;

  const stopAllMediaAndConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCameraOff(false);
    setScreenSharing(false);
    setCallSeconds(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllMediaAndConnection();
    };
  }, [stopAllMediaAndConnection]);

  // Call duration timer
  useEffect(() => {
    if (!activeCall || (activeCall.state !== 'connected' && activeCall.state !== 'demo')) {
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall]);

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (remotePeerId: string, callType: 'audio' | 'video') => {
      const pc = new RTCPeerConnection(RTC_CONFIG);

      pc.onicecandidate = (event) => {
        if (event.candidate && currentUser.id) {
          void sendCallSignalToSupabase({
            callerId: currentUser.id,
            calleeId: remotePeerId,
            callType,
            signalType: 'ice-candidate',
            payload: { candidate: event.candidate.toJSON() },
          });
        }
      };

      const remoteMedia = new MediaStream();
      setRemoteStream(remoteMedia);

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
        } else {
          remoteMedia.addTrack(event.track);
          setRemoteStream(new MediaStream(remoteMedia.getTracks()));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setActiveCall((prev) =>
            prev ? { ...prev, state: 'connected', statusNote: null } : prev
          );
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          setActiveCall((prev) =>
            prev ? { ...prev, statusNote: 'Connection interrupted. Reconnecting...' } : prev
          );
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [currentUser.id]
  );

  // Subscribe to incoming Supabase Realtime call_signals
  useEffect(() => {
    if (!isSupabaseAuthenticated || !isValidUuid(currentUser.id)) {
      return;
    }

    const resolveCallerPeer = async (callerId: string): Promise<PeerContact> => {
      const fromList = peersRef.current.find((p) => p.id === callerId);
      if (fromList) return fromList;
      const fetched = await fetchProfilePeerById(callerId);
      if (fetched) return fetched;
      return {
        id: callerId,
        fullName: 'Campus Classmate',
        username: '@classmate',
        major: 'Superior University',
        year: 'Student',
        avatar: '',
        status: 'Online',
        unreadCount: 0,
        messages: [],
      };
    };

    const unsubscribe = subscribeToIncomingCallSignals(
      currentUser.id,
      async (signal: CallSignalRecord) => {
        const signalType = signal.signal_type;
        const payload = (signal.payload ?? {}) as Record<string, unknown>;

        if (signalType === 'ringing') {
          if (activeCallRef.current) {
            // Already in a call
            return;
          }
          const callerPeer = await resolveCallerPeer(signal.caller_id);
          setIncomingCall({
            callerId: signal.caller_id,
            peer: callerPeer,
            type: signal.call_type === 'video' ? 'video' : 'audio',
          });
          return;
        }

        if (signalType === 'offer') {
          const sdp = payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp) return;
          pendingOfferRef.current = sdp;

          // If offer arrives before or alongside ringing, ensure incoming call prompt is shown
          if (!activeCallRef.current && !incomingCallRef.current) {
            const callerPeer = await resolveCallerPeer(signal.caller_id);
            setIncomingCall({
              callerId: signal.caller_id,
              peer: callerPeer,
              type: signal.call_type === 'video' ? 'video' : 'audio',
            });
          } else if (
            activeCallRef.current &&
            activeCallRef.current.peer.id === signal.caller_id &&
            pcRef.current &&
            !pcRef.current.remoteDescription
          ) {
            try {
              await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushPendingIceCandidates(pcRef.current);
              const answer = await pcRef.current.createAnswer();
              await pcRef.current.setLocalDescription(answer);
              if (currentUser.id) {
                await sendCallSignalToSupabase({
                  callerId: currentUser.id,
                  calleeId: signal.caller_id,
                  callType: signal.call_type === 'video' ? 'video' : 'audio',
                  signalType: 'answer',
                  payload: { sdp: { type: answer.type, sdp: answer.sdp } },
                });
              }
              setActiveCall((prev) =>
                prev ? { ...prev, state: 'connected', statusNote: null } : prev
              );
            } catch {
              // Handled by UI note
            }
          }
          return;
        }

        if (signalType === 'answer') {
          const sdp = payload.sdp as RTCSessionDescriptionInit | undefined;
          if (sdp && pcRef.current) {
            try {
              await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushPendingIceCandidates(pcRef.current);
              setActiveCall((prev) =>
                prev ? { ...prev, state: 'connected', statusNote: null } : prev
              );
            } catch {
              setActiveCall((prev) =>
                prev ? { ...prev, statusNote: 'Failed to finalize peer connection.' } : prev
              );
            }
          }
          return;
        }

        if (signalType === 'ice-candidate') {
          const candidate = payload.candidate as RTCIceCandidateInit | undefined;
          if (!candidate) return;
          if (pcRef.current && pcRef.current.remoteDescription) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // ignore stale candidates
            }
          } else {
            pendingIceRef.current.push(candidate);
          }
          return;
        }

        if (signalType === 'reject') {
          if (activeCallRef.current?.peer.id === signal.caller_id) {
            stopAllMediaAndConnection();
            setActiveCall((prev) =>
              prev ? { ...prev, statusNote: `${prev.peer.fullName} declined the call.` } : null
            );
            window.setTimeout(() => setActiveCall(null), 1600);
          }
          return;
        }

        if (signalType === 'end') {
          if (incomingCallRef.current?.callerId === signal.caller_id) {
            setIncomingCall(null);
            pendingOfferRef.current = null;
            pendingIceRef.current = [];
          }
          if (activeCallRef.current?.peer.id === signal.caller_id) {
            stopAllMediaAndConnection();
            setActiveCall(null);
          }
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [
    currentUser.id,
    flushPendingIceCandidates,
    isSupabaseAuthenticated,
    stopAllMediaAndConnection,
  ]);

  const startCall = useCallback(
    async (peer: PeerContact, type: 'audio' | 'video') => {
      stopAllMediaAndConnection();

      // Local demo preview mode when not authenticated with Supabase
      if (!isSupabaseAuthenticated || !isValidUuid(currentUser.id) || !isValidUuid(peer.id)) {
        setActiveCall({ peer, type, state: 'demo', statusNote: null });
        return;
      }

      setActiveCall({ peer, type, state: 'calling', statusNote: 'Ringing classmate...' });

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === 'video' ? { facingMode: 'user' } : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = createPeerConnection(peer.id, type);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        await sendCallSignalToSupabase({
          callerId: currentUser.id,
          calleeId: peer.id,
          callType: type,
          signalType: 'ringing',
          payload: { callerUsername: currentUser.username, callerName: currentUser.fullName },
        });

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await sendCallSignalToSupabase({
          callerId: currentUser.id,
          calleeId: peer.id,
          callType: type,
          signalType: 'offer',
          payload: { sdp: { type: offer.type, sdp: offer.sdp } },
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Microphone or camera permission is required to place a call.';
        stopAllMediaAndConnection();
        setActiveCall({
          peer,
          type,
          state: 'calling',
          statusNote: message,
        });
      }
    },
    [
      createPeerConnection,
      currentUser.fullName,
      currentUser.id,
      currentUser.username,
      isSupabaseAuthenticated,
      stopAllMediaAndConnection,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    if (!incoming || !isValidUuid(currentUser.id)) return;

    setIncomingCall(null);
    setActiveCall({
      peer: incoming.peer,
      type: incoming.type,
      state: 'connecting',
      statusNote: 'Connecting media...',
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incoming.type === 'video' ? { facingMode: 'user' } : false,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(incoming.callerId, incoming.type);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      if (pendingOfferRef.current) {
        await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
        pendingOfferRef.current = null;
        await flushPendingIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        await sendCallSignalToSupabase({
          callerId: currentUser.id,
          calleeId: incoming.callerId,
          callType: incoming.type,
          signalType: 'answer',
          payload: { sdp: { type: answer.type, sdp: answer.sdp } },
        });

        setActiveCall({
          peer: incoming.peer,
          type: incoming.type,
          state: 'connected',
          statusNote: null,
        });
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not access microphone/camera to answer the call.';
      setActiveCall({
        peer: incoming.peer,
        type: incoming.type,
        state: 'connecting',
        statusNote: message,
      });
    }
  }, [createPeerConnection, currentUser.id, flushPendingIceCandidates]);

  const rejectIncomingCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    setIncomingCall(null);
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    if (incoming && isValidUuid(currentUser.id)) {
      await sendCallSignalToSupabase({
        callerId: currentUser.id,
        calleeId: incoming.callerId,
        callType: incoming.type,
        signalType: 'reject',
        payload: {},
      });
    }
  }, [currentUser.id]);

  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    stopAllMediaAndConnection();
    setActiveCall(null);
    if (
      current &&
      current.state !== 'demo' &&
      isValidUuid(currentUser.id) &&
      isValidUuid(current.peer.id)
    ) {
      await sendCallSignalToSupabase({
        callerId: currentUser.id,
        calleeId: current.peer.id,
        callType: current.type,
        signalType: 'end',
        payload: {},
      });
    }
  }, [currentUser.id, stopAllMediaAndConnection]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      localStreamRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setCameraOff((prev) => {
      const next = !prev;
      localStreamRef.current?.getVideoTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleScreenShare = useCallback(async () => {
    if (!activeCallRef.current || activeCallRef.current.state === 'demo') {
      setScreenSharing((prev) => !prev);
      return;
    }

    const pc = pcRef.current;
    if (!pc) return;

    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack);
      }
      setScreenSharing(false);
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && screenTrack) {
        await sender.replaceTrack(screenTrack);
      }
      setScreenSharing(true);
      screenTrack.onended = () => {
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (sender && camTrack) {
          void sender.replaceTrack(camTrack);
        }
        screenStreamRef.current = null;
        setScreenSharing(false);
      };
    } catch {
      // User cancelled screen picker
    }
  }, [screenSharing]);

  return {
    activeCall,
    incomingCall,
    localStream,
    remoteStream,
    callSeconds,
    muted,
    cameraOff,
    screenSharing,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
  };
}
