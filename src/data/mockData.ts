import type {
  ActivityEvent,
  AdminUserRecord,
  BadgeItem,
  CommunityPost,
  ExchangeItem,
  FeedbackSubmission,
  LostFoundItem,
  NotificationItem,
  OpportunityItem,
  PeerContact,
  QuizDeck,
  StudentProfile,
  StudyNote,
  StudyResource,
  StudyTask,
} from '../types';

import avatarArjun from '../assets/images/avatar_student_arjun_1795504943131.jpg';
import avatarClaire from '../assets/images/avatar_student_claire_1795504943667.jpg';
import avatarMarcus from '../assets/images/avatar_student_marcus_1795504943607.jpg';
import avatarMaya from '../assets/images/avatar_student_maya_1795504944612.jpg';
import campusLibraryHero from '../assets/images/campus_library_hero_1795504944910.jpg';

export const ASSETS = {
  ayesha: avatarMaya,
  bilal: avatarArjun,
  zainab: avatarClaire,
  hamza: avatarMarcus,
  campusHero: campusLibraryHero,
};

export const TAKEN_USERNAMES = [
  'ayesha_tariq',
  'bilal_ahmed',
  'zainab_malik',
  'hamza_khalid',
  'usman_raza',
  'admin',
  'dean_office',
  'campus_help',
];

export const INITIAL_PROFILE: StudentProfile = {
  fullName: 'Ayesha Tariq',
  username: '@ayesha_tariq',
  university: 'Superior University · Dept. of Software Engineering',
  email: 'ayesha.tariq@superior.edu.pk',
  major: 'Software Engineering',
  year: 'Junior · Class of 2028',
  bio: 'Focused on algorithms, full-stack systems, and software architecture. Always open to exam prep study groups.',
  avatar: ASSETS.ayesha,
  plan: 'Free Student',
  studyHoursWeek: 18.5,
  quizzesCompleted: 14,
  streakDays: 9,
};

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: '@bilal_ahmed shared CS301_DP_Recurrence_Notes.pdf',
    detail: 'Sent in Student Chat · Ask to join his 4:00 PM review call.',
    time: '12 min ago',
    read: false,
    targetTab: 'chat',
  },
  {
    id: 'notif-2',
    title: 'Assignment due tonight at 11:59 PM',
    detail: 'CS 301 Dynamic Programming Problem Set #6 is marked High priority.',
    time: '1 hr ago',
    read: false,
    targetTab: 'planner',
  },
  {
    id: 'notif-3',
    title: 'New reply on your NP-Completeness thread',
    detail: '@zainab_malik added an exam verifier checklist tip.',
    time: '2 hrs ago',
    read: true,
    targetTab: 'community',
  },
  {
    id: 'notif-4',
    title: 'Registration open: Superior Winter Civic Tech Hackathon',
    detail: 'PKR 150,000 in prizes · Teams of 2–4 students.',
    time: 'Yesterday',
    read: true,
    targetTab: 'opportunities',
  },
];

export const INITIAL_ACTIVITY: ActivityEvent[] = [
  {
    id: 'act-1',
    title: 'Edited Graph Traversal & Shortest Path Proofs',
    detail: 'CS 301 · Algorithms folder',
    time: 'Today, 2:15 PM',
    category: 'Study',
    targetTab: 'library',
  },
  {
    id: 'act-2',
    title: 'Scored 92% on Algorithms & Complexity Deck',
    detail: 'Practice Quiz Corner · 4 questions mastered',
    time: 'Today, 11:40 AM',
    category: 'Quiz',
    targetTab: 'quiz',
  },
  {
    id: 'act-3',
    title: 'Received study PDF from @bilal_ahmed',
    detail: 'CS301_DP_Recurrence_Notes.pdf (1.4 MB)',
    time: 'Today, 10:21 AM',
    category: 'Chat',
    targetTab: 'chat',
  },
  {
    id: 'act-4',
    title: 'Replied to NP-Completeness polynomial reductions thread',
    detail: 'Student Community · 24 upvotes',
    time: 'Yesterday, 6:10 PM',
    category: 'Community',
    targetTab: 'community',
  },
];

export const INITIAL_NOTES: StudyNote[] = [
  {
    id: 'note-1',
    title: 'Graph Traversal & Shortest Path Proofs',
    course: 'CS 301 · Algorithms',
    folder: 'Computer Science',
    updatedAt: 'Today, 2:15 PM',
    readTime: '6 min read',
    bookmarked: true,
    source: 'Manual',
    content:
      'Key distinction between BFS and Dijkstra:\n\n- BFS finds shortest paths in unweighted graphs in O(V + E) time using a FIFO queue.\n- Dijkstra handles non-negative edge weights in O((V + E) log V) using a binary min-heap.\n- Loop invariant: when a vertex u is extracted from the priority queue, d[u] equals the true shortest-path weight delta(s, u).\n- Edge case for midterm: negative edge weights break greedy relaxation; use Bellman-Ford in O(VE) instead.',
  },
  {
    id: 'note-2',
    title: 'IS-LM Equilibrium & Monetary Policy Shocks',
    course: 'ECON 214 · Macroeconomics',
    folder: 'Economics',
    updatedAt: 'Yesterday',
    readTime: '5 min read',
    bookmarked: true,
    source: 'AI Assistant',
    content:
      'Core Takeaways:\n\n1. The IS curve captures goods market equilibrium (Y = C(Y-T) + I(r) + G). Higher real interest rates reduce investment and output.\n2. The LM curve represents money market equilibrium (M/P = L(r, Y)).\n3. Expansionary monetary policy shifts LM right, lowering interest rates and stimulating investment.\n4. Liquidity trap caveat: near the zero lower bound, LM becomes flat and fiscal stimulus dominates.',
  },
  {
    id: 'note-3',
    title: 'Cellular Respiration & ATP Yield Breakdown',
    course: 'BIO 112 · Cell Biology',
    folder: 'Biology & Chemistry',
    updatedAt: 'Nov 20',
    readTime: '4 min read',
    bookmarked: false,
    source: 'Manual',
    content:
      'Summary of stages per glucose molecule:\n\n- Glycolysis (Cytosol): net 2 ATP + 2 NADH + 2 pyruvate.\n- Pyruvate Oxidation & Citric Acid Cycle (Mitochondrial matrix): 2 ATP + 8 NADH + 2 FADH2.\n- Oxidative Phosphorylation (Inner membrane): ~26–28 ATP driven by proton-motive force across ATP synthase.\n- Total yield: roughly 30–32 ATP under aerobic conditions.',
  },
  {
    id: 'note-4',
    title: 'Eigenvalues, Diagonalization & Spectral Theorem',
    course: 'MATH 220 · Linear Algebra',
    folder: 'Mathematics',
    updatedAt: 'Nov 18',
    readTime: '7 min read',
    bookmarked: false,
    source: 'Manual',
    content:
      'An n x n matrix A is diagonalizable iff it has n linearly independent eigenvectors (A = P D P^-1).\n\nReal Symmetric Matrices (Spectral Theorem):\n- All eigenvalues are guaranteed real.\n- Eigenvectors from distinct eigenspaces are orthogonal.\n- Every real symmetric matrix is orthogonally diagonalizable: A = Q D Q^T.',
  },
];

export const INITIAL_RESOURCES: StudyResource[] = [
  {
    id: 'res-1',
    title: 'Midterm Review Packet — Dynamic Programming',
    course: 'CS 301',
    folder: 'Computer Science',
    type: 'PDF Guide',
    size: '2.4 MB',
    author: 'Prof. Tariq Mahmood',
    summary:
      'Covers 0/1 knapsack, edit distance, longest increasing subsequence, and space-optimized bottom-up tables with 12 worked exam solutions.',
    bookmarked: true,
  },
  {
    id: 'res-2',
    title: 'Week 9 Slides: Open-Economy Exchange Rates',
    course: 'ECON 214',
    folder: 'Economics',
    type: 'Lecture Deck',
    size: '4.1 MB',
    author: 'Dr. Nadia Siddiqui',
    summary:
      'Mundell-Fleming model under floating vs fixed exchange rates, interest parity derivations, and central bank intervention case studies.',
    bookmarked: false,
  },
  {
    id: 'res-3',
    title: 'Practice Set 7: Orthogonality & Least Squares',
    course: 'MATH 220',
    folder: 'Mathematics',
    type: 'Problem Set',
    size: '1.1 MB',
    author: 'Math Dept.',
    summary:
      'Gram-Schmidt orthogonalization proofs, projection matrices onto subspaces, and QR decomposition exercises with answer key.',
    bookmarked: true,
  },
  {
    id: 'res-4',
    title: 'Organic Functional Groups & pKa Reference Sheet',
    course: 'CHEM 204',
    folder: 'Biology & Chemistry',
    type: 'Cheatsheet',
    size: '680 KB',
    author: '@zainab_malik',
    summary:
      'One-page printable reference of common nucleophiles, leaving groups, solvent polarities, and pKa benchmarks for exam prep.',
    bookmarked: false,
  },
];

export const INITIAL_TASKS: StudyTask[] = [
  {
    id: 'task-1',
    title: 'Complete Dynamic Programming Problem Set #6',
    course: 'CS 301',
    dueDate: '2026-11-24',
    dueLabel: 'Today · 11:59 PM',
    bucket: 'Today',
    durationMinutes: 90,
    priority: 'High',
    completed: false,
  },
  {
    id: 'task-2',
    title: 'Summarize Ch. 8 Monetary Policy readings',
    course: 'ECON 214',
    dueDate: '2026-11-24',
    dueLabel: 'Today · 6:00 PM',
    bucket: 'Today',
    durationMinutes: 45,
    priority: 'Medium',
    completed: true,
  },
  {
    id: 'task-3',
    title: 'Review Linear Algebra Eigenvalue proofs with @bilal_ahmed',
    course: 'MATH 220',
    dueDate: '2026-11-25',
    dueLabel: 'Tomorrow · 3:30 PM',
    bucket: 'Upcoming',
    durationMinutes: 60,
    priority: 'High',
    completed: false,
  },
  {
    id: 'task-4',
    title: 'Draft Lab 5 Methodology section',
    course: 'BIO 112',
    dueDate: '2026-11-27',
    dueLabel: 'Fri, Nov 27 · 5:00 PM',
    bucket: 'Upcoming',
    durationMinutes: 75,
    priority: 'Medium',
    completed: false,
  },
  {
    id: 'task-5',
    title: 'Organize annotated bibliography for seminar paper',
    course: 'HIST 108',
    dueDate: '2026-11-29',
    dueLabel: 'Sun, Nov 29 · 8:00 PM',
    bucket: 'Upcoming',
    durationMinutes: 40,
    priority: 'Low',
    completed: true,
  },
];

export const SAMPLE_QUIZZES: QuizDeck[] = [
  {
    id: 'deck-cs301',
    title: 'Algorithms & Complexity Fundamentals',
    topic: 'Algorithms & Data Structures',
    difficulty: 'Intermediate',
    questions: [
      {
        id: 'cs-1',
        question:
          'What is the worst-case time complexity of building a binary heap from an unsorted array of n elements using bottom-up heapify?',
        options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(n^2)'],
        correctIndex: 1,
        explanation:
          'Bottom-up heap construction runs in O(n) time because most nodes sit near the leaves and require very few sift-down steps.',
      },
      {
        id: 'cs-2',
        question:
          'Which shortest-path algorithm correctly detects negative-weight cycles reachable from the source vertex?',
        options: [
          'Dijkstra’s algorithm',
          'Prim’s algorithm',
          'Bellman-Ford algorithm',
          'Breadth-First Search',
        ],
        correctIndex: 2,
        explanation:
          'Bellman-Ford relaxes all edges V - 1 times; if a V-th pass still reduces a distance estimate, a negative-weight cycle exists.',
      },
      {
        id: 'cs-3',
        question:
          'In amortized analysis of a dynamic array that doubles capacity upon resizing, what is the amortized cost of an append operation?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        correctIndex: 0,
        explanation:
          'Doubling spreads the O(n) copy cost across n/2 subsequent insertions, yielding O(1) amortized time per append.',
      },
      {
        id: 'cs-4',
        question: 'Which property must a problem satisfy for dynamic programming to be applicable?',
        options: [
          'Strict monotonicity and constant space',
          'Optimal substructure and overlapping subproblems',
          'Bipartite graph representation',
          'Deterministic linear-time sorting',
        ],
        correctIndex: 1,
        explanation:
          'Dynamic programming solves problems by caching solutions to overlapping subproblems and combining optimal sub-solutions.',
      },
    ],
  },
  {
    id: 'deck-econ214',
    title: 'Macroeconomic Policy & Equilibrium',
    topic: 'Macroeconomics',
    difficulty: 'Beginner',
    questions: [
      {
        id: 'ec-1',
        question:
          'In the standard IS-LM model, an increase in government spending financed by borrowing shifts which curve?',
        options: [
          'IS curve to the right',
          'IS curve to the left',
          'LM curve to the right',
          'LM curve to the left',
        ],
        correctIndex: 0,
        explanation:
          'Higher government expenditure raises planned aggregate demand at every interest rate, shifting the IS curve rightward.',
      },
      {
        id: 'ec-2',
        question:
          'When a central bank conducts an open-market purchase of government bonds, what is the immediate effect on the money supply?',
        options: [
          'Money supply decreases and interest rates rise',
          'Money supply increases and interest rates fall',
          'Money supply stays constant while taxes fall',
          'Reserve requirements automatically double',
        ],
        correctIndex: 1,
        explanation:
          'Buying bonds injects reserves into the banking system, expanding the money supply and pushing short-term interest rates down.',
      },
      {
        id: 'ec-3',
        question:
          'Which unemployment category reflects workers temporarily transitioning between jobs or entering the labor force?',
        options: [
          'Structural unemployment',
          'Cyclical unemployment',
          'Frictional unemployment',
          'Seasonal unemployment',
        ],
        correctIndex: 2,
        explanation:
          'Frictional unemployment arises naturally from the time required to match job seekers with available positions.',
      },
    ],
  },
];

export const INITIAL_PEERS: PeerContact[] = [
  {
    id: 'peer-bilal',
    fullName: 'Bilal Ahmed',
    username: '@bilal_ahmed',
    major: 'Computer Science',
    year: 'Junior',
    avatar: ASSETS.bilal,
    status: 'Online',
    unreadCount: 2,
    messages: [
      {
        id: 'm-1',
        senderUsername: '@bilal_ahmed',
        text: 'Assalam o Alaikum Ayesha! Did you finish problem 4 on the CS 301 Dynamic Programming sheet?',
        timestamp: '10:14 AM',
      },
      {
        id: 'm-2',
        senderUsername: '@ayesha_tariq',
        text: 'Just finished the recurrence relation. Remember to memoize both the index and remaining capacity.',
        timestamp: '10:17 AM',
      },
      {
        id: 'm-3',
        senderUsername: '@bilal_ahmed',
        text: 'Lifesaver. Sharing my clean whiteboard diagram and LaTeX notes from yesterday’s review session.',
        timestamp: '10:21 AM',
        attachment: {
          id: 'att-1',
          name: 'CS301_DP_Recurrence_Notes.pdf',
          fileType: 'pdf',
          size: '1.4 MB',
        },
      },
      {
        id: 'm-4',
        senderUsername: '@bilal_ahmed',
        text: 'Free for a quick 15-min call before 4 PM to compare proofs?',
        timestamp: '10:22 AM',
      },
    ],
  },
  {
    id: 'peer-zainab',
    fullName: 'Zainab Malik',
    username: '@zainab_malik',
    major: 'Software Engineering',
    year: 'Senior',
    avatar: ASSETS.zainab,
    status: 'In Study Session',
    unreadCount: 0,
    messages: [
      {
        id: 'm-c1',
        senderUsername: '@zainab_malik',
        text: 'Here is the study room photo from Main Library 3rd floor — quiet tables are open right now.',
        timestamp: 'Yesterday',
        attachment: {
          id: 'att-2',
          name: 'Main_Library_Reading_Room.jpg',
          fileType: 'image',
          size: '840 KB',
          previewUrl: ASSETS.campusHero,
        },
      },
      {
        id: 'm-c2',
        senderUsername: '@ayesha_tariq',
        text: 'Heading over in 10 minutes with the SE 301 flashcards!',
        timestamp: 'Yesterday',
      },
    ],
  },
  {
    id: 'peer-hamza',
    fullName: 'Hamza Khalid',
    username: '@hamza_khalid',
    major: 'Computer Science',
    year: 'Sophomore',
    avatar: ASSETS.hamza,
    status: 'Online',
    unreadCount: 1,
    messages: [
      {
        id: 'm-m1',
        senderUsername: '@hamza_khalid',
        text: 'Saw your Algorithms textbook listing on the Exchange Board — is it still available to swap?',
        timestamp: '9:05 AM',
      },
    ],
  },
];

export const INITIAL_POSTS: CommunityPost[] = [
  {
    id: 'post-1',
    title: 'Best intuition for proving NP-completeness via polynomial reductions?',
    body: 'I always mix up the direction of the reduction when proving a new problem X is NP-hard. Does anyone have a reliable checklist for reducing a known NP-complete problem (like 3-SAT) to X?',
    subject: 'Computer Science',
    authorName: 'Bilal Ahmed',
    authorUsername: '@bilal_ahmed',
    authorAvatar: ASSETS.bilal,
    createdAt: '2 hours ago',
    upvotes: 24,
    upvotedByMe: false,
    replies: [
      {
        id: 'rep-1',
        authorName: 'Ayesha Tariq',
        authorUsername: '@ayesha_tariq',
        text: 'Always reduce FROM the known hard problem TO the new problem (Known ≤p New). Think: if I could solve New fast, I would accidentally solve 3-SAT fast.',
        createdAt: '1 hour ago',
      },
      {
        id: 'rep-2',
        authorName: 'Zainab Malik',
        authorUsername: '@zainab_malik',
        text: 'Also don’t forget step 1 on exams: show the new problem is in NP first by giving a polynomial-time verifier!',
        createdAt: '42 min ago',
      },
    ],
  },
  {
    id: 'post-2',
    title: 'Looking for 2 teammates for the Superior Winter Sustainability Hackathon',
    body: 'We are building a campus cafe food waste forecasting dashboard using student meal data. Need a frontend developer and someone comfortable with basic data visualization.',
    subject: 'Campus Projects',
    authorName: 'Hamza Khalid',
    authorUsername: '@hamza_khalid',
    authorAvatar: ASSETS.hamza,
    createdAt: '5 hours ago',
    upvotes: 17,
    upvotedByMe: true,
    replies: [
      {
        id: 'rep-3',
        authorName: 'Bilal Ahmed',
        authorUsername: '@bilal_ahmed',
        text: 'Interested! I can help with the Python forecasting pipeline or React charts. Messaging you now.',
        createdAt: '3 hours ago',
      },
    ],
  },
  {
    id: 'post-3',
    title: 'Annotated Software Engineering UML & Design Patterns flashcards (Chapters 1–10)',
    body: 'Uploaded my complete semester summary covering Observer, Strategy, Factory, and Clean Architecture diagrams. Drop a reply if you spot any typo.',
    subject: 'Computer Science',
    authorName: 'Zainab Malik',
    authorUsername: '@zainab_malik',
    authorAvatar: ASSETS.zainab,
    createdAt: 'Yesterday',
    upvotes: 39,
    upvotedByMe: false,
    replies: [],
  },
  {
    id: 'post-flagged-1',
    title: 'Selling guaranteed midterm answer keys for ECON 214 — DM me',
    body: 'Message for private exam files from previous sections.',
    subject: 'Economics',
    authorName: 'Usman Raza',
    authorUsername: '@usman_raza',
    authorAvatar: ASSETS.hamza,
    createdAt: '3 hours ago',
    upvotes: 0,
    upvotedByMe: false,
    replies: [],
    flagged: true,
    flagReason: 'Academic integrity policy violation (exam answer solicitation)',
  },
];

export const INITIAL_EXCHANGE_ITEMS: ExchangeItem[] = [
  {
    id: 'ex-1',
    title: 'Introduction to Algorithms (CLRS, 4th Edition)',
    category: 'Textbook',
    course: 'CS 301',
    condition: 'Like New',
    terms: 'Swap for Linear Algebra book or PKR 2,500',
    ownerName: 'Bilal Ahmed',
    ownerUsername: '@bilal_ahmed',
    postedAt: 'Today',
    available: true,
  },
  {
    id: 'ex-2',
    title: 'Complete Macroeconomics Annotated Lecture Binder',
    category: 'Lecture Notes',
    course: 'ECON 214',
    condition: 'Annotated',
    terms: 'Free for CS/SE & Econ students',
    ownerName: 'Hamza Khalid',
    ownerUsername: '@hamza_khalid',
    postedAt: 'Yesterday',
    available: true,
  },
  {
    id: 'ex-3',
    title: 'Software Design & Architecture Reference Pack',
    category: 'Lab Kit',
    course: 'SE 304',
    condition: 'Good',
    terms: 'Swap or PKR 1,200',
    ownerName: 'Zainab Malik',
    ownerUsername: '@zainab_malik',
    postedAt: '2 days ago',
    available: true,
  },
  {
    id: 'ex-4',
    title: 'Casio fx-991EX ClassWiz Scientific Calculator',
    category: 'Calculator',
    course: 'MATH 220',
    condition: 'Like New',
    terms: 'PKR 3,800',
    ownerName: 'Ayesha Tariq',
    ownerUsername: '@ayesha_tariq',
    postedAt: '3 days ago',
    available: true,
  },
];

export const INITIAL_OPPORTUNITIES: OpportunityItem[] = [
  {
    id: 'opp-1',
    title: 'Software Engineering Summer Intern (Distributed Systems)',
    organization: 'Meridian Cloud Labs',
    category: 'Internship',
    location: 'Seattle, WA · Hybrid',
    deadline: 'Dec 12, 2026',
    stipendOrDetail: '$48/hr · Housing stipend',
    description:
      'Open to sophomores and juniors in CS or related disciplines. Work alongside core infrastructure engineers on real-time observability pipelines.',
    saved: true,
    registered: false,
  },
  {
    id: 'opp-2',
    title: 'Applied Econometrics & Causal Inference Workshop',
    organization: 'Department of Economics',
    category: 'Workshop',
    location: 'Hall of Sciences · Room 204',
    deadline: 'Nov 28, 2026',
    stipendOrDetail: 'Free · Certificate included',
    description:
      'Hands-on 3-hour R and Python workshop covering difference-in-differences, instrumental variables, and regression discontinuity designs.',
    saved: false,
    registered: true,
  },
  {
    id: 'opp-3',
    title: 'Superior University Winter Civic Tech Hackathon',
    organization: 'Student Innovation Council',
    category: 'Hackathon',
    location: 'Engineering Atrium · Lahore Campus',
    deadline: 'Dec 04, 2026',
    stipendOrDetail: 'PKR 150,000 in prizes · Meals provided',
    description:
      '36-hour weekend build sprint tackling campus sustainability, accessible transit, and open academic tooling. Teams of 2–4 welcome.',
    saved: false,
    registered: false,
  },
  {
    id: 'opp-4',
    title: 'Undergraduate Research Fellowship — Applied AI & Systems',
    organization: 'Computing Research Lab',
    category: 'Internship',
    location: 'On Campus · 12 hrs/week',
    deadline: 'Dec 18, 2026',
    stipendOrDetail: 'PKR 45,000 semester grant',
    description:
      'Collaborate with graduate researchers analyzing real-world software engineering and machine learning datasets. Strong Python or CS coursework preferred.',
    saved: false,
    registered: false,
  },
  {
    id: 'opp-5',
    title: 'Faculty Seminar: Ethics of Automated Decision Systems',
    organization: 'Center for Technology & Society',
    category: 'Seminar',
    location: 'Main Library Auditorium',
    deadline: 'Nov 30, 2026',
    stipendOrDetail: 'Open seating · Q&A reception',
    description:
      'Guest panel examining algorithmic fairness in credit markets, healthcare triage, and university admissions.',
    saved: false,
    registered: false,
  },
];

export const INITIAL_LOST_FOUND: LostFoundItem[] = [
  {
    id: 'lf-1',
    title: 'Silver MacBook Air USB-C Charger (67W)',
    status: 'Found',
    location: 'Main Library · 3rd Floor Quiet Zone',
    reportedAt: 'Today, 11:30 AM',
    reporterName: 'Zainab Malik',
    reporterUsername: '@zainab_malik',
    description:
      'Left plugged into table 14 near the east window. Dropped off at the front circulation desk.',
  },
  {
    id: 'lf-2',
    title: 'Navy Insulated Water Bottle with CS Sticker',
    status: 'Lost',
    location: 'CS Block · Lecture Room 105',
    reportedAt: 'Yesterday, 4:45 PM',
    reporterName: 'Bilal Ahmed',
    reporterUsername: '@bilal_ahmed',
    description: 'Matte navy bottle with a small geometric sticker near the base.',
  },
  {
    id: 'lf-3',
    title: 'Student ID Card & Keychain on Lanyard',
    status: 'Claimed',
    location: 'Campus Commons Cafe',
    reportedAt: 'Nov 21',
    reporterName: 'Hamza Khalid',
    reporterUsername: '@hamza_khalid',
    description: 'Returned to owner via campus security office.',
  },
  {
    id: 'lf-4',
    title: 'Black Sony WH-1000XM5 Headphones in Case',
    status: 'Lost',
    location: 'Main Library · Study Pod B',
    reportedAt: 'Today, 9:15 AM',
    reporterName: 'Ayesha Tariq',
    reporterUsername: '@ayesha_tariq',
    description: 'Zippered charcoal hard case left under desk after morning study group.',
  },
];

export const INITIAL_BADGES: BadgeItem[] = [
  {
    id: 'b-1',
    title: 'Deep Focus Streak',
    description: 'Completed scheduled study sessions 7 days in a row.',
    criteria: '7-day study streak',
    earned: true,
    progress: '9 / 7 days',
    earnedDate: 'Nov 19, 2026',
  },
  {
    id: 'b-2',
    title: 'Quiz Tactician',
    description: 'Scored 80% or higher across 10 practice quizzes.',
    criteria: '10 quizzes ≥ 80%',
    earned: true,
    progress: '14 / 10 quizzes',
    earnedDate: 'Nov 15, 2026',
  },
  {
    id: 'b-3',
    title: 'Campus Contributor',
    description: 'Shared verified notes or answered 5 peer community questions.',
    criteria: '5 helpful contributions',
    earned: true,
    progress: '7 / 5 contributions',
    earnedDate: 'Nov 10, 2026',
  },
  {
    id: 'b-4',
    title: 'AI Study Architect',
    description: 'Saved 5 structured AI study summaries directly to your Notes Library.',
    criteria: '5 AI notes saved',
    earned: false,
    progress: '3 / 5 saved',
  },
  {
    id: 'b-5',
    title: 'Zero-Overdue Term',
    description: 'Finish 20 planner tasks before their scheduled deadline.',
    criteria: '20 on-time tasks',
    earned: false,
    progress: '16 / 20 tasks',
  },
  {
    id: 'b-6',
    title: 'Peer Mentor',
    description: 'Host 3 collaborative audio or video study calls with classmates.',
    criteria: '3 peer study calls',
    earned: false,
    progress: '1 / 3 calls',
  },
];

export const INITIAL_FEEDBACK: FeedbackSubmission[] = [
  {
    id: 'fb-1',
    senderName: 'Bilal Ahmed',
    senderUsername: '@bilal_ahmed',
    category: 'Feature Request',
    subject: 'Add Pomodoro timer inside Smart Study Planner',
    message:
      'Would love a 25/5 focus timer attached directly to each study task so we can track actual minutes spent.',
    rating: 5,
    createdAt: 'Yesterday',
    status: 'Open',
  },
  {
    id: 'fb-2',
    senderName: 'Zainab Malik',
    senderUsername: '@zainab_malik',
    category: 'Academic Content',
    subject: 'Export AI quizzes to printable PDF',
    message:
      'The generated software engineering quizzes are super helpful for our study group. A print view would make exam prep even faster.',
    rating: 5,
    createdAt: 'Nov 20',
    status: 'Resolved',
  },
];

export const INITIAL_ADMIN_USERS: AdminUserRecord[] = [
  {
    id: 'u-1',
    fullName: 'Ayesha Tariq',
    username: '@ayesha_tariq',
    university: 'Superior University',
    email: 'ayesha.tariq@superior.edu.pk',
    major: 'Software Engineering',
    role: 'Student',
    status: 'Active',
    joinedAt: 'Sep 02, 2025',
  },
  {
    id: 'u-2',
    fullName: 'Bilal Ahmed',
    username: '@bilal_ahmed',
    university: 'Superior University',
    email: 'bilal.ahmed@superior.edu.pk',
    major: 'Computer Science',
    role: 'Moderator',
    status: 'Active',
    joinedAt: 'Sep 05, 2025',
  },
  {
    id: 'u-3',
    fullName: 'Zainab Malik',
    username: '@zainab_malik',
    university: 'Superior University',
    email: 'zainab.malik@superior.edu.pk',
    major: 'Software Engineering',
    role: 'Student',
    status: 'Active',
    joinedAt: 'Sep 11, 2025',
  },
  {
    id: 'u-4',
    fullName: 'Hamza Khalid',
    username: '@hamza_khalid',
    university: 'Superior University',
    email: 'hamza.khalid@superior.edu.pk',
    major: 'Computer Science',
    role: 'Student',
    status: 'Active',
    joinedAt: 'Jan 14, 2026',
  },
  {
    id: 'u-5',
    fullName: 'Usman Raza',
    username: '@usman_raza',
    university: 'Superior University',
    email: 'usman.raza@superior.edu.pk',
    major: 'Software Engineering',
    role: 'Student',
    status: 'Suspended',
    joinedAt: 'Oct 08, 2026',
  },
];
