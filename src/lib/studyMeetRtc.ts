import type { RealtimeChannel } from '@supabase/supabase-js';
import { buildMeetChannelName } from './studyMeet';
import { supabase } from './supabaseClient';

export interface StudyMeetParticipant {
  peerId: string;
  userId: string;
  fullName: string;
  username: string;
  avatar: string;
  isHost: boolean;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  joinedAt: number;
}

export interface StudyMeetRoomState {
  hostPeerId: string | null;
  hostUsername: string | null;
  hostFullName: string | null;
  screenSharingPeerId: string | null;
  screenSharingUsername: string | null;
  updatedAt: number;
}

export interface StudyMeetChatMessage {
  id: string;
  senderPeerId: string;
  senderName: string;
  senderUsername: string;
  isHost: boolean;
  text: string;
  timestamp: string;
  createdAt: number;
}

interface SignalPayload {
  type: 'offer' | 'answer' | 'ice';
  fromPeerId: string;
  toPeerId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface BroadcastEnvelope {
  event:
    | 'peer_hello'
    | 'peer_update'
    | 'peer_leave'
    | 'room_state'
    | 'request_state'
    | 'rtc_signal'
    | 'meeting_ended'
    | 'room_chat';
  fromPeerId: string;
  payload: unknown;
}

export interface StudyMeetRoomCallbacks {
  onParticipantsChange: (participants: StudyMeetParticipant[]) => void;
  onRemoteStreamChange: (peerId: string, stream: MediaStream | null) => void;
  onRoomStateChange: (state: StudyMeetRoomState) => void;
  onChatMessage?: (message: StudyMeetChatMessage) => void;
  onMeetingEndedByHost: (hostUsername: string) => void;
  onConnectionStatusChange: (status: 'connecting' | 'connected' | 'local') => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

/**
 * Lightweight WebRTC + Supabase Realtime (with BroadcastChannel fallback)
 * room controller for popup-free multi-participant Study Meet sessions.
 */
export class StudyMeetRoomController {
  private readonly roomCode: string;
  private readonly channelName: string;
  private readonly selfPeerId: string;
  private readonly callbacks: StudyMeetRoomCallbacks;

  private selfProfile: StudyMeetParticipant;
  private roomState: StudyMeetRoomState;
  private remoteParticipants = new Map<string, StudyMeetParticipant>();
  private peerConnections = new Map<string, RTCPeerConnection>();
  private remoteStreams = new Map<string, MediaStream>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();

  private activeMediaStream: MediaStream | null = null;
  private supabaseChannel: RealtimeChannel | null = null;
  private localBroadcast: BroadcastChannel | null = null;
  private destroyed = false;

  constructor(
    roomCode: string,
    selfProfile: StudyMeetParticipant,
    callbacks: StudyMeetRoomCallbacks
  ) {
    this.roomCode = roomCode;
    this.channelName = buildMeetChannelName(roomCode);
    this.selfPeerId = selfProfile.peerId;
    this.selfProfile = { ...selfProfile };
    this.callbacks = callbacks;

    this.roomState = {
      hostPeerId: selfProfile.isHost ? selfProfile.peerId : null,
      hostUsername: selfProfile.isHost ? selfProfile.username : null,
      hostFullName: selfProfile.isHost ? selfProfile.fullName : null,
      screenSharingPeerId: null,
      screenSharingUsername: null,
      updatedAt: Date.now(),
    };
  }

  public start(): void {
    if (this.destroyed) return;
    this.callbacks.onConnectionStatusChange('connecting');
    this.callbacks.onRoomStateChange({ ...this.roomState });
    this.emitParticipants();

    // Local cross-tab channel (instant fallback for offline/demo tabs on same browser)
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const bc = new BroadcastChannel(this.channelName);
        bc.onmessage = (evt: MessageEvent<BroadcastEnvelope>) => {
          if (this.destroyed || !evt.data) return;
          if (evt.data.fromPeerId === this.selfPeerId) return;
          this.handleEnvelope(evt.data);
        };
        this.localBroadcast = bc;
      } catch {
        this.localBroadcast = null;
      }
    }

    if (supabase) {
      try {
        const channel = supabase.channel(this.channelName, {
          config: {
            broadcast: { self: false },
            presence: { key: this.selfPeerId },
          },
        });

        channel
          .on('broadcast', { event: 'meet_envelope' }, ({ payload }) => {
            if (this.destroyed || !payload || typeof payload !== 'object') return;
            const env = payload as BroadcastEnvelope;
            if (env.fromPeerId === this.selfPeerId) return;
            this.handleEnvelope(env);
          })
          .on('presence', { event: 'sync' }, () => {
            if (this.destroyed) return;
            this.syncPresenceState(channel.presenceState<StudyMeetParticipant>());
          })
          .on('presence', { event: 'join' }, ({ key }) => {
            if (this.destroyed || !key || key === this.selfPeerId) return;
            if (this.selfProfile.isHost) {
              this.sendEnvelope('room_state', this.roomState);
            }
            this.sendEnvelope('peer_hello', this.selfProfile);
          })
          .on('presence', { event: 'leave' }, ({ key }) => {
            if (this.destroyed || !key || key === this.selfPeerId) return;
            this.removeRemotePeer(key);
          })
          .subscribe((status) => {
            if (this.destroyed) return;
            if (status === 'SUBSCRIBED') {
              this.callbacks.onConnectionStatusChange('connected');
              void channel.track(this.selfProfile).catch(() => {});
              this.sendEnvelope('peer_hello', this.selfProfile);
              if (this.selfProfile.isHost) {
                this.sendEnvelope('room_state', this.roomState);
              } else {
                this.sendEnvelope('request_state', { requester: this.selfPeerId });
              }
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              this.callbacks.onConnectionStatusChange('local');
            }
          });

        this.supabaseChannel = channel;
      } catch {
        // Never block room entry if realtime setup fails; continue seamlessly in local mode
        this.callbacks.onConnectionStatusChange('local');
        this.sendEnvelope('peer_hello', this.selfProfile);
      }
    } else {
      this.callbacks.onConnectionStatusChange('local');
      this.sendEnvelope('peer_hello', this.selfProfile);
      if (this.selfProfile.isHost) {
        this.sendEnvelope('room_state', this.roomState);
      } else {
        this.sendEnvelope('request_state', { requester: this.selfPeerId });
      }
    }
  }

  public updateLocalParticipant(patch: Partial<StudyMeetParticipant>): void {
    if (this.destroyed) return;
    this.selfProfile = { ...this.selfProfile, ...patch };
    this.emitParticipants();
    this.sendEnvelope('peer_update', this.selfProfile);
    if (this.supabaseChannel) {
      void this.supabaseChannel.track(this.selfProfile).catch(() => {});
    }
  }

  public updateRoomStateAsHost(patch: Partial<StudyMeetRoomState>): void {
    if (this.destroyed || !this.selfProfile.isHost) return;
    this.roomState = {
      ...this.roomState,
      ...patch,
      hostPeerId: this.selfPeerId,
      hostUsername: this.selfProfile.username,
      hostFullName: this.selfProfile.fullName,
      updatedAt: Date.now(),
    };
    this.callbacks.onRoomStateChange({ ...this.roomState });
    this.sendEnvelope('room_state', this.roomState);
  }

  public endMeetingForAll(): void {
    if (this.destroyed || !this.selfProfile.isHost) return;
    this.sendEnvelope('meeting_ended', {
      hostUsername: this.selfProfile.username,
      endedAt: Date.now(),
    });
  }

  public sendChatMessage(rawText: string): StudyMeetChatMessage | null {
    const text = rawText.trim();
    if (this.destroyed || !text) return null;
    const now = Date.now();
    const message: StudyMeetChatMessage = {
      id: `mchat-${now}-${Math.random().toString(36).slice(2, 7)}`,
      senderPeerId: this.selfPeerId,
      senderName: this.selfProfile.fullName,
      senderUsername: this.selfProfile.username,
      isHost: this.selfProfile.isHost,
      text,
      timestamp: new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      createdAt: now,
    };
    this.sendEnvelope('room_chat', message);
    return message;
  }

  /**
   * Synchronizes the outbound MediaStream (audio + active camera OR host screen track)
   * across all connected WebRTC peer connections with minimal latency.
   */
  public async setOutboundMediaStream(stream: MediaStream | null): Promise<void> {
    if (this.destroyed) return;
    this.activeMediaStream = stream;

    const audioTrack = stream?.getAudioTracks()[0] ?? null;
    const videoTrack = stream?.getVideoTracks()[0] ?? null;

    const tasks: Promise<void>[] = [];

    for (const [remotePeerId, pc] of this.peerConnections.entries()) {
      tasks.push(this.syncTracksOnPeer(remotePeerId, pc, audioTrack, videoTrack));
    }

    await Promise.allSettled(tasks);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.sendEnvelope('peer_leave', { peerId: this.selfPeerId });

    for (const pc of this.peerConnections.values()) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // Ignore close errors
      }
    }
    this.peerConnections.clear();
    this.remoteStreams.clear();
    this.pendingIce.clear();
    this.remoteParticipants.clear();

    if (this.localBroadcast) {
      try {
        this.localBroadcast.close();
      } catch {
        // Ignore
      }
      this.localBroadcast = null;
    }

    if (this.supabaseChannel && supabase) {
      const ch = this.supabaseChannel;
      this.supabaseChannel = null;
      void supabase.removeChannel(ch).catch(() => {});
    }
  }

  private async syncTracksOnPeer(
    remotePeerId: string,
    pc: RTCPeerConnection,
    audioTrack: MediaStreamTrack | null,
    videoTrack: MediaStreamTrack | null
  ): Promise<void> {
    if (pc.signalingState === 'closed') return;
    let needsRenegotiation = false;

    const senders = pc.getSenders();
    const audioSender = senders.find((s) => s.track?.kind === 'audio');
    const videoSender = senders.find((s) => s.track?.kind === 'video');

    try {
      if (audioSender) {
        if (audioSender.track !== audioTrack) {
          await audioSender.replaceTrack(audioTrack);
        }
      } else if (audioTrack && this.activeMediaStream) {
        pc.addTrack(audioTrack, this.activeMediaStream);
        needsRenegotiation = true;
      }

      if (videoSender) {
        if (videoSender.track !== videoTrack) {
          await videoSender.replaceTrack(videoTrack);
        }
      } else if (videoTrack && this.activeMediaStream) {
        pc.addTrack(videoTrack, this.activeMediaStream);
        needsRenegotiation = true;
      }

      if (needsRenegotiation && pc.signalingState === 'stable') {
        await this.createAndSendOffer(remotePeerId, pc);
      }
    } catch {
      // Ignore transient renegotiation errors during peer churn
    }
  }

  private sendEnvelope(event: BroadcastEnvelope['event'], payload: unknown): void {
    const envelope: BroadcastEnvelope = {
      event,
      fromPeerId: this.selfPeerId,
      payload,
    };

    if (this.supabaseChannel) {
      void this.supabaseChannel
        .send({
          type: 'broadcast',
          event: 'meet_envelope',
          payload: envelope,
        })
        .catch(() => {});
    }

    if (this.localBroadcast) {
      try {
        this.localBroadcast.postMessage(envelope);
      } catch {
        // Ignore closed channel
      }
    }
  }

  private syncPresenceState(state: Record<string, StudyMeetParticipant[]>): void {
    const presentIds = new Set<string>();

    for (const [key, presences] of Object.entries(state)) {
      if (!key || key === this.selfPeerId) continue;
      const latest = presences[presences.length - 1];
      if (!latest || typeof latest !== 'object') continue;
      presentIds.add(key);

      const isNew = !this.remoteParticipants.has(key);
      this.remoteParticipants.set(key, { ...latest, peerId: key });

      if (latest.isHost && !this.selfProfile.isHost && this.roomState.hostPeerId !== key) {
        this.roomState = {
          ...this.roomState,
          hostPeerId: key,
          hostUsername: latest.username,
          hostFullName: latest.fullName,
        };
        this.callbacks.onRoomStateChange({ ...this.roomState });
      }

      if (isNew) {
        this.ensurePeerConnection(key);
      }
    }

    for (const existingId of Array.from(this.remoteParticipants.keys())) {
      if (!presentIds.has(existingId)) {
        this.removeRemotePeer(existingId);
      }
    }

    this.emitParticipants();
  }

  private handleEnvelope(env: BroadcastEnvelope): void {
    switch (env.event) {
      case 'peer_hello': {
        const remote = env.payload as StudyMeetParticipant | undefined;
        if (!remote?.peerId || remote.peerId === this.selfPeerId) return;
        const wasKnown = this.remoteParticipants.has(remote.peerId);
        this.remoteParticipants.set(remote.peerId, remote);
        this.emitParticipants();

        if (!wasKnown) {
          this.sendEnvelope('peer_update', this.selfProfile);
        }
        if (this.selfProfile.isHost) {
          this.sendEnvelope('room_state', this.roomState);
        }
        this.ensurePeerConnection(remote.peerId);
        break;
      }

      case 'peer_update': {
        const remote = env.payload as StudyMeetParticipant | undefined;
        if (!remote?.peerId || remote.peerId === this.selfPeerId) return;
        this.remoteParticipants.set(remote.peerId, remote);
        this.emitParticipants();
        this.ensurePeerConnection(remote.peerId);
        break;
      }

      case 'peer_leave': {
        const data = env.payload as { peerId?: string } | undefined;
        if (data?.peerId) {
          this.removeRemotePeer(data.peerId);
        }
        break;
      }

      case 'request_state': {
        if (this.selfProfile.isHost) {
          this.sendEnvelope('room_state', this.roomState);
        }
        this.sendEnvelope('peer_update', this.selfProfile);
        break;
      }

      case 'room_state': {
        const incoming = env.payload as StudyMeetRoomState | undefined;
        if (!incoming || typeof incoming.updatedAt !== 'number') return;
        if (this.selfProfile.isHost && incoming.hostPeerId !== this.selfPeerId) return;
        if (incoming.updatedAt >= this.roomState.updatedAt || !this.roomState.hostPeerId) {
          this.roomState = { ...incoming };
          this.callbacks.onRoomStateChange({ ...this.roomState });
        }
        break;
      }

      case 'meeting_ended': {
        const data = env.payload as { hostUsername?: string } | undefined;
        this.callbacks.onMeetingEndedByHost(data?.hostUsername || 'Host');
        break;
      }

      case 'room_chat': {
        const incoming = env.payload as StudyMeetChatMessage | undefined;
        if (
          !incoming ||
          typeof incoming.id !== 'string' ||
          typeof incoming.text !== 'string' ||
          !incoming.text.trim()
        ) {
          return;
        }
        this.callbacks.onChatMessage?.(incoming);
        break;
      }

      case 'rtc_signal': {
        const signal = env.payload as SignalPayload | undefined;
        if (!signal || signal.toPeerId !== this.selfPeerId) return;
        void this.handleRtcSignal(signal);
        break;
      }
    }
  }

  private ensurePeerConnection(remotePeerId: string): RTCPeerConnection {
    const existing = this.peerConnections.get(remotePeerId);
    if (existing && existing.signalingState !== 'closed') {
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peerConnections.set(remotePeerId, pc);

    // Attach current local tracks immediately
    if (this.activeMediaStream) {
      for (const track of this.activeMediaStream.getTracks()) {
        try {
          pc.addTrack(track, this.activeMediaStream);
        } catch {
          // Ignore duplicate track errors
        }
      }
    }

    pc.onicecandidate = (evt) => {
      if (this.destroyed || !evt.candidate) return;
      const payload: SignalPayload = {
        type: 'ice',
        fromPeerId: this.selfPeerId,
        toPeerId: remotePeerId,
        candidate: evt.candidate.toJSON(),
      };
      this.sendEnvelope('rtc_signal', payload);
    };

    pc.ontrack = (evt) => {
      if (this.destroyed) return;
      let remoteStream = this.remoteStreams.get(remotePeerId);
      if (!remoteStream) {
        remoteStream = evt.streams[0] ?? new MediaStream();
        this.remoteStreams.set(remotePeerId, remoteStream);
      }
      if (!remoteStream.getTracks().some((t) => t.id === evt.track.id)) {
        remoteStream.addTrack(evt.track);
      }
      // Clone MediaStream wrapper so React video elements reliably refresh srcObject
      this.callbacks.onRemoteStreamChange(remotePeerId, new MediaStream(remoteStream.getTracks()));
    };

    pc.onconnectionstatechange = () => {
      if (this.destroyed) return;
      if (pc.connectionState === 'failed') {
        pc.restartIce?.();
      }
    };

    // Deterministic initiator avoids simultaneous offer glare
    if (this.selfPeerId < remotePeerId) {
      void this.createAndSendOffer(remotePeerId, pc);
    }

    return pc;
  }

  private async createAndSendOffer(remotePeerId: string, pc: RTCPeerConnection): Promise<void> {
    if (this.destroyed || pc.signalingState !== 'stable') return;
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pc.setLocalDescription(offer);
      const payload: SignalPayload = {
        type: 'offer',
        fromPeerId: this.selfPeerId,
        toPeerId: remotePeerId,
        sdp: pc.localDescription?.toJSON() ?? offer,
      };
      this.sendEnvelope('rtc_signal', payload);
    } catch {
      // Ignore transient offer failure
    }
  }

  private async handleRtcSignal(signal: SignalPayload): Promise<void> {
    if (this.destroyed) return;
    const pc = this.ensurePeerConnection(signal.fromPeerId);

    try {
      if (signal.type === 'offer' && signal.sdp) {
        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        await this.flushPendingIce(signal.fromPeerId, pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const reply: SignalPayload = {
          type: 'answer',
          fromPeerId: this.selfPeerId,
          toPeerId: signal.fromPeerId,
          sdp: pc.localDescription?.toJSON() ?? answer,
        };
        this.sendEnvelope('rtc_signal', reply);
      } else if (signal.type === 'answer' && signal.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await this.flushPendingIce(signal.fromPeerId, pc);
        }
      } else if (signal.type === 'ice' && signal.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          const queue = this.pendingIce.get(signal.fromPeerId) ?? [];
          queue.push(signal.candidate);
          this.pendingIce.set(signal.fromPeerId, queue);
        }
      }
    } catch {
      // Ignore stale signaling packets
    }
  }

  private async flushPendingIce(remotePeerId: string, pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingIce.get(remotePeerId);
    if (!queued || queued.length === 0) return;
    this.pendingIce.delete(remotePeerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private removeRemotePeer(remotePeerId: string): void {
    const pc = this.peerConnections.get(remotePeerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      this.peerConnections.delete(remotePeerId);
    }
    this.pendingIce.delete(remotePeerId);
    this.remoteStreams.delete(remotePeerId);
    this.remoteParticipants.delete(remotePeerId);
    this.callbacks.onRemoteStreamChange(remotePeerId, null);
    this.emitParticipants();
  }

  private emitParticipants(): void {
    const all: StudyMeetParticipant[] = [
      this.selfProfile,
      ...Array.from(this.remoteParticipants.values()),
    ];
    all.sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      if (a.peerId === this.selfPeerId) return -1;
      if (b.peerId === this.selfPeerId) return 1;
      return a.joinedAt - b.joinedAt;
    });
    this.callbacks.onParticipantsChange(all);
  }
}
