import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calendar,
  CheckCircle2,
  MapPin,
  PackageCheck,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { LostFoundItem, LostFoundStatus, OpportunityItem, StudentProfile } from '../types';

interface OpportunitiesViewProps {
  currentUser: StudentProfile;
  opportunities: OpportunityItem[];
  lostFoundItems: LostFoundItem[];
  onToggleSaveOpportunity: (id: string) => void;
  onToggleRegisterOpportunity: (id: string) => void;
  onAddLostFound: (item: Omit<LostFoundItem, 'id' | 'reportedAt'>) => void;
  onUpdateLostFoundStatus: (id: string, status: LostFoundStatus) => void;
  onMessagePeer: (username: string) => void;
}

export function OpportunitiesView({
  currentUser,
  opportunities,
  lostFoundItems,
  onToggleSaveOpportunity,
  onToggleRegisterOpportunity,
  onAddLostFound,
  onUpdateLostFoundStatus,
  onMessagePeer,
}: OpportunitiesViewProps) {
  const [subTab, setSubTab] = useState<'opportunities' | 'lost-found'>('opportunities');
  const [oppCategory, setOppCategory] = useState<'All' | OpportunityItem['category']>('All');
  const [oppSearch, setOppSearch] = useState('');

  const [lfStatusFilter, setLfStatusFilter] = useState<'All' | LostFoundStatus>('All');
  const [showReportModal, setShowReportModal] = useState(false);
  const [lfTitle, setLfTitle] = useState('');
  const [lfStatus, setLfStatus] = useState<'Lost' | 'Found'>('Lost');
  const [lfLocation, setLfLocation] = useState('');
  const [lfDescription, setLfDescription] = useState('');

  const filteredOpps = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (oppCategory !== 'All' && o.category !== oppCategory) return false;
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.organization.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q)
      );
    });
  }, [opportunities, oppCategory, oppSearch]);

  const filteredLostFound = useMemo(() => {
    return lostFoundItems.filter(
      (item) => lfStatusFilter === 'All' || item.status === lfStatusFilter
    );
  }, [lostFoundItems, lfStatusFilter]);

  const handleReportSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!lfTitle.trim() || !lfLocation.trim()) return;
    onAddLostFound({
      title: lfTitle.trim(),
      status: lfStatus,
      location: lfLocation.trim(),
      description: lfDescription.trim() || 'No additional description provided.',
      reporterName: currentUser.fullName,
      reporterUsername: currentUser.username,
    });
    setLfTitle('');
    setLfLocation('');
    setLfDescription('');
    setShowReportModal(false);
  };

  const renderStatusBadge = (status: LostFoundStatus) => {
    if (status === 'Found') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
          <PackageCheck className="w-3.5 h-3.5" />
          Found
        </span>
      );
    }
    if (status === 'Lost') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-md bg-amber-50 text-amber-800 border border-amber-200/80 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />
          Lost
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-lg bg-[#F4EEF8] text-[#524B5E] border border-[#E9D8EE] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#8C1D7D]" />
        Claimed
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B24] tracking-tight">
            Opportunities, Events & Lost/Found
          </h1>
          <p className="text-sm text-[#787086] mt-1">
            Browse internships, campus workshops, and hackathons, or report lost and found campus
            items.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('opportunities')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'opportunities'
                  ? 'bg-white text-[#8C1D7D] shadow-xs'
                  : 'text-[#524B5E] hover:text-[#1E1B24]'
              }`}
            >
              Internships & Events
            </button>
            <button
              type="button"
              onClick={() => setSubTab('lost-found')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'lost-found'
                  ? 'bg-white text-[#8C1D7D] shadow-xs'
                  : 'text-[#524B5E] hover:text-[#1E1B24]'
              }`}
            >
              Lost & Found
            </button>
          </div>

          {subTab === 'lost-found' && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Report Item
            </button>
          )}
        </div>
      </div>

      {subTab === 'opportunities' ? (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl overflow-x-auto">
              {(['All', 'Internship', 'Workshop', 'Hackathon', 'Seminar'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setOppCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    oppCategory === cat
                      ? 'bg-white text-[#8C1D7D] shadow-xs'
                      : 'text-[#524B5E] hover:text-[#1E1B24]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#8E849D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={oppSearch}
                onChange={(e) => setOppSearch(e.target.value)}
                placeholder="Search opportunities..."
                className="w-full pl-9 pr-3 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-white border border-[#E9D8EE] rounded-xl focus:border-[#8C1D7D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredOpps.map((opp) => (
              <article
                key={opp.id}
                className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#787086]">
                        {opp.category} · {opp.organization}
                      </p>
                      <h2 className="font-display text-base font-semibold text-[#1E1B24] mt-1 leading-snug">
                        {opp.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      aria-label={opp.saved ? 'Unsave opportunity' : 'Save opportunity'}
                      onClick={() => onToggleSaveOpportunity(opp.id)}
                      className={`p-2 rounded-xl transition-colors shrink-0 ${
                        opp.saved
                          ? 'text-[#8C1D7D] bg-[#F4EEF8]'
                          : 'text-[#8E849D] hover:text-[#8C1D7D] hover:bg-[#F4EEF8]'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${opp.saved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="text-sm text-[#524B5E] mt-2.5 leading-relaxed">{opp.description}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#787086] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#8E849D]" />
                      {opp.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#8E849D]" />
                      Deadline: {opp.deadline}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F1E6F5] flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#1E1B24]">{opp.stipendOrDetail}</span>
                  <button
                    type="button"
                    onClick={() => onToggleRegisterOpportunity(opp.id)}
                    className={`px-4 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                      opp.registered
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-[#8C1D7D] hover:bg-[#7A186D] text-white'
                    }`}
                  >
                    {opp.registered
                      ? opp.category === 'Internship'
                        ? 'Application Sent'
                        : 'RSVP Confirmed'
                      : opp.category === 'Internship'
                        ? 'Apply Now'
                        : 'RSVP Event'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4EEF8] rounded-xl">
            {(['All', 'Lost', 'Found', 'Claimed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setLfStatusFilter(status)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  lfStatusFilter === status
                    ? 'bg-white text-[#8C1D7D] shadow-xs'
                    : 'text-[#524B5E] hover:text-[#1E1B24]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLostFound.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 transition-colors rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-base font-semibold text-[#1E1B24] leading-snug">
                      {item.title}
                    </h2>
                    {renderStatusBadge(item.status)}
                  </div>

                  <p className="text-xs text-[#787086] mt-1.5 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#8E849D]" />
                    <span>
                      {item.location} · {item.reportedAt}
                    </span>
                  </p>

                  <p className="text-sm text-[#524B5E] mt-2.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#F1E6F5] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#787086] truncate">
                    Reported by <strong className="text-[#1E1B24]">{item.reporterName}</strong>{' '}
                    <span className="font-mono text-[#8C1D7D]">{item.reporterUsername}</span>
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status !== 'Claimed' && (
                      <button
                        type="button"
                        onClick={() => onUpdateLostFoundStatus(item.id, 'Claimed')}
                        className="px-3 py-1.5 text-xs font-medium text-[#524B5E] bg-white border border-[#E9D8EE] hover:border-[#8C1D7D]/40 hover:bg-[#FAF7FC] rounded-xl transition-colors whitespace-nowrap"
                      >
                        Mark Claimed
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onMessagePeer(item.reporterUsername)}
                      className="px-3 py-1.5 text-xs font-medium text-[#8C1D7D] bg-[#F4EEF8] hover:bg-[#ECE0F4] rounded-xl transition-colors whitespace-nowrap"
                    >
                      Contact
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Report Lost/Found Item Modal */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1E1B24]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E9D8EE] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#F1E6F5]">
              <h3 className="font-display text-lg font-semibold text-[#1E1B24]">
                Report Lost or Found Item
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowReportModal(false)}
                className="p-1.5 text-[#8E849D] hover:text-[#1E1B24] hover:bg-[#F4EEF8] rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReportSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1.5">Status</label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4EEF8] rounded-xl">
                  {(['Lost', 'Found'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setLfStatus(s)}
                      className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        lfStatus === s
                          ? 'bg-white text-[#8C1D7D] shadow-xs'
                          : 'text-[#524B5E] hover:text-[#1E1B24]'
                      }`}
                    >
                      {s} Item
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={lfTitle}
                  onChange={(e) => setLfTitle(e.target.value)}
                  placeholder="e.g., Silver USB-C Adapter or Dorm Key"
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">
                  Campus Location
                </label>
                <input
                  type="text"
                  required
                  value={lfLocation}
                  onChange={(e) => setLfLocation(e.target.value)}
                  placeholder="e.g., Science Library · 2nd Floor"
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1E1B24] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={lfDescription}
                  onChange={(e) => setLfDescription(e.target.value)}
                  placeholder="Identifying details or where the item was turned in..."
                  className="w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#8E849D] bg-[#FAF7FC] border border-[#E9D8EE] rounded-xl focus:bg-white focus:border-[#8C1D7D] focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#524B5E] border border-[#E9D8EE] rounded-xl hover:bg-[#FAF7FC] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C1D7D] hover:bg-[#7A186D] rounded-xl transition-colors whitespace-nowrap"
                >
                  Post Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
