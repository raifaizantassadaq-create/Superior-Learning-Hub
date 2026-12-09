import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  GraduationCap,
  Megaphone,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import type {
  ActivityEvent,
  CampusAnnouncement,
  NavTab,
  PeerContact,
  StudentProfile,
  StudyNote,
  StudyTask,
} from '../types';

interface OverviewViewProps {
  profile: StudentProfile;
  notes: StudyNote[];
  tasks: StudyTask[];
  peers: PeerContact[];
  activities: ActivityEvent[];
  announcements?: CampusAnnouncement[];
  isAdmin?: boolean;
  onToggleTask: (taskId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  profile,
  notes,
  tasks,
  peers,
  activities,
  announcements = [],
  isAdmin = false,
  onToggleTask,
  onNavigate,
}: OverviewViewProps) {
  const activeChatsCount = peers.length;
  const unreadMessagesCount = peers.reduce((sum, p) => sum + p.unreadCount, 0);
  const openTasks = tasks.filter((t) => !t.completed);
  const upcomingDeadlines = openTasks.slice(0, 4);

  return (
    <div className="space-y-7">
      {/* Executive Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-mono text-[#787086] truncate">
            {profile.university} · {profile.year}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24] tracking-tight mt-1">
            Welcome back, {profile.fullName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl shadow-xs shadow-[#8C1D7D]/20 transition-all duration-150 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            Ask AI Assistant
          </button>
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E1B24] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 hover:bg-[#FAF7FC] rounded-xl shadow-xs shadow-[#8C1D7D]/[0.03] transition-all duration-150 whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4 text-[#8C1D7D]" />
            Quick Quiz
          </button>
        </div>
      </div>

      {/* Campus Announcements (Published via Admin Panel) */}
      {announcements.length > 0 && (
        <section aria-label="Campus announcements" className="space-y-3">
          {announcements.map((item) => (
            <div
              key={item.id}
              className="bg-white/95 border border-[#E9D8EE] rounded-2xl p-4 sm:p-5 shadow-sm shadow-[#8C1D7D]/[0.04] flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D] flex items-center justify-center shrink-0 mt-0.5">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#8C1D7D]">
                    Campus Announcement · {item.category}
                  </p>
                  <h2 className="font-display text-sm sm:text-base font-semibold text-[#1E1B24] mt-0.5">
                    {item.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#524B5E] mt-1 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-[#8E849D] mt-1.5 tabular-nums">
                    Posted by <span className="font-mono text-[#8C1D7D]">{item.authorUsername}</span>{' '}
                    · {item.updatedAt}
                  </p>
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="px-3 py-1.5 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] border border-[#E9D8EE] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start"
                >
                  Manage in Admin Panel
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {/* 4 Executive Summary Bento Cards */}
      <section
        aria-label="Executive academic overview"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.03] hover:border-[#8C1D7D]/40 hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Study Streak</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {profile.streakDays} Days
          </p>
          <p className="text-xs text-[#787086] mt-1.5 tabular-nums">
            {profile.studyHoursWeek} hrs logged this week
          </p>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.03] hover:border-[#8C1D7D]/40 hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Quizzes Completed</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {profile.quizzesCompleted}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="text-xs font-medium text-[#8C1D7D] hover:text-[#7A186D] mt-1.5 inline-flex items-center gap-1 transition-colors"
          >
            Generate new quiz
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.03] hover:border-[#8C1D7D]/40 hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Active Peer Chats</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {activeChatsCount} Threads
          </p>
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="text-xs font-medium text-[#8C1D7D] hover:text-[#7A186D] mt-1.5 inline-flex items-center gap-1 tabular-nums transition-colors"
          >
            {unreadMessagesCount > 0 ? `${unreadMessagesCount} unread messages` : 'Open Chat Hub'}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.03] hover:border-[#8C1D7D]/40 hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] transition-all duration-150">
          <p className="text-xs font-medium text-[#787086]">Upcoming Deadlines</p>
          <p className="font-display text-2xl font-bold text-[#1E1B24] tracking-tight mt-2 tabular-nums">
            {openTasks.length} Open
          </p>
          <p className="text-xs text-[#787086] mt-1.5 tabular-nums">
            {openTasks.filter((t) => t.priority === 'High').length} high priority due soon
          </p>
        </div>
      </section>

      {/* Quick-Launch Bento Action Boxes */}
      <section aria-label="Quick launch modules" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Academic Learning Hub',
            subtitle: `${notes.length} notes & PDF folders`,
            icon: BookOpen,
            tab: 'library' as NavTab,
          },
          {
            title: 'AI Study Assistant',
            subtitle: 'Summarize notes or build exam plan',
            icon: Sparkles,
            tab: 'ai-assistant' as NavTab,
          },
          {
            title: 'Student Chat & Calls',
            subtitle: 'Connect via @username',
            icon: MessageCircle,
            tab: 'chat' as NavTab,
          },
          {
            title: 'Smart Study Planner',
            subtitle: 'Prioritize weekly schedule',
            icon: CalendarClock,
            tab: 'planner' as NavTab,
          },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.title}
              type="button"
              onClick={() => onNavigate(action.tab)}
              className="group text-left bg-white border border-[#E9D8EE] rounded-2xl p-5 shadow-sm shadow-[#8C1D7D]/[0.03] hover:border-[#8C1D7D]/45 hover:shadow-md hover:shadow-[#8C1D7D]/[0.06] transition-all duration-150 flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0 group-hover:bg-[#8C1D7D] group-hover:text-white transition-colors duration-150">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1E1B24] group-hover:text-[#8C1D7D] transition-colors">
                  {action.title}
                </p>
                <p className="text-xs text-[#787086] mt-0.5 truncate">{action.subtitle}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Recent Activity Feed + Upcoming Deadlines Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.03] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F1E6F5] flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#1E1B24]">
              Recent Activity Feed
            </h2>
            <span className="text-xs text-[#787086] tabular-nums shrink-0">
              {activities.length} updates
            </span>
          </div>
          <div className="divide-y divide-[#F1E6F5]">
            {activities.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.targetTab)}
                className="w-full text-left px-6 py-4 hover:bg-[#FAF7FC] transition-colors duration-150 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1E1B24] leading-snug">{act.title}</p>
                  <p className="text-xs text-[#787086] mt-1">
                    {act.category} · {act.detail}
                  </p>
                </div>
                <span className="text-xs text-[#8E849D] tabular-nums whitespace-nowrap shrink-0">
                  {act.time}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E9D8EE] rounded-2xl shadow-sm shadow-[#8C1D7D]/[0.03] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F1E6F5] flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#1E1B24]">
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#8C1D7D] hover:text-[#7A186D] transition-colors whitespace-nowrap shrink-0"
            >
              Manage Planner
            </button>
          </div>
          <div className="divide-y divide-[#F1E6F5]">
            {upcomingDeadlines.length === 0 ? (
              <p className="p-6 text-sm text-[#787086]">All scheduled deadlines are complete.</p>
            ) : (
              upcomingDeadlines.map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-4 flex items-start gap-3 hover:bg-[#FAF7FC]/60 transition-colors"
                >
                  <button
                    type="button"
                    aria-label={`Complete ${task.title}`}
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 w-5 h-5 rounded-md border border-[#D4B5DF] hover:border-[#8C1D7D] hover:bg-[#F4EEF8] flex items-center justify-center text-transparent hover:text-[#8C1D7D] transition-all duration-150 shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#1E1B24] leading-snug">{task.title}</p>
                    <p className="text-xs text-[#787086] mt-1 tabular-nums">
                      {task.course} · {task.dueLabel} ·{' '}
                      <span
                        className={
                          task.priority === 'High'
                            ? 'text-red-600 font-medium'
                            : task.priority === 'Medium'
                              ? 'text-amber-700 font-medium'
                              : 'text-[#787086]'
                        }
                      >
                        {task.priority}
                      </span>
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
