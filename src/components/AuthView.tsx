import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  XCircle,
} from 'lucide-react';
import { ASSETS, TAKEN_USERNAMES } from '../data/mockData';
import { formatSupabaseAuthError, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  checkUsernameAvailability,
  normalizeHandleBody,
  signInStudent,
  signUpStudent,
} from '../services/supabaseService';
import type { StudentProfile } from '../types';
import { BrandEmblem, BrandLogo } from './BrandLogo';

interface AuthViewProps {
  initialMode?: 'login' | 'signup';
  currentUser: StudentProfile;
  onCompleteAuth: (updated: Partial<StudentProfile>, isSupabaseAuth?: boolean) => void;
  onLaunchDemo: () => void;
  onReturnToLanding: () => void;
}

export function AuthView({
  initialMode = 'signup',
  currentUser,
  onCompleteAuth,
  onLaunchDemo,
  onReturnToLanding,
}: AuthViewProps) {
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [university, setUniversity] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rawUsername, setRawUsername] = useState('hamza_cs');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedHandle = normalizeHandleBody(rawUsername);

  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'empty' | 'invalid' | 'checking' | 'taken' | 'available';
    label: string;
  }>({ state: 'available', label: 'Available ✓' });

  useEffect(() => {
    if (mode !== 'signup') return;

    if (!normalizedHandle) {
      setUsernameStatus({ state: 'empty', label: 'Enter a unique handle' });
      return;
    }
    if (normalizedHandle.length < 3) {
      setUsernameStatus({ state: 'invalid', label: 'Minimum 3 characters' });
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(normalizedHandle)) {
      setUsernameStatus({ state: 'invalid', label: 'Use 3–24 letters, numbers, or _' });
      return;
    }

    if (!isSupabaseConfigured) {
      if (TAKEN_USERNAMES.includes(normalizedHandle)) {
        setUsernameStatus({ state: 'taken', label: 'Already taken' });
      } else {
        setUsernameStatus({ state: 'available', label: 'Available ✓' });
      }
      return;
    }

    let cancelled = false;
    setUsernameStatus({ state: 'checking', label: 'Checking...' });

    const timer = window.setTimeout(async () => {
      try {
        const result = await checkUsernameAvailability(normalizedHandle);
        if (cancelled) return;
        if (result.available) {
          setUsernameStatus({ state: 'available', label: 'Available ✓' });
        } else {
          setUsernameStatus({ state: 'taken', label: 'Already taken' });
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus({ state: 'available', label: 'Available ✓' });
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedHandle, mode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'login') {
      if (!email.trim() || !password.trim()) {
        setErrorMsg('Please enter your university email and password.');
        return;
      }

      if (!isSupabaseConfigured) {
        onCompleteAuth({ email: email.trim() }, false);
        return;
      }

      setSubmitting(true);
      try {
        const { profile } = await signInStudent({
          email: email.trim(),
          password,
        });
        onCompleteAuth(profile, true);
      } catch (err) {
        setErrorMsg(formatSupabaseAuthError(err, 'Unable to sign in right now.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!university.trim()) {
      setErrorMsg('Please enter your university and department.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid university email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (usernameStatus.state !== 'available') {
      setErrorMsg('Please choose an available Special Username before continuing.');
      return;
    }

    if (!isSupabaseConfigured) {
      onCompleteAuth(
        {
          fullName: fullName.trim(),
          university: university.trim(),
          major: university.trim(),
          email: email.trim(),
          username: `@${normalizedHandle}`,
        },
        false
      );
      return;
    }

    setSubmitting(true);
    try {
      const { profile, needsEmailConfirmation } = await signUpStudent({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        university: university.trim(),
        username: `@${normalizedHandle}`,
      });

      if (needsEmailConfirmation) {
        setInfoMsg(
          `Account created for ${profile.username}! Please check your email inbox to confirm your address, then sign in.`
        );
        setMode('login');
        setPassword('');
        return;
      }

      onCompleteAuth(profile, true);
    } catch (err) {
      setErrorMsg(formatSupabaseAuthError(err, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#FAF7FC] text-[#16121C] flex flex-col isolate">
      {/* Bright Academic Campus Background Layer with Airy Soft Wash */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none"
      >
        <img
          src={ASSETS.campusHero}
          alt=""
          className="w-full h-full object-cover object-center brightness-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-white/68 via-white/35 to-white/18 backdrop-blur-[1px]" />
      </div>

      <header className="w-full border-b border-[#E9D8EE] bg-white/95 backdrop-blur-xs px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 shadow-xs shadow-[#8C1D7D]/[0.03]">
        <button type="button" onClick={onReturnToLanding} className="shrink-0">
          <BrandLogo />
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onLaunchDemo}
            className="px-3.5 py-2 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] rounded-xl transition-colors whitespace-nowrap"
          >
            Preview Dashboard
          </button>
          <button
            type="button"
            onClick={onReturnToLanding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        {/* Left open floating brand intro directly over rich campus backdrop */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-5 space-y-5"
        >
          <div className="inline-flex items-center gap-3 pr-4 pl-1.5 py-1.5 rounded-full bg-white border border-[#E9D8EE] shadow-sm">
            <BrandEmblem size="sm" />
            <span className="text-xs font-mono font-semibold text-[#8C1D7D]">
              Superior Learning Hub
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#16121C] leading-[1.12] [text-shadow:0_2px_18px_rgba(255,255,255,0.95)]">
              Claim your campus @username and enter your workspace.
            </h1>
            <p className="text-base sm:text-lg font-medium text-[#2A2433] leading-relaxed max-w-md [text-shadow:0_1px_16px_rgba(255,255,255,0.95)]">
              Keep lecture notes, AI study guidance, practice quizzes, and real-time peer calls
              organized in one calm academic hub.
            </p>
          </div>
        </motion.section>

        {/* Right solid white authentication card */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="lg:col-span-7 w-full max-w-xl lg:ml-auto bg-white shadow-xl shadow-[#16121C]/12 border border-[#E9D8EE] rounded-3xl p-6 sm:p-8 lg:p-10 flex flex-col justify-between"
        >
          <div>
            <div className="mb-6">
              <h2 className="font-display text-2xl font-semibold text-[#1E1B24]">
                {mode === 'signup' ? 'Create your student account' : 'Sign in to Superior Learning Hub'}
              </h2>
              <p className="text-sm text-[#787086] mt-1">
                {mode === 'signup'
                  ? 'Set up your university profile and reserve a unique Special Username.'
                  : 'Welcome back. Enter your university email to access your dashboard.'}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 bg-[#F4EEF8] rounded-xl mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                }}
                className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white text-[#8C1D7D] shadow-xs'
                    : 'text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-[#8C1D7D] shadow-xs'
                    : 'text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                Login
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2.5"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="mb-5 px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800 flex items-center gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-medium text-[#524B5E] mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#8E849D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Hamza Tariq"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-university"
                      className="block text-xs font-medium text-[#524B5E] mb-1.5"
                    >
                      University / Department
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#8E849D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-university"
                        type="text"
                        value={university}
                        onChange={(e) => setUniversity(e.target.value)}
                        placeholder="Superior Univ. · CS"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="auth-username"
                      className="block text-xs font-medium text-[#524B5E]"
                    >
                      Special Username (Required)
                    </label>
                    {usernameStatus.state === 'checking' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8C1D7D] whitespace-nowrap">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {usernameStatus.label}
                      </span>
                    )}
                    {usernameStatus.state === 'available' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {usernameStatus.label}
                      </span>
                    )}
                    {usernameStatus.state === 'taken' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
                        <XCircle className="w-3.5 h-3.5" />
                        {usernameStatus.label}
                      </span>
                    )}
                    {(usernameStatus.state === 'invalid' || usernameStatus.state === 'empty') && (
                      <span className="text-xs text-[#787086] whitespace-nowrap">
                        {usernameStatus.label}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="font-mono text-sm font-semibold text-[#8C1D7D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      @
                    </span>
                    <input
                      id="auth-username"
                      type="text"
                      value={rawUsername}
                      onChange={(e) => setRawUsername(e.target.value.replace(/^@+/, ''))}
                      placeholder="hamza_cs"
                      className="w-full pl-8 pr-4 py-2.5 text-sm font-mono bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                    />
                  </div>
                  <p className="text-xs text-[#787086] mt-1.5">
                    Classmates search and call you via{' '}
                    <span className="font-mono text-[#1E1B24]">
                      @{normalizedHandle || 'hamza_cs'}
                    </span>
                    . Try typing <span className="font-mono text-[#1E1B24]">maya_lin</span> to test
                    taken-handle detection.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#524B5E] mb-1.5"
                >
                  University Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8E849D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={currentUser.email}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#524B5E] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8E849D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                    className="w-full pl-10 pr-11 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E849D] hover:text-[#1E1B24] p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 bg-[#8C1D7D] hover:bg-[#7A186D] disabled:opacity-60 text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{mode === 'signup' ? 'Creating Account...' : 'Signing In...'}</span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'signup'
                        ? 'Create Account & Enter Dashboard'
                        : 'Sign In to Dashboard'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-[#F1E6F5] flex flex-wrap items-center justify-between gap-3 text-xs text-[#787086]">
            <span>Want to explore immediately?</span>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="font-medium text-[#8C1D7D] hover:text-[#7A186D] whitespace-nowrap"
            >
              Launch Demo Dashboard ({currentUser.username}) →
            </button>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
