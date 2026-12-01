import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchProfilePeerById,
  isValidUuid,
  joinCallSessionChannel,
  sendUserCallInboxSignal,
  subscribeToUserCallInbox,
  type CallSessionChannelHandle,
  type WebRTCBroadcastEvent,
  type WebRTCBroadcastPayload,
} from '../services/supabaseService';
import type { PeerContact, StudentProfile } from '../types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export interface ActiveCallSession {
  callId: string;
  peer: PeerContact;
  type: 'audio' | 'video';
  state: 'calling' | 'connecting' | 'connected' | 'demo';
  statusNote?: string | null;
}

export interface IncomingCallSession {
  callId: string;
  callerId: string;
  peer: PeerContact;
  type: 'audio' | 'video';
}

interface UseWebRTCCallOptions {
  currentUser: StudentProfile;
  isSupabaseAuthenticated: boolean;
  peers: PeerContact[];
}

function generateCallId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `call-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
  const sessionChannelRef = useRef<CallSessionChannelHandle | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const offerCreatedRef = useRef(false);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const incomingCallRef = useRef<IncomingCallSession | null>(null);
  const peersRef = useRef<PeerContact[]>(peers);

  activeCallRef.current = activeCall;
  incomingCallRef.current = incomingCall;
  peersRef.current = peers;

  const stopAllMediaAndConnection = useCallback(() => {
    if (sessionChannelRef.current) {
      sessionChannelRef.current.close();
      sessionChannelRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.oniceconnectionstatechange = null;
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
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    offerCreatedRef.current = false;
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
        // Ignore stale or already-applied ICE candidates
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (
      callId: string,
      remotePeerId: string,
      callType: 'audio' | 'video',
      stream: MediaStream
    ): RTCPeerConnection => {
      const pc = new RTCPeerConnection(RTC_CONFIG);

      // Always add local audio/video tracks BEFORE creating offer or answer
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const remoteMedia = new MediaStream();
      remoteStreamRef.current = remoteMedia;

      pc.onicecandidate = (event) => {
        if (event.candidate && currentUser.id && sessionChannelRef.current?.callId === callId) {
          void sessionChannelRef.current.send('ice-candidate', {
            callId,
            senderId: currentUser.id,
            targetId: remotePeerId,
            callType,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          remoteStreamRef.current = event.streams[0];
          setRemoteStream(event.streams[0]);
        } else {
          if (!remoteMedia.getTracks().some((t) => t.id === event.track.id)) {
            remoteMedia.addTrack(event.track);
          }
          const updated = new MediaStream(remoteMedia.getTracks());
          remoteStreamRef.current = updated;
          setRemoteStream(updated);
        }

        // Transition cleanly to connected as soon as remote media tracks arrive
        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? { ...prev, state: 'connected', statusNote: null }
            : prev
        );
      };

      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, state: 'connected', statusNote: null }
              : prev
          );
        } else if (iceState === 'checking') {
          setActiveCall((prev) =>
            prev && prev.callId === callId && prev.state !== 'connected'
              ? { ...prev, state: 'connecting', statusNote: 'Establishing secure connection...' }
              : prev
          );
        } else if (iceState === 'disconnected') {
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, statusNote: 'Connection interrupted. Reconnecting...' }
              : prev
          );
        } else if (iceState === 'failed') {
          try {
            pc.restartIce?.();
          } catch {
            // Ignore unsupported restartIce
          }
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, statusNote: 'Unable to connect peer media. Retrying ICE...' }
              : prev
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, state: 'connected', statusNote: null }
              : prev
          );
        } else if (pc.connectionState === 'failed') {
          setActiveCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, statusNote: 'Connection failed. Check network or firewall.' }
              : prev
          );
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [currentUser.id]
  );

  const handleSessionSignal = useCallback(
    async (event: WebRTCBroadcastEvent, payload: WebRTCBroadcastPayload) => {
      if (!currentUser.id || payload.senderId === currentUser.id) return;

      const currentCall = activeCallRef.current;
      if (!currentCall || currentCall.callId !== payload.callId) return;

      if (event === 'call-accept') {
        // Caller receives callee's acceptance -> create offer ONLY now that callee has joined & added tracks
        if (offerCreatedRef.current) return;
        offerCreatedRef.current = true;

        setActiveCall((prev) =>
          prev && prev.callId === payload.callId
            ? { ...prev, state: 'connecting', statusNote: 'Connecting media...' }
            : prev
        );

        try {
          let stream = localStreamRef.current;
          if (!stream) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: currentCall.type === 'video' ? { facingMode: 'user' } : false,
            });
            localStreamRef.current = stream;
            setLocalStream(stream);
          }

          const pc =
            pcRef.current ??
            createPeerConnection(payload.callId, payload.senderId, currentCall.type, stream);

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          if (sessionChannelRef.current?.callId === payload.callId) {
            await sessionChannelRef.current.send('offer', {
              callId: payload.callId,
              senderId: currentUser.id,
              targetId: payload.senderId,
              callType: currentCall.type,
              sdp: { type: offer.type, sdp: offer.sdp },
            });
          }
        } catch (err) {
          offerCreatedRef.current = false;
          const msg = err instanceof Error ? err.message : 'Could not initialize WebRTC offer.';
          setActiveCall((prev) =>
            prev && prev.callId === payload.callId ? { ...prev, statusNote: msg } : prev
          );
        }
        return;
      }

      if (event === 'offer' && payload.sdp) {
        // Callee receives caller's offer after accepting
        try {
          let stream = localStreamRef.current;
          if (!stream) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: currentCall.type === 'video' ? { facingMode: 'user' } : false,
            });
            localStreamRef.current = stream;
            setLocalStream(stream);
          }

          const pc =
            pcRef.current ??
            createPeerConnection(payload.callId, payload.senderId, currentCall.type, stream);

          if (pc.signalingState !== 'stable' && pc.remoteDescription) {
            return;
          }

          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushPendingIceCandidates(pc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          if (sessionChannelRef.current?.callId === payload.callId) {
            await sessionChannelRef.current.send('answer', {
              callId: payload.callId,
              senderId: currentUser.id,
              targetId: payload.senderId,
              callType: currentCall.type,
              sdp: { type: answer.type, sdp: answer.sdp },
            });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to answer WebRTC offer.';
          setActiveCall((prev) =>
            prev && prev.callId === payload.callId ? { ...prev, statusNote: msg } : prev
          );
        }
        return;
      }

      if (event === 'answer' && payload.sdp) {
        // Caller receives callee's answer
        const pc = pcRef.current;
        if (!pc || pc.signalingState !== 'have-local-offer') return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          await flushPendingIceCandidates(pc);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to apply remote answer.';
          setActiveCall((prev) =>
            prev && prev.callId === payload.callId ? { ...prev, statusNote: msg } : prev
          );
        }
        return;
      }

      if (event === 'ice-candidate' && payload.candidate) {
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } catch {
            // Ignore stale ICE candidates
          }
        } else {
          // Buffer candidates arriving before setRemoteDescription completes
          pendingIceRef.current.push(payload.candidate);
        }
        return;
      }

      if (event === 'call-end') {
        const peerName = currentCall.peer.fullName;
        stopAllMediaAndConnection();
        if (payload.reason === 'declined') {
          setActiveCall({
            ...currentCall,
            statusNote: `${peerName} declined the call.`,
          });
          window.setTimeout(() => {
            setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
          }, 1500);
        } else {
          setActiveCall(null);
        }
      }
    },
    [createPeerConnection, currentUser.id, flushPendingIceCandidates, stopAllMediaAndConnection]
  );

  // Persistent personal call inbox channel: `calls:<currentUser.id>`
  useEffect(() => {
    if (!isSupabaseAuthenticated || !isValidUuid(currentUser.id)) {
      return;
    }

    const resolveCallerPeer = async (payload: WebRTCBroadcastPayload): Promise<PeerContact> => {
      const fromList = peersRef.current.find((p) => p.id === payload.senderId);
      if (fromList) return fromList;
      const fetched = await fetchProfilePeerById(payload.senderId);
      if (fetched) return fetched;
      return {
        id: payload.senderId,
        fullName: payload.senderName || 'Campus Classmate',
        username: payload.senderUsername || '@classmate',
        major: 'Superior University',
        year: 'Student',
        avatar: payload.senderAvatar || '',
        status: 'Online',
        unreadCount: 0,
        messages: [],
      };
    };

    const unsubscribe = subscribeToUserCallInbox(currentUser.id, async (event, payload) => {
      if (payload.senderId === currentUser.id) return;

      if (event === 'call-invite') {
        if (activeCallRef.current) {
          // Notify caller that receiver is busy
          void sendUserCallInboxSignal(payload.senderId, 'call-end', {
            callId: payload.callId,
            senderId: currentUser.id!,
            targetId: payload.senderId,
            callType: payload.callType,
            reason: 'busy',
          });
          return;
        }
        const callerPeer = await resolveCallerPeer(payload);
        setIncomingCall({
          callId: payload.callId,
          callerId: payload.senderId,
          peer: callerPeer,
          type: payload.callType === 'video' ? 'video' : 'audio',
        });
        return;
      }

      if (event === 'call-accept') {
        // Backup delivery of call-accept on personal inbox channel
        void handleSessionSignal('call-accept', payload);
        return;
      }

      if (event === 'call-end') {
        if (incomingCallRef.current?.callId === payload.callId) {
          setIncomingCall(null);
          pendingIceRef.current = [];
        }
        if (activeCallRef.current?.callId === payload.callId) {
          const prevCall = activeCallRef.current;
          stopAllMediaAndConnection();
          if (payload.reason === 'declined' || payload.reason === 'busy') {
            setActiveCall({
              ...prevCall,
              statusNote:
                payload.reason === 'busy'
                  ? `${prevCall.peer.fullName} is currently on another call.`
                  : `${prevCall.peer.fullName} declined the call.`,
            });
            window.setTimeout(() => {
              setActiveCall((curr) => (curr?.callId === payload.callId ? null : curr));
            }, 1600);
          } else {
            setActiveCall(null);
          }
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [currentUser.id, handleSessionSignal, isSupabaseAuthenticated, stopAllMediaAndConnection]);

  const startCall = useCallback(
    async (peer: PeerContact, type: 'audio' | 'video') => {
      stopAllMediaAndConnection();
      const callId = generateCallId();

      // Local demo preview mode when not authenticated with Supabase
      if (!isSupabaseAuthenticated || !isValidUuid(currentUser.id) || !isValidUuid(peer.id)) {
        setActiveCall({ callId, peer, type, state: 'demo', statusNote: null });
        return;
      }

      setActiveCall({ callId, peer, type, state: 'calling', statusNote: 'Ringing classmate...' });

      try {
        // Acquire mic/camera tracks FIRST so they are ready immediately when callee accepts
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === 'video' ? { facingMode: 'user' } : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        // Join dedicated call-session:<callId> channel BEFORE sending invite so no signals are missed
        const sessionHandle = await joinCallSessionChannel(callId, (event, payload) => {
          void handleSessionSignal(event, payload);
        });
        sessionChannelRef.current = sessionHandle;

        // Ring target user immediately on calls:<targetUserId>
        await sendUserCallInboxSignal(peer.id, 'call-invite', {
          callId,
          senderId: currentUser.id,
          targetId: peer.id,
          callType: type,
          senderName: currentUser.fullName,
          senderUsername: currentUser.username,
          senderAvatar: currentUser.avatar,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Microphone or camera permission is required to place a call.';
        stopAllMediaAndConnection();
        setActiveCall({
          callId,
          peer,
          type,
          state: 'calling',
          statusNote: message,
        });
      }
    },
    [
      currentUser.avatar,
      currentUser.fullName,
      currentUser.id,
      currentUser.username,
      handleSessionSignal,
      isSupabaseAuthenticated,
      stopAllMediaAndConnection,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    if (!incoming || !isValidUuid(currentUser.id)) return;

    setIncomingCall(null);
    pendingIceRef.current = [];

    const nextActive: ActiveCallSession = {
      callId: incoming.callId,
      peer: incoming.peer,
      type: incoming.type,
      state: 'connecting',
      statusNote: 'Connecting media...',
    };
    activeCallRef.current = nextActive;
    setActiveCall(nextActive);

    try {
      // 1. Acquire local mic/camera tracks BEFORE creating PeerConnection / answering
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incoming.type === 'video' ? { facingMode: 'user' } : false,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      // 2. Join dedicated call-session:<callId> channel and wait until SUBSCRIBED
      const sessionHandle = await joinCallSessionChannel(incoming.callId, (event, payload) => {
        void handleSessionSignal(event, payload);
      });
      sessionChannelRef.current = sessionHandle;

      // 3. Create PeerConnection & attach local tracks BEFORE notifying caller to send offer
      createPeerConnection(incoming.callId, incoming.callerId, incoming.type, stream);

      const acceptPayload: WebRTCBroadcastPayload = {
        callId: incoming.callId,
        senderId: currentUser.id,
        targetId: incoming.callerId,
        callType: incoming.type,
      };

      // 4. Signal caller to generate & transmit offer over call-session:<callId>
      if (sessionHandle) {
        await sessionHandle.send('call-accept', acceptPayload);
      }
      // Also notify caller's inbox channel as backup
      void sendUserCallInboxSignal(incoming.callerId, 'call-accept', acceptPayload);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not access microphone/camera to answer the call.';
      setActiveCall({
        callId: incoming.callId,
        peer: incoming.peer,
        type: incoming.type,
        state: 'connecting',
        statusNote: message,
      });
    }
  }, [createPeerConnection, currentUser.id, handleSessionSignal]);

  const rejectIncomingCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    setIncomingCall(null);
    pendingIceRef.current = [];
    if (incoming && isValidUuid(currentUser.id)) {
      await sendUserCallInboxSignal(incoming.callerId, 'call-end', {
        callId: incoming.callId,
        senderId: currentUser.id,
        targetId: incoming.callerId,
        callType: incoming.type,
        reason: 'declined',
      });
    }
  }, [currentUser.id]);

  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    const sessionHandle = sessionChannelRef.current;

    if (
      current &&
      current.state !== 'demo' &&
      isValidUuid(currentUser.id) &&
      isValidUuid(current.peer.id)
    ) {
      const endPayload: WebRTCBroadcastPayload = {
        callId: current.callId,
        senderId: currentUser.id,
        targetId: current.peer.id,
        callType: current.type,
        reason: 'ended',
      };
      try {
        if (sessionHandle) {
          await sessionHandle.send('call-end', endPayload);
        }
      } catch {
        // Ignore send errors during teardown
      }
      void sendUserCallInboxSignal(current.peer.id, 'call-end', endPayload);
    }

    stopAllMediaAndConnection();
    setActiveCall(null);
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
