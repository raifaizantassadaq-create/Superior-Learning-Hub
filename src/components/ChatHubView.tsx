import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  Search,
  Send,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { extractMeetCodeFromMessage } from '../lib/studyMeet';
import {
  formatFileSizeLabel,
  isSafeHttpOrBlobUrl,
  isValidUuid,
  lookupProfileByUsername,
  uploadChatAttachmentToSupabase,
  validateChatAttachmentFile,
} from '../services/supabaseService';
import type { ChatAttachment, PeerContact, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface ChatHubViewProps {
  currentUser: StudentProfile;
  peers: PeerContact[];
  initialPeerUsername?: string | null;
  isSupabaseAuthenticated?: boolean;
  onSendMessage: (
    peerId: string,
    text: string,
    attachment?: ChatAttachment
  ) => Promise<void> | void;
  onMarkRead: (peerId: string) => void;
  onAddPeer: (peer: PeerContact) => Promise<void> | void;
  onStartStudyMeet: (peer: PeerContact) => void;
  onJoinStudyMeet: (roomCode?: string) => void;
}

interface CampusProfileDirectoryEntry {
  username: string;
  fullName: string;
  major: string;
  year: string;
  status: PeerContact['status'];
  avatar: string;
}

// Local demo directory used only in offline/preview mode
const CAMPUS_DIRECTORY: CampusProfileDirectoryEntry[] = [
  {
    username: '@zara_khan',
    fullName: 'Zara Khan',
    major: 'Software Engineering',
    year: 'Year 3',
    status: 'Online',
    avatar: '',
  },
  {
    username: '@bilal_ahmed',
    fullName: 'Bilal Ahmed',
    major: 'Artificial Intelligence',
    year: 'Year 2',
    status: 'In Study Session',
    avatar: '',
  },
  {
    username: '@ayesha_malik',
    fullName: 'Ayesha Malik',
    major: 'Data Science',
    year: 'Year 4',
    status: 'Online',
    avatar: '',
  },
  {
    username: '@sana_fatima',
    fullName: 'Sana Fatima',
    major: 'Software Engineering',
    year: 'Year 3',
    status: 'Offline',
    avatar: '',
  },
  {
    username: '@omar_farooq',
    fullName: 'Omar Farooq',
    major: 'Computer Science',
    year: 'Year 2',
    status: 'Online',
    avatar: '',
  },
];

function normalizeUsername(raw: string): string {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  return cleaned ? `@${cleaned}` : '';
}

function formatNameFromHandle(handle: string): string {
  const core = handle.replace(/^@/, '');
  return core
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveDemoPeerByUsername(normalizedUsername: string): PeerContact {
  const directoryMatch = CAMPUS_DIRECTORY.find(
    (entry) => entry.username.toLowerCase() === normalizedUsername.toLowerCase()
  );

  if (directoryMatch) {
    return {
      id: `peer-${directoryMatch.username.slice(1)}`,
      username: directoryMatch.username,
      fullName: directoryMatch.fullName,
      avatar: directoryMatch.avatar,
      major: directoryMatch.major,
      year: directoryMatch.year,
      status: directoryMatch.status,
      unreadCount: 0,
      messages: [],
    };
  }

  return {
    id: `peer-${normalizedUsername.slice(1)}-${Date.now()}`,
    username: normalizedUsername,
    fullName: formatNameFromHandle(normalizedUsername) || normalizedUsername,
    avatar: '',
    major: 'Superior Learning Hub Student',
    year: 'Undergraduate',
    status: 'Online',
    unreadCount: 0,
    messages: [],
  };
}

export function ChatHubView({
  currentUser,
  peers,
  initialPeerUsername,
  isSupabaseAuthenticated = false,
  onSendMessage,
  onMarkRead,
  onAddPeer,
  onStartStudyMeet,
  onJoinStudyMeet,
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
  const [mobileView, setMobileView] = useState<'list' | 'chat'>(() =>
    initialPeerUsername ? 'chat' : 'list'
  );
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<ChatAttachment | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  // Add Contact by @username modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newUsernameInput, setNewUsernameInput] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [lookingUpPeer, setLookingUpPeer] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!addModalOpen) return;
    const focusTimer = window.setTimeout(() => addInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddModalOpen(false);
        setAddError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [addModalOpen]);

  useEffect(() => {
    if (initialPeerUsername) {
      const found = peers.find(
        (p) => p.username.toLowerCase() === initialPeerUsername.toLowerCase()
      );
      if (found) {
        setSelectedPeerId(found.id);
        setMobileView('chat');
        onMarkRead(found.id);
      }
    }
  }, [initialPeerUsername, peers, onMarkRead]);

  // Keep a valid active selection when peers load asynchronously
  useEffect(() => {
    if (!selectedPeerId && peers.length > 0) {
      setSelectedPeerId(peers[0].id);
    }
  }, [peers, selectedPeerId]);

  const activePeer = peers.find((p) => p.id === selectedPeerId) ?? peers[0];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activePeer?.messages.length, selectedPeerId]);

  // Strictly filters only the user's already-added contacts/conversations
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

  const unaddedCampusSuggestions = useMemo(() => {
    if (isSupabaseAuthenticated) return [];
    const addedSet = new Set(peers.map((p) => p.username.toLowerCase()));
    return CAMPUS_DIRECTORY.filter(
      (entry) =>
        !addedSet.has(entry.username.toLowerCase()) &&
        entry.username.toLowerCase() !== currentUser.username.toLowerCase()
    );
  }, [isSupabaseAuthenticated, peers, currentUser.username]);

  const openAddPeerModal = (prefill = '') => {
    setNewUsernameInput(prefill);
    setAddError(null);
    setAddModalOpen(true);
  };

  const handleAddPeerSubmit = async (rawInput: string) => {
    const normalized = normalizeUsername(rawInput);
    if (!normalized) {
      setAddError('Enter a student @username to add them to your contacts.');
      return;
    }
    if (!/^@[a-z0-9_]{3,24}$/.test(normalized)) {
      setAddError('Use 3–24 letters, numbers, or underscores (e.g., @zara_khan).');
      return;
    }
    if (normalized.toLowerCase() === currentUser.username.toLowerCase()) {
      setAddError("That's your own @username. Enter a classmate's handle instead.");
      return;
    }

    const existing = peers.find((p) => p.username.toLowerCase() === normalized.toLowerCase());
    if (existing) {
      setSearchTerm('');
      setSelectedPeerId(existing.id);
      setMobileView('chat');
      onMarkRead(existing.id);
      setAddModalOpen(false);
      setNewUsernameInput('');
      setAddError(null);
      return;
    }

    if (isSupabaseAuthenticated) {
      setLookingUpPeer(true);
      setAddError(null);
      try {
        const foundPeer = await lookupProfileByUsername(normalized);
        if (!foundPeer) {
          setAddError(`No registered student found with ${normalized}.`);
          return;
        }
        if (foundPeer.id === currentUser.id) {
          setAddError("That's your own account. Enter a classmate's @username.");
          return;
        }
        await onAddPeer(foundPeer);
        setSearchTerm('');
        setSelectedPeerId(foundPeer.id);
        setMobileView('chat');
        setAddModalOpen(false);
        setNewUsernameInput('');
        setAddError(null);
      } catch (err) {
        setAddError(err instanceof Error ? err.message : 'Unable to look up that @username.');
      } finally {
        setLookingUpPeer(false);
      }
      return;
    }

    const createdPeer = resolveDemoPeerByUsername(normalized);
    await onAddPeer(createdPeer);
    setSearchTerm('');
    setSelectedPeerId(createdPeer.id);
    setMobileView('chat');
    setAddModalOpen(false);
    setNewUsernameInput('');
    setAddError(null);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setChatNotice(null);
    const validationErr = validateChatAttachmentFile(file);
    if (validationErr) {
      setChatNotice(validationErr);
      return;
    }

    if (isSupabaseAuthenticated && isValidUuid(currentUser.id)) {
      setUploadingFile(true);
      try {
        const uploaded = await uploadChatAttachmentToSupabase(currentUser.id, file);
        setPendingAttachment(uploaded);
      } catch (err) {
        setChatNotice(err instanceof Error ? err.message : 'Attachment upload failed.');
      } finally {
        setUploadingFile(false);
      }
      return;
    }

    const isImage = file.type.startsWith('image/');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const fileType: ChatAttachment['fileType'] = isImage
      ? 'image'
      : ext === 'pdf'
        ? 'pdf'
        : ext === 'txt'
          ? 'text'
          : 'file';
    const objectUrl = URL.createObjectURL(file);

    setPendingAttachment({
      id: `att-${Date.now()}`,
      name: file.name,
      fileType,
      mimeType: file.type || undefined,
      size: formatFileSizeLabel(file.size),
      url: objectUrl,
      previewUrl: isImage ? objectUrl : undefined,
    });
  };

  const attachSamplePdf = () => {
    setChatNotice(null);
    setPendingAttachment({
      id: `att-${Date.now()}`,
      name: 'Midterm_Formula_Sheet_2026.pdf',
      fileType: 'pdf',
      mimeType: 'application/pdf',
      size: '920 KB',
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activePeer || uploadingFile || (!draft.trim() && !pendingAttachment)) {
      return;
    }

    const peerId = activePeer.id;
    const textToSend = draft.trim();
    const attachmentToSend = pendingAttachment ?? undefined;
    setChatNotice(null);
    setDraft('');
    setPendingAttachment(null);

    void Promise.resolve(onSendMessage(peerId, textToSend, attachmentToSend)).catch((err) => {
      setChatNotice(err instanceof Error ? err.message : 'Message failed to send.');
    });
  };

  return (
    <div className="space-y-3 md:space-y-6 min-w-0 overflow-x-hidden">
      <div className={mobileView === 'chat' ? 'hidden md:block' : 'block'}>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
          Student Chat
        </h1>
        <p className="text-sm text-[#787086] mt-1">
          Add classmates by their Special Username (@username), share PDF notes or images up to
          50MB, and launch multi-student Study Meet sessions.
        </p>
      </div>

      <div
        className={`bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] overflow-hidden grid grid-cols-1 md:grid-cols-12 ${
          mobileView === 'chat'
            ? 'h-[calc(100dvh-7rem)] min-h-[420px]'
            : 'h-[calc(100dvh-13.5rem)] min-h-[400px]'
        } md:min-h-[600px] md:h-[calc(100dvh-215px)]`}
      >
        {/* Left Added Contacts & Filter-Only Search */}
        <aside
          className={`${
            mobileView === 'list' ? 'flex' : 'hidden'
          } md:flex md:col-span-4 md:border-r border-[#E9D8EE] flex-col min-h-0 h-full bg-white`}
        >
          <div className="p-3.5 sm:p-4 border-b border-[#F1E6F5] shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#8E849D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search added contacts..."
                  aria-label="Search added contacts"
                  className="w-full pl-9 pr-3 py-2 text-base md:text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:bg-white focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
                />
              </div>
              <button
                type="button"
                onClick={() => openAddPeerModal()}
                title="Add peer by @username"
                aria-label="Add peer by @username"
                className="w-10 h-10 rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] text-white flex items-center justify-center shrink-0 transition-all duration-150 shadow-xs shadow-[#8C1D7D]/20"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F1E6F5]">
            {filteredPeers.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-[#787086] leading-relaxed">
                  No added contacts match — click + to add a classmate by @username
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openAddPeerModal(
                      searchTerm.trim().startsWith('@')
                        ? searchTerm.trim()
                        : searchTerm.trim().replace(/\s+/g, '_')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#7A186D] hover:bg-[#641259] rounded-xl transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add by @username
                </button>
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
                      setMobileView('chat');
                      onMarkRead(peer.id);
                    }}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-all duration-150 ${
                      isSelected
                        ? 'bg-[#F4EEF8] ring-1 ring-inset ring-[#E9D8EE]'
                        : 'hover:bg-[#FAF7FC]'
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
                        <p className="text-sm font-semibold text-[#1E1B24] truncate">
                          {peer.fullName}
                        </p>
                        <span className="text-[11px] text-[#8E849D] tabular-nums shrink-0">
                          {lastMsg?.timestamp ?? ''}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[#8C1D7D] truncate">{peer.username}</p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-[#787086] truncate">
                          {lastMsg?.text ||
                            (lastMsg?.attachment ? `Shared ${lastMsg.attachment.name}` : peer.major)}
                        </p>
                        {peer.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-[#8C1D7D] text-white rounded-md tabular-nums shrink-0">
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
        <section
          className={`${
            mobileView === 'chat' ? 'flex' : 'hidden'
          } md:flex md:col-span-8 flex-col min-h-0 h-full overflow-hidden`}
        >
          {activePeer ? (
            <>
              {/* Conversation Header */}
              <div className="px-3 sm:px-5 py-3 sm:py-3.5 border-b border-[#E9D8EE] bg-white shrink-0 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setMobileView('list')}
                    aria-label="Back to contacts"
                    className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl hover:text-[#8C1D7D] hover:border-[#8C1D7D]/40 transition-colors shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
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
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-sm font-semibold text-[#1E1B24] truncate">
                        {activePeer.fullName}
                      </h2>
                      <span className="text-xs font-mono text-[#8C1D7D] truncate hidden sm:inline">
                        {activePeer.username}
                      </span>
                    </div>
                    <p className="text-xs text-[#787086] truncate">
                      <span className="sm:hidden font-mono text-[#8C1D7D]">{activePeer.username}</span>
                      <span className="hidden sm:inline">{activePeer.major}</span> · {activePeer.status}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onJoinStudyMeet()}
                    title="Join Study Meet"
                    aria-label="Join Study Meet"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#1E1B24] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] shadow-2xs transition-all duration-150 whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#8C1D7D]" />
                    <span className="hidden sm:inline">Join Meet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartStudyMeet(activePeer)}
                    title="Start Study Meet"
                    aria-label="Start Study Meet"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Study Meet</span>
                  </button>
                </div>
              </div>

              {/* Message List */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 space-y-4 bg-[#FAF7FC]/75">
                {activePeer.messages.length === 0 ? (
                  <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-6">
                    <div className="w-12 h-12 rounded-2xl bg-[#F4EEF8] text-[#7A186D] flex items-center justify-center mb-3">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-[#1E1B24]">
                      Connected with {activePeer.fullName}
                    </p>
                    <p className="text-xs text-[#787086] mt-1 max-w-xs leading-relaxed">
                      Send a message to{' '}
                      <span className="font-mono text-[#8C1D7D]">{activePeer.username}</span>, share
                      PDF lecture notes or images (up to 50MB), or start a voice or video study
                      call.
                    </p>
                  </div>
                ) : (
                  activePeer.messages.map((msg) => {
                    const isMe =
                      (isSupabaseAuthenticated &&
                        currentUser.id &&
                        msg.senderId === currentUser.id) ||
                      msg.senderUsername.toLowerCase() === currentUser.username.toLowerCase() ||
                      (!isSupabaseAuthenticated && msg.senderUsername === '@ayesha_tariq');

                    const safeAttachmentUrl = isSafeHttpOrBlobUrl(msg.attachment?.url)
                      ? msg.attachment?.url
                      : undefined;
                    const safePreviewUrl = isSafeHttpOrBlobUrl(msg.attachment?.previewUrl)
                      ? msg.attachment?.previewUrl
                      : undefined;
                    const sharedMeetCode = extractMeetCodeFromMessage(msg.text);

                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isMe && (
                          <Avatar
                            src={activePeer.avatar}
                            name={activePeer.fullName}
                            size="sm"
                            className="mb-5"
                          />
                        )}
                        <div className={`flex flex-col min-w-0 max-w-[82%] sm:max-w-md ${isMe ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`w-full min-w-0 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm space-y-2.5 shadow-xs ${
                            isMe
                              ? 'bg-[#8C1D7D] text-white shadow-[#8C1D7D]/15'
                              : 'bg-white border border-[#E9D8EE] text-[#1E1B24] shadow-[#8C1D7D]/[0.03]'
                          }`}
                        >
                          {msg.text && (
                            <p className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                              {msg.text}
                            </p>
                          )}

                          {sharedMeetCode && (
                            <div
                              className={`rounded-xl px-3 py-2.5 border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 ${
                                isMe
                                  ? 'bg-white/12 border-white/20 text-white'
                                  : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#1E1B24]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Video
                                  className={`w-4 h-4 shrink-0 ${
                                    isMe ? 'text-white' : 'text-[#8C1D7D]'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold truncate">
                                    Study Meet Room
                                  </p>
                                  <p
                                    className={`text-[11px] font-mono truncate ${
                                      isMe ? 'text-white/80' : 'text-[#8C1D7D]'
                                    }`}
                                  >
                                    {sharedMeetCode}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onJoinStudyMeet(sharedMeetCode)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  isMe
                                    ? 'bg-white text-[#8C1D7D] hover:bg-[#FAF7FC]'
                                    : 'bg-[#8C1D7D] text-white hover:bg-[#7A186D]'
                                }`}
                              >
                                Join Meet
                              </button>
                            </div>
                          )}

                          {msg.attachment && (
                            <div
                              className={`rounded-xl overflow-hidden border ${
                                isMe
                                  ? 'border-white/20 bg-white/10'
                                  : 'border-[#E9D8EE] bg-[#FAF7FC]'
                              }`}
                            >
                              {msg.attachment.fileType === 'image' && safePreviewUrl ? (
                                <a
                                  href={safeAttachmentUrl || safePreviewUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block"
                                >
                                  <img
                                    src={safePreviewUrl}
                                    alt={msg.attachment.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full max-h-56 object-cover"
                                  />
                                </a>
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
                                {safeAttachmentUrl && (
                                  <a
                                    href={safeAttachmentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={msg.attachment.name}
                                    aria-label={`Download ${msg.attachment.name}`}
                                    className={`p-1 rounded-md transition-colors ${
                                      isMe ? 'hover:bg-white/20' : 'hover:bg-[#E9D8EE]/60'
                                    }`}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#8E849D] tabular-nums">
                          <span>{msg.timestamp}</span>
                          {isMe && (
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                msg.deliveryStatus === 'failed'
                                  ? 'text-red-600'
                                  : msg.deliveryStatus === 'sending'
                                    ? 'text-[#8E849D]'
                                    : 'text-[#8C1D7D]'
                              }`}
                            >
                              {msg.deliveryStatus === 'sending' ? (
                                <>
                                  <Clock className="w-3 h-3" />
                                  <span>Sending</span>
                                </>
                              ) : msg.deliveryStatus === 'failed' ? (
                                <>
                                  <AlertCircle className="w-3 h-3" />
                                  <span>Failed</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Sent</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        </div>
                        {isMe && (
                          <Avatar
                            src={currentUser.avatar}
                            name={currentUser.fullName}
                            size="sm"
                            className="mb-5"
                          />
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <div className="shrink-0 sticky bottom-0 z-10 p-3 sm:p-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-[#E9D8EE] bg-white space-y-2.5">
                {chatNotice && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {chatNotice}
                    </span>
                    <button
                      type="button"
                      aria-label="Dismiss notice"
                      onClick={() => setChatNotice(null)}
                      className="p-0.5 hover:bg-red-100 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {uploadingFile && (
                  <div className="px-3 py-2 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] flex items-center gap-2 text-xs text-[#7A186D]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Uploading attachment to secure storage...</span>
                  </div>
                )}

                {pendingAttachment && !uploadingFile && (
                  <div className="px-3 py-2 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] flex items-center justify-between gap-3 text-xs text-[#7A186D]">
                    <div className="flex items-center gap-2 min-w-0">
                      {pendingAttachment.fileType === 'image' ? (
                        <ImageIcon className="w-4 h-4 shrink-0 text-[#8C1D7D]" />
                      ) : (
                        <FileText className="w-4 h-4 shrink-0 text-[#8C1D7D]" />
                      )}
                      <span className="truncate font-medium">{pendingAttachment.name}</span>
                      <span className="text-[#8C1D7D] tabular-nums shrink-0">
                        ({pendingAttachment.size})
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove attachment"
                      onClick={() => setPendingAttachment(null)}
                      className="p-1 hover:bg-[#E9D8EE] rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,application/pdf,image/png,image/jpeg,image/gif,image/webp,text/plain"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingFile}
                    aria-label="Attach PDF, image, or text file (up to 50MB)"
                    title="Attach file (PDF, PNG, JPG, GIF, WEBP, TXT — up to 50MB)"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/45 hover:text-[#8C1D7D] hover:bg-[#F4EEF8] disabled:opacity-50 transition-all duration-150 shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  {!isSupabaseAuthenticated && (
                    <button
                      type="button"
                      onClick={attachSamplePdf}
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#F4EEF8] transition-all duration-150 whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#8C1D7D]" />
                      Sample PDF
                    </button>
                  )}
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activePeer.username}...`}
                    className="flex-1 min-w-0 px-3.5 py-2.5 text-base md:text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:bg-white focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
                  />
                  <button
                    type="submit"
                    disabled={uploadingFile || (!draft.trim() && !pendingAttachment)}
                    className="px-3.5 sm:px-4 py-2.5 bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 text-white text-sm font-medium rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#FAF7FC]/60">
              <div className="w-12 h-12 rounded-2xl bg-[#F4EEF8] text-[#7A186D] flex items-center justify-center mb-3">
                <UserPlus className="w-5 h-5" />
              </div>
              <h2 className="font-display text-base font-semibold text-[#1E1B24]">
                Start your first classmate conversation
              </h2>
              <p className="text-xs text-[#787086] mt-1 max-w-sm leading-relaxed">
                Click the <span className="font-semibold text-[#7A186D]">+</span> button in the
                contacts sidebar to look up a classmate by their Special Username (@username) and
                begin messaging or calling.
              </p>
              <button
                type="button"
                onClick={() => openAddPeerModal()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#7A186D] hover:bg-[#641259] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Classmate by @username
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Add Peer by @username Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-peer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !lookingUpPeer) {
              setAddModalOpen(false);
              setAddError(null);
            }
          }}
          className="fixed inset-0 z-50 bg-[#1E1B24]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#F1E6F5] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F4EEF8] text-[#7A186D] flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="add-peer-modal-title"
                    className="font-display text-base font-semibold text-[#1E1B24]"
                  >
                    Add Peer by @username
                  </h3>
                  <p className="text-xs text-[#787086]">
                    Enter a classmate&apos;s Special Username to start messaging or calling.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close add contact modal"
                disabled={lookingUpPeer}
                onClick={() => {
                  setAddModalOpen(false);
                  setAddError(null);
                }}
                className="p-1.5 text-[#787086] hover:text-[#1E1B24] hover:bg-[#FAF7FC] rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddPeerSubmit(newUsernameInput);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="add-peer-username-input"
                  className="block text-xs font-medium text-[#1E1B24] mb-1.5"
                >
                  Student Special Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#8C1D7D] select-none">
                    @
                  </span>
                  <input
                    ref={addInputRef}
                    id="add-peer-username-input"
                    type="text"
                    disabled={lookingUpPeer}
                    value={newUsernameInput.replace(/^@+/, '')}
                    onChange={(e) => {
                      setNewUsernameInput(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder="zara_khan"
                    autoComplete="off"
                    className="w-full pl-8 pr-3.5 py-2.5 text-sm font-mono text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#7A186D] focus:outline-none disabled:opacity-60"
                  />
                </div>
                {addError && (
                  <p className="mt-2 text-xs text-red-600 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{addError}</span>
                  </p>
                )}
              </div>

              {unaddedCampusSuggestions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E849D]">
                    Campus Directory Suggestions
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {unaddedCampusSuggestions.map((entry) => (
                      <button
                        key={entry.username}
                        type="button"
                        onClick={() => void handleAddPeerSubmit(entry.username)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-[#F1E6F5] bg-[#FAF7FC] hover:bg-[#F4EEF8] hover:border-[#E9D8EE] text-left transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={entry.avatar} name={entry.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1E1B24] truncate">
                              {entry.fullName}
                            </p>
                            <p className="text-[11px] font-mono text-[#8C1D7D] truncate">
                              {entry.username}{' '}
                              <span className="font-sans text-[#787086]">· {entry.major}</span>
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7A186D] text-white text-[11px] font-medium shrink-0">
                          <Plus className="w-3 h-3" />
                          Add
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1E6F5]">
                <button
                  type="button"
                  disabled={lookingUpPeer}
                  onClick={() => {
                    setAddModalOpen(false);
                    setAddError(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lookingUpPeer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#7A186D] hover:bg-[#641259] disabled:opacity-60 rounded-xl transition-colors"
                >
                  {lookingUpPeer ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Searching...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      Add & Start Chat
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
