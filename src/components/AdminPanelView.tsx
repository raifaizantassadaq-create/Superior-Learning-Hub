import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Megaphone,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { isDesignatedAdmin } from '../lib/adminAccess';
import type {
  AdminUserRecord,
  CampusAnnouncement,
  CommunityPost,
  FeedbackSubmission,
  LostFoundItem,
  LostFoundStatus,
  StudentProfile,
} from '../types';

interface AdminPanelViewProps {
  currentUser: StudentProfile;
  isSupabaseAuthenticated?: boolean;
  isAdmin: boolean;
  adminUsers: AdminUserRecord[];
  activeConversationsCount: number;
  totalMessagesCount: number;
  quizzesCompleted: number;
  notesCount: number;
  announcements: CampusAnnouncement[];
  flaggedPosts: CommunityPost[];
  lostFoundItems: LostFoundItem[];
  feedbackList: FeedbackSubmission[];
  onPublishAnnouncement: (
    payload: Omit<CampusAnnouncement, 'id' | 'authorUsername' | 'updatedAt'>
  ) => Promise<void> | void;
  onDeleteAnnouncement: (announcementId: string) => Promise<void> | void;
  onToggleUserStatus: (userId: string) => void;
  onRemoveTestUser: (userId: string) => void;
  onResetTestData: () => void;
  onModeratePost: (postId: string, action: 'approve' | 'remove') => void;
  onUpdateLostFoundStatus: (itemId: string, status: LostFoundStatus) => void;
  onToggleFeedbackStatus: (feedbackId: string) => void;
  onReturnToOverview: () => void;
}

export function AdminPanelView({
  currentUser,
  isSupabaseAuthenticated = false,
  isAdmin,
  adminUsers,
  activeConversationsCount,
  totalMessagesCount,
  quizzesCompleted,
  notesCount,
  announcements,
  flaggedPosts,
  lostFoundItems,
  feedbackList,
  onPublishAnnouncement,
  onDeleteAnnouncement,
  onToggleUserStatus,
  onRemoveTestUser,
  onResetTestData,
  onModeratePost,
  onUpdateLostFoundStatus,
  onToggleFeedbackStatus,
  onReturnToOverview,
}: AdminPanelViewProps) {
  const [section, setSection] = useState<'users' | 'moderation' | 'lost-found' | 'inbox'>('users');
  const [userSearch, setUserSearch] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeCategory, setNoticeCategory] =
    useState<CampusAnnouncement['category']>('General Notice');
  const [publishingNotice, setPublishingNotice] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);
  const [noticeSavedFlash, setNoticeSavedFlash] = useState<string | null>(null);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const normalizedUsers = useMemo(() => {
    const mapped = adminUsers.map((u) => {
      const userIsAdmin = isDesignatedAdmin({ username: u.username, email: u.email });
      return {
        ...u,
        role: (userIsAdmin ? 'Admin' : 'Student') as AdminUserRecord['role'],
      };
    });

    const hasCurrentAdmin = mapped.some(
      (u) =>
        (currentUser.id && u.id === currentUser.id) ||
        u.username.toLowerCase() === currentUser.username.toLowerCase() ||
        (currentUser.email && u.email.toLowerCase() === currentUser.email.toLowerCase())
    );

    if (isAdmin && !hasCurrentAdmin) {
      mapped.unshift({
        id: currentUser.id || 'admin-primary',
        fullName: currentUser.fullName,
        username: currentUser.username,
        university: currentUser.university,
        email: currentUser.email,
        major: currentUser.major || 'Software Engineering',
        role: 'Admin',
        status: 'Active',
        joinedAt: 'Active Session',
      });
    }

    return mapped;
  }, [adminUsers, currentUser, isAdmin]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return normalizedUsers;
    return normalizedUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.major.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.status.toLowerCase().includes(q)
    );
  }, [normalizedUsers, userSearch]);

  // Strict Non-Admin Access Guard
  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24] tracking-tight">
            Admin Panel
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Campus administration, user oversight, and announcement controls are restricted to
            designated administrator accounts.
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] p-8 sm:p-10 text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
              Administrator Access Required
            </h2>
            <p className="text-sm text-[#524B5E] leading-relaxed">
              You are currently signed in as{' '}
              <span className="font-mono text-[#8C1D7D]">{currentUser.username}</span> with the{' '}
              <span className="font-mono text-[#1E1B24]">student</span> role. Only authorized
              Superior Learning Hub administrators can access this panel.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onReturnToOverview}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Dashboard Overview
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeUsersCount = normalizedUsers.filter((u) => u.status === 'Active').length;
  const studentOnlyCount = normalizedUsers.filter((u) => u.role !== 'Admin').length;

  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = noticeTitle.trim();
    const trimmedMessage = noticeMessage.trim();
    if (!trimmedTitle || !trimmedMessage || publishingNotice) return;

    setNoticeError(null);
    setNoticeSavedFlash(null);
    setPublishingNotice(true);
    try {
      await onPublishAnnouncement({
        title: trimmedTitle,
        message: trimmedMessage,
        category: noticeCategory,
      });
      setNoticeTitle('');
      setNoticeMessage('');
      setNoticeCategory('General Notice');
      setNoticeSavedFlash('Announcement published to all student dashboards.');
      window.setTimeout(() => setNoticeSavedFlash(null), 3500);
    } catch (err) {
      setNoticeError(
        err instanceof Error ? err.message : 'Unable to publish announcement right now.'
      );
    } finally {
      setPublishingNotice(false);
    }
  };

  const handleConfirmDeleteAnnouncement = async (announcementId: string) => {
    if (deletingNoticeId) return;
    setNoticeError(null);
    setNoticeSavedFlash(null);
    setDeletingNoticeId(announcementId);
    try {
      await onDeleteAnnouncement(announcementId);
      setConfirmDeleteId(null);
      setNoticeSavedFlash('Announcement deleted for all students.');
      window.setTimeout(() => setNoticeSavedFlash(null), 3500);
    } catch (err) {
      setNoticeError(
        err instanceof Error ? err.message : 'Unable to delete announcement right now.'
      );
    } finally {
      setDeletingNoticeId(null);
    }
  };

  const handleConfirmReset = () => {
    onResetTestData();
    setConfirmResetOpen(false);
    setNoticeError(null);
    setNoticeSavedFlash('Local demo data restored to clean presentation state.');
    window.setTimeout(() => setNoticeSavedFlash(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24] tracking-tight">
              Admin Panel
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide rounded-lg bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </span>
          </div>
          <p className="text-sm text-[#787086] mt-1">
            Signed in as <span className="font-mono text-[#8C1D7D]">{currentUser.username}</span> ·
            Manage registered accounts, publish campus announcements, and oversee hub activity.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] shadow-2xs transition-all duration-150 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#8C1D7D]" />
              Reset Test Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E9D8EE] shadow-xs">
              <span className="text-xs text-[#524B5E] whitespace-nowrap">Reset demo items?</span>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-2.5 py-1 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-lg transition-colors whitespace-nowrap"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-2 py-1 text-xs font-medium text-[#524B5E] hover:text-[#1E1B24] rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary Metric Cards */}
      <section aria-label="Admin overview metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.04] hover:border-[#8C1D7D]/40 transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Total Students</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {normalizedUsers.length}
          </p>
          <p className="text-xs text-emerald-700 mt-1.5 tabular-nums">
            {activeUsersCount} active · {studentOnlyCount} student accounts
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.04] hover:border-[#8C1D7D]/40 transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Active Conversations</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {activeConversationsCount} Threads
          </p>
          <p className="text-xs text-[#787086] mt-1.5 tabular-nums">
            {totalMessagesCount} messages · Realtime & WebRTC ready
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.04] hover:border-[#8C1D7D]/40 transition-all duration-150">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#787086]">Quiz & AI Study Hub</p>
            <Sparkles className="w-4 h-4 text-[#8C1D7D] shrink-0" />
          </div>
          <p className="font-display text-2xl font-bold text-emerald-700 tracking-tight mt-2">
            Operational
          </p>
          <p className="text-xs text-[#787086] mt-1.5 tabular-nums">
            {quizzesCompleted} quizzes completed · {notesCount} study notes
          </p>
        </div>
      </section>

      {/* Campus Announcements Publisher & Management List */}
      <section
        aria-label="Campus announcements management"
        className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#1E1B24]">
                Campus Announcements
              </h2>
              <p className="text-xs text-[#787086] mt-0.5">
                Publish new campus-wide notices or remove announcements from every student&apos;s
                dashboard immediately.
              </p>
            </div>
          </div>

          <span className="text-xs text-[#787086] tabular-nums shrink-0">
            {announcements.length} {announcements.length === 1 ? 'active notice' : 'active notices'}
          </span>
        </div>

        {noticeSavedFlash && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{noticeSavedFlash}</span>
          </div>
        )}

        {noticeError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{noticeError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handlePublishAnnouncement(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-8">
              <label
                htmlFor="campus-notice-title"
                className="block text-xs font-medium text-[#524B5E] mb-1.5"
              >
                Announcement Headline
              </label>
              <input
                id="campus-notice-title"
                type="text"
                required
                maxLength={120}
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="e.g., Midterm Week Study Hall & AI Practice Quiz Hours"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="campus-notice-category"
                className="block text-xs font-medium text-[#524B5E] mb-1.5"
              >
                Notice Category
              </label>
              <select
                id="campus-notice-category"
                value={noticeCategory}
                onChange={(e) =>
                  setNoticeCategory(e.target.value as CampusAnnouncement['category'])
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] focus:bg-white focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
              >
                <option value="General Notice">General Notice</option>
                <option value="Exam Update">Exam Update</option>
                <option value="Campus Event">Campus Event</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="campus-notice-body"
              className="block text-xs font-medium text-[#524B5E] mb-1.5"
            >
              Announcement Message
            </label>
            <textarea
              id="campus-notice-body"
              rows={2}
              required
              maxLength={420}
              value={noticeMessage}
              onChange={(e) => setNoticeMessage(e.target.value)}
              placeholder="Write a concise update for students across Superior Learning Hub..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none resize-none transition-all duration-150"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#787086]">
              Visible immediately on every student&apos;s dashboard as posted by{' '}
              <span className="font-mono text-[#8C1D7D]">{currentUser.username}</span>.
            </p>
            <button
              type="submit"
              disabled={publishingNotice || !noticeTitle.trim() || !noticeMessage.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-50 rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
            >
              {publishingNotice ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              {publishingNotice ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </div>
        </form>

        {/* Published Announcements Management List */}
        <div className="pt-4 border-t border-[#F1E6F5] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#787086]">
              Published Announcements
            </h3>
          </div>

          {announcements.length === 0 ? (
            <div className="rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80 px-4 py-5 text-center">
              <p className="text-xs font-medium text-[#524B5E]">
                No announcements currently published.
              </p>
              <p className="text-[11px] text-[#787086] mt-0.5">
                Publish a notice above to display it on every student&apos;s dashboard.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {announcements.map((item) => {
                const isConfirming = confirmDeleteId === item.id;
                const isDeleting = deletingNoticeId === item.id;

                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#FAF7FC] border border-[#E9D8EE] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-[#8C1D7D]">{item.category}</span>
                        <span className="text-[#8E849D]">·</span>
                        <span className="font-mono text-[#787086]">{item.authorUsername}</span>
                        <span className="text-[#8E849D]">·</span>
                        <span className="text-[#8E849D] tabular-nums">{item.updatedAt}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-[#1E1B24]">{item.title}</h4>
                      <p className="text-xs text-[#524B5E] leading-relaxed">{item.message}</p>
                    </div>

                    <div className="shrink-0 flex items-center justify-end gap-2 self-end sm:self-start">
                      {!isConfirming ? (
                        <button
                          type="button"
                          disabled={Boolean(deletingNoticeId)}
                          onClick={() => {
                            setNoticeError(null);
                            setConfirmDeleteId(item.id);
                          }}
                          aria-label={`Delete announcement ${item.title}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 hover:border-red-300 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      ) : (
                        <div
                          role="alertdialog"
                          aria-label="Confirm delete announcement"
                          className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-white border border-red-200 shadow-xs"
                        >
                          <span className="text-xs font-medium text-red-800">
                            Delete this announcement for all students?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleConfirmDeleteAnnouncement(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              {isDeleting ? 'Deleting...' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 text-xs font-medium text-[#524B5E] hover:text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-lg transition-colors whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Management Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] border border-[#E9D8EE]/80 rounded-xl overflow-x-auto max-w-full">
          {(
            [
              { id: 'users', label: `Registered Users (${normalizedUsers.length})` },
              { id: 'moderation', label: `Moderation (${flaggedPosts.length})` },
              { id: 'lost-found', label: `Lost & Found (${lostFoundItems.length})` },
              { id: 'inbox', label: `Feedback Inbox (${feedbackList.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-1.5 text-xs rounded-lg transition-all duration-150 whitespace-nowrap tabular-nums shrink-0 ${
                section === tab.id
                  ? 'bg-white text-[#8C1D7D] font-semibold ring-1 ring-[#E9D8EE]/80 shadow-xs'
                  : 'font-medium text-[#524B5E] hover:text-[#1E1B24]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {section === 'users' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#8E849D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter users, @username..."
              aria-label="Filter registered users"
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:ring-2 focus:ring-[#8C1D7D]/15 focus:outline-none transition-all duration-150"
            />
          </div>
        )}
      </div>

      {/* Section 1: Registered Users */}
      {section === 'users' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E9D8EE] text-xs text-[#787086] bg-[#FAF7FC]">
                  <th className="py-3 px-4 font-medium">Name</th>
                  <th className="py-3 px-4 font-medium">@username</th>
                  <th className="py-3 px-4 font-medium">Department</th>
                  <th className="py-3 px-4 font-medium">Email & Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1E6F5] text-sm">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-xs text-[#787086]">
                      No registered users match &ldquo;{userSearch}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isProtectedAdmin =
                      u.role === 'Admin' ||
                      isDesignatedAdmin({ username: u.username, email: u.email });
                    const isLocalTestRow =
                      !isProtectedAdmin &&
                      (!isSupabaseAuthenticated || u.id.startsWith('u-') || u.id.startsWith('demo-'));

                    return (
                      <tr key={u.id} className="hover:bg-[#FAF7FC]/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-[#1E1B24]">{u.fullName}</p>
                            {isProtectedAdmin && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-md bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D]">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#8E849D] mt-0.5 tabular-nums">
                            {u.role} · Joined {u.joinedAt}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#8C1D7D]">
                          {u.username}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#524B5E]">
                          <p className="font-medium text-[#1E1B24]">{u.major}</p>
                          <p className="text-[11px] text-[#787086]">{u.university}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <p className="text-[#524B5E]">{u.email || 'University account'}</p>
                          <p
                            className={`mt-0.5 font-medium ${
                              u.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {u.status}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isProtectedAdmin ? (
                            <span className="text-xs font-medium text-[#8E849D]">
                              Protected Admin
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => onToggleUserStatus(u.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-all duration-150 whitespace-nowrap"
                              >
                                {u.status === 'Active' ? (
                                  <>
                                    <UserX className="w-3.5 h-3.5 text-red-600" />
                                    Suspend
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    Restore
                                  </>
                                )}
                              </button>
                              {isLocalTestRow && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveTestUser(u.id)}
                                  title="Remove local test entry"
                                  aria-label={`Remove test user ${u.username}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50/70 border border-red-200 rounded-xl hover:bg-red-100 transition-colors whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Content Moderation */}
      {section === 'moderation' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] divide-y divide-[#F1E6F5] overflow-hidden">
          {flaggedPosts.length === 0 ? (
            <div className="p-10 text-center">
              <ShieldCheck className="w-7 h-7 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#1E1B24]">Moderation queue is clear</p>
              <p className="text-xs text-[#787086] mt-1">
                All community posts comply with academic guidelines.
              </p>
            </div>
          ) : (
            flaggedPosts.map((post) => (
              <div
                key={post.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs text-red-700 font-medium inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    Flagged: {post.flagReason || 'Community policy review'}
                  </p>
                  <h3 className="text-sm font-semibold text-[#1E1B24]">{post.title}</h3>
                  <p className="text-xs text-[#524B5E] leading-relaxed">{post.body}</p>
                  <p className="text-xs text-[#787086]">
                    Author: {post.authorName}{' '}
                    <span className="font-mono text-[#8C1D7D]">{post.authorUsername}</span> ·{' '}
                    {post.createdAt}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onModeratePost(post.id, 'approve')}
                    className="px-3.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors whitespace-nowrap"
                  >
                    Approve Post
                  </button>
                  <button
                    type="button"
                    onClick={() => onModeratePost(post.id, 'remove')}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Section 3: Lost & Found Ticket Control */}
      {section === 'lost-found' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] divide-y divide-[#F1E6F5] overflow-hidden">
          {lostFoundItems.map((item) => (
            <div
              key={item.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[#787086]">
                  {item.location} · Reported by{' '}
                  <span className="font-mono text-[#8C1D7D]">{item.reporterUsername}</span> ·{' '}
                  {item.reportedAt}
                </p>
                <h3 className="text-sm font-semibold text-[#1E1B24]">{item.title}</h3>
                <p className="text-xs text-[#524B5E]">{item.description}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`text-xs font-medium ${
                    item.status === 'Claimed'
                      ? 'text-emerald-700'
                      : item.status === 'Found'
                        ? 'text-[#8C1D7D]'
                        : 'text-amber-700'
                  }`}
                >
                  {item.status}
                </span>
                {item.status !== 'Claimed' ? (
                  <button
                    type="button"
                    onClick={() => onUpdateLostFoundStatus(item.id, 'Claimed')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Resolve / Claim
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onUpdateLostFoundStatus(item.id, 'Found')}
                    className="px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                  >
                    Reopen
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Section 4: Feedback & Contact Inbox */}
      {section === 'inbox' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.04] divide-y divide-[#F1E6F5] overflow-hidden">
          {feedbackList.map((fb) => (
            <div
              key={fb.id}
              className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[#787086] tabular-nums">
                  {fb.category} · {fb.senderName}{' '}
                  <span className="font-mono text-[#8C1D7D]">{fb.senderUsername}</span> ·{' '}
                  {fb.createdAt} · Rating {fb.rating}/5
                </p>
                <h3 className="text-sm font-semibold text-[#1E1B24]">{fb.subject}</h3>
                <p className="text-sm text-[#524B5E] leading-relaxed">{fb.message}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`text-xs font-medium ${
                    fb.status === 'Resolved' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {fb.status}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleFeedbackStatus(fb.id)}
                  className="px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                >
                  {fb.status === 'Resolved' ? 'Reopen' : 'Mark Resolved'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
