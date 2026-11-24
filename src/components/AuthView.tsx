import { useMemo, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  XCircle,
} from 'lucide-react';
import { ASSETS, TAKEN_USERNAMES } from '../data/mockData';
import type { StudentProfile } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthViewProps {
  initialMode?: 'login' | 'signup';
  currentUser: StudentProfile;
  onCompleteAuth: (updated: Partial<StudentProfile>) => void;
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedHandle = rawUsername
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '_');

  const usernameStatus = useMemo(() => {
    if (!normalizedHandle) {
      return { state: 'empty' as const, label: 'Enter a unique handle' };
    }
    if (normalizedHandle.length < 3) {
      return { state: 'invalid' as const, label: 'Minimum 3 characters' };
    }
    if (!/^[a-z0-9_]+$/.test(normalizedHandle)) {
      return { state: 'invalid' as const, label: 'Use letters, numbers, or _' };
    }
    if (TAKEN_USERNAMES.includes(normalizedHandle)) {
      return { state: 'taken' as const, label: 'Already taken' };
    }
    return { state: 'available' as const, label: 'Available ✓' };
  }, [normalizedHandle]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'login') {
      if (!email.trim() || !password.trim()) {
        setErrorMsg('Please enter your university email and password.');
        return;
      }
      onCompleteAuth({
        email: email.trim(),
      });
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

    onCompleteAuth({
      fullName: fullName.trim(),
      university: university.trim(),
      major: university.trim(),
      email: email.trim(),
      username: `@${normalizedHandle}`,
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full border-b border-[#E2E8F0] bg-white px-6 py-4 flex items-center justify-between gap-6">
        <button type="button" onClick={onReturnToLanding} className="shrink-0">
          <BrandLogo />
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onLaunchDemo}
            className="px-3.5 py-2 text-xs font-medium text-[#4338CA] bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Launch Demo Dashboard
          </button>
          <button
            type="button"
            onClick={onReturnToLanding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left editorial academic showcase */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-slate-900 min-h-[300px] lg:min-h-[620px] flex flex-col justify-end"
        >
          {!heroImgFailed ? (
            <img
              src={ASSETS.campusHero}
              alt="Sunlit university library reading room"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />

          <div className="relative z-10 p-8 lg:p-10 text-white space-y-5">
            <p className="text-xs font-mono tracking-wide text-indigo-200">
              Superior Learning Hub · LEARN. GROW. LEAD.
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-semibold leading-tight max-w-md">
              Claim your campus @username and unlock your study workspace.
            </h1>
            <p className="text-sm lg:text-base text-slate-200 leading-relaxed max-w-md">
              Sync lecture notes, generate Gemini practice quizzes, coordinate deadlines, and call
              study partners across every university department.
            </p>
            <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-200">
              <span>AI Study Assistant</span>
              <span aria-hidden="true">·</span>
              <span>Smart Planner</span>
              <span aria-hidden="true">·</span>
              <span>@username Chat & Calls</span>
              <span aria-hidden="true">·</span>
              <span>Campus Exchange</span>
            </div>
          </div>
        </motion.section>

        {/* Right authentication card */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 lg:p-10 flex flex-col justify-between"
        >
          <div>
            <div className="mb-6">
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                {mode === 'signup' ? 'Create your student account' : 'Sign in to Superior Learning Hub'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'signup'
                  ? 'Set up your university profile and claim a unique Special Username.'
                  : 'Welcome back. Enter your university email to access your dashboard.'}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                }}
                className={`py-2 px-4 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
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
                className={`py-2 px-4 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Login
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2.5"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Hamza Tariq"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-university"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      University / Department
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-university"
                        type="text"
                        value={university}
                        onChange={(e) => setUniversity(e.target.value)}
                        placeholder="Superior Univ. · CS"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none"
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
                      className="block text-xs font-medium text-slate-700"
                    >
                      Special Username (Required)
                    </label>
                    {usernameStatus.state === 'available' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {usernameStatus.label}
                      </span>
                    )}
                    {usernameStatus.state === 'taken' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-red-50 text-red-700 border border-red-200/80 whitespace-nowrap">
                        <XCircle className="w-3.5 h-3.5" />
                        {usernameStatus.label}
                      </span>
                    )}
                    {(usernameStatus.state === 'invalid' || usernameStatus.state === 'empty') && (
                      <span className="text-xs text-slate-500 whitespace-nowrap">
                        {usernameStatus.label}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="font-mono text-sm font-semibold text-[#4338CA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      @
                    </span>
                    <input
                      id="auth-username"
                      type="text"
                      value={rawUsername}
                      onChange={(e) => setRawUsername(e.target.value.replace(/^@+/, ''))}
                      placeholder="hamza_cs"
                      className="w-full pl-8 pr-4 py-2.5 text-sm font-mono bg-white border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none"
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">
                    Classmates search and call you via{' '}
                    <span className="font-mono text-slate-700">
                      @{normalizedHandle || 'hamza_cs'}
                    </span>
                    . Try typing <span className="font-mono text-slate-700">maya_lin</span> to test
                    taken-handle detection.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  University Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={currentUser.email}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                    className="w-full pl-10 pr-11 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 px-4 bg-[#4338CA] hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>
                  {mode === 'signup' ? 'Create Account & Enter Dashboard' : 'Sign In to Dashboard'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Want to explore immediately?</span>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="font-medium text-[#4338CA] hover:text-indigo-800 whitespace-nowrap"
            >
              Launch Demo Dashboard ({currentUser.username}) →
            </button>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
