import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Check, Clock, Plus, Trash2 } from 'lucide-react';
import type { StudyTask, TaskPriority } from '../types';

interface StudyPlannerViewProps {
  tasks: StudyTask[];
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (id: string) => void;
  onUpdatePriority: (id: string, priority: TaskPriority) => void;
  onDeleteTask: (id: string) => void;
}

export function StudyPlannerView({
  tasks,
  onAddTask,
  onToggleTask,
  onUpdatePriority,
  onDeleteTask,
}: StudyPlannerViewProps) {
  const [bucketFilter, setBucketFilter] = useState<'All' | 'Today' | 'Upcoming' | 'Completed'>(
    'All'
  );
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');

  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('CS 301');
  const [dueDate, setDueDate] = useState('2026-11-25');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [priority, setPriority] = useState<TaskPriority>('High');

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalMinutesRemaining = tasks
    .filter((t) => !t.completed)
    .reduce((acc, t) => acc + t.durationMinutes, 0);
  const completionPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (bucketFilter === 'Today' && (t.bucket !== 'Today' || t.completed)) return false;
      if (bucketFilter === 'Upcoming' && (t.bucket !== 'Upcoming' || t.completed)) return false;
      if (bucketFilter === 'Completed' && !t.completed) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [tasks, bucketFilter, priorityFilter]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const isToday = dueDate === '2026-11-24';
    const formattedDate = new Date(`${dueDate}T12:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    onAddTask({
      title: title.trim(),
      course: course.trim() || 'General',
      dueDate,
      dueLabel: isToday ? 'Today · 11:59 PM' : `${formattedDate} · 6:00 PM`,
      bucket: isToday ? 'Today' : 'Upcoming',
      durationMinutes: Number(durationMinutes) || 45,
      priority,
      completed: false,
    });

    setTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
            Smart Study Planner
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Schedule study blocks, prioritize upcoming assignments, and track weekly completion.
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm text-[#524B5E] tabular-nums">
          <span>
            <strong className="text-[#1E1B24]">{completedCount}</strong> of {tasks.length} done
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1E1B24]">{(totalMinutesRemaining / 60).toFixed(1)} hrs</strong>{' '}
            remaining
          </span>
        </div>
      </div>

      {/* Progress Tracker Card */}
      <section className="bg-white border border-[#E9D8EE] rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4 mb-2.5">
          <span className="text-sm font-medium text-[#1E1B24]">Weekly Study Completion</span>
          <span className="font-mono text-sm font-semibold text-[#8C1D7D] tabular-nums">
            {completionPct}%
          </span>
        </div>
        <div className="w-full h-2.5 bg-[#F4EEF8] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#8C1D7D] rounded-full transition-all duration-300"
            style={{ width: `${completionPct}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#787086] tabular-nums">
          <span>
            High priority open:{' '}
            <strong className="text-[#1E1B24]">
              {tasks.filter((t) => !t.completed && t.priority === 'High').length}
            </strong>
          </span>
          <span>
            Medium priority open:{' '}
            <strong className="text-[#1E1B24]">
              {tasks.filter((t) => !t.completed && t.priority === 'Medium').length}
            </strong>
          </span>
          <span>
            Low priority open:{' '}
            <strong className="text-[#1E1B24]">
              {tasks.filter((t) => !t.completed && t.priority === 'Low').length}
            </strong>
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add New Task Form */}
        <section className="lg:col-span-4 bg-white border border-[#E9D8EE] rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold text-[#1E1B24] mb-4">
            Schedule Study Task
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#524B5E] mb-1">Task Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Review Ch. 6 Graph Algorithms"
                className="w-full px-3.5 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">Course</label>
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="CS 301"
                  className="w-full px-3 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#524B5E] mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#524B5E] mb-1.5">Priority</label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F4EEF8] rounded-xl">
                {(['High', 'Medium', 'Low'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      priority === level
                        ? 'bg-white text-[#8C1D7D] shadow-xs'
                        : 'text-[#524B5E] hover:text-[#1E1B24]'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add to Planner
            </button>
          </form>
        </section>

        {/* Right: Filterable Task List */}
        <section className="lg:col-span-8 bg-white border border-[#E9D8EE] rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#F1E6F5] flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl">
              {(['All', 'Today', 'Upcoming', 'Completed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setBucketFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    bucketFilter === tab
                      ? 'bg-white text-[#8C1D7D] shadow-xs'
                      : 'text-[#524B5E] hover:text-[#1E1B24]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'All' | TaskPriority)}
              className="px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:outline-none"
            >
              <option value="All">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
          </div>

          <div className="divide-y divide-[#F1E6F5]">
            {filteredTasks.length === 0 ? (
              <div className="p-10 text-center">
                <Calendar className="w-7 h-7 text-[#D4B5DF] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#524B5E]">No tasks in this view</p>
                <p className="text-xs text-[#787086] mt-1">
                  Switch filters or add a new study task on the left.
                </p>
              </div>
            ) : (
              filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className={`p-4 sm:px-5 flex items-start sm:items-center justify-between gap-4 hover:bg-[#FAF7FC] transition-colors ${
                    task.completed ? 'bg-[#FAF7FC]/60' : ''
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      onClick={() => onToggleTask(task.id)}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        task.completed
                          ? 'bg-[#8C1D7D] border-[#8C1D7D] text-white'
                          : 'border-[#D4B5DF] hover:border-[#8C1D7D] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          task.completed ? 'line-through text-[#8E849D]' : 'text-[#1E1B24]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#787086] mt-1 tabular-nums">
                        <span>{task.course}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.dueLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {task.durationMinutes} min
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Priority for ${task.title}`}
                      value={task.priority}
                      onChange={(e) => onUpdatePriority(task.id, e.target.value as TaskPriority)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg border bg-white focus:outline-none ${
                        task.priority === 'High'
                          ? 'text-red-700 border-red-200'
                          : task.priority === 'Medium'
                            ? 'text-amber-700 border-amber-200'
                            : 'text-[#524B5E] border-[#E9D8EE]'
                      }`}
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>

                    <button
                      type="button"
                      aria-label="Delete task"
                      onClick={() => onDeleteTask(task.id)}
                      className="p-1.5 text-[#8E849D] hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
