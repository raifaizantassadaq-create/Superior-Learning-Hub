import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  GraduationCap,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import type {
  ActivityEvent,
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
  onToggleTask: (taskId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  profile,
  notes,
  tasks,
  peers,
  activities,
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
        <div>
          <p className="text-xs font-mono text-slate-500">
            {profile.university} · {profile.year}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Welcome back, {profile.fullName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            Ask AI Assistant
          </button>
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-[#E2E8F0] hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4 text-[#4338CA]" />
            Quick Quiz
          </button>
        </div>
      </div>

      {/* 4 Executive Summary Cards */}
      <section
        aria-label="Executive academic overview"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 hover:border-indigo-200 transition-colors">
          <p className="text-xs text-slate-500">Study Streak</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {profile.streakDays} Days
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {profile.studyHoursWeek} hrs logged this week
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 hover:border-indigo-200 transition-colors">
          <p className="text-xs text-slate-500">Quizzes Completed</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {profile.quizzesCompleted}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="text-xs font-medium text-[#4338CA] hover:text-indigo-800 mt-1 inline-flex items-center gap-1"
          >
            Generate new quiz
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 hover:border-indigo-200 transition-colors">
          <p className="text-xs text-slate-500">Active Peer Chats</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {activeChatsCount} Threads
          </p>
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="text-xs font-medium text-[#4338CA] hover:text-indigo-800 mt-1 inline-flex items-center gap-1 tabular-nums"
          >
            {unreadMessagesCount > 0 ? `${unreadMessagesCount} unread messages` : 'Open Chat Hub'}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 hover:border-indigo-200 transition-colors">
          <p className="text-xs text-slate-500">Upcoming Deadlines</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {openTasks.length} Open
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {openTasks.filter((t) => t.priority === 'High').length} high priority due soon
          </p>
        </div>
      </section>

      {/* Quick-Launch Action Boxes */}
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
              className="group text-left bg-white border border-[#E2E8F0] rounded-xl p-4 hover:border-indigo-300 hover:shadow-sm transition-all flex items-start gap-3.5"
            >
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-[#4338CA] flex items-center justify-center shrink-0 group-hover:bg-[#4338CA] group-hover:text-white transition-colors">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 group-hover:text-[#4338CA] transition-colors">
                  {action.title}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{action.subtitle}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Recent Activity Feed + Upcoming Deadlines Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Activity Feed
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {activities.length} updates
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {activities.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.targetTab)}
                className="w-full text-left px-5 py-4 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{act.title}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {act.category} · {act.detail}
                  </p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                  {act.time}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#4338CA] hover:text-indigo-800 whitespace-nowrap"
            >
              Manage Planner
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {upcomingDeadlines.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">All scheduled deadlines are complete.</p>
            ) : (
              upcomingDeadlines.map((task) => (
                <div key={task.id} className="px-5 py-4 flex items-start gap-3">
                  <button
                    type="button"
                    aria-label={`Complete ${task.title}`}
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 w-5 h-5 rounded-md border border-slate-300 hover:border-[#4338CA] flex items-center justify-center text-transparent hover:text-[#4338CA] transition-colors shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 leading-snug">{task.title}</p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {task.course} · {task.dueLabel} ·{' '}
                      <span
                        className={
                          task.priority === 'High'
                            ? 'text-red-600 font-medium'
                            : task.priority === 'Medium'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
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
