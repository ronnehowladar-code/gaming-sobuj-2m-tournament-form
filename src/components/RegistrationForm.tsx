import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Gamepad2,
  ImagePlus,
  Loader2,
  PlayCircle,
  ShieldCheck,
  Trophy,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { TOURNAMENT_CONFIG } from '../config/tournament';
import {
  BANGLADESH_DIVISIONS,
  DISTRICTS_BY_DIVISION,
  isValidDivision,
} from '../data/bangladesh';
import {
  PLAYER_ROLES,
  type PlayerEntry,
  type TutorialVideoConfig,
} from '../types/tournament';
import { compressTeamLogo } from '../utils/imageResize';
import type { AppRoute } from './Navbar';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';

interface RegistrationFormProps {
  onNavigate: (route: AppRoute) => void;
}

interface SubmissionResult {
  id: string;
  teamName: string;
  division: string;
  district: string;
  status: string;
  createdAt: string;
}

function createInitialPlayers(): PlayerEntry[] {
  return Array.from({ length: 6 }, (_, index) => ({
    slot: index + 1,
    playerName: '',
    inGameName: '',
    uid: '',
    dob: '',
    role: '',
  }));
}

export function RegistrationForm({ onNavigate }: RegistrationFormProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [teamName, setTeamName] = useState('');
  const [teamLogo, setTeamLogo] = useState('');
  const [logoFileName, setLogoFileName] = useState('');
  const [logoProcessing, setLogoProcessing] = useState(false);

  const [leaderName, setLeaderName] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');

  const [players, setPlayers] = useState<PlayerEntry[]>(createInitialPlayers);
  const [confirmed, setConfirmed] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmissionResult | null>(null);
  const [tutorialVideo, setTutorialVideo] = useState<TutorialVideoConfig | null>(null);
  const [showVideoGuide, setShowVideoGuide] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/tutorial-video')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { video?: TutorialVideoConfig } | null) => {
        if (active && data?.video) {
          setTutorialVideo(data.video);
        }
      })
      .catch(() => {
        // ignore video fetch errors
      });
    return () => {
      active = false;
    };
  }, []);

  const availableDistricts = isValidDivision(division) ? DISTRICTS_BY_DIVISION[division] : [];

  const handleDivisionChange = (nextDivision: string) => {
    setDivision(nextDivision);
    setDistrict('');
    setErrorMsg('');
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setErrorMsg('');
    setLogoProcessing(true);
    try {
      const compressed = await compressTeamLogo(file);
      setTeamLogo(compressed);
      setLogoFileName(file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process team logo.');
    } finally {
      setLogoProcessing(false);
    }
  };

  const handlePlayerChange = (index: number, field: keyof PlayerEntry, value: string) => {
    setPlayers((prev) =>
      prev.map((player, idx) => (idx === index ? { ...player, [field]: value } : player)),
    );
    setErrorMsg('');
  };

  const validateStep1 = (): string | null => {
    if (teamName.trim().length < 2 || teamName.trim().length > 60) {
      return 'Team Name must be between 2 and 60 characters.';
    }
    if (!teamLogo) {
      return 'Please upload your Team Logo before continuing.';
    }
    if (leaderName.trim().length < 2 || leaderName.trim().length > 60) {
      return 'Team Leader Name must be between 2 and 60 characters.';
    }
    const phoneTrimmed = leaderPhone.trim();
    const digitsCount = phoneTrimmed.replace(/\D/g, '').length;
    if (!/^[+\d\s-]+$/.test(phoneTrimmed) || digitsCount < 10 || phoneTrimmed.length > 20) {
      return 'Enter a valid Team Leader Phone Number (at least 10 digits).';
    }
    if (!isValidDivision(division)) {
      return 'Please select your Division.';
    }
    if (!district || !availableDistricts.includes(district)) {
      return 'Please select your District.';
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    const seenUids = new Set<string>();
    for (let i = 0; i < 6; i += 1) {
      const slotNum = i + 1;
      const isMandatory = i < 4;
      const p = players[i];
      const playerName = p.playerName.trim();
      const inGameName = p.inGameName.trim();
      const uid = p.uid.trim();
      const dob = p.dob.trim();
      const role = p.role.trim();

      const isCompletelyEmpty = !playerName && !inGameName && !uid && !dob && !role;
      if (!isMandatory && isCompletelyEmpty) {
        continue;
      }

      if (isMandatory || playerName) {
        if (playerName.length < 2 || playerName.length > 50) {
          return `Player 0${slotNum} Name must be between 2 and 50 characters.`;
        }
      }

      if (isMandatory || inGameName) {
        if (inGameName.length < 2 || inGameName.length > 40) {
          return `Player 0${slotNum} In-Game Name must be between 2 and 40 characters.`;
        }
      }

      if (isMandatory || uid) {
        if (uid.length < 3 || uid.length > 30 || !/^[A-Za-z0-9_.-]+$/.test(uid)) {
          return `Player 0${slotNum} UID must be 3–30 valid characters (letters, numbers, _, ., -).`;
        }
        const lowerUid = uid.toLowerCase();
        if (seenUids.has(lowerUid)) {
          return `Duplicate UID found (${uid}). Each player must have a unique UID.`;
        }
        seenUids.add(lowerUid);
      }

      if (isMandatory || dob) {
        const parsedDob = new Date(`${dob}T00:00:00Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
          Number.isNaN(parsedDob.getTime()) ||
          parsedDob.getUTCFullYear() < 1960 ||
          parsedDob.getTime() > Date.now()
        ) {
          return `Player 0${slotNum} Date of Birth must be a valid date.`;
        }
      }

      if (isMandatory || role) {
        if (!(PLAYER_ROLES as readonly string[]).includes(role)) {
          return `Player 0${slotNum} Role must be selected from the dropdown.`;
        }
      }
    }
    return null;
  };

  const handleNextFromStep1 = () => {
    const err = validateStep1();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextFromStep2 = () => {
    const err = validateStep2();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg('');
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const err1 = validateStep1();
    if (err1) {
      setErrorMsg(err1);
      setStep(1);
      return;
    }
    const err2 = validateStep2();
    if (err2) {
      setErrorMsg(err2);
      setStep(2);
      return;
    }
    if (!confirmed) {
      setErrorMsg('Please check the confirmation box to verify your registration details.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamName: teamName.trim(),
          teamLogo,
          leaderName: leaderName.trim(),
          leaderPhone: leaderPhone.trim(),
          division,
          district,
          players: players.map((p, idx) => ({
            slot: idx + 1,
            playerName: p.playerName.trim(),
            inGameName: p.inGameName.trim(),
            uid: p.uid.trim(),
            dob: p.dob.trim(),
            role: p.role.trim(),
          })),
          confirmed: true,
        }),
      });

      const rawText = await response.text();
      let data: Partial<SubmissionResult> & { error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Partial<SubmissionResult> & { error?: string };
        } catch {
          throw new Error(
            response.ok
              ? 'Received an unexpected server response.'
              : `Server error (${response.status}). Please try again.`,
          );
        }
      }
      if (!response.ok || !data.id) {
        throw new Error(data.error || 'Could not submit team registration.');
      }

      setSubmitted({
        id: data.id,
        teamName: data.teamName || teamName.trim(),
        division: data.division || division,
        district: data.district || district,
        status: data.status || 'pending',
        createdAt: data.createdAt || new Date().toISOString(),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setTeamName('');
    setTeamLogo('');
    setLogoFileName('');
    setLeaderName('');
    setLeaderPhone('');
    setDivision('');
    setDistrict('');
    setPlayers(createInitialPlayers());
    setConfirmed(false);
    setErrorMsg('');
    setSubmitted(null);
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="rounded-2xl border border-amber-500/30 bg-[#101015] p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-amber-400 uppercase">
            Registration Confirmed
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Squad Registered Successfully
          </h1>
          <p className="mt-3 text-sm sm:text-base text-neutral-300">
            Your team <span className="font-semibold text-white">{submitted.teamName}</span> has
            been saved to the {TOURNAMENT_CONFIG.brandName} tournament database and queued for
            admin verification.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3 text-left">
            <div className="bg-[#0B0B0F] p-4">
              <p className="text-xs text-neutral-400">Registration ID</p>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-400 tabular-nums">
                {submitted.id}
              </p>
            </div>
            <div className="bg-[#0B0B0F] p-4">
              <p className="text-xs text-neutral-400">Region</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {submitted.district}, {submitted.division}
              </p>
            </div>
            <div className="bg-[#0B0B0F] p-4">
              <p className="text-xs text-neutral-400">Entry Status</p>
              <p className="mt-1 text-sm font-semibold text-emerald-400">
                Saved · Pending Review
              </p>
            </div>
          </div>

          <p className="mt-4 text-xs text-neutral-400">
            Save your Registration ID (<span className="font-mono text-amber-300">{submitted.id}</span>)
            to unlock your squad&apos;s private match room details when published.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
            <button
              type="button"
              onClick={() => onNavigate('/match')}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-3 text-sm font-bold text-white hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Private Match Portal</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <a
              href={TOURNAMENT_CONFIG.discordInviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-6 py-3 text-sm font-bold text-amber-200 hover:bg-amber-500/20 transition-all whitespace-nowrap shrink-0"
            >
              <span>Join Discord Server</span>
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-neutral-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Register Another Team
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center justify-center rounded-md border border-white/15 px-6 py-3 text-sm font-semibold text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Tournament Home</span>
          </button>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Team Registration
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            {TOURNAMENT_CONFIG.brandName} · {TOURNAMENT_CONFIG.entryFeeLabel} ·{' '}
            {TOURNAMENT_CONFIG.squadSizeLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowVideoGuide((prev) => !prev)}
          className="inline-flex items-center gap-2 self-start sm:self-end rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlayCircle className="h-4 w-4 text-amber-400" />
          <span>{showVideoGuide ? 'Hide Video Guide' : 'How to Register Video'}</span>
        </button>
      </div>

      {showVideoGuide && (
        <div className="mb-8">
          <TutorialVideoPlayer video={tutorialVideo} />
        </div>
      )}

      {/* Modern Step Indicators with Icons */}
      <nav aria-label="Registration Steps" className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            num: 1 as const,
            label: 'Team & Regional',
            sublabel: 'Identity & Region',
            Icon: Trophy,
          },
          {
            num: 2 as const,
            label: 'Player Information',
            sublabel: 'Squad Roster (4–6)',
            Icon: Gamepad2,
          },
          {
            num: 3 as const,
            label: 'Review & Submit',
            sublabel: 'Final Confirmation',
            Icon: ClipboardCheck,
          },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          const StepIcon = item.Icon;
          return (
            <button
              key={item.num}
              type="button"
              disabled={item.num > step}
              onClick={() => {
                if (item.num < step) {
                  setErrorMsg('');
                  setStep(item.num);
                }
              }}
              className={`group relative flex items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-all duration-200 ${
                isCurrent
                  ? 'border-amber-500/70 bg-gradient-to-br from-orange-600/15 via-[#141112] to-amber-500/10 text-white shadow-lg shadow-orange-950/25'
                  : isDone
                    ? 'border-amber-500/35 bg-[#111116] text-amber-200 cursor-pointer hover:border-amber-400/70'
                    : 'border-white/10 bg-[#0C0C10] text-neutral-500 cursor-not-allowed'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  isCurrent
                    ? 'border-amber-400/50 bg-gradient-to-br from-orange-600 to-amber-500 text-white'
                    : isDone
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                      : 'border-white/10 bg-white/5 text-neutral-500'
                }`}
              >
                {isDone ? <Check className="h-5 w-5" /> : <StepIcon className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <span
                  className={`block font-mono text-[11px] font-semibold tracking-wider uppercase tabular-nums ${
                    isCurrent ? 'text-amber-400' : isDone ? 'text-amber-400/80' : 'text-neutral-500'
                  }`}
                >
                  Step 0{item.num}
                </span>
                <span className="mt-0.5 block text-sm font-bold truncate">{item.label}</span>
                <span className="block text-xs text-neutral-400 truncate">{item.sublabel}</span>
              </div>
            </button>
          );
        })}
      </nav>

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3.5 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-b from-[#121116] to-[#0D0D11] p-6 sm:p-8 shadow-xl shadow-black/40"
      >
        <AnimatePresence mode="wait">
        {/* STEP 1: Team & Regional Details */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="border-b border-amber-500/20 pb-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                🏆 Team &amp; Regional Details
              </h2>
              <p className="mt-1.5 text-sm font-medium text-neutral-300">
                🏷️ Team Identity &amp; Regional Information
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="teamName" className="block text-sm font-semibold text-neutral-100">
                  🛡️ Team Name <span className="text-red-400">*</span>
                </label>
                <input
                  id="teamName"
                  type="text"
                  required
                  maxLength={60}
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Enter your official squad name"
                  className="mt-2.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-4 py-3 text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>

              {/* Team Logo Upload */}
              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="teamLogoInput" className="block text-sm font-semibold text-neutral-100">
                  🖼️ Team Logo <span className="text-red-400">*</span>
                </label>
                <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-500/30 bg-[#070709]">
                    {teamLogo ? (
                      <img
                        src={teamLogo}
                        alt="Uploaded team logo preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-8 w-8 text-amber-500/60" />
                    )}
                  </div>

                  <div className="flex-1">
                    <label
                      htmlFor="teamLogoInput"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors"
                    >
                      {logoProcessing ? (
                        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      ) : (
                        <Upload className="h-4 w-4 text-amber-400" />
                      )}
                      <span>
                        {logoProcessing
                          ? 'Processing Logo...'
                          : teamLogo
                            ? 'Change Team Logo'
                            : 'Upload Team Logo'}
                      </span>
                    </label>
                    <input
                      id="teamLogoInput"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                    <p className="mt-2 text-xs text-neutral-400">
                      {logoFileName
                        ? `Selected: ${logoFileName}`
                        : 'PNG, JPG, or WebP format. Automatically optimized for tournament display.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="leaderName" className="block text-sm font-semibold text-neutral-100">
                  👑 Team Leader <span className="text-red-400">*</span>
                </label>
                <input
                  id="leaderName"
                  type="text"
                  required
                  maxLength={60}
                  value={leaderName}
                  onChange={(e) => {
                    setLeaderName(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Captain full name"
                  className="mt-2.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-4 py-3 text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="leaderPhone" className="block text-sm font-semibold text-neutral-100">
                  📱 Contact Number <span className="text-red-400">*</span>
                </label>
                <input
                  id="leaderPhone"
                  type="tel"
                  required
                  maxLength={20}
                  value={leaderPhone}
                  onChange={(e) => {
                    setLeaderPhone(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="01XXXXXXXXX"
                  className="mt-2.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-4 py-3 font-mono text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="division" className="block text-sm font-semibold text-neutral-100">
                  🗺️ Division <span className="text-red-400">*</span>
                </label>
                <select
                  id="division"
                  required
                  value={division}
                  onChange={(e) => handleDivisionChange(e.target.value)}
                  className="mt-2.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-4 py-3 text-sm text-white transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                >
                  <option value="">Select Division</option>
                  {BANGLADESH_DIVISIONS.map((div) => (
                    <option key={div} value={div}>
                      {div}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5">
                <label htmlFor="district" className="block text-sm font-semibold text-neutral-100">
                  📍 District <span className="text-red-400">*</span>
                </label>
                <select
                  id="district"
                  required
                  disabled={!division}
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setErrorMsg('');
                  }}
                  className="mt-2.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-4 py-3 text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                >
                  <option value="">
                    {division ? `Select District in ${division}` : 'Select Division first'}
                  </option>
                  {availableDistricts.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end border-t border-white/10 pt-6">
              <button
                type="button"
                onClick={handleNextFromStep1}
                className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-3 text-sm font-bold text-white shadow-md shadow-orange-950/40 hover:brightness-110 transition-all cursor-pointer"
              >
                <span>Continue to Player Information</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* STEP 2: 6 Identical Player Details Sections */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="border-b border-amber-500/20 pb-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                🎮 Player Information
              </h2>
              <p className="mt-1.5 text-sm font-medium text-neutral-300">
                ⚔️ Squad Details &amp; Individual Player Information
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                Players 01–04 are mandatory. Players 05–06 are optional and may be left completely
                blank.
              </p>
            </div>

            <div className="space-y-5">
              {players.map((player, index) => {
                const slotLabel = `0${index + 1}`;
                const isMandatory = index < 4;
                return (
                  <section
                    key={index}
                    aria-labelledby={`player-section-${index}`}
                    className="rounded-xl border border-amber-500/15 bg-[#0A0A0E] p-5 transition-colors hover:border-amber-500/30"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <h3
                        id={`player-section-${index}`}
                        className="font-display text-xl font-bold tracking-wide text-white"
                      >
                        <span className="text-amber-400">PLAYER {slotLabel}</span> DETAILS
                      </h3>
                      <span
                        className={`text-xs font-semibold tracking-wider uppercase ${
                          isMandatory ? 'text-orange-400' : 'text-neutral-400'
                        }`}
                      >
                        {isMandatory ? 'Required' : 'Optional'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`player-name-${index}`}
                          className="block text-xs font-semibold text-neutral-200"
                        >
                          👤 Player Name {isMandatory && <span className="text-red-400">*</span>}
                        </label>
                        <input
                          id={`player-name-${index}`}
                          type="text"
                          required={isMandatory}
                          maxLength={50}
                          value={player.playerName}
                          onChange={(e) => handlePlayerChange(index, 'playerName', e.target.value)}
                          placeholder="Full name"
                          className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`player-ign-${index}`}
                          className="block text-xs font-semibold text-neutral-200"
                        >
                          🎮 In-Game Name {isMandatory && <span className="text-red-400">*</span>}
                        </label>
                        <input
                          id={`player-ign-${index}`}
                          type="text"
                          required={isMandatory}
                          maxLength={40}
                          value={player.inGameName}
                          onChange={(e) => handlePlayerChange(index, 'inGameName', e.target.value)}
                          placeholder="In-game nickname"
                          className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`player-uid-${index}`}
                          className="block text-xs font-semibold text-neutral-200"
                        >
                          🆔 UID {isMandatory && <span className="text-red-400">*</span>}
                        </label>
                        <input
                          id={`player-uid-${index}`}
                          type="text"
                          required={isMandatory}
                          maxLength={30}
                          value={player.uid}
                          onChange={(e) => handlePlayerChange(index, 'uid', e.target.value)}
                          placeholder="Player game UID"
                          className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-500 transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`player-dob-${index}`}
                          className="block text-xs font-semibold text-neutral-200"
                        >
                          🎂 Date of Birth {isMandatory && <span className="text-red-400">*</span>}
                        </label>
                        <input
                          id={`player-dob-${index}`}
                          type="date"
                          required={isMandatory}
                          max={new Date().toISOString().split('T')[0]}
                          value={player.dob}
                          onChange={(e) => handlePlayerChange(index, 'dob', e.target.value)}
                          className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-3.5 py-2.5 font-mono text-sm text-white transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                      </div>

                      <div className="sm:col-span-2 lg:col-span-2">
                        <label
                          htmlFor={`player-role-${index}`}
                          className="block text-xs font-semibold text-neutral-200"
                        >
                          🎯 Player Role {isMandatory && <span className="text-red-400">*</span>}
                        </label>
                        <select
                          id={`player-role-${index}`}
                          required={isMandatory}
                          value={player.role}
                          onChange={(e) => handlePlayerChange(index, 'role', e.target.value)}
                          className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#070709] px-3.5 py-2.5 text-sm text-white transition-colors focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        >
                          <option value="">Select Player Role</option>
                          {PLAYER_ROLES.map((roleOption) => (
                            <option key={roleOption} value={roleOption}>
                              {roleOption}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep(1);
                }}
                className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-neutral-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={handleNextFromStep2}
                className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-3 text-sm font-bold text-white shadow-md shadow-orange-950/40 hover:brightness-110 transition-all cursor-pointer"
              >
                <span>Review Registration</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* STEP 3: Review & Confirm */}
        {step === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="border-b border-white/10 pb-4">
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                Step 3: Complete Registration Review
              </h2>
              <p className="mt-1 text-sm text-neutral-400">
                Verify all team details and player profiles carefully before submitting to the
                tournament database.
              </p>
            </div>

            {/* Team Summary */}
            <div className="rounded-xl border border-white/10 bg-[#0B0B0F] p-5">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <img
                    src={teamLogo}
                    alt={`${teamName} logo`}
                    className="h-16 w-16 rounded-xl border border-white/15 object-cover bg-black"
                  />
                  <div>
                    <h3 className="font-display text-2xl font-bold text-white">{teamName}</h3>
                    <p className="text-sm text-neutral-400">
                      {district}, {division}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="self-start text-xs font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer"
                >
                  Edit Team Info
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-neutral-400">Team Leader</p>
                  <p className="mt-0.5 text-sm font-semibold text-white">{leaderName}</p>
                </div>
                <div>
                  <p className="text-xs text-neutral-400">Leader Phone Number</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {leaderPhone}
                  </p>
                </div>
              </div>
            </div>

            {/* 6-Player Roster Summary */}
            <div className="rounded-xl border border-white/10 bg-[#0B0B0F] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Squad Player Details</h3>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer"
                >
                  Edit Players
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {players.map((player, idx) => {
                  const slotLabel = `0${idx + 1}`;
                  const isEmptyOptional =
                    idx >= 4 &&
                    !player.playerName.trim() &&
                    !player.inGameName.trim() &&
                    !player.uid.trim() &&
                    !player.dob.trim() &&
                    !player.role.trim();

                  return (
                    <div
                      key={idx}
                      className="rounded-lg border border-white/10 bg-[#08080A] p-4"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="font-mono text-xs font-semibold text-amber-400 uppercase tabular-nums">
                          Player {slotLabel}
                        </span>
                        <span className="text-xs text-neutral-400">
                          {isEmptyOptional
                            ? 'Optional — Skipped'
                            : player.role || 'Role not specified'}
                        </span>
                      </div>

                      {isEmptyOptional ? (
                        <p className="mt-3 text-xs text-neutral-500">
                          No details entered for this optional substitute slot.
                        </p>
                      ) : (
                        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                          <div>
                            <dt className="text-neutral-500">Player Name</dt>
                            <dd className="font-medium text-white">
                              {player.playerName || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">In-Game Name</dt>
                            <dd className="font-medium text-white">
                              {player.inGameName || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">UID</dt>
                            <dd className="font-mono text-amber-300 tabular-nums">
                              {player.uid || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-500">Date of Birth</dt>
                            <dd className="font-mono text-neutral-200 tabular-nums">
                              {player.dob || '—'}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Confirm Checkbox */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => {
                  setConfirmed(e.target.checked);
                  setErrorMsg('');
                }}
                className="mt-0.5 h-4 w-4 rounded border-white/30 bg-[#08080A] accent-orange-500"
              />
              <span className="text-sm text-neutral-200">
                I confirm that all squad details, leader phone number, division/district, and all
                six player UIDs are accurate for the {TOURNAMENT_CONFIG.brandName} tournament.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  setStep(2);
                }}
                className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-neutral-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-7 py-3 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 transition-all cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Submitting Registration...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Submit Registration</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </form>
    </div>
  );
}
