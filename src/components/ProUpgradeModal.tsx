import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Check, CheckCircle2, X } from 'lucide-react';
import type { StudentProfile } from '../types';

interface ProUpgradeModalProps {
  profile: StudentProfile;
  onActivatePro: () => void;
  onClose: () => void;
}

export function ProUpgradeModal({ profile, onActivatePro, onClose }: ProUpgradeModalProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [selectedTier, setSelectedTier] = useState<'pro' | 'campus'>('pro');
  const [success, setSuccess] = useState(false);

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault();
    onActivatePro();
    setSuccess(true);
    setTimeout(() => {
      setSuccess(false);
      onClose();
    }, 1200);
  };

  const priceDisplay =
    selectedTier === 'pro'
      ? billingCycle === 'annual'
        ? '$5.99'
        : '$8.99'
      : billingCycle === 'annual'
        ? '$11.99'
        : '$14.99';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-upgrade-heading"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-white border border-[#E2E8F0] rounded-2xl max-w-xl w-full p-6 sm:p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3
              id="pro-upgrade-heading"
              className="font-display text-xl font-semibold text-slate-900"
            >
              Superior Pro Membership
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Flexible student pricing with verified university benefits.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close upgrade modal"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="font-display text-lg font-semibold text-slate-900">
              Superior Pro Activated
            </p>
            <p className="text-sm text-slate-500">
              Pro study benefits are now active on{' '}
              <span className="font-mono text-[#4338CA]">{profile.username}</span>.
            </p>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="mt-5 space-y-5">
            {/* Tier Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedTier('pro')}
                className={`text-left p-4 rounded-xl border transition-all ${
                  selectedTier === 'pro'
                    ? 'bg-indigo-50/60 border-[#4338CA]'
                    : 'bg-white border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-medium text-[#4338CA]">For individual students</p>
                <p className="font-display text-base font-semibold text-slate-900 mt-0.5">
                  Superior Pro
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Unlimited AI tutoring, 25-Q quizzes & 50 GB PDF storage.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedTier('campus')}
                className={`text-left p-4 rounded-xl border transition-all ${
                  selectedTier === 'campus'
                    ? 'bg-indigo-50/60 border-[#4338CA]'
                    : 'bg-white border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-medium text-slate-600">For study groups (up to 5)</p>
                <p className="font-display text-base font-semibold text-slate-900 mt-0.5">
                  Study Squad Plus
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Shared subject folders, HD group calls & priority quiz decks.
                </p>
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    billingCycle === 'monthly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    billingCycle === 'annual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Annual (Save 35%)
                </button>
              </div>

              <div className="text-right tabular-nums">
                <span className="font-display text-2xl font-bold text-slate-900">
                  {priceDisplay}
                </span>
                <span className="text-xs text-slate-500"> / month</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2 text-xs sm:text-sm text-slate-700">
              {[
                'Unlimited Gemini AI Study Assistant queries & exam prep schedules',
                'Custom multi-question practice exams with step-by-step explanations',
                '50 GB PDF & lecture deck attachment storage in @username chat',
                'HD 1080p audio & video study rooms with live screen sharing',
              ].map((perk) => (
                <div key={perk} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#4338CA] shrink-0 mt-0.5" />
                  <span>{perk}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student Billing Email
                </label>
                <input
                  type="email"
                  defaultValue={profile.email}
                  required
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:border-[#4338CA] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Card (Preview)
                </label>
                <input
                  type="text"
                  defaultValue="•••• •••• •••• 4242"
                  readOnly
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-[#E2E8F0] rounded-lg text-slate-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#E2E8F0] rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg transition-colors"
              >
                {profile.plan === 'Superior Pro'
                  ? 'Update Plan'
                  : `Activate ${selectedTier === 'pro' ? 'Superior Pro' : 'Study Squad'}`}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
