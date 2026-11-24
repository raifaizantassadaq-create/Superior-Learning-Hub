import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Mic,
  MicOff,
  MonitorUp,
  Paperclip,
  Phone,
  PhoneOff,
  Search,
  Send,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { ChatAttachment, PeerContact, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface ChatHubViewProps {
  currentUser: StudentProfile;
  peers: PeerContact[];
  initialPeerUsername?: string | null;
  onSendMessage: (peerId: string, text: string, attachment?: ChatAttachment) => void;
  onMarkRead: (peerId: string) => void;
}

export function ChatHubView({
  currentUser,
  peers,
  initialPeerUsername,
  onSendMessage,
  onMarkRead,
}: ChatHubViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPeerId, setSelectedPeerId] = useState<string>(() => {
    if (initialPeerUsername) {
      const found = peers.find(
        (p) => p.username.toLowerCase() === initialPeerUsername.toLowerCase()
      );
      if (found) return found.id;
    }
    return peers[0]?.id ?? '';
  });
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<ChatAttachment | null>(null);
  const [callModal, setCallModal] = useState<{ type: 'audio' | 'video'; peer: PeerContact } | null>(
    null
  );
  const [callSeconds, setCallSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialPeerUsername) {
      const found = peers.find(
        (p) => p.username.toLowerCase() === initialPeerUsername.toLowerCase()
      );
      if (found) {
        setSelectedPeerId(found.id);
        onMarkRead(found.id);
      }
    }
  }, [initialPeerUsername, peers, onMarkRead]);

  const activePeer = peers.find((p) => p.id === selectedPeerId) ?? peers[0];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activePeer?.messages.length, selectedPeerId]);

  useEffect(() => {
    if (!callModal) {
      setCallSeconds(0);
      setMuted(false);
      setCameraOff(false);
      setScreenSharing(false);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callModal]);

  const filteredPeers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return peers;
    return peers.filter(
      (p) =>
        p.username.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.major.toLowerCase().includes(q)
    );
  }, [peers, searchTerm]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    setPendingAttachment({
      id: `att-${Date.now()}`,
      name: file.name,
      fileType: isImage ? 'image' : 'pdf',
      size: sizeLabel,
      previewUrl: isImage ? URL.createObjectURL(file) : undefined,
    });
    e.target.value = '';
  };

  const attachSamplePdf = () => {
    setPendingAttachment({
      id: `att-${Date.now()}`,
      name: 'Midterm_Formula_Sheet_2026.pdf',
      fileType: 'pdf',
      size: '920 KB',
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activePeer || (!draft.trim() && !pendingAttachment)) return;
    onSendMessage(activePeer.id, draft.trim(), pendingAttachment ?? undefined);
    setDraft('');
    setPendingAttachment(null);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          Student Chat & Calling Hub
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Find peers by their Special Username (@username), share PDF notes or images, and start
          study calls.
        </p>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-225px)] min-h-[540px]">
        {/* Left Peer Directory & Search */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by @username or name..."
                aria-label="Search peers by username"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F9FC] border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredPeers.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No peers found matching &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              filteredPeers.map((peer) => {
                const isSelected = activePeer?.id === peer.id;
                const lastMsg = peer.messages[peer.messages.length - 1];
                return (
                  <button
                    key={peer.id}
                    type="button"
                    onClick={() => {
                      setSelectedPeerId(peer.id);
                      onMarkRead(peer.id);
                    }}
                    className={`w-full text-left p-4 flex items-start gap-3 transition-colors ${
                      isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar src={peer.avatar} name={peer.fullName} size="md" />
                      <span
                        title={peer.status}
                        className={`w-2.5 h-2.5 rounded-full border-2 border-white absolute bottom-0 right-0 ${
                          peer.status === 'Online'
                            ? 'bg-emerald-500'
                            : peer.status === 'In Study Session'
                              ? 'bg-amber-500'
                              : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {peer.fullName}
                        </p>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {lastMsg?.timestamp ?? ''}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[#4338CA] truncate">{peer.username}</p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-slate-500 truncate">
                          {lastMsg?.text ||
                            (lastMsg?.attachment ? `Shared ${lastMsg.attachment.name}` : peer.major)}
                        </p>
                        {peer.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-[#4338CA] text-white rounded-md tabular-nums shrink-0">
                            {peer.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Conversation & Calling Workspace */}
        <section className="lg:col-span-8 flex flex-col min-h-0">
          {activePeer ? (
            <>
              {/* Conversation Header */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar src={activePeer.avatar} name={activePeer.fullName} size="md" />
                    <span
                      title={activePeer.status}
                      className={`w-2.5 h-2.5 rounded-full border-2 border-white absolute bottom-0 right-0 ${
                        activePeer.status === 'Online'
                          ? 'bg-emerald-500'
                          : activePeer.status === 'In Study Session'
                            ? 'bg-amber-500'
                            : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 truncate">
                        {activePeer.fullName}
                      </h2>
                      <span className="text-xs font-mono text-[#4338CA] truncate">
                        {activePeer.username}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {activePeer.major} · {activePeer.status}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCallModal({ type: 'audio', peer: activePeer })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#4338CA]" />
                    Voice Call
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallModal({ type: 'video', peer: activePeer })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Video Call
                  </button>
                </div>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8F9FC]/40">
                {activePeer.messages.map((msg) => {
                  const isMe =
                    msg.senderUsername.toLowerCase() === currentUser.username.toLowerCase() ||
                    msg.senderUsername === '@maya_lin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-md rounded-xl px-4 py-3 text-sm space-y-2.5 ${
                          isMe
                            ? 'bg-[#4338CA] text-white'
                            : 'bg-white border border-slate-200/80 text-slate-800'
                        }`}
                      >
                        {msg.text && <p className="leading-relaxed">{msg.text}</p>}

                        {msg.attachment && (
                          <div
                            className={`rounded-lg overflow-hidden border ${
                              isMe
                                ? 'border-white/20 bg-white/10'
                                : 'border-slate-200 bg-[#F8F9FC]'
                            }`}
                          >
                            {msg.attachment.fileType === 'image' && msg.attachment.previewUrl ? (
                              <img
                                src={msg.attachment.previewUrl}
                                alt={msg.attachment.name}
                                referrerPolicy="no-referrer"
                                className="w-full max-h-48 object-cover"
                              />
                            ) : null}
                            <div className="px-3 py-2 flex items-center gap-2.5 text-xs">
                              {msg.attachment.fileType === 'image' ? (
                                <ImageIcon className="w-4 h-4 shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 shrink-0" />
                              )}
                              <span className="truncate font-medium flex-1">
                                {msg.attachment.name}
                              </span>
                              <span className="opacity-75 tabular-nums shrink-0">
                                {msg.attachment.size}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <div className="p-4 border-t border-slate-200/80 bg-white space-y-2.5">
                {pendingAttachment && (
                  <div className="px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-between gap-3 text-xs text-indigo-900">
                    <div className="flex items-center gap-2 min-w-0">
                      {pendingAttachment.fileType === 'image' ? (
                        <ImageIcon className="w-4 h-4 shrink-0 text-[#4338CA]" />
                      ) : (
                        <FileText className="w-4 h-4 shrink-0 text-[#4338CA]" />
                      )}
                      <span className="truncate font-medium">{pendingAttachment.name}</span>
                      <span className="text-indigo-700 tabular-nums shrink-0">
                        ({pendingAttachment.size})
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove attachment"
                      onClick={() => setPendingAttachment(null)}
                      className="p-1 hover:bg-indigo-100 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    aria-label="Attach PDF or image"
                    title="Attach PDF or image"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 text-slate-600 bg-[#F8F9FC] border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={attachSamplePdf}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-600 bg-[#F8F9FC] border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#4338CA]" />
                    Sample PDF
                  </button>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activePeer.username}...`}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-[#F8F9FC] border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() && !pendingAttachment}
                    className="px-4 py-2.5 bg-[#4338CA] hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </form>
              </div>
            </>
          ) : null}
        </section>
      </div>

      {/* Audio / Video Call Modal */}
      {callModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${callModal.type === 'video' ? 'Video' : 'Audio'} call with ${callModal.peer.fullName}`}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-2xl w-full overflow-hidden text-white shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-indigo-300">
                  {callModal.type === 'video' ? 'Video Study Session' : 'Audio Study Call'}
                </p>
                <h3 className="font-display text-base font-semibold mt-0.5">
                  {callModal.peer.fullName}{' '}
                  <span className="font-mono text-xs text-slate-400 ml-1">
                    {callModal.peer.username}
                  </span>
                </h3>
              </div>
              <span className="font-mono text-sm text-slate-300 tabular-nums">
                {formatTimer(callSeconds)}
              </span>
            </div>

            {/* Call Stage */}
            <div className="p-8 min-h-[300px] flex flex-col items-center justify-center relative bg-gradient-to-b from-slate-900 to-slate-950">
              {callModal.type === 'video' && !cameraOff ? (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-6 flex flex-col items-center justify-center min-h-[210px]">
                    <Avatar src={callModal.peer.avatar} name={callModal.peer.fullName} size="xl" />
                    <p className="text-sm font-medium mt-3">{callModal.peer.fullName}</p>
                    <p className="text-xs text-slate-400 mt-0.5">Connected · HD Video</p>
                  </div>
                  <div className="rounded-xl bg-slate-800/60 border border-slate-700 p-6 flex flex-col items-center justify-center min-h-[210px]">
                    <Avatar src={currentUser.avatar} name={currentUser.fullName} size="xl" />
                    <p className="text-sm font-medium mt-3">You ({currentUser.username})</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {screenSharing ? 'Sharing Study Screen' : 'Camera Active'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <Avatar src={callModal.peer.avatar} name={callModal.peer.fullName} size="xl" />
                  <p className="font-display text-xl font-semibold mt-4">
                    {callModal.peer.fullName}
                  </p>
                  <p className="text-sm text-slate-400 mt-1">
                    {callModal.type === 'video' && cameraOff
                      ? 'Camera paused · Audio connected'
                      : 'Audio study call connected'}
                  </p>
                </div>
              )}
            </div>

            {/* Call Controls */}
            <div className="px-6 py-5 bg-slate-950 border-t border-slate-800 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  muted
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>

              {callModal.type === 'video' && (
                <>
                  <button
                    type="button"
                    onClick={() => setCameraOff((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      cameraOff
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                        : 'bg-slate-800 hover:bg-slate-700 text-white'
                    }`}
                  >
                    {cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                    {cameraOff ? 'Camera Off' : 'Camera On'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenSharing((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      screenSharing
                        ? 'bg-[#4338CA] text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-white'
                    }`}
                  >
                    <MonitorUp className="w-4 h-4" />
                    {screenSharing ? 'Stop Share' : 'Share Notes'}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setCallModal(null)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
                End Call
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
