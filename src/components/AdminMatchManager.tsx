import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  ImagePlus,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminMatchRecord,
  MatchStatus,
  TeamRegistrationRecord,
} from '../types/tournament';
import { compressMatchScreenshot, compressTeamLogo } from '../utils/imageResize';

interface AdminMatchManagerProps {
  authToken: string;
  registrations: TeamRegistrationRecord[];
  onAuthExpired: () => void;
}

type MatchFilter = 'all' | MatchStatus;

const STATUS_LABELS: Record<MatchStatus, string> = {
  draft: 'Draft',
  pending: 'Pending',
  published: 'Accepted / Published',
  completed: 'Completed',
};

export function AdminMatchManager({
  authToken,
  registrations,
  onAuthExpired,
}: AdminMatchManagerProps) {
  const [matches, setMatches] = useState<AdminMatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form state (Create / Edit)
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [assignedTeamId, setAssignedTeamId] = useState('');
  const [title, setTitle] = useState('');
  const [matchDate, setMatchDate] = useState('');
  const [matchTime, setMatchTime] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [instructions, setInstructions] = useState('');
  const [status, setStatus] = useState<MatchStatus>('draft');

  const [headerLogo, setHeaderLogo] = useState('');
  const [matchScreenshot, setMatchScreenshot] = useState('');
  const [footerLogo, setFooterLogo] = useState('');
  const [processingAsset, setProcessingAsset] = useState<
    'header' | 'screenshot' | 'footer' | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  // List filter & row actions
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MatchFilter>('all');
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const fetchMatches = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const res = await fetch('/api/admin/matches', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          onAuthExpired();
          return;
        }
        const data = (await res.json()) as { matches?: AdminMatchRecord[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load matches.');
        }
        setMatches(data.matches ?? []);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load matches.');
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [authToken, onAuthExpired],
  );

  useEffect(() => {
    void fetchMatches();
    const interval = window.setInterval(() => {
      void fetchMatches(true);
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [fetchMatches]);

  const resetForm = () => {
    setEditingMatchId(null);
    setAssignedTeamId('');
    setTitle('');
    setMatchDate('');
    setMatchTime('');
    setRoomId('');
    setRoomPassword('');
    setInstructions('');
    setStatus('draft');
    setHeaderLogo('');
    setMatchScreenshot('');
    setFooterLogo('');
  };

  const handleLoadForEdit = (match: AdminMatchRecord) => {
    setEditingMatchId(match.id);
    setAssignedTeamId(match.assignedTeamId);
    setTitle(match.title);
    setMatchDate(match.matchDate);
    setMatchTime(match.matchTime);
    setRoomId(match.roomId);
    setRoomPassword(match.roomPassword);
    setInstructions(match.instructions);
    setStatus(match.status);
    setHeaderLogo(match.headerLogo);
    setMatchScreenshot(match.matchScreenshot);
    setFooterLogo(match.footerLogo);
    setErrorMsg('');
    setSuccessMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAssetUpload = async (
    kind: 'header' | 'screenshot' | 'footer',
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) {
      return;
    }
    setErrorMsg('');
    setProcessingAsset(kind);
    try {
      const compressed =
        kind === 'screenshot'
          ? await compressMatchScreenshot(file)
          : await compressTeamLogo(file);
      if (kind === 'header') {
        setHeaderLogo(compressed);
      } else if (kind === 'screenshot') {
        setMatchScreenshot(compressed);
      } else {
        setFooterLogo(compressed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process selected image.');
    } finally {
      setProcessingAsset(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!assignedTeamId) {
      setErrorMsg('Please select a registered team for this match.');
      return;
    }
    if (!headerLogo || !matchScreenshot || !footerLogo) {
      setErrorMsg('Please upload Header Logo, Match Screenshot, and Footer Logo.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingMatchId
        ? `/api/admin/matches/${encodeURIComponent(editingMatchId)}`
        : '/api/admin/matches';
      const method = editingMatchId ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          assignedTeamId,
          title: title.trim(),
          matchDate: matchDate.trim(),
          matchTime: matchTime.trim(),
          roomId: roomId.trim(),
          roomPassword: roomPassword.trim(),
          instructions: instructions.trim(),
          headerLogo,
          matchScreenshot,
          footerLogo,
          status,
        }),
      });

      if (res.status === 401) {
        onAuthExpired();
        return;
      }

      const data = (await res.json()) as { match?: AdminMatchRecord; error?: string };
      if (!res.ok || !data.match) {
        throw new Error(data.error || 'Failed to save match.');
      }

      if (editingMatchId) {
        setMatches((prev) => prev.map((m) => (m.id === editingMatchId ? data.match! : m)));
        setSuccessMsg(`Match "${data.match.title}" updated successfully.`);
      } else {
        setMatches((prev) => [data.match!, ...prev]);
        setSuccessMsg(
          `Match "${data.match.title}" created for ${data.match.assignedTeamName} (${STATUS_LABELS[data.match.status]}).`,
        );
      }
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save match.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickPatch = async (
    matchId: string,
    patch: { status?: MatchStatus; resetClaim?: boolean },
    feedback: string,
  ) => {
    setBusyMatchId(matchId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/admin/matches/${encodeURIComponent(matchId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { match?: AdminMatchRecord; error?: string };
      if (!res.ok || !data.match) {
        throw new Error(data.error || 'Could not update match.');
      }
      setMatches((prev) => prev.map((m) => (m.id === matchId ? data.match! : m)));
      setSuccessMsg(feedback);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    setBusyMatchId(matchId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/admin/matches/${encodeURIComponent(matchId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Failed to delete match.');
      }
      setMatches((prev) => prev.filter((m) => m.id !== matchId));
      if (editingMatchId === matchId) {
        resetForm();
      }
      setDeleteConfirmId(null);
      setSuccessMsg('Match deleted permanently.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyMatchId(null);
    }
  };

  const formatDateTime = (iso: string) => {
    if (!iso) {
      return '—';
    }
    try {
      return new Intl.DateTimeFormat('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredMatches = matches.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      m.title.toLowerCase().includes(normalizedQuery) ||
      m.assignedTeamName.toLowerCase().includes(normalizedQuery) ||
      m.assignedTeamId.toLowerCase().includes(normalizedQuery) ||
      m.roomId.toLowerCase().includes(normalizedQuery)
    );
  });

  const draftCount = matches.filter((m) => m.status === 'draft').length;
  const pendingCount = matches.filter((m) => m.status === 'pending').length;
  const publishedCount = matches.filter((m) => m.status === 'published').length;
  const claimedCount = matches.filter((m) => Boolean(m.claimedAt)).length;

  return (
    <div className="mt-6 space-y-8">
      {/* Match Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Draft &amp; Pending</p>
          <p className="mt-2 font-display text-3xl font-bold text-neutral-200 tabular-nums">
            {draftCount + pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Accepted / Published</p>
          <p className="mt-2 font-display text-3xl font-bold text-amber-400 tabular-nums">
            {publishedCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Rooms Claimed by Teams</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {claimedCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101015] p-5">
          <p className="text-xs font-medium text-neutral-400">Total Private Matches</p>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {matches.length}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Create / Edit Match Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-amber-500/20 bg-[#101015] p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
              Private Room Assignment
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              {editingMatchId ? 'Edit Assigned Match' : 'Create Private Team Match'}
            </h2>
          </div>

          {editingMatchId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-neutral-300 hover:text-white cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="matchTeamSelect"
              className="block text-xs font-semibold text-neutral-200"
            >
              Select Registered Team <span className="text-red-400">*</span>
            </label>
            <select
              id="matchTeamSelect"
              required
              value={assignedTeamId}
              onChange={(e) => setAssignedTeamId(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            >
              <option value="">Choose a registered team</option>
              {registrations.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.teamName} ({team.id}) · {team.district} [{team.status.toUpperCase()}]
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="matchTitle" className="block text-xs font-semibold text-neutral-200">
              Match Title <span className="text-red-400">*</span>
            </label>
            <input
              id="matchTitle"
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Quarterfinal Lobby A — Bermuda"
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div>
            <label htmlFor="matchStatus" className="block text-xs font-semibold text-neutral-200">
              Approval Status <span className="text-red-400">*</span>
            </label>
            <select
              id="matchStatus"
              value={status}
              onChange={(e) => setStatus(e.target.value as MatchStatus)}
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            >
              <option value="draft">Draft (Hidden from players)</option>
              <option value="pending">Pending Review (Hidden from players)</option>
              <option value="published">Accepted / Published (Visible to assigned team)</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label htmlFor="matchDate" className="block text-xs font-semibold text-neutral-200">
              Match Date <span className="text-red-400">*</span>
            </label>
            <input
              id="matchDate"
              type="date"
              required
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 font-mono text-sm text-white focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div>
            <label htmlFor="matchTime" className="block text-xs font-semibold text-neutral-200">
              Match Time <span className="text-red-400">*</span>
            </label>
            <input
              id="matchTime"
              type="text"
              required
              maxLength={24}
              value={matchTime}
              onChange={(e) => setMatchTime(e.target.value)}
              placeholder="e.g. 08:30 PM BST"
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div>
            <label htmlFor="matchRoomId" className="block text-xs font-semibold text-neutral-200">
              Room ID <span className="text-red-400">*</span>
            </label>
            <input
              id="matchRoomId"
              type="text"
              required
              maxLength={60}
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="Custom room ID"
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="matchRoomPassword"
              className="block text-xs font-semibold text-neutral-200"
            >
              Room Password <span className="text-red-400">*</span>
            </label>
            <input
              id="matchRoomPassword"
              type="text"
              required
              maxLength={60}
              value={roomPassword}
              onChange={(e) => setRoomPassword(e.target.value)}
              placeholder="Custom room password"
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="matchInstructions"
              className="block text-xs font-semibold text-neutral-200"
            >
              Match Instructions
            </label>
            <textarea
              id="matchInstructions"
              rows={2}
              maxLength={1200}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Lobby entry rules, slot number, check-in timing, or anti-cheat reminders..."
              className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
            />
          </div>
        </div>

        {/* 3 Visual Uploads: Header Logo, Match Screenshot, Footer Logo */}
        <div className="grid grid-cols-1 gap-5 border-t border-white/10 pt-5 md:grid-cols-3">
          {/* Header Logo */}
          <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4">
            <p className="text-xs font-semibold text-neutral-200">
              Header Logo (Top of Card) <span className="text-red-400">*</span>
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-amber-500/30 bg-black">
                {headerLogo ? (
                  <img
                    src={headerLogo}
                    alt="Header logo preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-amber-500/60" />
                )}
              </div>
              <label
                htmlFor="match-header-logo"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                {processingAsset === 'header' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{headerLogo ? 'Change Header Logo' : 'Upload Header Logo'}</span>
              </label>
              <input
                id="match-header-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleAssetUpload('header', e)}
                className="sr-only"
              />
            </div>
          </div>

          {/* Match Screenshot */}
          <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4">
            <p className="text-xs font-semibold text-neutral-200">
              Match Screenshot (Middle) <span className="text-red-400">*</span>
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-amber-500/30 bg-black">
                {matchScreenshot ? (
                  <img
                    src={matchScreenshot}
                    alt="Match screenshot preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-amber-500/60" />
                )}
              </div>
              <label
                htmlFor="match-screenshot-input"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                {processingAsset === 'screenshot' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{matchScreenshot ? 'Change Screenshot' : 'Upload Screenshot'}</span>
              </label>
              <input
                id="match-screenshot-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleAssetUpload('screenshot', e)}
                className="sr-only"
              />
            </div>
          </div>

          {/* Footer Logo */}
          <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4">
            <p className="text-xs font-semibold text-neutral-200">
              Footer Logo (Bottom of Card) <span className="text-red-400">*</span>
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-amber-500/30 bg-black">
                {footerLogo ? (
                  <img
                    src={footerLogo}
                    alt="Footer logo preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-amber-500/60" />
                )}
              </div>
              <label
                htmlFor="match-footer-logo"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                {processingAsset === 'footer' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{footerLogo ? 'Change Footer Logo' : 'Upload Footer Logo'}</span>
              </label>
              <input
                id="match-footer-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleAssetUpload('footer', e)}
                className="sr-only"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
          <p className="text-xs text-neutral-400">
            Matches remain completely hidden from players until status is set to{' '}
            <span className="font-semibold text-amber-300">Accepted / Published</span>.
          </p>
          <button
            type="submit"
            disabled={submitting || processingAsset !== null}
            className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{editingMatchId ? 'Save Match Changes' : 'Create Private Match'}</span>
          </button>
        </div>
      </form>

      {/* Match List & Approval Controls */}
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by team, match title, or room ID..."
              aria-label="Search matches"
              className="block w-full rounded-lg border border-white/15 bg-[#101015] py-2.5 pl-10 pr-4 text-sm text-white placeholder-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#101015] p-1">
              {(['all', 'draft', 'pending', 'published', 'completed'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === key
                      ? 'bg-orange-600 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {key === 'all' ? 'All' : STATUS_LABELS[key]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void fetchMatches()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#101015]">
          {loading && matches.length === 0 ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-neutral-400">
              <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
              <span>Loading private matches...</span>
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="font-display text-2xl font-bold text-white">No Matches Found</p>
              <p className="mt-1.5 text-sm text-neutral-400">
                Create a private match above and assign it to a registered team.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B0B0F] text-xs font-semibold tracking-wider text-neutral-400 uppercase">
                    <th className="px-4 py-3.5">Assigned Team</th>
                    <th className="px-4 py-3.5">Match &amp; Schedule</th>
                    <th className="px-4 py-3.5">Room Credentials</th>
                    <th className="px-4 py-3.5">Claim Tracking</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Admin Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredMatches.map((match) => {
                    const busy = busyMatchId === match.id;
                    return (
                      <tr key={match.id} className="transition-colors hover:bg-white/[0.03]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={match.assignedTeamLogo}
                              alt={`${match.assignedTeamName} logo`}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover bg-black"
                            />
                            <div>
                              <p className="font-semibold text-white">{match.assignedTeamName}</p>
                              <p className="font-mono text-xs text-neutral-400 tabular-nums">
                                {match.assignedTeamId}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-neutral-100">{match.title}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-neutral-400 tabular-nums">
                            <Calendar className="h-3 w-3 text-amber-400" />
                            <span>
                              {match.matchDate} · {match.matchTime}
                            </span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                          <p className="text-amber-300">ID: {match.roomId}</p>
                          <p className="text-neutral-400">PW: {match.roomPassword}</p>
                        </td>

                        <td className="px-4 py-3.5 text-xs">
                          {match.claimedAt ? (
                            <div>
                              <p className="font-semibold text-emerald-400">
                                Claimed · UID {match.claimedByUid}
                              </p>
                              <p className="font-mono text-neutral-400 tabular-nums">
                                {formatDateTime(match.claimedAt)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-neutral-500">Not claimed yet</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          {match.status === 'published' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>Accepted / Published</span>
                            </span>
                          )}
                          {match.status === 'pending' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                              <Clock className="h-3.5 w-3.5" />
                              <span>Pending</span>
                            </span>
                          )}
                          {match.status === 'draft' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400">
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Draft</span>
                            </span>
                          )}
                          {match.status === 'completed' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300">
                              <Check className="h-3.5 w-3.5" />
                              <span>Completed</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {deleteConfirmId === match.id ? (
                            <div className="inline-flex items-center gap-2">
                              <span className="text-xs text-red-300">Delete?</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteMatch(match.id)}
                                className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="rounded border border-white/15 px-2.5 py-1 text-xs text-neutral-300 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {match.status !== 'published' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleQuickPatch(
                                      match.id,
                                      { status: 'published' },
                                      `Published "${match.title}" for ${match.assignedTeamName}.`,
                                    )
                                  }
                                  title="Accept and publish match to assigned team"
                                  className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>Publish</span>
                                </button>
                              )}

                              {match.status === 'published' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleQuickPatch(
                                        match.id,
                                        { status: 'pending' },
                                        `Revoked publication for "${match.title}". Hidden from players.`,
                                      )
                                    }
                                    title="Revoke publication and hide from players"
                                    className="inline-flex items-center gap-1 rounded border border-orange-500/35 bg-orange-500/10 px-2.5 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/20 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                                  >
                                    <Ban className="h-3 w-3" />
                                    <span>Revoke</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleQuickPatch(
                                        match.id,
                                        { status: 'completed' },
                                        `Marked "${match.title}" as completed.`,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>Complete</span>
                                  </button>
                                </>
                              )}

                              {match.claimedAt && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleQuickPatch(
                                      match.id,
                                      { resetClaim: true },
                                      `Reset claim status for "${match.title}".`,
                                    )
                                  }
                                  title="Reset room claim timestamp"
                                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1.5 text-xs text-neutral-300 hover:text-white cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleLoadForEdit(match)}
                                title="Edit match details"
                                className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeleteConfirmId(match.id)}
                                aria-label={`Delete match ${match.title}`}
                                title="Delete match"
                                className="rounded border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
