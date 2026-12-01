import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Award, Camera, CheckCircle2, Loader2, Lock, Mail, Star, XCircle } from 'lucide-react';
import type { BadgeItem, FeedbackSubmission, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  profile: StudentProfile;
  badges: BadgeItem[];
  isAdmin?: boolean;
  onUpdateProfile: (patch: Partial<StudentProfile>) => void;
  onUploadAvatar?: (file: File) => Promise<void>;
  onSubmitFeedback: (
    item: Omit<FeedbackSubmission, 'id' | 'createdAt' | 'status' | 'senderName' | 'senderUsername'>
  ) => void;
}

export function ProfileView({
  profile,
  badges,
  isAdmin = false,
  onUpdateProfile,
  onUploadAvatar,
  onSubmitFeedback,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<'profile' | 'feedback'>('profile');
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fbCategory, setFbCategory] =
    useState<FeedbackSubmission['category']>('Feature Request');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbRating, setFbRating] = useState(5);
  const [fbSubmittedNotice, setFbSubmittedNotice] = useState(false);

  const earnedCount = badges.filter((b) => b.earned).length;

  const handleSaveBio = () => {
    onUpdateProfile({ bio: bioDraft.trim() || profile.bio });
    setEditingBio(false);
  };

  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadAvatar) return;

    setAvatarError(null);
    setAvatarNotice(null);
    setUploadingAvatar(true);
    try {
      await onUploadAvatar(file);
      setAvatarNotice('Profile photo updated.');
      window.setTimeout(() => setAvatarNotice(null), 3500);
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Unable to upload photo right now. Please try again.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleFeedbackSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fbSubject.trim() || !fbMessage.trim()) return;
    onSubmitFeedback({
      category: fbCategory,
      subject: fbSubject.trim(),
      message: fbMessage.trim(),
      rating: fbRating,
    });
    setFbSubject('');
    setFbMessage('');
    setFbRating(5);
    setFbSubmittedNotice(true);
    setTimeout(() => setFbSubmittedNotice(false), 3500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
            Student Profile & Badges
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Customize your academic @username portfolio, track achievement milestones, and share
            platform feedback.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('profile')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'profile'
                ? 'bg-white text-[#8C1D7D] shadow-xs'
                : 'text-[#524B5E] hover:text-[#1E1B24]'
            }`}
          >
            Profile & Badges
          </button>
          <button
            type="button"
            onClick={() => setSubTab('feedback')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'feedback'
                ? 'bg-white text-[#8C1D7D] shadow-xs'
                : 'text-[#524B5E] hover:text-[#1E1B24]'
            }`}
          >
            Feedback & Suggestions
          </button>
        </div>
      </div>

      {subTab === 'profile' ? (
        <div className="space-y-6">
          <section className="bg-white border border-[#E9D8EE] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start gap-5 flex-1">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="relative group">
                  <Avatar
                    src={profile.avatar}
                    name={profile.fullName}
                    size="xl"
                    className={uploadingAvatar ? 'opacity-60' : ''}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    aria-label="Upload profile photo"
                    onChange={(e) => void handleAvatarFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar || !onUploadAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Change profile photo"
                    title="Change profile photo"
                    className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-60 text-white border-2 border-white shadow-sm flex items-center justify-center transition-colors"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar || !onUploadAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-medium text-[#8C1D7D] hover:text-[#7A186D] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {uploadingAvatar ? 'Uploading...' : 'Change photo'}
                </button>
              </div>
              <div className="flex-1 min-w-0">
                {avatarNotice && (
                  <div
                    role="status"
                    className="mb-3 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{avatarNotice}</span>
                  </div>
                )}
                {avatarError && (
                  <div
                    role="alert"
                    className="mb-3 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{avatarError}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2 className="font-display text-xl font-semibold text-[#1E1B24]">
                    {profile.fullName}
                  </h2>
                  <span className="font-mono text-sm font-medium text-[#8C1D7D]">
                    {profile.username}
                  </span>
                  {isAdmin && (
                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-md bg-[#F4EEF8] border border-[#E9D8EE] text-[#8C1D7D]">
                      Admin
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#787086] mt-1">
                  {profile.university} · {profile.year} · {profile.email}
                </p>

                {editingBio ? (
                  <div className="mt-3 space-y-2 max-w-xl">
                    <textarea
                      rows={3}
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveBio}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#8C1D7D] rounded-xl hover:bg-[#7A186D] transition-colors whitespace-nowrap"
                      >
                        Save Bio
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBioDraft(profile.bio);
                          setEditingBio(false);
                        }}
                        className="px-3.5 py-1.5 text-xs font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 max-w-xl">
                    <p className="text-sm text-[#524B5E] leading-relaxed">{profile.bio}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setBioDraft(profile.bio);
                        setEditingBio(true);
                      }}
                      className="text-xs font-medium text-[#8C1D7D] hover:text-[#7A186D] mt-2 transition-colors"
                    >
                      Edit bio
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:w-72 border-t lg:border-t-0 lg:border-l border-[#F1E6F5] pt-5 lg:pt-0 lg:pl-6 flex flex-col justify-between gap-3 shrink-0">
              <p className="text-xs font-medium text-[#787086]">Academic Snapshot</p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                  <p className="text-[11px] text-[#787086]">Study Streak</p>
                  <p className="font-display text-base font-semibold text-[#1E1B24] mt-0.5 tabular-nums">
                    {profile.streakDays} days
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                  <p className="text-[11px] text-[#787086]">Weekly Study</p>
                  <p className="font-display text-base font-semibold text-[#1E1B24] mt-0.5 tabular-nums">
                    {profile.studyHoursWeek} hrs
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                  <p className="text-[11px] text-[#787086]">Quizzes Done</p>
                  <p className="font-display text-base font-semibold text-[#1E1B24] mt-0.5 tabular-nums">
                    {profile.quizzesCompleted}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                  <p className="text-[11px] text-[#787086]">Badges</p>
                  <p className="font-display text-base font-semibold text-[#8C1D7D] mt-0.5 tabular-nums">
                    {earnedCount}/{badges.length}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
                Earned Digital Badges & Milestones
              </h2>
              <span className="text-xs text-[#787086] tabular-nums">
                {earnedCount} of {badges.length} unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`bg-white border rounded-2xl p-5 flex items-start gap-4 transition-colors ${
                    badge.earned
                      ? 'border-[#E9D8EE] hover:border-[#8C1D7D]/40'
                      : 'border-[#F1E6F5] opacity-80'
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      badge.earned
                        ? 'bg-[#F4EEF8] text-[#8C1D7D]'
                        : 'bg-[#FAF7FC] text-[#8E849D] border border-[#F1E6F5]'
                    }`}
                  >
                    {badge.earned ? <Award className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-[#1E1B24]">{badge.title}</h3>
                    <p className="text-xs text-[#524B5E] mt-1 leading-relaxed">
                      {badge.description}
                    </p>
                    <p className="text-xs text-[#787086] mt-2.5 font-mono tabular-nums">
                      {badge.earned
                        ? `Unlocked ${badge.earnedDate}`
                        : `Progress: ${badge.progress}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-[#E9D8EE] rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold text-[#1E1B24]">
              Submit Student Feedback or Feature Idea
            </h2>
            <p className="text-xs text-[#787086] mt-1">
              Submissions appear immediately inside the Admin Management Feedback Inbox.
            </p>

            {fbSubmittedNotice && (
              <div
                role="status"
                className="mt-4 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Thank you! Your feedback has been logged in the Admin Feedback Inbox.</span>
              </div>
            )}

            <form onSubmit={handleFeedbackSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E1B24] mb-1.5">
                    Category
                  </label>
                  <select
                    value={fbCategory}
                    onChange={(e) =>
                      setFbCategory(e.target.value as FeedbackSubmission['category'])
                    }
                    className="w-full px-3.5 py-2.5 text-sm text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  >
                    <option value="Feature Request">Feature Request</option>
                    <option value="Academic Content">Academic Content</option>
                    <option value="Bug Report">Bug Report</option>
                    <option value="General">General Support</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E1B24] mb-1.5">
                    Experience Rating
                  </label>
                  <div className="flex items-center gap-1.5 h-[42px]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} out of 5`}
                        onClick={() => setFbRating(star)}
                        className="p-1 text-amber-500 hover:scale-105 transition-transform"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= fbRating ? 'fill-amber-400 text-amber-500' : 'text-[#D4B5DF]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E1B24] mb-1.5">Subject</label>
                <input
                  type="text"
                  required
                  value={fbSubject}
                  onChange={(e) => setFbSubject(e.target.value)}
                  placeholder="Brief summary of your suggestion"
                  className="w-full px-3.5 py-2.5 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E1B24] mb-1.5">Message</label>
                <textarea
                  required
                  rows={5}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="Share details so our campus engineering team can review..."
                  className="w-full px-3.5 py-2.5 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
              >
                Submit Feedback
              </button>
            </form>
          </section>

          <aside className="lg:col-span-5 bg-white border border-[#E9D8EE] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#1E1B24]">
                Campus Support Desk
              </h3>
            </div>
            <p className="text-sm text-[#524B5E] leading-relaxed">
              Need assistance verifying your department email, restoring deleted lecture notes, or
              reporting a moderation issue? Our team responds within one business day.
            </p>
            <div className="pt-3 border-t border-[#F1E6F5] space-y-2 text-xs text-[#524B5E]">
              <p>
                <strong className="text-[#1E1B24]">Email:</strong> support@superiorlearninghub.edu
              </p>
              <p>
                <strong className="text-[#1E1B24]">Hours:</strong> Mon–Fri · 9:00 AM – 6:00 PM
              </p>
              <p>
                <strong className="text-[#1E1B24]">Your Handle:</strong>{' '}
                <span className="font-mono text-[#8C1D7D]">{profile.username}</span>
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
