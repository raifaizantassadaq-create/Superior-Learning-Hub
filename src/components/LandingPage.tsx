import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/mockData';
import type { OpportunityItem } from '../types';
import { Avatar } from './Avatar';
import { BrandEmblem, BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  opportunities: OpportunityItem[];
  onOpenAuth: (initialMode: 'login' | 'signup') => void;
  onOpenPrivacyPolicy: () => void;
  onSubmitContact: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => void;
}

export function LandingPage({
  onOpenAuth,
  onOpenPrivacyPolicy,
  onSubmitContact,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  // Support form state (wired to Admin Feedback Inbox)
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) return;
    onSubmitContact({
      name: contactName.trim(),
      email: contactEmail.trim(),
      subject: contactSubject.trim() || 'Student Support Inquiry',
      message: contactMessage.trim(),
    });
    setContactName('');
    setContactEmail('');
    setContactSubject('');
    setContactMessage('');
    setContactSent(true);
    setTimeout(() => setContactSent(false), 4500);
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
        <div className="absolute inset-0 bg-gradient-to-r from-white/74 via-white/38 to-white/10 backdrop-blur-[1px]" />
      </div>

      {/* Clean Minimalist Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E9D8EE] shadow-xs shadow-[#8C1D7D]/[0.03]">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="shrink-0">
            <BrandLogo />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-[#524B5E]"
          >
            <a href="#features" className="hover:text-[#8C1D7D] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#workspace" className="hover:text-[#8C1D7D] transition-colors whitespace-nowrap shrink-0">
              Workspace
            </a>
            <a href="#support" className="hover:text-[#8C1D7D] transition-colors whitespace-nowrap shrink-0">
              Support
            </a>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="hover:text-[#8C1D7D] transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </button>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-[#1E1B24] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 hover:bg-[#FAF7FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Sign Up
            </button>
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="sm:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#524B5E] hover:text-[#1E1B24] rounded-xl"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden bg-white border-t border-[#E9D8EE] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-1 text-sm font-medium text-[#524B5E]">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 py-2 rounded-lg hover:bg-[#FAF7FC] hover:text-[#8C1D7D]"
              >
                Features
              </a>
              <a
                href="#workspace"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 py-2 rounded-lg hover:bg-[#FAF7FC] hover:text-[#8C1D7D]"
              >
                Workspace
              </a>
              <a
                href="#support"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 py-2 rounded-lg hover:bg-[#FAF7FC] hover:text-[#8C1D7D]"
              >
                Support
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPrivacyPolicy();
                }}
                className="min-h-[44px] flex items-center text-left px-3 py-2 rounded-lg hover:bg-[#FAF7FC] hover:text-[#8C1D7D]"
              >
                Privacy Policy
              </button>
            </div>
            <PWAInstallButton fullWidth />
            <div className="pt-3 border-t border-[#F1E6F5] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="min-h-[44px] py-2.5 text-sm font-medium text-[#1E1B24] bg-white border border-[#E9D8EE] rounded-xl"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('signup');
                }}
                className="min-h-[44px] py-2.5 text-sm font-medium text-white bg-[#8C1D7D] rounded-xl"
              >
                Sign Up
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* CALM, SPACIOUS HERO SECTION */}
        <section>
          <div className="max-w-7xl mx-auto px-6 lg:px-10 py-14 sm:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative isolate flex flex-col justify-center space-y-5 sm:space-y-6"
            >
              {/* Soft Borderless Light Radial Glow Behind Hero Copy for Contrast */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-8 -inset-y-8 -z-10 rounded-full bg-gradient-to-br from-white/80 via-[#FAF7FC]/55 to-transparent blur-2xl"
              />

              <div>
                <div className="inline-flex items-center gap-2.5 pr-4 pl-1.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-white/80 ring-1 ring-[#E9D8EE]/70 shadow-xs">
                  <BrandEmblem size="sm" />
                  <span className="text-xs font-semibold text-[#8C1D7D]">
                    Superior Learning Hub · Academic Workspace
                  </span>
                </div>
              </div>

              <h1 className="font-display text-[2.25rem] sm:text-[2.95rem] lg:text-[3.25rem] font-bold text-[#16121C] leading-[1.08] tracking-[-0.03em] max-w-[16ch] sm:max-w-[18ch] lg:max-w-[16ch] [text-shadow:0_2px_20px_rgba(255,255,255,0.85)]">
                Study smarter, connect faster, stay on track.
              </h1>

              <p className="text-[15px] sm:text-[17px] font-medium text-[#2A2433] leading-relaxed max-w-[44ch] [text-shadow:0_1px_16px_rgba(255,255,255,0.85)]">
                One workspace for AI study help, instant quizzes, peer chats, and live sessions.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] shadow-md shadow-[#8C1D7D]/25 rounded-xl transition-colors whitespace-nowrap"
                >
                  Get Started Free
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-[#1E1B24] bg-white/90 backdrop-blur-sm border border-[#E9D8EE] hover:border-[#8C1D7D]/50 hover:bg-white shadow-sm rounded-xl transition-colors whitespace-nowrap"
                >
                  Login
                </button>
              </div>
            </motion.div>

            {/* Crisp Floating Glass Academic Workspace Preview Widget */}
            <motion.div
              id="workspace"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 w-full flex items-center"
            >
              <div className="lg:ml-auto w-full max-w-xl bg-white/85 backdrop-blur-md rounded-[24px] p-5 sm:p-6 shadow-[0_20px_50px_rgba(30,27,36,0.11)] border border-[#E9D8EE]/85 ring-1 ring-white/70 space-y-3.5">
                {/* Preview Header */}
                <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#E9D8EE]/70">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={ASSETS.ayesha} name="Ayesha Tariq" size="md" />
                    <div className="min-w-0">
                      <p className="text-sm sm:text-[15px] font-semibold text-[#1E1B24] truncate">
                        Ayesha Tariq
                      </p>
                      <p className="text-[11px] sm:text-xs font-mono text-[#8C1D7D] truncate">
                        @ayesha_tariq · SE 301 · Superior University
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C1D7D] hover:text-[#7A186D] bg-[#F4EEF8]/90 hover:bg-[#ECE0F4] px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    Open workspace →
                  </button>
                </div>

                {/* Snapshot Metrics Row */}
                <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                  <div className="p-3 rounded-2xl bg-white/75 border border-[#E9D8EE]/75">
                    <p className="text-[11px] text-[#787086]">Study Streak</p>
                    <p className="font-display text-base sm:text-lg font-bold text-[#1E1B24] mt-0.5">
                      9 Days
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/75 border border-[#E9D8EE]/75">
                    <p className="text-[11px] text-[#787086]">Quizzes Passed</p>
                    <p className="font-display text-base sm:text-lg font-bold text-[#8C1D7D] mt-0.5">
                      14 / 15
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/75 border border-[#E9D8EE]/75">
                    <p className="text-[11px] text-[#787086]">Weekly Focus</p>
                    <p className="font-display text-base sm:text-lg font-bold text-[#1E1B24] mt-0.5">
                      18.5 hrs
                    </p>
                  </div>
                </div>

                {/* AI Study Snippet */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F4EEF8]/70 border border-[#E9D8EE]/80 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#8C1D7D] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI Study Assistant
                    </span>
                    <span className="text-[11px] font-medium text-[#787086]">Exam Prep Plan</span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[#1E1B24] leading-relaxed">
                    Dynamic Programming review scheduled: 5 recurrence practice questions ready for
                    your CS 301 & SE 301 midterm preparation.
                  </p>
                </div>

                {/* Peer @username Chat & Call Strip */}
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/75 border border-[#E9D8EE]/75 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={ASSETS.bilal} name="Bilal Ahmed" size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1E1B24] truncate">
                        Bilal Ahmed{' '}
                        <span className="font-mono text-[11px] font-normal text-[#8C1D7D]">
                          @bilal_ahmed
                        </span>
                      </p>
                      <p className="text-[11px] text-[#787086] truncate">
                        Shared CS301_DP_Notes.pdf · 1.4 MB
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Sign in for voice call"
                      onClick={() => onOpenAuth('login')}
                      className="p-2 rounded-xl bg-white border border-[#E9D8EE] text-[#524B5E] hover:text-[#8C1D7D] hover:border-[#8C1D7D]/40 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Sign in for video call"
                      onClick={() => onOpenAuth('login')}
                      className="p-2 rounded-xl bg-[#8C1D7D] hover:bg-[#7A186D] text-white transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ORGANIZED 4-CARD BENTO BOX FEATURE SHOWCASE */}
        <section id="features" className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-[#E9D8EE] shadow-xs text-xs font-mono font-semibold text-[#8C1D7D]">
                Core Student Features
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#16121C] mt-3 [text-shadow:0_2px_18px_rgba(255,255,255,0.95)]">
                Everything you need for a focused semester, neatly arranged.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Bento Card 1: AI Study Assistant & Quiz Generator (7 cols) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3 }}
                className="lg:col-span-7 bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 shadow-xl shadow-[#16121C]/8 rounded-2xl p-7 sm:p-8 transition-all duration-200 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#1E1B24]">
                      AI Study Assistant & Quiz Generator
                    </h3>
                    <p className="text-sm sm:text-base text-[#524B5E] mt-2 leading-relaxed max-w-xl">
                      Summarize dense lecture notes, ask step-by-step concept questions, and
                      generate custom multiple-choice practice quizzes with instant grading.
                    </p>
                  </div>

                  {/* Clean Bento Mini Preview */}
                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                      <p className="text-xs font-medium text-[#8C1D7D]">Study Modes</p>
                      <p className="text-sm font-medium text-[#1E1B24] mt-1">
                        Summarize · Explain · Exam Prep
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                      <p className="text-xs font-medium text-[#8C1D7D]">Practice Quizzes</p>
                      <p className="text-sm font-medium text-[#1E1B24] mt-1">
                        Adaptive difficulty & explanations
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E9D8EE]/70">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8C1D7D] hover:text-[#7A186D] transition-colors"
                  >
                    Open AI Assistant
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524B5E] hover:text-[#8C1D7D] transition-colors"
                  >
                    <GraduationCap className="w-4 h-4" />
                    Try Quiz Generator
                  </button>
                </div>
              </motion.div>

              {/* Bento Card 2: Real-Time @username Chat & File Sharing (5 cols) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: 0.05 }}
                className="lg:col-span-5 bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 shadow-xl shadow-[#16121C]/8 rounded-2xl p-7 sm:p-8 transition-all duration-200 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#1E1B24]">
                      Real-Time @username Chat & File Sharing
                    </h3>
                    <p className="text-sm sm:text-base text-[#524B5E] mt-2 leading-relaxed">
                      Find classmates directly by their verified campus handle and exchange study
                      PDFs, formula sheets, and whiteboard photos seamlessly.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#8C1D7D] shrink-0" />
                      <span className="text-xs font-medium text-[#1E1B24] truncate">
                        Midterm_Formula_Sheet.pdf
                      </span>
                    </div>
                    <span className="text-xs font-mono text-[#787086] shrink-0">920 KB</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E9D8EE]/70">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8C1D7D] hover:text-[#7A186D] transition-colors"
                  >
                    Explore Peer Chat
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>

              {/* Bento Card 3: Peer Audio & Video Calling (5 cols) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: 0.08 }}
                className="lg:col-span-5 bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 shadow-xl shadow-[#16121C]/8 rounded-2xl p-7 sm:p-8 transition-all duration-200 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center">
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#1E1B24]">
                      Peer Audio & Video Calling
                    </h3>
                    <p className="text-sm sm:text-base text-[#524B5E] mt-2 leading-relaxed">
                      Launch one-click voice or HD video study calls with mute, camera, and notes
                      screen-sharing controls right inside any conversation.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={ASSETS.zainab} name="Zainab Malik" size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E1B24] truncate">
                          Zainab Malik
                        </p>
                        <p className="text-[11px] font-mono text-[#8C1D7D]">@zainab_malik</p>
                      </div>
                    </div>
                    <span className="text-xs text-[#787086] whitespace-nowrap">Voice · Video</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E9D8EE]/70">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8C1D7D] hover:text-[#7A186D] transition-colors"
                  >
                    Start a Study Call
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>

              {/* Bento Card 4: Student Dashboard & Admin Tools (7 cols) */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: 0.12 }}
                className="lg:col-span-7 bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/45 shadow-xl shadow-[#16121C]/8 rounded-2xl p-7 sm:p-8 transition-all duration-200 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center">
                    <LayoutDashboard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#1E1B24]">
                      Student Dashboard & Admin Tools
                    </h3>
                    <p className="text-sm sm:text-base text-[#524B5E] mt-2 leading-relaxed max-w-xl">
                      Manage lecture folders, daily study planners, community book exchange, campus
                      Lost & Found, and campus moderation controls from one calm workspace.
                    </p>
                  </div>

                  <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                      <p className="font-semibold text-[#1E1B24]">Study Hub & Planner</p>
                      <p className="text-[#787086] mt-0.5">Notes, PDFs & deadlines</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                      <p className="font-semibold text-[#1E1B24]">Campus Boards</p>
                      <p className="text-[#787086] mt-0.5">Q&A, Exchange & Lost/Found</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE]/80">
                      <p className="font-semibold text-[#1E1B24]">Admin Management</p>
                      <p className="text-[#787086] mt-0.5">Moderation & campus oversight</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E9D8EE]/70">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8C1D7D] hover:text-[#7A186D] transition-colors"
                  >
                    Open Student Dashboard
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524B5E] hover:text-[#8C1D7D] transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Panel
                  </button>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* CALM CALL-TO-ACTION & OPTIONAL SUPPORT CONTACT */}
        <section id="support" className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-6">
            <div className="bg-white border border-[#E9D8EE] shadow-xl shadow-[#16121C]/10 rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
                  Claim your @username and start organizing your semester.
                </h2>
                <p className="text-sm sm:text-base text-[#524B5E] mt-2 leading-relaxed">
                  Free for students across all university departments—organize notes, study with
                  the AI tutor, and collaborate with classmates in one place.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap"
                >
                  Sign Up Free
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setContactOpen((prev) => !prev)}
                  className="px-5 py-3 text-sm font-medium text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] hover:border-[#8C1D7D]/45 rounded-xl transition-colors whitespace-nowrap"
                >
                  {contactOpen ? 'Close Support Form' : 'Contact Support'}
                </button>
              </div>
            </div>

            {contactOpen && (
              <div className="bg-white border border-[#E9D8EE] rounded-2xl p-6 sm:p-8">
                {contactSent ? (
                  <div role="status" className="py-6 text-center space-y-2.5">
                    <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                    <h3 className="font-display text-lg font-semibold text-[#1E1B24]">
                      Inquiry Sent to Admin Inbox
                    </h3>
                    <p className="text-sm text-[#524B5E] max-w-md mx-auto">
                      Your message has been recorded in the platform support desk. Our team will
                      respond shortly.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-4">
                    <div className="flex items-center justify-between gap-4 pb-2 border-b border-[#F1E6F5]">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#1E1B24]">
                          Student Support & Campus Inquiries
                        </h3>
                        <p className="text-xs text-[#787086] mt-0.5">
                          Submissions sync directly to the Admin Feedback Inbox.
                        </p>
                      </div>
                      <span className="text-xs text-[#787086] hidden sm:inline">
                        support@superiorlearninghub.edu
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="contact-name" className="block text-xs font-medium text-[#524B5E] mb-1">
                          Full Name
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Hamza Tariq"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="contact-email" className="block text-xs font-medium text-[#524B5E] mb-1">
                          University Email
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="hamza@university.edu"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="contact-subject" className="block text-xs font-medium text-[#524B5E] mb-1">
                          Subject
                        </label>
                        <input
                          id="contact-subject"
                          type="text"
                          required
                          value={contactSubject}
                          onChange={(e) => setContactSubject(e.target.value)}
                          placeholder="Campus access or technical question"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="contact-message" className="block text-xs font-medium text-[#524B5E] mb-1">
                        Message
                      </label>
                      <textarea
                        id="contact-message"
                        rows={3}
                        required
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="How can our academic support team help?"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-sm font-medium rounded-xl transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      Send Message
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="bg-white border-t border-[#E9D8EE] py-8">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BrandLogo size="sm" />

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#787086]">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-[#8C1D7D] transition-colors"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-[#8C1D7D] transition-colors"
            >
              Student Chat
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-[#8C1D7D] transition-colors"
            >
              Community
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-[#8C1D7D] transition-colors"
            >
              Login
            </button>
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="py-1 font-medium text-[#524B5E] hover:text-[#8C1D7D] transition-colors"
            >
              Privacy Policy
            </button>
            <span>© {new Date().getFullYear()} Superior Learning Hub</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
