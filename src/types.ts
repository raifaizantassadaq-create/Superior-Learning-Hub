export type NavTab =
  | 'overview'
  | 'library'
  | 'ai-assistant'
  | 'planner'
  | 'quiz'
  | 'chat'
  | 'meet'
  | 'community'
  | 'opportunities'
  | 'profile'
  | 'admin';

export interface StudentProfile {
  id?: string;
  fullName: string;
  username: string;
  university: string;
  email: string;
  major: string;
  year: string;
  bio: string;
  avatar: string;
  role?: 'student' | 'admin';
  plan: 'Free Student' | 'Superior Pro';
  studyHoursWeek: number;
  quizzesCompleted: number;
  streakDays: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  targetTab: NavTab;
}

export interface ActivityEvent {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: 'Study' | 'Quiz' | 'Chat' | 'Community';
  targetTab: NavTab;
}

export interface StudyNote {
  id: string;
  title: string;
  course: string;
  folder: string;
  updatedAt: string;
  readTime: string;
  content: string;
  bookmarked?: boolean;
  source?: 'Manual' | 'AI Assistant';
}

export interface StudyResource {
  id: string;
  title: string;
  course: string;
  folder: string;
  type: 'PDF Guide' | 'Lecture Deck' | 'Problem Set' | 'Cheatsheet';
  size: string;
  author: string;
  summary: string;
  bookmarked: boolean;
}

export type TaskPriority = 'High' | 'Medium' | 'Low';

export interface StudyTask {
  id: string;
  title: string;
  course: string;
  dueDate: string;
  dueLabel: string;
  bucket: 'Today' | 'Upcoming';
  durationMinutes: number;
  priority: TaskPriority;
  completed: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  correctAnswer?: string;
  explanation: string;
}

export interface QuizDeck {
  id: string;
  title: string;
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  questions: QuizQuestion[];
}

export interface ChatAttachment {
  id: string;
  name: string;
  fileType: 'pdf' | 'image' | 'text' | 'file';
  mimeType?: string;
  size: string;
  url?: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  clientTempId?: string;
  senderId?: string;
  receiverId?: string;
  senderUsername: string;
  text: string;
  timestamp: string;
  createdAt?: string;
  attachment?: ChatAttachment;
  deliveryStatus?: 'sending' | 'sent' | 'failed';
}

export interface PeerContact {
  id: string;
  fullName: string;
  username: string;
  major: string;
  year: string;
  avatar: string;
  status: 'Online' | 'In Study Session' | 'Offline';
  unreadCount: number;
  messages: ChatMessage[];
}

export type CallSignalType =
  | 'call-invite'
  | 'call-accept'
  | 'ringing'
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'reject'
  | 'call-end'
  | 'end';

export interface CallSignalRecord {
  id?: string;
  call_id?: string;
  caller_id: string;
  callee_id: string;
  call_type: 'audio' | 'video';
  signal_type: CallSignalType;
  payload: Record<string, unknown> | null;
  created_at?: string;
}

export interface CommunityReply {
  id: string;
  authorName: string;
  authorUsername: string;
  text: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  title: string;
  body: string;
  subject: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  createdAt: string;
  upvotes: number;
  upvotedByMe: boolean;
  replies: CommunityReply[];
  flagged?: boolean;
  flagReason?: string;
}

export interface ExchangeItem {
  id: string;
  title: string;
  category: 'Textbook' | 'Lecture Notes' | 'Lab Kit' | 'Calculator';
  course: string;
  condition: 'Like New' | 'Annotated' | 'Good';
  terms: string;
  ownerName: string;
  ownerUsername: string;
  postedAt: string;
  available: boolean;
  claimedBy?: string;
}

export interface OpportunityItem {
  id: string;
  title: string;
  organization: string;
  category: 'Internship' | 'Workshop' | 'Hackathon' | 'Seminar';
  location: string;
  deadline: string;
  stipendOrDetail: string;
  description: string;
  saved: boolean;
  registered: boolean;
}

export type LostFoundStatus = 'Lost' | 'Found' | 'Claimed';

export interface LostFoundItem {
  id: string;
  title: string;
  status: LostFoundStatus;
  location: string;
  reportedAt: string;
  reporterName: string;
  reporterUsername: string;
  description: string;
}

export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  criteria: string;
  earned: boolean;
  progress: string;
  earnedDate?: string;
}

export interface FeedbackSubmission {
  id: string;
  senderName: string;
  senderUsername: string;
  category: 'Feature Request' | 'Bug Report' | 'Academic Content' | 'General' | 'Contact Inquiry';
  subject: string;
  message: string;
  rating: number;
  createdAt: string;
  status: 'Open' | 'Resolved';
}

export interface AdminUserRecord {
  id: string;
  fullName: string;
  username: string;
  university: string;
  email: string;
  major: string;
  role: 'Student' | 'Moderator' | 'Admin';
  status: 'Active' | 'Suspended';
  joinedAt: string;
}

export interface CampusAnnouncement {
  id: string;
  title: string;
  message: string;
  category: 'General Notice' | 'Exam Update' | 'Campus Event';
  authorUsername: string;
  updatedAt: string;
}
