import { useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import type { ActiveCallSession, IncomingCallSession } from '../hooks/useWebRTCCall';
import type { StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface CallModalProps {
  currentUser: StudentProfile;
  activeCall: ActiveCallSession | null;
  incomingCall: IncomingCallSession | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callSeconds: number;
  muted: boolean;
  cameraOff: boolean;
  screenSharing: boolean;
  onAcceptIncoming: () => void;
  onRejectIncoming: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function CallModal({
  currentUser,
  activeCall,
  incomingCall,
  localStream,
  remoteStream,
  callSeconds,
  muted,
  cameraOff,
  screenSharing,
  onAcceptIncoming,
  onRejectIncoming,
  onEndCall,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
}: CallModalProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      void localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, activeCall, cameraOff]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream, activeCall]);

  return (
    <>
      {/* Incoming Call Ringing Banner Modal */}
      {incomingCall && !activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Incoming ${incomingCall.type} call from ${incomingCall.peer.fullName}`}
          className="fixed inset-0 z-50 bg-[#1E1B24]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl shadow-[#1E1B24]/25 space-y-5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] text-xs font-medium">
              <PhoneIncoming className="w-3.5 h-3.5" />
              Incoming {incomingCall.type === 'video' ? 'Video' : 'Voice'} Study Call
            </div>

            <div className="flex flex-col items-center">
              <Avatar src={incomingCall.peer.avatar} name={incomingCall.peer.fullName} size="xl" />
              <h3 className="font-display text-lg font-semibold text-[#1E1B24] mt-3">
                {incomingCall.peer.fullName}
              </h3>
              <p className="text-xs font-mono text-[#8C1D7D] mt-0.5">
                {incomingCall.peer.username}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onRejectIncoming}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-700 text-white shadow-xs transition-all duration-150 whitespace-nowrap"
              >
                <PhoneOff className="w-4 h-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={onAcceptIncoming}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all duration-150 whitespace-nowrap"
              >
                {incomingCall.type === 'video' ? (
                  <Video className="w-4 h-4" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Audio / Video Call Modal */}
      {activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCall.type === 'video' ? 'Video' : 'Audio'} call with ${activeCall.peer.fullName}`}
          className="fixed inset-0 z-50 bg-[#1E1B24]/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

          <div className="bg-[#1E1B24] border border-[#3A2F47] rounded-2xl max-w-2xl w-full overflow-hidden text-white shadow-2xl">
            <div className="px-6 py-4 border-b border-[#32273D] flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-[#E0A8D9]">
                  {activeCall.type === 'video' ? 'Video Study Session' : 'Audio Study Call'}
                </p>
                <h3 className="font-display text-base font-semibold mt-0.5">
                  {activeCall.peer.fullName}{' '}
                  <span className="font-mono text-xs text-slate-400 ml-1">
                    {activeCall.peer.username}
                  </span>
                </h3>
              </div>
              <span className="font-mono text-sm text-slate-300 tabular-nums">
                {activeCall.state === 'calling'
                  ? 'Ringing...'
                  : activeCall.state === 'connecting'
                    ? 'Connecting...'
                    : formatTimer(callSeconds)}
              </span>
            </div>

            {/* Call Stage */}
            <div className="p-6 sm:p-8 min-h-[300px] flex flex-col items-center justify-center relative bg-gradient-to-b from-[#241D2C] to-[#17131D]">
              {activeCall.type === 'video' && !cameraOff ? (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#2D2437] border border-[#3E314C] overflow-hidden flex flex-col items-center justify-center min-h-[220px] relative">
                    {remoteStream && remoteStream.getVideoTracks().length > 0 ? (
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        className="w-full h-56 object-cover"
                      />
                    ) : (
                      <div className="p-6 flex flex-col items-center justify-center text-center">
                        <Avatar
                          src={activeCall.peer.avatar}
                          name={activeCall.peer.fullName}
                          size="xl"
                        />
                        <p className="text-sm font-medium mt-3">{activeCall.peer.fullName}</p>
                        <p className="text-xs text-slate-300 mt-0.5">
                          {activeCall.statusNote ||
                            (activeCall.state === 'calling'
                              ? 'Calling via WebRTC...'
                              : 'Connected · HD Video')}
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-black/55 text-[11px] font-mono text-white">
                      {activeCall.peer.username}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#282032] border border-[#3E314C] overflow-hidden flex flex-col items-center justify-center min-h-[220px] relative">
                    {localStream && localStream.getVideoTracks().length > 0 ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-56 object-cover -scale-x-100"
                      />
                    ) : (
                      <div className="p-6 flex flex-col items-center justify-center text-center">
                        <Avatar src={currentUser.avatar} name={currentUser.fullName} size="xl" />
                        <p className="text-sm font-medium mt-3">You ({currentUser.username})</p>
                        <p className="text-xs text-slate-300 mt-0.5">
                          {screenSharing ? 'Sharing Study Screen' : 'Camera Active'}
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-black/55 text-[11px] font-mono text-white">
                      You ({currentUser.username})
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <Avatar
                    src={activeCall.peer.avatar}
                    name={activeCall.peer.fullName}
                    size="xl"
                  />
                  <p className="font-display text-xl font-semibold mt-4">
                    {activeCall.peer.fullName}
                  </p>
                  <p className="text-sm text-slate-300 mt-1">
                    {activeCall.statusNote ||
                      (activeCall.state === 'calling'
                        ? 'Ringing peer...'
                        : activeCall.type === 'video' && cameraOff
                          ? 'Camera paused · Audio connected'
                          : 'Audio study call connected')}
                  </p>
                </div>
              )}
            </div>

            {/* Call Controls */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 bg-[#17131D] border-t border-[#32273D] flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onToggleMute}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  muted
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'bg-[#2D2437] hover:bg-[#3A2F47] text-white'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>

              {activeCall.type === 'video' && (
                <>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                      cameraOff
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                        : 'bg-[#2D2437] hover:bg-[#3A2F47] text-white'
                    }`}
                  >
                    {cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                    {cameraOff ? 'Camera Off' : 'Camera On'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleScreenShare}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                      screenSharing
                        ? 'bg-[#8C1D7D] text-white'
                        : 'bg-[#2D2437] hover:bg-[#3A2F47] text-white'
                    }`}
                  >
                    <MonitorUp className="w-4 h-4" />
                    {screenSharing ? 'Stop Share' : 'Share Notes'}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onEndCall}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-700 text-white shadow-xs transition-all duration-150 whitespace-nowrap"
              >
                <PhoneOff className="w-4 h-4" />
                End Call
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
