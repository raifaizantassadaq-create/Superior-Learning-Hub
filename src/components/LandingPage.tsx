import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Compass,
  CreditCard,
  FileText,
  GraduationCap,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/mockData';
import type { NavTab, OpportunityItem } from '../types';
import { Avatar } from './Avatar';
import { BrandLogo } from './BrandLogo';

interface LandingPageProps {
  opportunities: OpportunityItem[];
  onOpenAuth: (initialMode: 'login' | 'signup') => void;
  onLaunchDemo: (targetTab?: NavTab) => void;
  onSubmitContact: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => void;
}

interface BentoFeature {
  number: string;
  title: string;
  description: string;
  icon: typeof BookOpen;
  targetTab: NavTab;
  wide?: boolean;
}

const TWELVE_FEATURES: BentoFeature[] = [
  {
    number: '01',
    title: 'Academic Learning Hub',
    description:
      'Curated courses, structured subject folders, lecture notes, and bookmarkable PDF repositories in one searchable workspace.',
    icon: BookOpen,
    targetTab: 'library',
    wide: true,
  },
  {
    number: '02',
    title: 'AI Study Assistant',
    description:
      '24/7 Gemini-powered tutor for clear step-by-step explanations, structured note summaries, and tailored exam prep plans.',
    icon: Sparkles,
    targetTab: 'ai-assistant',
    wide: true,
  },
  {
    number: '03',
    title: 'Smart Study Planner',
    description:
      'Daily study schedules, priority-ranked assignments, weekly completion tracking, and exam deadline countdowns.',
    icon: CalendarCheck,
    targetTab: 'planner',
  },
  {
    number: '04',
    title: 'Practice Quiz Corner',
    description:
      'Instant topic-based multiple-choice quizzes with difficulty controls, automated grading, and answer explanations.',
    icon: GraduationCap,
    targetTab: 'quiz',
  },
  {
    number: '05',
    title: 'Student Chat, File Sharing & Calling',
    description:
      'Real-time messaging, PDF and image study sharing, plus one-click voice and video study calls via @username.',
    icon: MessageCircle,
    targetTab: 'chat',
    wide: true,
  },
  {
    number: '06',
    title: 'Student Community',
    description:
      'Academic Q&A threads, peer study groups, upvoted explanations, and collaborative campus discussions.',
    icon: Users,
    targetTab: 'community',
  },
  {
    number: '07',
    title: 'Student Exchange Corner',
    description:
      'Peer-to-peer board to swap, share, or claim textbooks, annotated lecture binders, calculators, and lab kits.',
    icon: Repeat,
    targetTab: 'community',
  },
  {
    number: '08',
    title: 'Achievements & Recognition',
    description:
      'Verified digital study badges, active daily streaks, quiz mastery milestones, and academic contribution progress.',
    icon: Award,
    targetTab: 'profile',
  },
  {
    number: '09',
    title: 'Opportunities & Events',
    description:
      'Campus workshops, research fellowships, hackathons, scholarships, and instant event RSVP tracking.',
    icon: Compass,
    targetTab: 'opportunities',
  },
  {
    number: '10',
    title: 'Lost & Found',
    description:
      'Campus-wide lost and found item board with clear Lost, Found, and Claimed status tracking and peer contact.',
    icon: Search,
    targetTab: 'opportunities',
  },
  {
    number: '11',
    title: 'Student Profile & Pro Membership',
    description:
      'Customizable @username academic portfolio paired with flexible student Pro plans and checkout controls.',
    icon: CreditCard,
    targetTab: 'profile',
  },
  {
    number: '12',
    title: 'Feedback & Admin Management',
    description:
      'Direct student suggestion box connected live to an executive admin dashboard for user, moderation, and ticket control.',
    icon: ShieldCheck,
    targetTab: 'admin',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Claim Your Special @username',
    description:
      'Register your university department and lock in a unique handle like @hamza_cs so classmates can find you instantly.',
  },
  {
    step: '02',
    title: 'Study Smarter with AI',
    description:
      'Turn raw lecture notes into structured study guides, generate adaptive practice quizzes, and keep every deadline on track.',
  },
  {
    step: '03',
    title: 'Connect, Share & Call',
    description:
      'Search peers by @username to share PDF packets, exchange textbooks, and launch audio or video study sessions in seconds.',
  },
];

export function LandingPage({
  opportunities,
  onOpenAuth,
  onLaunchDemo,
  onSubmitContact,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Contact Form state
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
      subject: contactSubject.trim() || 'General Campus Inquiry',
      message: contactMessage.trim(),
    });
    setContactName('');
    setContactEmail('');
    setContactSubject('');
    setContactMessage('');
    setContactSent(true);
    setTimeout(() => setContactSent(false), 4500);
  };

  const navLinks = [
    { href: '#home', label: 'Home' },
    { href: '#about', label: 'About' },
    { href: '#features', label: 'Features' },
    { href: '#ai-chat', label: 'AI & Chat' },
    { href: '#events', label: 'Events' },
    { href: '#contact', label: 'Contact' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Sticky Glassmorphic Header */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a href="#home" className="shrink-0">
            <BrandLogo />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-[#4338CA] transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchDemo('overview')}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#4338CA] transition-colors whitespace-nowrap shrink-0"
            >
              Preview Dashboard
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign Up
            </button>
          </div>

          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="sm:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden bg-white border-t border-[#E2E8F0] px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 text-sm font-medium text-slate-700 rounded-lg hover:bg-slate-50"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('signup');
                }}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#4338CA] rounded-lg"
              >
                Sign Up
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="py-2 text-sm font-medium text-slate-700 border border-[#E2E8F0] rounded-lg"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLaunchDemo('overview');
                  }}
                  className="py-2 text-sm font-medium text-[#4338CA] bg-indigo-50 rounded-lg"
                >
                  Demo Hub
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section id="home" className="relative overflow-hidden pt-14 pb-20 lg:pt-20 lg:pb-28">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 text-xs font-medium text-[#4338CA]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI-Powered Student Ecosystem • LEARN. GROW. LEAD.</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight text-slate-900 leading-[1.08]">
                Your complete university workspace, AI tutor, and campus network.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Superior Learning Hub brings lecture notes, Gemini-powered study guidance, adaptive
                practice quizzes, deadline planning, and real-time <span className="font-mono text-[#4338CA] text-sm">@username</span> peer calling into one calm, focused student platform.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#4338CA] hover:bg-indigo-800 rounded-xl transition-colors whitespace-nowrap"
                >
                  Create Free Account
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-slate-700 bg-white border border-[#E2E8F0] hover:border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  Explore All Features
                </a>
                <button
                  type="button"
                  onClick={() => onLaunchDemo('overview')}
                  className="px-4 py-3 text-sm font-medium text-[#4338CA] hover:text-indigo-800 transition-colors whitespace-nowrap"
                >
                  Launch Demo Dashboard
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200/80 grid grid-cols-3 gap-4 max-w-md tabular-nums">
                <div>
                  <p className="font-display text-xl font-bold text-slate-900">12 Pillars</p>
                  <p className="text-xs text-slate-500 mt-0.5">Unified academic tools</p>
                </div>
                <div>
                  <p className="font-display text-xl font-bold text-slate-900">24/7 AI</p>
                  <p className="text-xs text-slate-500 mt-0.5">Gemini study support</p>
                </div>
                <div>
                  <p className="font-display text-xl font-bold text-slate-900">@handle</p>
                  <p className="text-xs text-slate-500 mt-0.5">Direct chat & calls</p>
                </div>
              </div>
            </motion.div>

            {/* Floating UI Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-lg shadow-slate-200/60 overflow-hidden">
                {/* Preview Top Strip */}
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-4 bg-[#F8FAFC]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={ASSETS.maya} name="Maya Lin" size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">Maya Lin</p>
                      <p className="text-[11px] font-mono text-[#4338CA]">@maya_lin</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('overview')}
                    className="text-xs font-medium text-[#4338CA] hover:text-indigo-800 whitespace-nowrap"
                  >
                    Open Live App →
                  </button>
                </div>

                {/* Campus Reading Room Visual Header */}
                <div className="relative h-44 bg-slate-900 overflow-hidden">
                  {!heroImgFailed ? (
                    <img
                      src={ASSETS.campusHero}
                      alt="Modern sunlit university study hall"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-r from-indigo-900 to-slate-900" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                    <div>
                      <p className="text-[11px] font-mono text-indigo-200">
                        Active Semester Workspace
                      </p>
                      <p className="font-display text-lg font-semibold mt-0.5">
                        CS 301 · Midterm Week Prep
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-mono text-lg font-bold">9 Days</p>
                      <p className="text-[11px] text-slate-200">Study Streak</p>
                    </div>
                  </div>
                </div>

                {/* Live Study Metrics + Peer Chat Preview */}
                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-3 gap-3 tabular-nums">
                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70">
                      <p className="text-[11px] text-slate-500">Weekly Hours</p>
                      <p className="font-display text-lg font-bold text-slate-900 mt-0.5">
                        18.5 hrs
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70">
                      <p className="text-[11px] text-slate-500">Quizzes Passed</p>
                      <p className="font-display text-lg font-bold text-[#4338CA] mt-0.5">
                        14 / 15
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70">
                      <p className="text-[11px] text-slate-500">Tasks Ready</p>
                      <p className="font-display text-lg font-bold text-slate-900 mt-0.5">
                        3 Due
                      </p>
                    </div>
                  </div>

                  {/* Mini @username Peer Chat & Call Snippet */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={ASSETS.arjun} name="Arjun Patel" size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            Arjun Patel{' '}
                            <span className="font-mono text-[#4338CA] font-normal">
                              @arjun_patel
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Shared CS301_DP_Recurrence_Notes.pdf · 1.4 MB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label="Preview audio call in dashboard"
                          onClick={() => onLaunchDemo('chat')}
                          className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-slate-600 hover:text-[#4338CA] transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Preview video call in dashboard"
                          onClick={() => onLaunchDemo('chat')}
                          className="p-2 rounded-lg bg-[#4338CA] text-white hover:bg-indigo-800 transition-colors"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ABOUT & HOW IT WORKS */}
        <section id="about" className="py-20 bg-white border-y border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-mono font-medium text-[#4338CA]">How It Works</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
                Built around the rhythm of a real university semester.
              </h2>
              <p className="text-base text-slate-600 mt-3 leading-relaxed">
                Stop juggling disconnected note apps, scattered group chats, and last-minute study
                spreadsheets. Get set up in under a minute.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOW_IT_WORKS.map((item, idx) => (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-6 sm:p-7 hover:bg-white hover:shadow-md hover:-translate-y-1 transition-all duration-200"
                >
                  <span className="font-mono text-sm font-semibold text-[#4338CA]">
                    Step {item.step}
                  </span>
                  <h3 className="font-display text-lg font-semibold text-slate-900 mt-3">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* COMPLETE 12-FEATURE BENTO BOX SHOWCASE */}
        <section id="features" className="py-20 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-xs font-mono font-medium text-[#4338CA]">
                  Complete 12-Pillar Platform
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
                  Every academic tool, study network, and campus board under one roof.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onLaunchDemo('overview')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#4338CA] bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors whitespace-nowrap self-start md:self-auto"
              >
                Try All 12 in Live Demo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {TWELVE_FEATURES.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <motion.button
                    key={feat.number}
                    type="button"
                    onClick={() => onLaunchDemo(feat.targetTab)}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-30px' }}
                    transition={{ duration: 0.3, delay: (idx % 4) * 0.05 }}
                    className={`group text-left bg-white border border-[#E2E8F0] rounded-2xl p-6 hover:-translate-y-1 hover:shadow-lg hover:shadow-slate-200/70 hover:border-indigo-200 transition-all duration-200 flex flex-col justify-between gap-5 ${
                      feat.wide ? 'lg:col-span-2' : 'lg:col-span-1'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#4338CA] flex items-center justify-center group-hover:bg-[#4338CA] group-hover:text-white transition-colors">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {feat.number}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 mt-4 group-hover:text-[#4338CA] transition-colors">
                        {feat.title}
                      </h3>
                      <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                        {feat.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4338CA]">
                      Explore module
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </section>

        {/* AI & PEER CHAT DEEP-DIVE SECTION */}
        <section id="ai-chat" className="py-20 bg-white border-y border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono font-medium text-[#4338CA]">
                  Gemini AI Study Companion
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                  From raw lecture notes to exam readiness in seconds.
                </h2>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Switch seamlessly between Ask Question, Summarize Notes, Explain Concept, and
                  Exam Prep Plan modes. Save any Gemini answer straight into your subject folders.
                </p>

                <div className="mt-6 bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3 text-sm">
                  <div className="flex justify-end">
                    <span className="bg-[#4338CA] text-white px-3.5 py-2 rounded-xl text-xs max-w-xs">
                      Create a 3-day Exam Prep Plan for CS 301 Dynamic Programming & Graphs.
                    </span>
                  </div>
                  <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3.5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                    <p className="font-semibold text-slate-900">
                      Day 1: Recurrence Relations & Memoization
                    </p>
                    <p>
                      Review 0/1 knapsack and longest common subsequence state transitions, then
                      take a 5-question Intermediate practice quiz.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onLaunchDemo('ai-assistant')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#4338CA] hover:text-indigo-800 self-start"
              >
                Launch AI Study Assistant
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-6 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono font-medium text-[#4338CA]">
                  @username Student Network
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
                  Message classmates, share PDFs, and start video study calls.
                </h2>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  No phone numbers required. Search anyone across departments by their verified
                  Special Username, drop annotated study PDFs into chat, and launch a live study
                  call room.
                </p>

                <div className="mt-6 bg-white border border-[#E2E8F0] rounded-xl divide-y divide-slate-100">
                  {[
                    {
                      name: 'Arjun Patel',
                      handle: '@arjun_patel',
                      detail: 'Electrical Engineering · Online',
                      avatar: ASSETS.arjun,
                    },
                    {
                      name: 'Claire Dubois',
                      handle: '@claire_dubois',
                      detail: 'Molecular Biology · In Study Session',
                      avatar: ASSETS.claire,
                    },
                    {
                      name: 'Marcus Chen',
                      handle: '@marcus_chen',
                      detail: 'Economics · Online',
                      avatar: ASSETS.marcus,
                    },
                  ].map((peer) => (
                    <div key={peer.handle} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={peer.avatar} name={peer.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {peer.name}{' '}
                            <span className="font-mono text-[#4338CA] font-normal">
                              {peer.handle}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{peer.detail}</p>
                        </div>
                      </div>
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onLaunchDemo('chat')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#4338CA] hover:text-indigo-800 self-start"
              >
                Open Student Chat & Calling Hub
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* EVENTS & OPPORTUNITIES SPOTLIGHT */}
        <section id="events" className="py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-mono font-medium text-[#4338CA]">
                  Campus Opportunities & Events
                </p>
                <h2 className="font-display text-3xl font-bold text-slate-900 mt-2">
                  Never miss an internship, workshop, or hackathon.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onLaunchDemo('opportunities')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4338CA] hover:text-indigo-800 whitespace-nowrap"
              >
                View Full Campus Board
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
              {opportunities.slice(0, 3).map((opp) => (
                <article
                  key={opp.id}
                  className="bg-white border border-[#E2E8F0] rounded-2xl p-6 hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-5"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {opp.category} · {opp.organization}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 mt-1.5 leading-snug">
                      {opp.title}
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed line-clamp-3">
                      {opp.description}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {opp.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {opp.deadline}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunchDemo('opportunities')}
                      className="w-full py-2 text-xs font-medium text-[#4338CA] bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                    >
                      Register in Dashboard
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CONTACT & SUPPORT SECTION */}
        <section id="contact" className="py-20 bg-white border-t border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono font-medium text-[#4338CA]">Contact & Support</p>
              <h2 className="font-display text-3xl font-bold text-slate-900">
                Questions about campus rollout or student access?
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Reach out to our student engineering and academic support desk. Every inquiry also
                syncs directly into the platform’s Admin Feedback Inbox for instant preview.
              </p>
              <div className="pt-4 space-y-2 text-sm text-slate-600">
                <p>
                  <strong className="text-slate-900">Support Desk:</strong>{' '}
                  support@superiorlearninghub.edu
                </p>
                <p>
                  <strong className="text-slate-900">Hours:</strong> Mon–Fri · 9:00 AM – 6:00 PM
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-6 sm:p-8">
              {contactSent ? (
                <div
                  role="status"
                  className="py-10 text-center space-y-3"
                >
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Message Received
                  </h3>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Thank you for reaching out. Our team has logged your inquiry in the Admin
                    Support Inbox and will reply shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSent(false)}
                    className="mt-2 px-4 py-2 text-xs font-medium text-[#4338CA] bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Hamza Tariq"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:border-[#4338CA] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        University Email
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="hamza@university.edu"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:border-[#4338CA] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      required
                      value={contactSubject}
                      onChange={(e) => setContactSubject(e.target.value)}
                      placeholder="Department onboarding, student clubs, or technical help"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:border-[#4338CA] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Tell us how we can help your academic workflow..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:border-[#4338CA] focus:outline-none resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4338CA] hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Send Support Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* MULTI-COLUMN FOOTER */}
      <footer className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-200/80">
            <div className="space-y-3">
              <BrandLogo />
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                AI-powered academic workspace, study planner, and real-time @username student
                network built for university and college campuses.
              </p>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">Platform</h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('library')}
                    className="hover:text-[#4338CA]"
                  >
                    Academic Learning Hub
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('ai-assistant')}
                    className="hover:text-[#4338CA]"
                  >
                    AI Study Assistant
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('planner')}
                    className="hover:text-[#4338CA]"
                  >
                    Smart Study Planner
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('quiz')}
                    className="hover:text-[#4338CA]"
                  >
                    Practice Quiz Corner
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Campus Network
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('chat')}
                    className="hover:text-[#4338CA]"
                  >
                    Student Chat & Calling
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('community')}
                    className="hover:text-[#4338CA]"
                  >
                    Community & Book Exchange
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('opportunities')}
                    className="hover:text-[#4338CA]"
                  >
                    Opportunities & Lost/Found
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onLaunchDemo('admin')}
                    className="hover:text-[#4338CA]"
                  >
                    Admin Management Panel
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Get Started
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="hover:text-[#4338CA]"
                  >
                    Create Student Account
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="hover:text-[#4338CA]"
                  >
                    Sign In
                  </button>
                </li>
                <li>
                  <a href="#contact" className="hover:text-[#4338CA]">
                    Campus Support
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>© 2026 Superior Learning Hub. Built for university & college students.</p>
            <p>LEARN. GROW. LEAD.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
