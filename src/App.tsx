import { useCallback, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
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
  X,
} from 'lucide-react';
import { AcademicHubView } from './components/AcademicHubView';
import { AdminPanelView } from './components/AdminPanelView';
import { AIAssistantView } from './components/AIAssistantView';
import { AuthView } from './components/AuthView';
import { Avatar } from './components/Avatar';
import { BrandLogo } from './components/BrandLogo';
import { ChatHubView } from './components/ChatHubView';
import { CommunityView } from './components/CommunityView';
import { LandingPage } from './components/LandingPage';
import { OpportunitiesView } from './components/OpportunitiesView';
import { OverviewView } from './components/OverviewView';
import { ProfileView } from './components/ProfileView';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { QuizCornerView } from './components/QuizCornerView';
import { StudyPlannerView } from './components/StudyPlannerView';
import {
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
      { id: 'chat', label: 'Student Chat & Calls', icon: MessageCircle },
      { id: 'community', label: 'Community & Exchange', icon: Users },
      { id: 'opportunities', label: 'Events & Lost/Found', icon: Compass },
    ],
  },
  {
    category: 'Account & Admin',
    items: [
      { id: 'profile', label: 'Profile, Badges & Pro', icon: Award },
      { id: 'admin', label: 'Admin Management', icon: ShieldCheck },
    ],
  },
];

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('signup');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Top Bar interactive popovers
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [showProModal, setShowProModal] = useState(false);

  // Cross-module focus targets
  const [focusedChatUsername, setFocusedChatUsername] = useState<string | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);

  // Domain State
  const [profile, setProfile] = useState<StudentProfile>(INITIAL_PROFILE);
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
    (peerId: string, text: string, attachment?: ChatAttachment) => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
                timestamp: now,
                attachment,
              },
            ],
          };
        })
      );
    },
    [profile.username]
  );

  const handleMarkPeerRead = useCallback((peerId: string) => {
    setPeers((prev) => prev.map((p) => (p.id === peerId ? { ...p, unreadCount: 0 } : p)));
  }, []);

  const handleMessagePeerByUsername = useCallback((username: string) => {
    setFocusedChatUsername(username);
    setActiveTab('chat');
  }, []);

  const handleCreatePost = useCallback(
    (title: string, subject: string, body: string) => {
      const newPost: CommunityPost = {
        id: `post-${Date.now()}`,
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
    },
    [profile, pushActivity]
  );

  const handleToggleUpvote = useCallback((postId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextUpvoted = !p.upvotedByMe;
        return {
          ...p,
          upvotedByMe: nextUpvoted,
          upvotes: nextUpvoted ? p.upvotes + 1 : Math.max(0, p.upvotes - 1),
        };
      })
    );
  }, []);

  const handleAddReply = useCallback(
    (postId: string, text: string) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          return {
            ...p,
            replies: [
              ...p.replies,
              {
                id: `rep-${Date.now()}`,
                authorName: profile.fullName,
                authorUsername: profile.username,
                text,
                createdAt: 'Just now',
              },
            ],
          };
        })
      );
    },
    [profile]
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

  const handleAddLostFound = useCallback((item: Omit<LostFoundItem, 'id' | 'reportedAt'>) => {
    setLostFoundItems((prev) => [
      { ...item, id: `lf-${Date.now()}`, reportedAt: 'Just now' },
      ...prev,
    ]);
  }, []);

  const handleUpdateLostFoundStatus = useCallback((id: string, status: LostFoundStatus) => {
    setLostFoundItems((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
  }, []);

  const handleUpdateProfile = useCallback((patch: Partial<StudentProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSubmitFeedback = useCallback(
    (
      item: Omit<FeedbackSubmission, 'id' | 'createdAt' | 'status' | 'senderName' | 'senderUsername'>
    ) => {
      setFeedbackList((prev) => [
        {
          ...item,
          id: `fb-${Date.now()}`,
          senderName: profile.fullName,
          senderUsername: profile.username,
          createdAt: 'Just now',
          status: 'Open',
        },
        ...prev,
      ]);
    },
    [profile]
  );

  const handleLandingContactSubmit = useCallback(
    (payload: { name: string; email: string; subject: string; message: string }) => {
      setFeedbackList((prev) => [
        {
          id: `fb-${Date.now()}`,
          senderName: payload.name,
          senderUsername: payload.email,
          category: 'Contact Inquiry',
          subject: payload.subject,
          message: payload.message,
          rating: 5,
          createdAt: 'Just now',
          status: 'Open',
        },
        ...prev,
      ]);
    },
    []
  );

  const handleToggleUserStatus = useCallback((userId: string) => {
    setAdminUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, status: u.status === 'Active' ? 'Suspended' : 'Active' } : u
      )
    );
  }, []);

  const handleModeratePost = useCallback((postId: string, action: 'approve' | 'remove') => {
    if (action === 'remove') {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } else {
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, flagged: false, flagReason: undefined } : p))
      );
    }
  }, []);

  const handleToggleFeedbackStatus = useCallback((feedbackId: string) => {
    setFeedbackList((prev) =>
      prev.map((f) =>
        f.id === feedbackId ? { ...f, status: f.status === 'Open' ? 'Resolved' : 'Open' } : f
      )
    );
  }, []);

  // VIEW 1: PUBLIC LANDING FRONT PAGE
  if (viewMode === 'landing') {
    return (
      <LandingPage
        opportunities={opportunities}
        onOpenAuth={(mode) => {
          setAuthInitialMode(mode);
          setViewMode('auth');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onLaunchDemo={(targetTab = 'overview') => {
          setActiveTab(targetTab);
          setViewMode('dashboard');
          window.scrollTo({ top: 0 });
        }}
        onSubmitContact={handleLandingContactSubmit}
      />
    );
  }

  // VIEW 2: AUTHENTICATION SCREEN (WITH SPECIAL USERNAME)
  if (viewMode === 'auth') {
    return (
      <AuthView
        initialMode={authInitialMode}
        currentUser={profile}
        onCompleteAuth={(updated) => {
          setProfile((prev) => ({ ...prev, ...updated }));
          if (updated.username && updated.fullName) {
            setAdminUsers((prev) => [
              {
                id: `u-${Date.now()}`,
                fullName: updated.fullName!,
                username: updated.username!,
                university: updated.university || 'Superior University',
                email: updated.email || profile.email,
                major: updated.university || 'Undergraduate',
                role: 'Student',
                status: 'Active',
                joinedAt: 'Just now',
              },
              ...prev,
            ]);
          }
          setActiveTab('overview');
          setViewMode('dashboard');
        }}
        onLaunchDemo={() => {
          setActiveTab('overview');
          setViewMode('dashboard');
        }}
        onReturnToLanding={() => setViewMode('landing')}
      />
    );
  }

  // VIEW 3: ULTRA-PROFESSIONAL STUDENT DASHBOARD
  const renderSidebarNav = (collapsed: boolean, onItemClick?: () => void) => (
    <nav aria-label="Dashboard navigation" className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto">
      {SIDEBAR_GROUPS.map((group) => (
        <div key={group.category} className="space-y-1">
          {!collapsed && (
            <p className="px-3 text-[11px] font-semibold text-slate-400 tracking-wide">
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
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  closePopovers();
                  onItemClick?.();
                }}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50 text-[#4338CA]'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#4338CA]' : 'text-slate-400'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.id === 'chat' && totalUnreadMessages > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-[#4338CA] text-white rounded-md tabular-nums shrink-0">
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
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Collapsible Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col bg-white border-r border-[#E2E8F0] fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="min-w-0 overflow-hidden"
          >
            <BrandLogo compact={sidebarCollapsed} />
          </button>
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg shrink-0"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderSidebarNav(sidebarCollapsed)}

        <div className="p-2.5 border-t border-[#E2E8F0] space-y-1">
          <button
            type="button"
            title={sidebarCollapsed ? 'Back to Public Landing' : undefined}
            onClick={() => setViewMode('landing')}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap`}
          >
            <Home className="w-4 h-4 shrink-0 text-slate-400" />
            {!sidebarCollapsed && <span>Back to Landing Page</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[84vw] bg-white h-full flex flex-col shadow-xl z-10">
            <div className="h-16 px-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <BrandLogo />
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav(false, () => setMobileNavOpen(false))}
            <div className="p-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setViewMode('landing');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                <Home className="w-4 h-4 text-slate-400" />
                Back to Landing Page
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Mobile menu + Global Search */}
          <div className="flex items-center gap-3 flex-1 max-w-lg min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:bg-white focus:outline-none"
              />

              {/* Live Global Search Results Dropdown */}
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden z-40">
                  {searchResults.matchedPeers.length === 0 &&
                  searchResults.matchedNotes.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      No notes or @usernames found for &ldquo;{globalSearch}&rdquo;.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {searchResults.matchedPeers.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-semibold text-slate-400">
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
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-slate-900">{peer.fullName}</span>
                              <span className="font-mono text-[#4338CA]">{peer.username}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.matchedNotes.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-semibold text-slate-400">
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
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 block"
                            >
                              <p className="text-xs font-medium text-slate-900 truncate">
                                {note.title}
                              </p>
                              <p className="text-[11px] text-slate-500">{note.course}</p>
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Create</span>
              </button>

              {quickCreateOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white border border-[#E2E8F0] rounded-xl shadow-xl p-1.5 z-40">
                  {[
                    { label: 'New Lecture Note', tab: 'library' as NavTab },
                    { label: 'Schedule Study Task', tab: 'planner' as NavTab },
                    { label: 'Ask AI Assistant', tab: 'ai-assistant' as NavTab },
                    { label: 'Generate Practice Quiz', tab: 'quiz' as NavTab },
                    { label: 'Post Community Question', tab: 'community' as NavTab },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.tab);
                        setQuickCreateOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-[#4338CA] rounded-lg transition-colors"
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
                className="relative p-2 text-slate-600 hover:text-slate-900 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#4338CA] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Notifications</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                      }
                      className="text-[11px] font-medium text-[#4338CA] hover:text-indigo-800"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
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
                        className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors block ${
                          !n.read ? 'bg-indigo-50/40' : ''
                        }`}
                      >
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {n.title}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">{n.detail}</p>
                        <p className="text-[10px] text-slate-400 mt-1 tabular-nums">{n.time}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pro Plan Trigger */}
            <button
              type="button"
              onClick={() => {
                closePopovers();
                setShowProModal(true);
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-indigo-200 bg-indigo-50 text-[#4338CA] hover:bg-indigo-100 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              {profile.plan === 'Superior Pro' ? 'Superior Pro' : 'Upgrade Pro'}
            </button>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !profileMenuOpen;
                  closePopovers();
                  setProfileMenuOpen(next);
                }}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-lg border border-transparent hover:border-[#E2E8F0] hover:bg-slate-50 transition-colors"
              >
                <Avatar src={profile.avatar} name={profile.fullName} size="sm" />
                <span className="hidden sm:inline text-xs font-mono font-medium text-slate-700 whitespace-nowrap">
                  {profile.username}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E2E8F0] rounded-xl shadow-xl p-1.5 z-40">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {profile.fullName}
                    </p>
                    <p className="text-[11px] font-mono text-[#4338CA] truncate">
                      {profile.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    My Profile & Badges
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProModal(true);
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                    Pro Membership
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthInitialMode('signup');
                      setViewMode('auth');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                    Switch / Register @username
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('landing');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-2 mt-1 border-t border-slate-100 pt-2"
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
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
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
                onSendMessage={handleSendMessage}
                onMarkRead={handleMarkPeerRead}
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
                onUpdateProfile={handleUpdateProfile}
                onOpenProModal={() => setShowProModal(true)}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}

            {activeTab === 'admin' && (
              <AdminPanelView
                adminUsers={adminUsers}
                flaggedPosts={posts.filter((p) => p.flagged)}
                lostFoundItems={lostFoundItems}
                feedbackList={feedbackList}
                onToggleUserStatus={handleToggleUserStatus}
                onModeratePost={handleModeratePost}
                onUpdateLostFoundStatus={handleUpdateLostFoundStatus}
                onToggleFeedbackStatus={handleToggleFeedbackStatus}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Pro Membership Modal */}
      {showProModal && (
        <ProUpgradeModal
          profile={profile}
          onActivatePro={() => handleUpdateProfile({ plan: 'Superior Pro' })}
          onClose={() => setShowProModal(false)}
        />
      )}
    </div>
  );
}
