import { useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  AdminUserRecord,
  CommunityPost,
  FeedbackSubmission,
  LostFoundItem,
  LostFoundStatus,
} from '../types';

interface AdminPanelViewProps {
  isSupabaseAuthenticated?: boolean;
  isAdmin?: boolean;
  adminUsers: AdminUserRecord[];
  flaggedPosts: CommunityPost[];
  lostFoundItems: LostFoundItem[];
  feedbackList: FeedbackSubmission[];
  onToggleUserStatus: (userId: string) => void;
  onModeratePost: (postId: string, action: 'approve' | 'remove') => void;
  onUpdateLostFoundStatus: (itemId: string, status: LostFoundStatus) => void;
  onToggleFeedbackStatus: (feedbackId: string) => void;
}

const USAGE_METRICS = [
  { label: 'Mon', sessions: 64 },
  { label: 'Tue', sessions: 82 },
  { label: 'Wed', sessions: 75 },
  { label: 'Thu', sessions: 94 },
  { label: 'Fri', sessions: 88 },
  { label: 'Sat', sessions: 56 },
  { label: 'Sun', sessions: 71 },
];

export function AdminPanelView({
  isSupabaseAuthenticated = false,
  isAdmin = false,
  adminUsers,
  flaggedPosts,
  lostFoundItems,
  feedbackList,
  onToggleUserStatus,
  onModeratePost,
  onUpdateLostFoundStatus,
  onToggleFeedbackStatus,
}: AdminPanelViewProps) {
  const [section, setSection] = useState<'users' | 'moderation' | 'lost-found' | 'inbox'>('users');

  if (isSupabaseAuthenticated && !isAdmin) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
            Admin Management Panel
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Campus moderation and user oversight tools are restricted to administrator accounts.
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-8 text-center max-w-lg mx-auto space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
            Admin Role Required
          </h2>
          <p className="text-sm text-[#524B5E] leading-relaxed">
            Your signed-in account has the <span className="font-mono text-[#8C1D7D]">student</span>{' '}
            role. Update your record in <span className="font-mono text-[#1E1B24]">public.profiles</span>{' '}
            to <span className="font-mono text-[#8C1D7D]">role = &apos;admin&apos;</span> to manage
            campus accounts, moderation flags, and feedback tickets.
          </p>
        </div>
      </div>
    );
  }

  const activeUsersCount = adminUsers.filter((u) => u.status === 'Active').length;
  const openFeedbackCount = feedbackList.filter((f) => f.status === 'Open').length;
  const openLostFoundCount = lostFoundItems.filter((i) => i.status !== 'Claimed').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
          Admin Management Panel
        </h1>
        <p className="text-sm text-[#787086] mt-1">
          Oversee registered student @usernames, moderate flagged community posts, resolve Lost &
          Found reports, and track platform activity.
        </p>
      </div>

      {/* Executive KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5">
          <p className="text-xs text-[#787086]">Registered Students</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] mt-2 tabular-nums">
            {adminUsers.length}
          </p>
          <p className="text-xs text-emerald-700 mt-1 tabular-nums">
            {activeUsersCount} active accounts
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5">
          <p className="text-xs text-[#787086]">Pending Content Flags</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] mt-2 tabular-nums">
            {flaggedPosts.length}
          </p>
          <p className="text-xs text-[#787086] mt-1">Community moderation queue</p>
        </div>

        <div className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5">
          <p className="text-xs text-[#787086]">Open Lost & Found</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] mt-2 tabular-nums">
            {openLostFoundCount}
          </p>
          <p className="text-xs text-[#787086] mt-1 tabular-nums">
            {lostFoundItems.length} total campus reports
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5">
          <p className="text-xs text-[#787086]">Open Feedback Tickets</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] mt-2 tabular-nums">
            {openFeedbackCount}
          </p>
          <p className="text-xs text-[#787086] mt-1 tabular-nums">
            {feedbackList.length} total submissions
          </p>
        </div>
      </section>

      {/* Platform Usage Analytics Card */}
      <section className="bg-white border border-[#E9D8EE] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1E1B24]">
              Weekly Campus Study & AI Sessions
            </h2>
            <p className="text-xs text-[#787086] mt-0.5">
              Daily student activity across AI Assistant, Quizzes, and Peer Study Rooms.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#8C1D7D] tabular-nums">
            530 total sessions · +18% vs prior week
          </span>
        </div>

        <div className="grid grid-cols-7 gap-3 items-end h-36 pt-2">
          {USAGE_METRICS.map((day) => (
            <div key={day.label} className="flex flex-col items-center gap-2 h-full justify-end">
              <span className="font-mono text-[11px] text-[#787086] tabular-nums">
                {day.sessions}
              </span>
              <div className="w-full max-w-[44px] bg-[#F4EEF8] rounded-lg h-24 flex items-end overflow-hidden">
                <div
                  className="w-full bg-[#8C1D7D] rounded-lg transition-all duration-300"
                  style={{ height: `${day.sessions}%` }}
                />
              </div>
              <span className="text-xs text-[#524B5E]">{day.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Management Section Switcher */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl overflow-x-auto max-w-full">
        {(
          [
            { id: 'users', label: `Students (${adminUsers.length})` },
            { id: 'moderation', label: `Moderation (${flaggedPosts.length})` },
            { id: 'lost-found', label: `Lost & Found (${lostFoundItems.length})` },
            { id: 'inbox', label: `Feedback Inbox (${feedbackList.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap tabular-nums shrink-0 ${
              section === tab.id
                ? 'bg-white text-[#8C1D7D] shadow-xs'
                : 'text-[#524B5E] hover:text-[#1E1B24]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Section 1: Registered Students */}
      {section === 'users' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E9D8EE] text-xs text-[#787086] bg-[#FAF7FC]">
                <th className="py-3 px-4 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Special Username</th>
                <th className="py-3 px-4 font-medium">Department / Major</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1E6F5] text-sm">
              {adminUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAF7FC] transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-[#1E1B24]">{u.fullName}</p>
                    <p className="text-xs text-[#787086]">{u.email}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#8C1D7D]">{u.username}</td>
                  <td className="py-3.5 px-4 text-xs text-[#524B5E]">{u.major}</td>
                  <td className="py-3.5 px-4 text-xs text-[#1E1B24]">{u.role}</td>
                  <td className="py-3.5 px-4 text-xs font-medium">
                    <span className={u.status === 'Active' ? 'text-emerald-700' : 'text-red-700'}>
                      {u.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleUserStatus(u.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Section 2: Content Moderation */}
      {section === 'moderation' && (
        <div className="bg-white border border-[#E9D8EE] rounded-2xl divide-y divide-[#F1E6F5]">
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
                <div className="space-y-1.5">
                  <p className="text-xs text-red-700 font-medium inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Flagged: {post.flagReason || 'Community policy review'}
                  </p>
                  <h3 className="text-sm font-semibold text-[#1E1B24]">{post.title}</h3>
                  <p className="text-xs text-[#524B5E]">{post.body}</p>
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
        <div className="bg-white border border-[#E9D8EE] rounded-2xl divide-y divide-[#F1E6F5]">
          {lostFoundItems.map((item) => (
            <div
              key={item.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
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
        <div className="bg-white border border-[#E9D8EE] rounded-2xl divide-y divide-[#F1E6F5]">
          {feedbackList.map((fb) => (
            <div
              key={fb.id}
              className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1">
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
