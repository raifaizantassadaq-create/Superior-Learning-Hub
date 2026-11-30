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
      className="fixed inset-0 z-50 bg-[#1E1B24]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-white border border-[#E9D8EE] rounded-2xl max-w-xl w-full p-6 sm:p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1E6F5]">
          <div>
            <h3
              id="pro-upgrade-heading"
              className="font-display text-xl font-semibold text-[#1E1B24]"
            >
              Superior Pro Membership
            </h3>
            <p className="text-xs text-[#787086] mt-1">
              Flexible student pricing with verified university benefits.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close upgrade modal"
            onClick={onClose}
            className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="font-display text-lg font-semibold text-[#1E1B24]">
              Superior Pro Activated
            </p>
            <p className="text-sm text-[#787086]">
              Pro study benefits are now active on{' '}
              <span className="font-mono text-[#8C1D7D]">{profile.username}</span>.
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
                    ? 'bg-[#F4EEF8]/70 border-[#8C1D7D]'
                    : 'bg-white border-[#E9D8EE] hover:border-[#8C1D7D]/45'
                }`}
              >
                <p className="text-xs font-medium text-[#8C1D7D]">For individual students</p>
                <p className="font-display text-base font-semibold text-[#1E1B24] mt-0.5">
                  Superior Pro
                </p>
                <p className="text-xs text-[#787086] mt-1">
                  Unlimited AI tutoring, 25-Q quizzes & 50 GB PDF storage.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedTier('campus')}
                className={`text-left p-4 rounded-xl border transition-all ${
                  selectedTier === 'campus'
                    ? 'bg-[#F4EEF8]/70 border-[#8C1D7D]'
                    : 'bg-white border-[#E9D8EE] hover:border-[#8C1D7D]/45'
                }`}
              >
                <p className="text-xs font-medium text-[#524B5E]">For study groups (up to 5)</p>
                <p className="font-display text-base font-semibold text-[#1E1B24] mt-0.5">
                  Study Squad Plus
                </p>
                <p className="text-xs text-[#787086] mt-1">
                  Shared subject folders, HD group calls & priority quiz decks.
                </p>
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                    billingCycle === 'monthly'
                      ? 'bg-white text-[#8C1D7D] shadow-xs'
                      : 'text-[#524B5E]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                    billingCycle === 'annual'
                      ? 'bg-white text-[#8C1D7D] shadow-xs'
                      : 'text-[#524B5E]'
                  }`}
                >
                  Annual (Save 35%)
                </button>
              </div>

              <div className="text-right tabular-nums">
                <span className="font-display text-2xl font-bold text-[#1E1B24]">
                  {priceDisplay}
                </span>
                <span className="text-xs text-[#787086]"> / month</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7FC] border border-[#E9D8EE] p-4 space-y-2 text-xs sm:text-sm text-[#524B5E]">
              {[
                'Unlimited Gemini AI Study Assistant queries & exam prep schedules',
                'Custom multi-question practice exams with step-by-step explanations',
                '50 GB PDF & lecture deck attachment storage in @username chat',
                'HD 1080p audio & video study rooms with live screen sharing',
              ].map((perk) => (
                <div key={perk} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#8C1D7D] shrink-0 mt-0.5" />
                  <span>{perk}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">
                  Student Billing Email
                </label>
                <input
                  type="email"
                  defaultValue={profile.email}
                  required
                  className="w-full px-3 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">
                  Payment Card (Preview)
                </label>
                <input
                  type="text"
                  defaultValue="•••• •••• •••• 4242"
                  readOnly
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F4EEF8]/50 border border-[#E9D8EE] rounded-xl text-[#524B5E]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors"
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
