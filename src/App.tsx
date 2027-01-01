import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AcademicHubView } from './components/AcademicHubView';
import { AdminPanelView } from './components/AdminPanelView';
import { AIAssistantView } from './components/AIAssistantView';
import { AuthView } from './components/AuthView';
import { Avatar } from './components/Avatar';
import { BrandEmblem, BrandLogo } from './components/BrandLogo';
import { ChatHubView } from './components/ChatHubView';
import { CommunityView } from './components/CommunityView';
import { LandingPage } from './components/LandingPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OpportunitiesView } from './components/OpportunitiesView';
import { OverviewView } from './components/OverviewView';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuizCornerView } from './components/QuizCornerView';
import { StudyMeetView } from './components/StudyMeetView';
import { StudyPlannerView } from './components/StudyPlannerView';
import { isDesignatedAdmin, resolveAccountRole } from './lib/adminAccess';
import {
  buildMeetingChatInviteText,
  generateMeetingCode,
  readMeetCodeFromCurrentUrl,
} from './lib/studyMeet';
import { supabase } from './lib/supabaseClient';
import {
  broadcastConversationMessage,
  buildConversationRoomId,
  createAnnouncementInSupabase,
  createCommunityPostInSupabase,
  createFeedbackInSupabase,
  createLostFoundInSupabase,
  deleteAnnouncementFromSupabase,
  deleteCommunityPostInSupabase,
  ensureAdminRoleInSupabaseProfile,
  fetchAdminUsersFromSupabase,
  fetchAnnouncementsFromSupabase,
  fetchCommunityPostsFromSupabase,
  fetchFeedbackFromSupabase,
  fetchLostFoundFromSupabase,
  fetchProfileByUserId,
  fetchProfilePeerById,
  formatTimestampLabel,
  isValidUuid,
  loadAddedContactsAndHistory,
  mapRawMessageRow,
  persistAddedContact,
  sendMessageToSupabase,
  signOutStudent,
  subscribeToAnnouncementsRealtime,
  subscribeToConversationRoom,
  subscribeToUserMessages,
  updateAdminUserStatusInSupabase,
  updateCommunityPostInSupabase,
  updateFeedbackStatusInSupabase,
  updateLostFoundStatusInSupabase,
  updateProfileInSupabase,
  uploadProfileAvatarToSupabase,
} from './services/supabaseService';
import {
  ASSETS,
  INITIAL_ACTIVITY,
  INITIAL_ADMIN_USERS,
  INITIAL_BADGES,
  INITIAL_EXCHANGE_ITEMS,
  INITIAL_FEEDBACK,
  INITIAL_LOST_FOUND,
  INITIAL_NOTES,
  INITIAL_NOTIFICATIONS,
  INITIAL_OPPORTUNITIES,
  INITIAL_PEERS,
  INITIAL_POSTS,
  INITIAL_PROFILE,
  INITIAL_RESOURCES,
  INITIAL_TASKS,
} from './data/mockData';
import type {
  ActivityEvent,
  AdminUserRecord,
  BadgeItem,
  CampusAnnouncement,
  ChatAttachment,
  CommunityPost,
  ExchangeItem,
  FeedbackSubmission,
  LostFoundItem,
  LostFoundStatus,
  NavTab,
  NotificationItem,
  OpportunityItem,
  PeerContact,
  StudentProfile,
  StudyNote,
  StudyResource,
  StudyTask,
  TaskPriority,
} from './types';

type AppViewMode = 'landing' | 'auth' | 'dashboard';

interface NavGroup {
  category: string;
  items: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
  }>;
}

const SIDEBAR_GROUPS: NavGroup[] = [
  {
    category: 'Overview',
    items: [
      { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
      { id: 'library', label: 'Academic Learning Hub', icon: BookOpen },
    ],
  },
  {
    category: 'AI Tools',
    items: [
      { id: 'ai-assistant', label: 'AI Study Assistant', icon: Sparkles },
      { id: 'planner', label: 'Smart Study Planner', icon: CalendarCheck },
      { id: 'quiz', label: 'Practice Quiz Corner', icon: GraduationCap },
    ],
  },
  {
    category: 'Campus & Social',
    items: [
      { id: 'chat', label: 'Student Chat', icon: MessageCircle },
      { id: 'meet', label: 'Study Meet', icon: Video },
      { id: 'community', label: 'Community & Exchange', icon: Users },
      { id: 'opportunities', label: 'Events & Lost/Found', icon: Compass },
    ],
  },
  {
    category: 'Account & Admin',
    items: [
      { id: 'profile', label: 'Profile & Badges', icon: Award },
      { id: 'admin', label: 'Admin Management', icon: ShieldCheck },
    ],
  },
];

const CAMPUS_ANNOUNCEMENTS_STORAGE_KEY = 'slh_campus_announcements_v2';
const LEGACY_ANNOUNCEMENT_STORAGE_KEY = 'slh_campus_announcement_v1';

const DEFAULT_CAMPUS_ANNOUNCEMENT: CampusAnnouncement = {
  id: 'notice-welcome',
  title: 'Midterm Study Week & AI Practice Hub Open',
  message:
    'Use the AI Study Assistant for Urdu/English explanations and generate custom multiple-choice quizzes in Practice Quiz Corner ahead of midterms.',
  category: 'General Notice',
  authorUsername: '@faizan00',
  updatedAt: 'Today',
};

function normalizeStoredAnnouncement(
  parsed: Partial<CampusAnnouncement>
): CampusAnnouncement | null {
  if (typeof parsed.title !== 'string' || typeof parsed.message !== 'string') return null;
  return {
    id: parsed.id || `notice-${Date.now()}`,
    title: parsed.title,
    message: parsed.message,
    category:
      parsed.category === 'Exam Update' || parsed.category === 'Campus Event'
        ? parsed.category
        : 'General Notice',
    authorUsername: parsed.authorUsername || '@faizan00',
    updatedAt: parsed.updatedAt || 'Recently',
  };
}

function loadSavedAnnouncements(): CampusAnnouncement[] {
  try {
    const rawList = window.localStorage.getItem(CAMPUS_ANNOUNCEMENTS_STORAGE_KEY);
    if (rawList !== null) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => normalizeStoredAnnouncement(item as Partial<CampusAnnouncement>))
          .filter((item): item is CampusAnnouncement => item !== null);
      }
    }
    const legacyRaw = window.localStorage.getItem(LEGACY_ANNOUNCEMENT_STORAGE_KEY);
    if (legacyRaw === 'null' || legacyRaw === '') return [];
    if (legacyRaw) {
      const legacyItem = normalizeStoredAnnouncement(
        JSON.parse(legacyRaw) as Partial<CampusAnnouncement>
      );
      return legacyItem ? [legacyItem] : [];
    }
  } catch {
    // Ignore storage read errors in restricted iframes
  }
  return [DEFAULT_CAMPUS_ANNOUNCEMENT];
}

function saveAnnouncementsLocally(items: CampusAnnouncement[]): void {
  try {
    window.localStorage.setItem(CAMPUS_ANNOUNCEMENTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage write errors
  }
}

function isAdminUrlRequested(): boolean {
  try {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const tabParam = new URLSearchParams(window.location.search).get('tab')?.toLowerCase();
    return path === '/admin' || path.startsWith('/admin/') || hash === '#admin' || tabParam === 'admin';
  } catch {
    return false;
  }
}

function isPrivacyUrlRequested(): boolean {
  try {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const privacyParam = new URLSearchParams(window.location.search).get('privacy')?.toLowerCase();
    return (
      path === '/privacy' ||
      path === '/privacy-policy' ||
      hash === '#privacy' ||
      privacyParam === '1' ||
      privacyParam === 'true'
    );
  } catch {
    return false;
  }
}

export default function App() {
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState<boolean>(() =>
    isPrivacyUrlRequested()
  );

  const handleClosePrivacyPolicy = useCallback(() => {
    setPrivacyPolicyOpen(false);
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.pathname.toLowerCase() === '/privacy' || url.pathname.toLowerCase() === '/privacy-policy') {
        url.pathname = '/';
        changed = true;
      }
      if (url.hash.toLowerCase() === '#privacy') {
        url.hash = '';
        changed = true;
      }
      if (url.searchParams.has('privacy')) {
        url.searchParams.delete('privacy');
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore history API restrictions in embedded previews
    }
  }, []);

  useEffect(() => {
    const syncPrivacyFromUrl = () => {
      if (isPrivacyUrlRequested()) {
        setPrivacyPolicyOpen(true);
      }
    };
    window.addEventListener('popstate', syncPrivacyFromUrl);
    window.addEventListener('hashchange', syncPrivacyFromUrl);
    return () => {
      window.removeEventListener('popstate', syncPrivacyFromUrl);
      window.removeEventListener('hashchange', syncPrivacyFromUrl);
    };
  }, []);
  const initialAdminRequested = useMemo(() => isAdminUrlRequested(), []);
  const initialUrlMeetCode = useMemo(() => readMeetCodeFromCurrentUrl(), []);
  const [viewMode, setViewMode] = useState<AppViewMode>(
    initialAdminRequested ? 'dashboard' : initialUrlMeetCode ? 'auth' : 'landing'
  );
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>(
    initialUrlMeetCode ? 'login' : 'signup'
  );
  const [activeTab, setActiveTab] = useState<NavTab>(
    initialAdminRequested ? 'admin' : initialUrlMeetCode ? 'meet' : 'overview'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Top Bar interactive popovers
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Cross-module focus targets
  const [focusedChatUsername, setFocusedChatUsername] = useState<string | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [pendingMeetCode, setPendingMeetCode] = useState<string | null>(initialUrlMeetCode);
  const [pendingMeetTopic, setPendingMeetTopic] = useState<string>('');

  // Domain State
  const [isSupabaseAuthenticated, setIsSupabaseAuthenticated] = useState(false);
  const [profile, setProfile] = useState<StudentProfile>({
    ...INITIAL_PROFILE,
    role: resolveAccountRole(INITIAL_PROFILE),
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [activities, setActivities] = useState<ActivityEvent[]>(INITIAL_ACTIVITY);
  const [notes, setNotes] = useState<StudyNote[]>(INITIAL_NOTES);
  const [resources, setResources] = useState<StudyResource[]>(INITIAL_RESOURCES);
  const [tasks, setTasks] = useState<StudyTask[]>(INITIAL_TASKS);
  const [peers, setPeers] = useState<PeerContact[]>(INITIAL_PEERS);
  const [posts, setPosts] = useState<CommunityPost[]>(INITIAL_POSTS);
  const [exchangeItems, setExchangeItems] = useState<ExchangeItem[]>(INITIAL_EXCHANGE_ITEMS);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>(INITIAL_OPPORTUNITIES);
  const [lostFoundItems, setLostFoundItems] = useState<LostFoundItem[]>(INITIAL_LOST_FOUND);
  const [badges, setBadges] = useState<BadgeItem[]>(INITIAL_BADGES);
  const [feedbackList, setFeedbackList] = useState<FeedbackSubmission[]>(INITIAL_FEEDBACK);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>(INITIAL_ADMIN_USERS);
  const [announcements, setAnnouncements] = useState<CampusAnnouncement[]>(() =>
    loadSavedAnnouncements()
  );

  // Designated admin check: strictly @faizan00 or su92-bssem-f25-231@superior.edu.pk
  const isAdmin = useMemo(() => isDesignatedAdmin(profile), [profile]);

  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const peersRef = useRef<PeerContact[]>(peers);
  peersRef.current = peers;

  // Hydrate authenticated user workspace from Supabase
  const hydrateSupabaseWorkspace = useCallback(async (user: import('@supabase/supabase-js').User) => {
    const rawProfile = await fetchProfileByUserId(user);
    const resolvedRole = resolveAccountRole({
      username: rawProfile.username,
      email: rawProfile.email || user.email,
    });
    const studentProfile: StudentProfile = {
      ...rawProfile,
      role: resolvedRole,
    };
    setProfile(studentProfile);
    setIsSupabaseAuthenticated(true);
    setViewMode('dashboard');

    if (resolvedRole === 'admin') {
      void ensureAdminRoleInSupabaseProfile(user.id);
    }

    const [loadedPeers, dbPosts, dbLostFound, dbFeedback, dbAdminUsers, dbAnnouncements] =
      await Promise.all([
        loadAddedContactsAndHistory(user.id, studentProfile.username),
        fetchCommunityPostsFromSupabase(),
        fetchLostFoundFromSupabase(),
        fetchFeedbackFromSupabase(),
        fetchAdminUsersFromSupabase(),
        fetchAnnouncementsFromSupabase(),
      ]);

    setPeers(loadedPeers);
    if (dbPosts) setPosts(dbPosts);
    if (dbLostFound) setLostFoundItems(dbLostFound);
    if (dbFeedback) setFeedbackList(dbFeedback);
    if (dbAdminUsers) setAdminUsers(dbAdminUsers);
    if (dbAnnouncements !== null) {
      setAnnouncements(dbAnnouncements);
      saveAnnouncementsLocally(dbAnnouncements);
    }
  }, []);

  // Real-time announcements sync across all students & admins (Supabase Realtime + Broadcast + storage)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CAMPUS_ANNOUNCEMENTS_STORAGE_KEY) {
        setAnnouncements(loadSavedAnnouncements());
      }
    };
    window.addEventListener('storage', onStorage);

    const unsubscribe = subscribeToAnnouncementsRealtime({
      onCreated: (created) => {
        setAnnouncements((prev) => {
          const next = [created, ...prev.filter((item) => item.id !== created.id)];
          saveAnnouncementsLocally(next);
          return next;
        });
      },
      onDeleted: (deletedId) => {
        setAnnouncements((prev) => {
          const next = prev.filter((item) => item.id !== deletedId);
          saveAnnouncementsLocally(next);
          return next;
        });
      },
      onRefreshRequested: () => {
        void fetchAnnouncementsFromSupabase().then((fresh) => {
          if (fresh !== null) {
            setAnnouncements(fresh);
            saveAnnouncementsLocally(fresh);
          }
        });
      },
    });

    return () => {
      window.removeEventListener('storage', onStorage);
      unsubscribe();
    };
  }, [isSupabaseAuthenticated]);

  // Listen to Supabase Auth session & onAuthStateChange
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.user) {
        void hydrateSupabaseWorkspace(data.session.user);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_IN' && session?.user) {
        void hydrateSupabaseWorkspace(session.user);
      } else if (event === 'SIGNED_OUT') {
        setIsSupabaseAuthenticated(false);
        setProfile({ ...INITIAL_PROFILE, role: resolveAccountRole(INITIAL_PROFILE) });
        setPeers(INITIAL_PEERS);
        setPosts(INITIAL_POSTS);
        setLostFoundItems(INITIAL_LOST_FOUND);
        setFeedbackList(INITIAL_FEEDBACK);
        setAdminUsers(INITIAL_ADMIN_USERS);
        setActiveTab('overview');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [hydrateSupabaseWorkspace]);

  const peerRoomIdsKey = useMemo(() => {
    if (!isSupabaseAuthenticated || !isValidUuid(profile.id)) return '';
    return peers
      .map((p) => p.id)
      .filter((id) => isValidUuid(id) && id !== profile.id)
      .sort()
      .slice(0, 25)
      .join(',');
  }, [isSupabaseAuthenticated, peers, profile.id]);

  // Helper to idempotently merge & reconcile Broadcast / postgres_changes messages without duplicates
  const upsertPeerMessage = useCallback(
    (
      peerId: string,
      incoming: import('./types').ChatMessage,
      isOutgoing: boolean
    ) => {
      setPeers((prev) =>
        prev.map((p) => {
          if (p.id !== peerId) return p;

          // 1. Exact ID or clientTempId match -> upgrade in place (e.g., optimistic/broadcast -> confirmed DB row)
          const existingIdx = p.messages.findIndex(
            (m) =>
              m.id === incoming.id ||
              (incoming.clientTempId &&
                (m.id === incoming.clientTempId || m.clientTempId === incoming.clientTempId)) ||
              // Reconcile an optimistic/broadcast message arriving right before postgres_changes DB row
              (m.id.startsWith('optimistic-') &&
                !incoming.id.startsWith('optimistic-') &&
                m.senderId === incoming.senderId &&
                m.text === incoming.text &&
                (m.attachment?.url ?? '') === (incoming.attachment?.url ?? '') &&
                Math.abs(
                  new Date(m.createdAt ?? 0).getTime() -
                    new Date(incoming.createdAt ?? Date.now()).getTime()
                ) < 15000)
          );

          if (existingIdx >= 0) {
            const nextMessages = [...p.messages];
            const prevMsg = nextMessages[existingIdx];
            nextMessages[existingIdx] = {
              ...prevMsg,
              ...incoming,
              clientTempId: prevMsg.clientTempId ?? incoming.clientTempId,
              deliveryStatus: incoming.deliveryStatus ?? 'sent',
            };
            return { ...p, messages: nextMessages };
          }

          return {
            ...p,
            unreadCount:
              !isOutgoing && activeTabRef.current !== 'chat' ? p.unreadCount + 1 : p.unreadCount,
            messages: [...p.messages, incoming],
          };
        })
      );
    },
    []
  );

  const handleIncomingRealtimeRow = useCallback(
    async (
      row: import('./services/supabaseService').RawMessageRow & {
        clientTempId?: string;
        sender_username?: string;
      }
    ) => {
      const currentUserId = profile.id;
      const currentUsername = profile.username;
      if (!currentUserId) return;

      const isOutgoing = row.sender_id === currentUserId;
      const peerId = isOutgoing ? row.receiver_id : row.sender_id;
      if (!peerId || peerId === currentUserId) return;

      const existingPeer = peersRef.current.find((p) => p.id === peerId);

      if (existingPeer) {
        const mapped = {
          ...mapRawMessageRow(row, isOutgoing ? currentUsername : existingPeer.username),
          clientTempId: row.clientTempId,
        };
        upsertPeerMessage(peerId, mapped, isOutgoing);
        return;
      }

      // Incoming message from a classmate not yet in local added list: load their profile & add them
      const fetchedPeer = await fetchProfilePeerById(peerId);
      if (!fetchedPeer) return;
      await persistAddedContact(currentUserId, fetchedPeer.id);
      const mapped = {
        ...mapRawMessageRow(row, isOutgoing ? currentUsername : fetchedPeer.username),
        clientTempId: row.clientTempId,
      };

      setPeers((prev) => {
        const alreadyAdded = prev.find((p) => p.id === fetchedPeer.id);
        if (alreadyAdded) {
          if (
            alreadyAdded.messages.some(
              (m) =>
                m.id === mapped.id ||
                (mapped.clientTempId && m.clientTempId === mapped.clientTempId)
            )
          ) {
            return prev;
          }
          return prev.map((p) =>
            p.id === fetchedPeer.id ? { ...p, messages: [...p.messages, mapped] } : p
          );
        }
        return [
          {
            ...fetchedPeer,
            unreadCount: !isOutgoing && activeTabRef.current !== 'chat' ? 1 : 0,
            messages: [mapped],
          },
          ...prev,
        ];
      });
    },
    [profile.id, profile.username, upsertPeerMessage]
  );

  // 1) Subscribe to Supabase Realtime postgres_changes INSERT events on public.messages
  useEffect(() => {
    if (!isSupabaseAuthenticated || !isValidUuid(profile.id)) return;
    const unsubscribe = subscribeToUserMessages(profile.id, (row) => {
      void handleIncomingRealtimeRow(row);
    });
    return () => {
      unsubscribe();
    };
  }, [handleIncomingRealtimeRow, isSupabaseAuthenticated, profile.id]);

  // 2) Subscribe to per-conversation Supabase Realtime Broadcast channels (`room:<chatId>`)
  //    for instantaneous (<50ms) delivery without waiting for DB replication
  useEffect(() => {
    if (!isSupabaseAuthenticated || !isValidUuid(profile.id) || !peerRoomIdsKey) return;
    const peerIds = peerRoomIdsKey.split(',').filter(Boolean);
    const unsubscribers = peerIds.map((peerId) => {
      const chatId = buildConversationRoomId(profile.id!, peerId);
      return subscribeToConversationRoom(chatId, (payload) => {
        void handleIncomingRealtimeRow(payload);
      });
    });
    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [handleIncomingRealtimeRow, isSupabaseAuthenticated, peerRoomIdsKey, profile.id]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const totalUnreadMessages = useMemo(
    () => peers.reduce((sum, p) => sum + p.unreadCount, 0),
    [peers]
  );

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { matchedPeers: [], matchedNotes: [] };
    return {
      matchedPeers: peers
        .filter(
          (p) =>
            p.username.toLowerCase().includes(q) ||
            p.fullName.toLowerCase().includes(q) ||
            p.major.toLowerCase().includes(q)
        )
        .slice(0, 3),
      matchedNotes: notes
        .filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.course.toLowerCase().includes(q) ||
            n.folder.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [globalSearch, peers, notes]);

  const closePopovers = () => {
    setQuickCreateOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
  };

  const pushActivity = useCallback((entry: Omit<ActivityEvent, 'id' | 'time'>) => {
    setActivities((prev) => [
      { ...entry, id: `act-${Date.now()}`, time: 'Just now' },
      ...prev.slice(0, 7),
    ]);
  }, []);

  // Handlers
  const handleAddNote = useCallback(
    (note: Omit<StudyNote, 'id' | 'updatedAt' | 'readTime'>) => {
      const words = note.content.trim().split(/\s+/).length;
      const mins = Math.max(1, Math.round(words / 160));
      const created: StudyNote = {
        ...note,
        id: `note-${Date.now()}`,
        updatedAt: 'Just now',
        readTime: `${mins} min read`,
      };
      setNotes((prev) => [created, ...prev]);
      pushActivity({
        title: `Saved "${created.title}"`,
        detail: `${created.course} · ${created.folder}`,
        category: 'Study',
        targetTab: 'library',
      });
    },
    [pushActivity]
  );

  const handleUpdateNote = useCallback((id: string, content: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, content, updatedAt: 'Edited just now' } : n))
    );
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const handleToggleNoteBookmark = useCallback((id: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, bookmarked: !n.bookmarked } : n)));
  }, []);

  const handleToggleResourceBookmark = useCallback((id: string) => {
    setResources((prev) =>
      prev.map((r) => (r.id === id ? { ...r, bookmarked: !r.bookmarked } : r))
    );
  }, []);

  const handleAddTask = useCallback(
    (task: Omit<StudyTask, 'id'>) => {
      setTasks((prev) => [{ ...task, id: `task-${Date.now()}` }, ...prev]);
      pushActivity({
        title: `Scheduled "${task.title}"`,
        detail: `${task.course} · ${task.priority} priority`,
        category: 'Study',
        targetTab: 'planner',
      });
    },
    [pushActivity]
  );

  const handleToggleTask = useCallback((taskId: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t))
    );
  }, []);

  const handleUpdateTaskPriority = useCallback((taskId: string, priority: TaskPriority) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, priority } : t)));
  }, []);

  const handleDeleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  }, []);

  const handleQuizComplete = useCallback(
    (scorePct: number) => {
      setProfile((prev) => ({
        ...prev,
        quizzesCompleted: prev.quizzesCompleted + 1,
      }));
      pushActivity({
        title: `Completed practice quiz (${scorePct}%)`,
        detail: 'Practice Quiz Corner · Score recorded',
        category: 'Quiz',
        targetTab: 'quiz',
      });
      if (scorePct >= 80) {
        setBadges((prev) =>
          prev.map((b) => (b.id === 'b-2' ? { ...b, earned: true, earnedDate: 'Today' } : b))
        );
      }
    },
    [pushActivity]
  );

  const handleSendMessage = useCallback(
    async (peerId: string, text: string, attachment?: ChatAttachment) => {
      const nowIso = new Date().toISOString();
      const nowLabel = formatTimestampLabel(nowIso);

      if (isSupabaseAuthenticated && isValidUuid(profile.id) && isValidUuid(peerId)) {
        const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        // 1. Optimistic local UI append (<50ms instant feedback)
        const optimisticMsg: import('./types').ChatMessage = {
          id: tempId,
          clientTempId: tempId,
          senderId: profile.id,
          receiverId: peerId,
          senderUsername: profile.username,
          text,
          timestamp: nowLabel,
          createdAt: nowIso,
          attachment,
          deliveryStatus: 'sending',
        };

        setPeers((prev) =>
          prev.map((p) =>
            p.id === peerId
              ? { ...p, unreadCount: 0, messages: [...p.messages, optimisticMsg] }
              : p
          )
        );

        // 2. Broadcast immediately on `room:<chatId>` so peer receives it without waiting for DB replication
        const chatId = buildConversationRoomId(profile.id, peerId);
        void broadcastConversationMessage(chatId, {
          id: tempId,
          clientTempId: tempId,
          sender_id: profile.id,
          receiver_id: peerId,
          sender_username: profile.username,
          content: text,
          file_url: attachment?.url ?? null,
          file_name: attachment?.name ?? null,
          file_type: attachment?.mimeType ?? attachment?.fileType ?? null,
          file_size: attachment?.size ?? null,
          created_at: nowIso,
        });

        // 3. Persist authoritatively to public.messages and reconcile optimistic message -> 'sent'
        try {
          const saved = await sendMessageToSupabase({
            senderId: profile.id,
            receiverId: peerId,
            senderUsername: profile.username,
            text,
            attachment,
          });

          upsertPeerMessage(
            peerId,
            {
              ...saved,
              clientTempId: tempId,
              deliveryStatus: 'sent',
            },
            true
          );
        } catch (err) {
          setPeers((prev) =>
            prev.map((p) =>
              p.id === peerId
                ? {
                    ...p,
                    messages: p.messages.map((m) =>
                      m.id === tempId ? { ...m, deliveryStatus: 'failed' } : m
                    ),
                  }
                : p
            )
          );
          throw err;
        }
        return;
      }

      setPeers((prev) =>
        prev.map((p) => {
          if (p.id !== peerId) return p;
          return {
            ...p,
            unreadCount: 0,
            messages: [
              ...p.messages,
              {
                id: `msg-${Date.now()}`,
                senderUsername: profile.username,
                text,
                timestamp: nowLabel,
                createdAt: nowIso,
                attachment,
                deliveryStatus: 'sent',
              },
            ],
          };
        })
      );
    },
    [isSupabaseAuthenticated, profile.id, profile.username, upsertPeerMessage]
  );

  const handleMarkPeerRead = useCallback((peerId: string) => {
    setPeers((prev) => prev.map((p) => (p.id === peerId ? { ...p, unreadCount: 0 } : p)));
  }, []);

  const handleMessagePeerByUsername = useCallback((username: string) => {
    setFocusedChatUsername(username);
    setActiveTab('chat');
  }, []);

  const handleStartStudyMeetFromChat = useCallback(
    (peer: PeerContact) => {
      const code = generateMeetingCode();
      const topic = `Study Session with ${peer.username}`;
      const inviteText = buildMeetingChatInviteText(code, profile.username, topic);
      void handleSendMessage(peer.id, inviteText);
      setPendingMeetCode(code);
      setPendingMeetTopic(topic);
      setActiveTab('meet');
    },
    [handleSendMessage, profile.username]
  );

  const handleJoinStudyMeet = useCallback((roomCode?: string) => {
    if (roomCode) {
      setPendingMeetCode(roomCode);
      setPendingMeetTopic('');
    }
    setActiveTab('meet');
  }, []);

  const handleAddPeerContact = useCallback(
    async (peer: PeerContact) => {
      setPeers((prev) => {
        const exists = prev.some(
          (p) => p.id === peer.id || p.username.toLowerCase() === peer.username.toLowerCase()
        );
        if (exists) return prev;
        return [peer, ...prev];
      });

      if (isSupabaseAuthenticated && isValidUuid(profile.id) && isValidUuid(peer.id)) {
        await persistAddedContact(profile.id, peer.id);
        const refreshedPeers = await loadAddedContactsAndHistory(profile.id, profile.username);
        if (refreshedPeers.length > 0) {
          setPeers(refreshedPeers);
        }
      }

      pushActivity({
        title: `Added ${peer.username} to contacts`,
        detail: `${peer.fullName} · ${peer.major}`,
        category: 'Chat',
        targetTab: 'chat',
      });
    },
    [isSupabaseAuthenticated, profile.id, profile.username, pushActivity]
  );

  const handleCreatePost = useCallback(
    (title: string, subject: string, body: string) => {
      const localId = `post-${Date.now()}`;
      const newPost: CommunityPost = {
        id: localId,
        title,
        subject,
        body,
        authorName: profile.fullName,
        authorUsername: profile.username,
        authorAvatar: profile.avatar,
        createdAt: 'Just now',
        upvotes: 1,
        upvotedByMe: true,
        replies: [],
      };
      setPosts((prev) => [newPost, ...prev]);
      pushActivity({
        title: `Posted in ${subject}: "${title}"`,
        detail: 'Student Community Discussion',
        category: 'Community',
        targetTab: 'community',
      });

      if (isSupabaseAuthenticated) {
        void createCommunityPostInSupabase(newPost, profile.id).then((dbId) => {
          if (dbId) {
            setPosts((prev) => prev.map((p) => (p.id === localId ? { ...p, id: dbId } : p)));
          }
        });
      }
    },
    [isSupabaseAuthenticated, profile, pushActivity]
  );

  const handleToggleUpvote = useCallback(
    (postId: string) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextUpvoted = !p.upvotedByMe;
          const nextCount = nextUpvoted ? p.upvotes + 1 : Math.max(0, p.upvotes - 1);
          if (isSupabaseAuthenticated) {
            void updateCommunityPostInSupabase(postId, { upvotes: nextCount });
          }
          return {
            ...p,
            upvotedByMe: nextUpvoted,
            upvotes: nextCount,
          };
        })
      );
    },
    [isSupabaseAuthenticated]
  );

  const handleAddReply = useCallback(
    (postId: string, text: string) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextReplies = [
            ...p.replies,
            {
              id: `rep-${Date.now()}`,
              authorName: profile.fullName,
              authorUsername: profile.username,
              text,
              createdAt: 'Just now',
            },
          ];
          if (isSupabaseAuthenticated) {
            void updateCommunityPostInSupabase(postId, { replies: nextReplies });
          }
          return {
            ...p,
            replies: nextReplies,
          };
        })
      );
    },
    [isSupabaseAuthenticated, profile]
  );

  const handleCreateExchangeItem = useCallback(
    (item: Omit<ExchangeItem, 'id' | 'postedAt' | 'available'>) => {
      setExchangeItems((prev) => [
        { ...item, id: `ex-${Date.now()}`, postedAt: 'Just now', available: true },
        ...prev,
      ]);
    },
    []
  );

  const handleToggleClaimExchangeItem = useCallback(
    (itemId: string) => {
      setExchangeItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                available: !item.available,
                claimedBy: item.available ? profile.username : undefined,
              }
            : item
        )
      );
    },
    [profile.username]
  );

  const handleToggleSaveOpp = useCallback((id: string) => {
    setOpportunities((prev) => prev.map((o) => (o.id === id ? { ...o, saved: !o.saved } : o)));
  }, []);

  const handleToggleRegisterOpp = useCallback((id: string) => {
    setOpportunities((prev) =>
      prev.map((o) => (o.id === id ? { ...o, registered: !o.registered } : o))
    );
  }, []);

  const handleAddLostFound = useCallback(
    (item: Omit<LostFoundItem, 'id' | 'reportedAt'>) => {
      const localId = `lf-${Date.now()}`;
      setLostFoundItems((prev) => [
        { ...item, id: localId, reportedAt: 'Just now' },
        ...prev,
      ]);
      if (isSupabaseAuthenticated) {
        void createLostFoundInSupabase(item, profile.id).then((dbId) => {
          if (dbId) {
            setLostFoundItems((prev) => prev.map((i) => (i.id === localId ? { ...i, id: dbId } : i)));
          }
        });
      }
    },
    [isSupabaseAuthenticated, profile.id]
  );

  const handleUpdateLostFoundStatus = useCallback(
    (id: string, status: LostFoundStatus) => {
      setLostFoundItems((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
      if (isSupabaseAuthenticated) {
        void updateLostFoundStatusInSupabase(id, status);
      }
    },
    [isSupabaseAuthenticated]
  );

  const handleUpdateProfile = useCallback(
    (patch: Partial<StudentProfile>) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      if (isSupabaseAuthenticated && profile.id) {
        void updateProfileInSupabase(profile.id, patch);
      }
    },
    [isSupabaseAuthenticated, profile.id]
  );

  const handleUploadAvatar = useCallback(
    async (file: File) => {
      const { avatarUrl } = await uploadProfileAvatarToSupabase(
        isSupabaseAuthenticated ? profile.id : undefined,
        file
      );
      setProfile((prev) => ({ ...prev, avatar: avatarUrl }));
    },
    [isSupabaseAuthenticated, profile.id]
  );

  const handleSubmitFeedback = useCallback(
    (
      item: Omit<FeedbackSubmission, 'id' | 'createdAt' | 'status' | 'senderName' | 'senderUsername'>
    ) => {
      const localId = `fb-${Date.now()}`;
      const record = {
        ...item,
        senderName: profile.fullName,
        senderUsername: profile.username,
        status: 'Open' as const,
      };
      setFeedbackList((prev) => [
        {
          ...record,
          id: localId,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
      if (isSupabaseAuthenticated) {
        void createFeedbackInSupabase(record, profile.id).then((dbId) => {
          if (dbId) {
            setFeedbackList((prev) => prev.map((f) => (f.id === localId ? { ...f, id: dbId } : f)));
          }
        });
      }
    },
    [isSupabaseAuthenticated, profile]
  );

  const handleLandingContactSubmit = useCallback(
    (payload: { name: string; email: string; subject: string; message: string }) => {
      const localId = `fb-${Date.now()}`;
      const record = {
        senderName: payload.name,
        senderUsername: payload.email,
        category: 'Contact Inquiry' as const,
        subject: payload.subject,
        message: payload.message,
        rating: 5,
        status: 'Open' as const,
      };
      setFeedbackList((prev) => [
        {
          ...record,
          id: localId,
          createdAt: 'Just now',
        },
        ...prev,
      ]);
      void createFeedbackInSupabase(record).then((dbId) => {
        if (dbId) {
          setFeedbackList((prev) => prev.map((f) => (f.id === localId ? { ...f, id: dbId } : f)));
        }
      });
    },
    []
  );

  const handlePublishAnnouncement = useCallback(
    async (payload: Omit<CampusAnnouncement, 'id' | 'authorUsername' | 'updatedAt'>) => {
      if (!isAdmin) {
        throw new Error('Administrator privileges are required to publish announcements.');
      }

      if (isSupabaseAuthenticated) {
        const { announcement: created } = await createAnnouncementInSupabase(payload, {
          id: profile.id,
          username: profile.username,
        });
        setAnnouncements((prev) => {
          const next = [created, ...prev.filter((item) => item.id !== created.id)];
          saveAnnouncementsLocally(next);
          return next;
        });
        return;
      }

      const localNotice: CampusAnnouncement = {
        id: `notice-${Date.now()}`,
        title: payload.title,
        message: payload.message,
        category: payload.category,
        authorUsername: profile.username,
        updatedAt: formatTimestampLabel(new Date().toISOString()),
      };
      setAnnouncements((prev) => {
        const next = [localNotice, ...prev];
        saveAnnouncementsLocally(next);
        return next;
      });
    },
    [isAdmin, isSupabaseAuthenticated, profile.id, profile.username]
  );

  const handleDeleteAnnouncement = useCallback(
    async (announcementId: string) => {
      if (!isAdmin) {
        throw new Error('Administrator privileges are required to delete announcements.');
      }

      if (isSupabaseAuthenticated) {
        await deleteAnnouncementFromSupabase(announcementId, profile.id);
      }

      setAnnouncements((prev) => {
        const next = prev.filter((item) => item.id !== announcementId);
        saveAnnouncementsLocally(next);
        return next;
      });
    },
    [isAdmin, isSupabaseAuthenticated, profile.id]
  );

  const handleToggleUserStatus = useCallback(
    (userId: string) => {
      if (!isAdmin) return;
      setAdminUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          if (isDesignatedAdmin({ username: u.username, email: u.email })) return u;
          const nextStatus = u.status === 'Active' ? 'Suspended' : 'Active';
          if (isSupabaseAuthenticated) {
            void updateAdminUserStatusInSupabase(userId, nextStatus);
          }
          return { ...u, status: nextStatus };
        })
      );
    },
    [isAdmin, isSupabaseAuthenticated]
  );

  const handleRemoveTestUser = useCallback(
    (userId: string) => {
      if (!isAdmin) return;
      setAdminUsers((prev) =>
        prev.filter((u) => {
          if (u.id !== userId) return true;
          return isDesignatedAdmin({ username: u.username, email: u.email });
        })
      );
    },
    [isAdmin]
  );

  const handleResetTestData = useCallback(() => {
    if (!isAdmin) return;
    setPosts(INITIAL_POSTS.map((p) => ({ ...p, flagged: false, flagReason: undefined })));
    setLostFoundItems(INITIAL_LOST_FOUND);
    setFeedbackList(INITIAL_FEEDBACK);
    if (!isSupabaseAuthenticated) {
      setAdminUsers(INITIAL_ADMIN_USERS);
      setAnnouncements([DEFAULT_CAMPUS_ANNOUNCEMENT]);
      saveAnnouncementsLocally([DEFAULT_CAMPUS_ANNOUNCEMENT]);
    }
  }, [isAdmin, isSupabaseAuthenticated]);

  const handleModeratePost = useCallback(
    (postId: string, action: 'approve' | 'remove') => {
      if (!isAdmin) return;
      if (action === 'remove') {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        if (isSupabaseAuthenticated) {
          void deleteCommunityPostInSupabase(postId);
        }
      } else {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, flagged: false, flagReason: undefined } : p))
        );
        if (isSupabaseAuthenticated) {
          void updateCommunityPostInSupabase(postId, { flagged: false, flag_reason: null });
        }
      }
    },
    [isAdmin, isSupabaseAuthenticated]
  );

  const handleToggleFeedbackStatus = useCallback(
    (feedbackId: string) => {
      if (!isAdmin) return;
      setFeedbackList((prev) =>
        prev.map((f) => {
          if (f.id !== feedbackId) return f;
          const nextStatus = f.status === 'Open' ? 'Resolved' : 'Open';
          if (isSupabaseAuthenticated) {
            void updateFeedbackStatusInSupabase(feedbackId, nextStatus);
          }
          return { ...f, status: nextStatus };
        })
      );
    },
    [isAdmin, isSupabaseAuthenticated]
  );

  const visibleSidebarGroups = useMemo(() => {
    return SIDEBAR_GROUPS.map((group) => {
      const items = group.items
        .filter((item) => item.id !== 'admin' || isAdmin)
        .map((item) => (item.id === 'admin' ? { ...item, label: 'Admin Panel' } : item));
      return {
        category:
          group.category === 'Account & Admin'
            ? isAdmin
              ? 'Account & Admin'
              : 'Account'
            : group.category,
        items,
      };
    }).filter((group) => group.items.length > 0);
  }, [isAdmin]);

  const totalChatMessagesCount = useMemo(
    () => peers.reduce((sum, peer) => sum + peer.messages.length, 0),
    [peers]
  );

  // VIEW 1: PUBLIC LANDING FRONT PAGE
  if (viewMode === 'landing') {
    return (
      <>
        <LandingPage
          opportunities={opportunities}
          onOpenAuth={(mode) => {
            setAuthInitialMode(mode);
            setViewMode('auth');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
          onSubmitContact={handleLandingContactSubmit}
        />
        <PrivacyPolicyModal
          open={privacyPolicyOpen}
          onClose={handleClosePrivacyPolicy}
        />
        <OfflineIndicator />
      </>
    );
  }

  // VIEW 2: AUTHENTICATION SCREEN (WITH SPECIAL USERNAME)
  if (viewMode === 'auth') {
    return (
      <>
        <AuthView
          initialMode={authInitialMode}
          currentUser={profile}
          onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
          onCompleteAuth={(updated, isSupaAuth) => {
            setProfile((prev) => {
              const merged = { ...prev, ...updated };
              return {
                ...merged,
                role: resolveAccountRole(merged),
              };
            });
            if (isSupaAuth) {
              setIsSupabaseAuthenticated(true);
            } else if (updated.username && updated.fullName) {
              const isRegisteredAdmin = isDesignatedAdmin({
                username: updated.username,
                email: updated.email || profile.email,
              });
              setAdminUsers((prev) => [
                {
                  id: `u-${Date.now()}`,
                  fullName: updated.fullName!,
                  username: updated.username!,
                  university: updated.university || 'Superior University',
                  email: updated.email || profile.email,
                  major: updated.university || 'Undergraduate',
                  role: isRegisteredAdmin ? 'Admin' : 'Student',
                  status: 'Active',
                  joinedAt: 'Just now',
                },
                ...prev,
              ]);
            }
            setActiveTab(pendingMeetCode ? 'meet' : 'overview');
            setViewMode('dashboard');
          }}
          onReturnToLanding={() => setViewMode('landing')}
        />
        <PrivacyPolicyModal
          open={privacyPolicyOpen}
          onClose={handleClosePrivacyPolicy}
        />
        <OfflineIndicator />
      </>
    );
  }

  // VIEW 3: ULTRA-PROFESSIONAL STUDENT DASHBOARD
  const renderSidebarNav = (collapsed: boolean, onItemClick?: () => void) => (
    <nav aria-label="Dashboard navigation" className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto">
      {visibleSidebarGroups.map((group) => (
        <div key={group.category} className="space-y-1">
          {!collapsed && (
            <p className="px-3 text-[11px] font-semibold text-[#787086] tracking-wide">
              {group.category}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  closePopovers();
                  onItemClick?.();
                }}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F4EEF8] text-[#8C1D7D] font-semibold ring-1 ring-[#E9D8EE] shadow-2xs'
                    : 'font-medium text-[#524B5E] hover:bg-[#FAF7FC] hover:text-[#1E1B24]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? 'text-[#8C1D7D]' : 'text-[#8E849D]'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.id === 'chat' && totalUnreadMessages > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-[#8C1D7D] text-white rounded-md tabular-nums shrink-0">
                    {totalUnreadMessages}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="relative isolate min-h-screen bg-[#FAF7FC] text-[#1E1B24] flex overflow-x-clip">
      {/* Soft Atmospheric Academic Campus Backdrop for Workspace Views */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none"
      >
        <img
          src={ASSETS.campusHero}
          alt=""
          className="w-full h-full object-cover object-center opacity-[0.34] brightness-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#FAF7FC]/78 via-[#FAF7FC]/62 to-[#F4EEF8]/70 backdrop-blur-[2px]" />
      </div>

      {/* Collapsible Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col bg-white/95 backdrop-blur-sm border-r border-[#E9D8EE] shadow-xs shadow-[#8C1D7D]/[0.03] fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[268px]'
        }`}
      >
        <div
          className={`relative h-16 border-b border-[#E9D8EE] flex items-center shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'
          }`}
        >
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                aria-label="Superior Learning Hub Home"
                className="flex items-center justify-center rounded-full focus:outline-none shrink-0"
              >
                <BrandEmblem size="md" className="mx-auto" />
              </button>
              <button
                type="button"
                aria-label="Expand sidebar"
                title="Expand sidebar"
                onClick={() => setSidebarCollapsed(false)}
                className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white border border-[#E9D8EE] shadow-xs flex items-center justify-center text-[#787086] hover:text-[#8C1D7D] hover:border-[#8C1D7D]/45 hover:bg-[#FAF7FC] transition-colors z-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="flex items-center shrink-0"
              >
                <BrandLogo size="sm" />
              </button>
              <button
                type="button"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                onClick={() => setSidebarCollapsed(true)}
                className="p-1.5 text-[#787086] hover:text-[#8C1D7D] hover:bg-[#F4EEF8] rounded-lg shrink-0 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {renderSidebarNav(sidebarCollapsed)}

        <div className="p-2.5 border-t border-[#E9D8EE] space-y-1">
          <PWAInstallButton compact={sidebarCollapsed} fullWidth />
          <button
            type="button"
            title={sidebarCollapsed ? 'Privacy Policy' : undefined}
            onClick={() => setPrivacyPolicyOpen(true)}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } min-h-[38px] py-2 rounded-xl text-xs font-medium text-[#524B5E] hover:bg-[#F4EEF8] hover:text-[#8C1D7D] transition-colors whitespace-nowrap`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#8E849D]" />
            {!sidebarCollapsed && <span>Privacy Policy</span>}
          </button>
          <button
            type="button"
            title={sidebarCollapsed ? 'Back to Public Landing' : undefined}
            onClick={() => setViewMode('landing')}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } min-h-[38px] py-2 rounded-xl text-xs font-medium text-[#524B5E] hover:bg-[#F4EEF8] hover:text-[#8C1D7D] transition-colors whitespace-nowrap`}
          >
            <Home className="w-4 h-4 shrink-0 text-[#8E849D]" />
            {!sidebarCollapsed && <span>Back to Landing Page</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1E1B24]/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[84vw] bg-white h-full flex flex-col shadow-xl z-10">
            <div className="h-16 px-4 border-b border-[#E9D8EE] flex items-center justify-between">
              <BrandLogo size="sm" />
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#524B5E] hover:text-[#1E1B24] rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav(false, () => setMobileNavOpen(false))}
            <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-[#E9D8EE] space-y-1.5">
              <PWAInstallButton fullWidth />
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setPrivacyPolicyOpen(true);
                }}
                className="w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#F4EEF8] hover:text-[#8C1D7D] rounded-xl"
              >
                <ShieldCheck className="w-4 h-4 text-[#8E849D]" />
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setViewMode('landing');
                }}
                className="w-full min-h-[42px] flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#F4EEF8] hover:text-[#8C1D7D] rounded-xl"
              >
                <Home className="w-4 h-4 text-[#8E849D]" />
                Back to Landing Page
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[268px]'
        }`}
      >
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-[#E9D8EE] shadow-xs shadow-[#8C1D7D]/[0.03] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2.5 sm:gap-4">
          {/* Left: Mobile menu + mobile logo + Global Search */}
          <div className="flex items-center gap-2 sm:gap-3 flex-1 max-w-lg min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center text-[#524B5E] hover:text-[#1E1B24] hover:bg-[#FAF7FC] rounded-xl transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="lg:hidden shrink-0"
              aria-label="Superior Learning Hub Home"
            >
              <BrandLogo compact size="sm" />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#8E849D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => {
                  closePopovers();
                  setSearchFocused(true);
                }}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search notes, courses, or @usernames..."
                aria-label="Global search for notes or usernames"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:bg-white focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
              />

              {/* Live Global Search Results Dropdown */}
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white border border-[#E9D8EE] rounded-2xl shadow-lg shadow-[#8C1D7D]/[0.08] overflow-hidden z-40">
                  {searchResults.matchedPeers.length === 0 &&
                  searchResults.matchedNotes.length === 0 ? (
                    <p className="p-4 text-xs text-[#787086]">
                      No notes or @usernames found for &ldquo;{globalSearch}&rdquo;.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F1E6F5]">
                      {searchResults.matchedPeers.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-semibold text-[#787086]">
                            Students (@username)
                          </p>
                          {searchResults.matchedPeers.map((peer) => (
                            <button
                              key={peer.id}
                              type="button"
                              onMouseDown={() => {
                                handleMessagePeerByUsername(peer.username);
                                setGlobalSearch('');
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FAF7FC] flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-[#1E1B24]">{peer.fullName}</span>
                              <span className="font-mono text-[#8C1D7D]">{peer.username}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.matchedNotes.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-semibold text-[#787086]">
                            Lecture Notes
                          </p>
                          {searchResults.matchedNotes.map((note) => (
                            <button
                              key={note.id}
                              type="button"
                              onMouseDown={() => {
                                setFocusedNoteId(note.id);
                                setActiveTab('library');
                                setGlobalSearch('');
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FAF7FC] block"
                            >
                              <p className="text-xs font-medium text-[#1E1B24] truncate">
                                {note.title}
                              </p>
                              <p className="text-[11px] text-[#787086]">{note.course}</p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls: Quick Create, Notifications, Pro Plan, Profile Menu */}
          <div className="flex items-center gap-2 shrink-0 relative">
            {/* Quick Create Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !quickCreateOpen;
                  closePopovers();
                  setQuickCreateOpen(next);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Create</span>
              </button>

              {quickCreateOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white border border-[#E9D8EE] rounded-2xl shadow-lg shadow-[#8C1D7D]/[0.08] p-1.5 z-40">
                  {[
                    { label: 'New Lecture Note', tab: 'library' as NavTab },
                    { label: 'Schedule Study Task', tab: 'planner' as NavTab },
                    { label: 'Ask AI Assistant', tab: 'ai-assistant' as NavTab },
                    { label: 'Generate Practice Quiz', tab: 'quiz' as NavTab },
                    { label: 'Start Study Meet', tab: 'meet' as NavTab },
                    { label: 'Post Community Question', tab: 'community' as NavTab },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.tab);
                        setQuickCreateOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#F4EEF8] hover:text-[#8C1D7D] rounded-xl transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  const next = !notificationsOpen;
                  closePopovers();
                  setNotificationsOpen(next);
                }}
                className="relative p-2 text-[#524B5E] hover:text-[#1E1B24] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-all duration-150"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#8C1D7D] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-[#E9D8EE] rounded-2xl shadow-lg shadow-[#8C1D7D]/[0.08] overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#F1E6F5] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1E1B24]">Notifications</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                      }
                      className="text-[11px] font-medium text-[#8C1D7D] hover:text-[#7A186D]"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-[#F1E6F5] max-h-72 overflow-y-auto">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifications((prev) =>
                            prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                          );
                          setActiveTab(n.targetTab);
                          setNotificationsOpen(false);
                        }}
                        className={`w-full text-left p-3.5 hover:bg-[#FAF7FC] transition-colors block ${
                          !n.read ? 'bg-[#F4EEF8]/55' : ''
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#1E1B24] leading-snug">
                          {n.title}
                        </p>
                        <p className="text-[11px] text-[#524B5E] mt-1">{n.detail}</p>
                        <p className="text-[10px] text-[#787086] mt-1 tabular-nums">{n.time}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !profileMenuOpen;
                  closePopovers();
                  setProfileMenuOpen(next);
                }}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl border border-transparent hover:border-[#E9D8EE] hover:bg-[#FAF7FC] transition-all duration-150"
              >
                <Avatar src={profile.avatar} name={profile.fullName} size="sm" />
                <span className="hidden sm:inline text-xs font-mono font-medium text-[#524B5E] whitespace-nowrap">
                  {profile.username}
                </span>
                {isAdmin && (
                  <span className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-md bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] whitespace-nowrap">
                    Admin
                  </span>
                )}
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E9D8EE] rounded-2xl shadow-lg shadow-[#8C1D7D]/[0.08] p-1.5 z-40">
                  <div className="px-3 py-2 border-b border-[#F1E6F5] mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1E1B24] truncate">
                        {profile.fullName}
                      </p>
                      {isAdmin && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-md bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] shrink-0">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-[#8C1D7D] truncate">
                      {profile.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#FAF7FC] hover:text-[#1E1B24] rounded-xl flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-[#8E849D]" />
                    My Profile & Badges
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('admin');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-[#8C1D7D] hover:bg-[#F4EEF8] rounded-xl flex items-center gap-2"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#8C1D7D]" />
                      Admin Panel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyPolicyOpen(true);
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#FAF7FC] hover:text-[#1E1B24] rounded-xl flex items-center gap-2"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#8E849D]" />
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthInitialMode('signup');
                      setViewMode('auth');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#524B5E] hover:bg-[#FAF7FC] hover:text-[#1E1B24] rounded-xl flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#8E849D]" />
                    Switch / Register @username
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      if (isSupabaseAuthenticated) {
                        void signOutStudent();
                      }
                      setViewMode('landing');
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 mt-1 border-t border-[#F1E6F5] pt-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out to Landing
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Active Dashboard Module */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 min-w-0">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'overview' && (
              <OverviewView
                profile={profile}
                notes={notes}
                tasks={tasks}
                peers={peers}
                activities={activities}
                announcements={announcements}
                isAdmin={isAdmin}
                onToggleTask={handleToggleTask}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'library' && (
              <AcademicHubView
                notes={notes}
                resources={resources}
                initialSelectedNoteId={focusedNoteId}
                onAddNote={handleAddNote}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onToggleNoteBookmark={handleToggleNoteBookmark}
                onToggleResourceBookmark={handleToggleResourceBookmark}
              />
            )}

            {activeTab === 'ai-assistant' && <AIAssistantView onSaveToNotes={handleAddNote} />}

            {activeTab === 'planner' && (
              <StudyPlannerView
                tasks={tasks}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onUpdatePriority={handleUpdateTaskPriority}
                onDeleteTask={handleDeleteTask}
              />
            )}

            {activeTab === 'quiz' && <QuizCornerView onQuizComplete={handleQuizComplete} />}

            {activeTab === 'chat' && (
              <ChatHubView
                currentUser={profile}
                peers={peers}
                initialPeerUsername={focusedChatUsername}
                isSupabaseAuthenticated={isSupabaseAuthenticated}
                onSendMessage={handleSendMessage}
                onMarkRead={handleMarkPeerRead}
                onAddPeer={handleAddPeerContact}
                onStartStudyMeet={handleStartStudyMeetFromChat}
                onJoinStudyMeet={handleJoinStudyMeet}
              />
            )}

            {activeTab === 'meet' && (
              <StudyMeetView
                currentUser={profile}
                peers={peers}
                initialRoomCode={pendingMeetCode}
                initialTopic={pendingMeetTopic}
                onClearInitialRoom={() => {
                  setPendingMeetCode(null);
                  setPendingMeetTopic('');
                  try {
                    const url = new URL(window.location.href);
                    if (url.searchParams.has('meet')) {
                      url.searchParams.delete('meet');
                      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
                    }
                  } catch {
                    // Ignore history API restrictions
                  }
                }}
                onSendMeetLinkInChat={handleSendMessage}
                onNavigateToChatWithPeer={handleMessagePeerByUsername}
              />
            )}

            {activeTab === 'community' && (
              <CommunityView
                currentUser={profile}
                posts={posts}
                exchangeItems={exchangeItems}
                onCreatePost={handleCreatePost}
                onToggleUpvote={handleToggleUpvote}
                onAddReply={handleAddReply}
                onCreateExchangeItem={handleCreateExchangeItem}
                onToggleClaimExchangeItem={handleToggleClaimExchangeItem}
                onMessagePeer={handleMessagePeerByUsername}
              />
            )}

            {activeTab === 'opportunities' && (
              <OpportunitiesView
                currentUser={profile}
                opportunities={opportunities}
                lostFoundItems={lostFoundItems}
                onToggleSaveOpportunity={handleToggleSaveOpp}
                onToggleRegisterOpportunity={handleToggleRegisterOpp}
                onAddLostFound={handleAddLostFound}
                onUpdateLostFoundStatus={handleUpdateLostFoundStatus}
                onMessagePeer={handleMessagePeerByUsername}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                profile={profile}
                badges={badges}
                isAdmin={isAdmin}
                onUpdateProfile={handleUpdateProfile}
                onUploadAvatar={handleUploadAvatar}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}

            {activeTab === 'admin' && (
              <AdminPanelView
                currentUser={profile}
                isSupabaseAuthenticated={isSupabaseAuthenticated}
                isAdmin={isAdmin}
                adminUsers={adminUsers}
                activeConversationsCount={peers.length}
                totalMessagesCount={totalChatMessagesCount}
                quizzesCompleted={profile.quizzesCompleted}
                notesCount={notes.length}
                announcements={announcements}
                flaggedPosts={posts.filter((p) => p.flagged)}
                lostFoundItems={lostFoundItems}
                feedbackList={feedbackList}
                onPublishAnnouncement={handlePublishAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
                onToggleUserStatus={handleToggleUserStatus}
                onRemoveTestUser={handleRemoveTestUser}
                onResetTestData={handleResetTestData}
                onModeratePost={handleModeratePost}
                onUpdateLostFoundStatus={handleUpdateLostFoundStatus}
                onToggleFeedbackStatus={handleToggleFeedbackStatus}
                onReturnToOverview={() => setActiveTab('overview')}
              />
            )}
          </motion.div>
        </main>
      </div>

      <PrivacyPolicyModal
        open={privacyPolicyOpen}
        onClose={handleClosePrivacyPolicy}
      />
      <OfflineIndicator />
    </div>
  );
}
