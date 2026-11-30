import { useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Download,
  Eye,
  FileText,
  Folder,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { StudyNote, StudyResource } from '../types';

interface AcademicHubViewProps {
  notes: StudyNote[];
  resources: StudyResource[];
  initialSelectedNoteId?: string | null;
  onAddNote: (note: Omit<StudyNote, 'id' | 'updatedAt' | 'readTime'>) => void;
  onUpdateNote: (id: string, content: string) => void;
  onDeleteNote: (id: string) => void;
  onToggleNoteBookmark: (id: string) => void;
  onToggleResourceBookmark: (id: string) => void;
}

export function AcademicHubView({
  notes,
  resources,
  initialSelectedNoteId,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onToggleNoteBookmark,
  onToggleResourceBookmark,
}: AcademicHubViewProps) {
  const [selectedFolder, setSelectedFolder] = useState('All Subjects');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);

  const [previewNoteId, setPreviewNoteId] = useState<string | null>(initialSelectedNoteId ?? null);
  const [previewResource, setPreviewResource] = useState<StudyResource | null>(null);

  const [showNewNoteModal, setShowNewNoteModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCourse, setNewCourse] = useState('CS 301 · Algorithms');
  const [newFolder, setNewFolder] = useState('Computer Science');
  const [newContent, setNewContent] = useState('');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => set.add(n.folder));
    resources.forEach((r) => set.add(r.folder));
    return ['All Subjects', ...Array.from(set)];
  }, [notes, resources]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (selectedFolder !== 'All Subjects' && n.folder !== selectedFolder) return false;
      if (onlyBookmarked && !n.bookmarked) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.course.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      );
    });
  }, [notes, selectedFolder, onlyBookmarked, searchQuery]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (selectedFolder !== 'All Subjects' && r.folder !== selectedFolder) return false;
      if (onlyBookmarked && !r.bookmarked) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.course.toLowerCase().includes(q) ||
        r.author.toLowerCase().includes(q)
      );
    });
  }, [resources, selectedFolder, onlyBookmarked, searchQuery]);

  const previewNote = notes.find((n) => n.id === previewNoteId) ?? null;

  const handleCreateNote = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onAddNote({
      title: newTitle.trim(),
      course: newCourse.trim() || 'General Course',
      folder: newFolder,
      content: newContent.trim(),
      bookmarked: false,
      source: 'Manual',
    });
    setNewTitle('');
    setNewContent('');
    setShowNewNoteModal(false);
  };

  const handleDownloadResource = (res: StudyResource) => {
    setDownloadToast(`Downloaded "${res.title}" (${res.size})`);
    setTimeout(() => setDownloadToast(null), 2600);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1B24]">
            Academic Learning Hub
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Organized subject folders, interactive lecture notes, and downloadable course PDFs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewNoteModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Lecture Note
        </button>
      </div>

      {/* Subject Folders Row */}
      <section aria-label="Subject folders" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {folders.map((folder) => {
          const isSelected = selectedFolder === folder;
          const itemCount =
            folder === 'All Subjects'
              ? notes.length + resources.length
              : notes.filter((n) => n.folder === folder).length +
                resources.filter((r) => r.folder === folder).length;
          return (
            <button
              key={folder}
              type="button"
              onClick={() => setSelectedFolder(folder)}
              className={`text-left p-4 rounded-2xl border transition-all ${
                isSelected
                  ? 'bg-[#F4EEF8] border-[#8C1D7D] text-[#8C1D7D]'
                  : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:border-[#8C1D7D]/40'
              }`}
            >
              <Folder
                className={`w-4 h-4 mb-2 ${isSelected ? 'text-[#8C1D7D]' : 'text-[#8E849D]'}`}
              />
              <p className="text-sm font-semibold truncate">{folder}</p>
              <p className="text-xs opacity-75 mt-0.5 tabular-nums">{itemCount} items</p>
            </button>
          );
        })}
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8E849D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter lecture notes, courses, or PDF guides..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E9D8EE] rounded-xl text-[#1E1B24] placeholder:text-[#8E849D] focus:border-[#8C1D7D] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyBookmarked((prev) => !prev)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap self-start sm:self-auto ${
            onlyBookmarked
              ? 'bg-[#F4EEF8] border-[#8C1D7D] text-[#8C1D7D]'
              : 'bg-white border-[#E9D8EE] text-[#524B5E] hover:bg-[#FAF7FC]'
          }`}
        >
          <Bookmark className={`w-3.5 h-3.5 ${onlyBookmarked ? 'fill-current' : ''}`} />
          Bookmarked Only
        </button>
      </div>

      {downloadToast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#F4EEF8] border border-[#E9D8EE] text-xs font-medium text-[#8C1D7D]">
          {downloadToast}
        </div>
      )}

      {/* Lecture Notes Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#1E1B24]">
            Lecture Notes ({filteredNotes.length})
          </h2>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="bg-white border border-[#E9D8EE] rounded-2xl p-8 text-center">
            <BookOpen className="w-6 h-6 text-[#D4B5DF] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#524B5E]">No lecture notes match your filter</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotes.map((note) => (
              <article
                key={note.id}
                className="bg-white border border-[#E9D8EE] rounded-2xl p-5 hover:border-[#8C1D7D]/40 transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-[#787086]">
                      {note.course} · {note.updatedAt}
                      {note.source === 'AI Assistant' ? ' · AI Summary' : ''}
                    </p>
                    <button
                      type="button"
                      aria-label={note.bookmarked ? 'Remove bookmark' : 'Bookmark note'}
                      onClick={() => onToggleNoteBookmark(note.id)}
                      className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                        note.bookmarked
                          ? 'text-[#8C1D7D] bg-[#F4EEF8]'
                          : 'text-[#8E849D] hover:text-[#1E1B24] hover:bg-[#FAF7FC]'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${note.bookmarked ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <h3 className="font-display text-base font-semibold text-[#1E1B24] mt-1">
                    {note.title}
                  </h3>
                  <p className="text-sm text-[#524B5E] mt-2 line-clamp-3 leading-relaxed">
                    {note.content}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#F1E6F5] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#787086] tabular-nums">{note.readTime}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewNoteId(note.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] rounded-lg transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview & Edit
                    </button>
                    <button
                      type="button"
                      aria-label="Delete note"
                      onClick={() => onDeleteNote(note.id)}
                      className="p-1.5 text-[#8E849D] hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* PDF Guides & Course Decks */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#1E1B24]">
          PDF Guides, Slides & Problem Sets ({filteredResources.length})
        </h2>

        <div className="bg-white border border-[#E9D8EE] rounded-2xl divide-y divide-[#F1E6F5] overflow-hidden">
          {filteredResources.length === 0 ? (
            <p className="p-6 text-sm text-[#787086] text-center">No resources match this filter.</p>
          ) : (
            filteredResources.map((res) => (
              <div
                key={res.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF7FC] transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#F4EEF8] text-[#8C1D7D] flex items-center justify-center shrink-0 mt-0.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1E1B24] truncate">{res.title}</h3>
                    <p className="text-xs text-[#787086] mt-0.5 tabular-nums">
                      {res.course} · {res.type} · {res.size} · By {res.author}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewResource(res)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] rounded-lg hover:bg-[#FAF7FC] whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadResource(res)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save PDF
                  </button>
                  <button
                    type="button"
                    aria-label={res.bookmarked ? 'Remove bookmark' : 'Bookmark resource'}
                    onClick={() => onToggleResourceBookmark(res.id)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      res.bookmarked
                        ? 'text-[#8C1D7D] bg-[#F4EEF8]'
                        : 'text-[#8E849D] hover:text-[#1E1B24] hover:bg-[#FAF7FC]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${res.bookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Note Preview & Editor Modal */}
      {previewNote && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-2xl w-full p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1E6F5]">
              <div>
                <p className="text-xs text-[#787086]">
                  {previewNote.course} · {previewNote.folder} · {previewNote.readTime}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#1E1B24] mt-1">
                  {previewNote.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close note preview"
                onClick={() => setPreviewNoteId(null)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={12}
              value={previewNote.content}
              onChange={(e) => onUpdateNote(previewNote.id, e.target.value)}
              aria-label="Edit lecture note"
              className="w-full mt-4 p-3.5 text-sm text-[#1E1B24] leading-relaxed bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:bg-white focus:outline-none resize-none"
            />
            <div className="mt-4 flex items-center justify-between text-xs text-[#787086]">
              <span>Changes save automatically to your library.</span>
              <button
                type="button"
                onClick={() => setPreviewNoteId(null)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl"
              >
                Done Reading
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Resource Preview Modal */}
      {previewResource && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#F1E6F5]">
              <div>
                <p className="text-xs text-[#787086]">
                  {previewResource.course} · {previewResource.type} · {previewResource.size}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#1E1B24] mt-1">
                  {previewResource.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close resource preview"
                onClick={() => setPreviewResource(null)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF7FC] border border-[#E9D8EE] space-y-2">
              <p className="text-xs font-medium text-[#787086]">Document Overview</p>
              <p className="text-sm text-[#524B5E] leading-relaxed">{previewResource.summary}</p>
              <p className="text-xs text-[#787086] pt-2">
                Prepared by <strong className="text-[#1E1B24]">{previewResource.author}</strong> ·
                Folder: {previewResource.folder}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                className="px-4 py-2 text-xs font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadResource(previewResource);
                  setPreviewResource(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl"
              >
                <Download className="w-3.5 h-3.5" />
                Download {previewResource.size}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create New Note Modal */}
      {showNewNoteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#F1E6F5]">
              <h3 className="font-display text-lg font-semibold text-[#1E1B24]">
                New Lecture Note
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowNewNoteModal(false)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateNote} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">Note Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Week 11 Distributed Consensus & Raft"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#524B5E] mb-1">Course</label>
                  <input
                    type="text"
                    value={newCourse}
                    onChange={(e) => setNewCourse(e.target.value)}
                    placeholder="CS 301"
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#524B5E] mb-1">
                    Subject Folder
                  </label>
                  <select
                    value={newFolder}
                    onChange={(e) => setNewFolder(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:outline-none"
                  >
                    <option value="Computer Science">Computer Science</option>
                    <option value="Economics">Economics</option>
                    <option value="Biology & Chemistry">Biology & Chemistry</option>
                    <option value="Mathematics">Mathematics</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#524B5E] mb-1">Notes</label>
                <textarea
                  required
                  rows={6}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Write definitions, proofs, formulas, or lecture highlights..."
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewNoteModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl"
                >
                  Save to Library
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
