import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  BookCopy,
  MessageSquare,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import type { CommunityPost, ExchangeItem, StudentProfile } from '../types';
import { Avatar } from './Avatar';

interface CommunityViewProps {
  currentUser: StudentProfile;
  posts: CommunityPost[];
  exchangeItems: ExchangeItem[];
  onCreatePost: (title: string, subject: string, body: string) => void;
  onToggleUpvote: (postId: string) => void;
  onAddReply: (postId: string, text: string) => void;
  onCreateExchangeItem: (item: Omit<ExchangeItem, 'id' | 'postedAt' | 'available'>) => void;
  onToggleClaimExchangeItem: (itemId: string) => void;
  onMessagePeer: (username: string) => void;
}

export function CommunityView({
  currentUser,
  posts,
  exchangeItems,
  onCreatePost,
  onToggleUpvote,
  onAddReply,
  onCreateExchangeItem,
  onToggleClaimExchangeItem,
  onMessagePeer,
}: CommunityViewProps) {
  const [subTab, setSubTab] = useState<'discussions' | 'exchange'>('discussions');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(posts[0]?.id ?? null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [showPostForm, setShowPostForm] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postSubject, setPostSubject] = useState('Computer Science');
  const [postBody, setPostBody] = useState('');

  const [exchangeSearch, setExchangeSearch] = useState('');
  const [exchangeCategory, setExchangeCategory] = useState('All');
  const [showExchangeForm, setShowExchangeForm] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exCategory, setExCategory] = useState<ExchangeItem['category']>('Textbook');
  const [exCourse, setExCourse] = useState('CS 301');
  const [exCondition, setExCondition] = useState<ExchangeItem['condition']>('Like New');
  const [exTerms, setExTerms] = useState('Swap or Free');

  const visiblePosts = useMemo(() => {
    return posts.filter((p) => {
      if (p.flagged) return false;
      if (subjectFilter !== 'All' && p.subject !== subjectFilter) return false;
      return true;
    });
  }, [posts, subjectFilter]);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(posts.filter((p) => !p.flagged).map((p) => p.subject)));
    return ['All', ...unique];
  }, [posts]);

  const filteredExchange = useMemo(() => {
    const q = exchangeSearch.trim().toLowerCase();
    return exchangeItems.filter((item) => {
      if (exchangeCategory !== 'All' && item.category !== exchangeCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.course.toLowerCase().includes(q) ||
        item.ownerUsername.toLowerCase().includes(q)
      );
    });
  }, [exchangeItems, exchangeCategory, exchangeSearch]);

  const handlePostSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim()) return;
    onCreatePost(postTitle.trim(), postSubject, postBody.trim());
    setPostTitle('');
    setPostBody('');
    setShowPostForm(false);
  };

  const handleReplySubmit = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const text = (replyDrafts[postId] ?? '').trim();
    if (!text) return;
    onAddReply(postId, text);
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const handleExchangeSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!exTitle.trim()) return;
    onCreateExchangeItem({
      title: exTitle.trim(),
      category: exCategory,
      course: exCourse.trim() || 'General',
      condition: exCondition,
      terms: exTerms.trim() || 'Swap',
      ownerName: currentUser.fullName,
      ownerUsername: currentUser.username,
    });
    setExTitle('');
    setShowExchangeForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
            Student Community & Exchange
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Ask academic questions, form project teams, or swap textbooks and annotated notes with
            classmates.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('discussions')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'discussions'
                  ? 'bg-white text-[#8C1D7D] shadow-xs'
                  : 'text-[#524B5E] hover:text-[#1E1B24]'
              }`}
            >
              Discussion Feed
            </button>
            <button
              type="button"
              onClick={() => setSubTab('exchange')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'exchange'
                  ? 'bg-white text-[#8C1D7D] shadow-xs'
                  : 'text-[#524B5E] hover:text-[#1E1B24]'
              }`}
            >
              Book & Notes Exchange
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              subTab === 'discussions' ? setShowPostForm(true) : setShowExchangeForm(true)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'discussions' ? 'New Discussion' : 'List Resource'}
          </button>
        </div>
      </div>

      {subTab === 'discussions' ? (
        <div className="space-y-4">
          {/* Subject Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {subjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSubjectFilter(subj)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subjectFilter === subj
                    ? 'bg-[#F4EEF8] text-[#8C1D7D] border border-[#E9D8EE]'
                    : 'text-[#524B5E] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 hover:text-[#1E1B24]'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>

          {/* Posts Feed */}
          <div className="space-y-4">
            {visiblePosts.map((post) => {
              const isExpanded = expandedPostId === post.id;
              return (
                <article
                  key={post.id}
                  className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex items-start gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleUpvote(post.id)}
                      aria-label={`Upvote ${post.title}`}
                      className={`w-12 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 ${
                        post.upvotedByMe
                          ? 'bg-[#F4EEF8] border-[#D4B5DF] text-[#8C1D7D]'
                          : 'bg-[#FAF7FC] border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/40 hover:text-[#8C1D7D]'
                      }`}
                    >
                      <ArrowUp className="w-4 h-4" />
                      <span className="text-xs font-mono font-semibold tabular-nums">
                        {post.upvotes}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#787086]">
                        <Avatar src={post.authorAvatar} name={post.authorName} size="sm" />
                        <span className="font-medium text-[#1E1B24]">{post.authorName}</span>
                        <span className="font-mono text-[#8C1D7D]">{post.authorUsername}</span>
                        <span aria-hidden="true">·</span>
                        <span>{post.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{post.createdAt}</span>
                      </div>

                      <h2 className="font-display text-lg font-semibold text-[#1E1B24] mt-2.5 leading-snug">
                        {post.title}
                      </h2>
                      <p className="text-sm text-[#524B5E] mt-1.5 leading-relaxed">{post.body}</p>

                      <div className="mt-4 pt-3 border-t border-[#F1E6F5] flex items-center gap-4 text-xs">
                        <button
                          type="button"
                          onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                          className="inline-flex items-center gap-1.5 font-medium text-[#524B5E] hover:text-[#8C1D7D] transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span className="tabular-nums">
                            {post.replies.length}{' '}
                            {post.replies.length === 1 ? 'reply' : 'replies'}
                          </span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t border-[#F1E6F5] space-y-3">
                          {post.replies.length === 0 ? (
                            <p className="text-xs text-[#787086]">
                              No replies yet. Share your study perspective below.
                            </p>
                          ) : (
                            post.replies.map((reply) => (
                              <div
                                key={reply.id}
                                className="pl-4 border-l border-[#E9D8EE] space-y-1"
                              >
                                <p className="text-xs text-[#787086]">
                                  <strong className="text-[#1E1B24]">{reply.authorName}</strong>{' '}
                                  <span className="font-mono text-[#8C1D7D]">
                                    {reply.authorUsername}
                                  </span>{' '}
                                  · {reply.createdAt}
                                </p>
                                <p className="text-sm text-[#524B5E] leading-relaxed">
                                  {reply.text}
                                </p>
                              </div>
                            ))
                          )}

                          <form
                            onSubmit={(e) => handleReplySubmit(e, post.id)}
                            className="flex items-center gap-2 pt-2"
                          >
                            <input
                              type="text"
                              value={replyDrafts[post.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              placeholder="Write a helpful reply..."
                              className="flex-1 px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:bg-white focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="px-4 py-2 bg-[#8C1D7D] hover:bg-[#7A186D] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Reply
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Exchange Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl overflow-x-auto">
              {(['All', 'Textbook', 'Lecture Notes', 'Lab Kit', 'Calculator'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setExchangeCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      exchangeCategory === cat
                        ? 'bg-white text-[#8C1D7D] shadow-xs'
                        : 'text-[#524B5E] hover:text-[#1E1B24]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#8E849D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={exchangeSearch}
                onChange={(e) => setExchangeSearch(e.target.value)}
                placeholder="Search title, course, @user..."
                className="w-full pl-9 pr-3 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-white border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:outline-none"
              />
            </div>
          </div>

          {/* Exchange Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredExchange.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#787086]">
                    {item.category} · {item.course} · {item.condition}
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#1E1B24] mt-1.5">
                    {item.title}
                  </h3>
                  <p className="text-sm font-medium text-[#8C1D7D] mt-2">{item.terms}</p>
                </div>

                <div className="pt-4 border-t border-[#F1E6F5] flex items-center justify-between gap-3">
                  <div className="text-xs text-[#787086] min-w-0 truncate">
                    Listed by <strong className="text-[#1E1B24]">{item.ownerName}</strong>{' '}
                    <span className="font-mono text-[#8C1D7D]">{item.ownerUsername}</span> ·{' '}
                    {item.postedAt}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleClaimExchangeItem(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                        item.available
                          ? 'text-white bg-[#8C1D7D] hover:bg-[#7A186D]'
                          : 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                      }`}
                    >
                      {item.available ? 'Claim Item' : 'Claimed ✓'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onMessagePeer(item.ownerUsername)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-[#FAF7FC] border border-[#E9D8EE] hover:border-[#8C1D7D]/45 hover:text-[#8C1D7D] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <BookCopy className="w-3.5 h-3.5" />
                      Message
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Post Modal */}
      {showPostForm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#F1E6F5]">
              <h3 className="font-display text-lg font-semibold text-[#1E1B24]">
                Start a Community Discussion
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowPostForm(false)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] hover:bg-[#F4EEF8] rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePostSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Ask a clear question or share a study topic..."
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Subject</label>
                <select
                  value={postSubject}
                  onChange={(e) => setPostSubject(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                >
                  <option value="Computer Science">Computer Science</option>
                  <option value="Economics">Economics</option>
                  <option value="Biology & Chemistry">Biology & Chemistry</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="Campus Projects">Campus Projects</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Details</label>
                <textarea
                  required
                  rows={4}
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Provide context, course number, or what you have tried so far..."
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPostForm(false)}
                  className="px-4 py-2 text-sm font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap"
                >
                  Publish Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* List Exchange Item Modal */}
      {showExchangeForm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#F1E6F5]">
              <h3 className="font-display text-lg font-semibold text-[#1E1B24]">
                List Book or Study Resource
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowExchangeForm(false)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] hover:bg-[#F4EEF8] rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleExchangeSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  placeholder="e.g., Linear Algebra Done Right (4th Ed.)"
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-[#1E1B24] mb-1">Category</label>
                  <select
                    value={exCategory}
                    onChange={(e) => setExCategory(e.target.value as ExchangeItem['category'])}
                    className="w-full px-3 py-2 text-sm text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  >
                    <option value="Textbook">Textbook</option>
                    <option value="Lecture Notes">Lecture Notes</option>
                    <option value="Lab Kit">Lab Kit</option>
                    <option value="Calculator">Calculator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1E1B24] mb-1">Course</label>
                  <input
                    type="text"
                    value={exCourse}
                    onChange={(e) => setExCourse(e.target.value)}
                    placeholder="MATH 220"
                    className="w-full px-3 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-[#1E1B24] mb-1">Condition</label>
                  <select
                    value={exCondition}
                    onChange={(e) => setExCondition(e.target.value as ExchangeItem['condition'])}
                    className="w-full px-3 py-2 text-sm text-[#1E1B24] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  >
                    <option value="Like New">Like New</option>
                    <option value="Annotated">Annotated</option>
                    <option value="Good">Good</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1E1B24] mb-1">
                    Exchange Terms
                  </label>
                  <input
                    type="text"
                    value={exTerms}
                    onChange={(e) => setExTerms(e.target.value)}
                    placeholder="Free, Swap, or $25"
                    className="w-full px-3 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExchangeForm(false)}
                  className="px-4 py-2 text-sm font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap"
                >
                  Post Listing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
