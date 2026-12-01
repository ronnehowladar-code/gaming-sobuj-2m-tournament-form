import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Swords,
  Trophy,
} from 'lucide-react';
import { TOURNAMENT_CONFIG } from '../config/tournament';
import type { PlayerMatchView, PlayerSessionInfo } from '../types/tournament';
import type { AppRoute } from './Navbar';

interface PlayerMatchPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function PlayerMatchPage({ onNavigate }: PlayerMatchPageProps) {
  // Token & verified team session strictly in React memory
  const [playerToken, setPlayerToken] = useState<string | null>(null);
  const [session, setSession] = useState<PlayerSessionInfo | null>(null);

  // Team verification form inputs
  const [registrationId, setRegistrationId] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [playerUid, setPlayerUid] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Matches state
  const [matches, setMatches] = useState<PlayerMatchView[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [claimingMatchId, setClaimingMatchId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchTeamMatches = useCallback(async (token: string, silent = false) => {
    if (!silent) {
      setLoadingMatches(true);
    }
    setMatchError('');
    try {
      const res = await fetch('/api/player/matches', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setPlayerToken(null);
        setSession(null);
        setAuthError('Your team session expired. Please verify again.');
        return;
      }
      const data = (await res.json()) as { matches?: PlayerMatchView[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load your team matches.');
      }
      setMatches(data.matches ?? []);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Unable to fetch match details.');
    } finally {
      if (!silent) {
        setLoadingMatches(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!playerToken) {
      return;
    }
    void fetchTeamMatches(playerToken);
    const interval = window.setInterval(() => {
      void fetchTeamMatches(playerToken, true);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [playerToken, fetchTeamMatches]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!registrationId.trim() || !leaderPhone.trim() || !playerUid.trim()) {
      setAuthError('Enter your Team Registration ID, Leader Phone Number, and Player UID.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/player/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: registrationId.trim(),
          leaderPhone: leaderPhone.trim(),
          playerUid: playerUid.trim(),
        }),
      });

      const data = (await res.json()) as {
        token?: string;
        session?: PlayerSessionInfo;
        error?: string;
      };

      if (!res.ok || !data.token || !data.session) {
        throw new Error(data.error || 'Team verification failed.');
      }

      setPlayerToken(data.token);
      setSession(data.session);
      setRegistrationId('');
      setLeaderPhone('');
      setPlayerUid('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleClaimRoom = async (matchId: string) => {
    if (!playerToken) {
      return;
    }
    setClaimingMatchId(matchId);
    setMatchError('');
    try {
      const res = await fetch(`/api/player/matches/${encodeURIComponent(matchId)}/claim`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${playerToken}`,
        },
      });
      if (res.status === 401) {
        setPlayerToken(null);
        setSession(null);
        return;
      }
      const data = (await res.json()) as { match?: PlayerMatchView; error?: string };
      if (!res.ok || !data.match) {
        throw new Error(data.error || 'Could not claim room details.');
      }
      setMatches((prev) => prev.map((m) => (m.id === matchId ? data.match! : m)));
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Room claim failed.');
    } finally {
      setClaimingMatchId(null);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      setMatchError('Clipboard access was denied. Please select and copy manually.');
    }
  };

  const handleLogout = () => {
    setPlayerToken(null);
    setSession(null);
    setMatches([]);
    setMatchError('');
  };

  const formatDateTime = (iso: string) => {
    if (!iso) {
      return '';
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

  // Unauthenticated Team Verification Gate
  if (!playerToken || !session) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-amber-500/25 bg-[#101015] p-7 sm:p-9">
          <div className="mb-6 flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-gradient-to-br from-orange-600/20 to-amber-500/15 text-amber-400">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
                Squad Verification
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                Private Match Portal
              </h1>
            </div>
          </div>

          <p className="mb-6 text-sm leading-relaxed text-neutral-300">
            Verify your registered squad credentials to view your team&apos;s published match card
            and claim your private Custom Room ID &amp; Password.
          </p>

          {authError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
            <div>
              <label
                htmlFor="teamRegId"
                className="block text-xs font-semibold text-neutral-200"
              >
                Team Registration ID
              </label>
              <input
                id="teamRegId"
                type="text"
                required
                value={registrationId}
                onChange={(e) => {
                  setRegistrationId(e.target.value);
                  setAuthError('');
                }}
                placeholder="GS2M-XXXXXXXX"
                className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 font-mono text-sm text-white placeholder-neutral-500 uppercase focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            <div>
              <label
                htmlFor="teamLeaderPhone"
                className="block text-xs font-semibold text-neutral-200"
              >
                Team Leader Contact Number
              </label>
              <input
                id="teamLeaderPhone"
                type="tel"
                required
                value={leaderPhone}
                onChange={(e) => {
                  setLeaderPhone(e.target.value);
                  setAuthError('');
                }}
                placeholder="01XXXXXXXXX"
                className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 font-mono text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            <div>
              <label
                htmlFor="memberUid"
                className="block text-xs font-semibold text-neutral-200"
              >
                Your Registered Player UID
              </label>
              <input
                id="memberUid"
                type="text"
                required
                value={playerUid}
                onChange={(e) => {
                  setPlayerUid(e.target.value);
                  setAuthError('');
                }}
                placeholder="Enter your squad UID"
                className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#08080A] px-4 py-3 font-mono text-sm text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={authSubmitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-5 py-3 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 transition-all cursor-pointer"
            >
              {authSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying Squad...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Access Team Matches</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-neutral-400">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              Register a Squad
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      {/* Authenticated Squad Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/25 bg-[#101015] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <img
            src={session.teamLogo}
            alt={`${session.teamName} logo`}
            referrerPolicy="no-referrer"
            className="h-14 w-14 shrink-0 rounded-xl border border-amber-500/35 object-cover bg-black"
          />
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-amber-400 uppercase">
              Verified Squad Session
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              {session.teamName}
            </h1>
            <p className="mt-0.5 text-xs text-neutral-400">
              <span>{session.district}, {session.division}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono text-amber-300 tabular-nums">{session.teamId}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono text-neutral-300 tabular-nums">
                UID {session.playerUid}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchTeamMatches(playerToken)}
            disabled={loadingMatches}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingMatches ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-md border border-red-500/30 bg-red-950/30 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {matchError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <span>{matchError}</span>
        </div>
      )}

      {/* Match Cards Area */}
      <div className="mt-8 space-y-8">
        {loadingMatches && matches.length === 0 ? (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#101015] py-20 text-sm text-neutral-400">
            <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
            <span>Checking private match assignments...</span>
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101015] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Swords className="h-7 w-7" />
            </div>
            <h2 className="mt-5 font-display text-3xl font-bold text-white">
              No Published Match Assigned Yet
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-neutral-400">
              Private match schedules and room credentials appear here only after tournament
              admins accept and publish a match specifically for{' '}
              <span className="font-semibold text-white">{session.teamName}</span>.
            </p>
          </div>
        ) : (
          matches.map((match) => {
            const isClaiming = claimingMatchId === match.id;
            const isPublished = match.status === 'published';
            return (
              <article
                key={match.id}
                className="overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-b from-[#131117] via-[#0E0E13] to-[#0A0A0E] shadow-2xl shadow-black/50"
              >
                {/* 1. HEADER LOGO AT TOP */}
                <div className="flex flex-col items-center justify-between gap-4 border-b border-white/10 bg-[#09090D] px-6 py-5 sm:flex-row">
                  <div className="flex items-center gap-3">
                    {match.headerLogo ? (
                      <img
                        src={match.headerLogo}
                        alt={`${match.title} header logo`}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-xl border border-amber-500/30 object-contain bg-black p-1"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                        <Trophy className="h-7 w-7" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-semibold tracking-[0.18em] text-amber-400 uppercase">
                        {TOURNAMENT_CONFIG.brandName} · Private Match Card
                      </p>
                      <p className="text-xs text-neutral-400">
                        Assigned exclusively to{' '}
                        <span className="font-semibold text-white">{match.assignedTeamName}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-xs font-semibold">
                    {isPublished ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400">
                        <ShieldCheck className="h-4 w-4" />
                        <span>Accepted &amp; Published</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-orange-300">
                        <Check className="h-4 w-4" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. TEAM-SPECIFIC MATCH TITLE + DATE & TIME */}
                <div className="px-6 pt-6 sm:px-8">
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                    {match.title}
                  </h2>

                  <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-300">
                    <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                      <Calendar className="h-4 w-4 text-amber-400" />
                      <span>{match.matchDate}</span>
                    </span>
                    <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                      <Clock className="h-4 w-4 text-orange-400" />
                      <span>{match.matchTime}</span>
                    </span>
                  </div>
                </div>

                {/* 3. MATCH SCREENSHOT IN THE MIDDLE */}
                <div className="px-6 py-6 sm:px-8">
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
                    {match.matchScreenshot ? (
                      <img
                        src={match.matchScreenshot}
                        alt={`${match.title} match showcase`}
                        referrerPolicy="no-referrer"
                        className="aspect-video w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-video w-full flex-col items-center justify-center bg-[#08080A] text-neutral-500">
                        <Swords className="h-10 w-10 text-amber-500/50" />
                        <p className="mt-2 text-xs">Match briefing visual</p>
                      </div>
                    )}
                  </div>

                  {match.instructions && (
                    <div className="mt-5 rounded-xl border border-white/10 bg-[#0A0A0E] p-4">
                      <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                        Match Instructions
                      </p>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-neutral-200">
                        {match.instructions}
                      </p>
                    </div>
                  )}

                  {/* 4. ROOM ID & PASSWORD CLAIM SECTION */}
                  <div className="mt-6 rounded-xl border border-amber-500/25 bg-[#0A0A0F] p-5 sm:p-6">
                    {!isPublished ? (
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-neutral-200">
                            Match Marked Completed
                          </p>
                          <p className="mt-1 text-xs text-neutral-400">
                            Room credentials are closed for completed matches.
                          </p>
                        </div>
                      </div>
                    ) : !match.claimed ? (
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                            Private Lobby Access Ready
                          </p>
                          <h3 className="mt-1 font-display text-2xl font-bold text-white">
                            Claim Your Squad&apos;s Room ID &amp; Password
                          </h3>
                          <p className="mt-1 text-xs text-neutral-400">
                            Clicking claim reveals your private room credentials and logs the
                            official claim timestamp for your team.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isClaiming}
                          onClick={() => void handleClaimRoom(match.id)}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-3.5 text-sm font-bold tracking-wide text-white shadow-lg shadow-orange-950/40 hover:brightness-110 disabled:opacity-60 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isClaiming ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Claiming...</span>
                            </>
                          ) : (
                            <>
                              <KeyRound className="h-4 w-4" />
                              <span>CLAIM ROOM DETAILS</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                          <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Room Details Claimed</span>
                          </div>
                          <p className="font-mono text-xs text-neutral-400 tabular-nums">
                            Claimed {formatDateTime(match.claimedAt)} · UID {match.claimedByUid}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#070709] px-4 py-3.5">
                            <div className="min-w-0">
                              <p className="text-xs text-neutral-400">Room ID</p>
                              <p className="mt-0.5 truncate font-mono text-lg font-bold text-amber-300 tabular-nums">
                                {match.roomId}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${match.id}-id`, match.roomId)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedKey === `${match.id}-id` ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy ID</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#070709] px-4 py-3.5">
                            <div className="min-w-0">
                              <p className="text-xs text-neutral-400">Room Password</p>
                              <p className="mt-0.5 truncate font-mono text-lg font-bold text-orange-300 tabular-nums">
                                {match.roomPassword}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${match.id}-pw`, match.roomPassword)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedKey === `${match.id}-pw` ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Password</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 5. FOOTER LOGO AT THE BOTTOM */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 bg-[#09090D] px-6 py-4 sm:flex-row">
                  <div className="flex items-center gap-3">
                    {match.footerLogo ? (
                      <img
                        src={match.footerLogo}
                        alt={`${match.title} footer logo`}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-lg border border-white/15 object-contain bg-black p-1"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-amber-400">
                        <Trophy className="h-5 w-5" />
                      </div>
                    )}
                    <p className="text-xs font-medium text-neutral-400">
                      {TOURNAMENT_CONFIG.brandName} · Private Match Verification
                    </p>
                  </div>

                  <p className="font-mono text-xs text-neutral-500 tabular-nums">
                    Match Ref: {match.id}
                  </p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
