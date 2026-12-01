import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, ShieldCheck, Trophy, Users } from 'lucide-react';
import { TOURNAMENT_CONFIG } from '../config/tournament';
import type { TutorialVideoConfig } from '../types/tournament';
import type { AppRoute } from './Navbar';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';

interface LandingPageProps {
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);
  const [squadImgFailed, setSquadImgFailed] = useState(false);
  const [tutorialVideo, setTutorialVideo] = useState<TutorialVideoConfig | null>(null);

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
        // ignore video fetch errors on initial load
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-[#08080A] text-neutral-100">
      {/* 1. Large Tournament Banner Hero */}
      <section id="overview" className="relative overflow-hidden border-b border-white/10">
        <div className="relative min-h-[580px] lg:min-h-[660px] flex items-end">
          {/* Background Banner Image with Measured Scrim */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#1A0808] via-[#120A07] to-[#08080A]">
            {!heroImgFailed && (
              <img
                src={TOURNAMENT_CONFIG.assets.heroBanner}
                alt="GAMING SOBUJ 2M Championship Arena Stage"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover object-center opacity-75"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-[#08080A]/75 to-black/35"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#08080A]/90 via-[#08080A]/50 to-transparent"
            />
          </div>

          <div className="relative z-10 mx-auto w-full max-w-[1280px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl space-y-6">
                {/* Brand Emblem + Tournament Name */}
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-xl border border-amber-500/40 bg-black flex items-center justify-center">
                    {!emblemImgFailed ? (
                      <img
                        src={TOURNAMENT_CONFIG.assets.brandEmblem}
                        alt="GAMING SOBUJ 2M Official Emblem"
                        referrerPolicy="no-referrer"
                        onError={() => setEmblemImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Trophy className="h-8 w-8 text-amber-400" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold tracking-[0.2em] text-amber-400 uppercase">
                      Official Esports Championship
                    </p>
                    <p className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                      {TOURNAMENT_CONFIG.brandName}
                    </p>
                  </div>
                </div>

                {/* Display Headline */}
                <h1 className="font-display flex flex-col gap-1 text-4xl sm:text-6xl lg:text-[72px] font-extrabold leading-[0.94] tracking-tight uppercase drop-shadow-[0_4px_24px_rgba(234,88,12,0.22)]">
                  <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                    GAMING SOBUJ 2M
                  </span>
                  <span className="bg-gradient-to-r from-orange-400 via-amber-400 to-orange-500 bg-clip-text text-transparent">
                    FREE FIRE ESPORTS
                  </span>
                  <span className="text-white tracking-[0.06em]">
                    BANGLADESH
                  </span>
                </h1>

                {/* Tournament Introduction */}
                <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-neutral-300">
                  Welcome to the GAMING SOBUJ 2M Official Free Fire Esports League. This is where
                  competitive squads from across Bangladesh come together to showcase their skills,
                  teamwork, strategy, and determination. Register your team through our official
                  registration system and represent your division and district on the battlefield.
                </p>

                {/* Primary CTA */}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="inline-flex items-center justify-center gap-2.5 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-7 py-3.5 text-base font-bold tracking-wide text-white shadow-lg shadow-red-950/50 transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>TEAM REGISTRATION</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>

                  <a
                    href={TOURNAMENT_CONFIG.discordInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 bg-black/55 px-6 py-3.5 text-sm font-semibold text-neutral-100 transition-colors hover:border-amber-400/60 hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
                  >
                    <span>Join Discord Server</span>
                    <ExternalLink className="h-4 w-4 text-amber-400" />
                  </a>
                </div>
              </div>
            </div>

            {/* Full-Width Key Tournament Info Strip */}
            <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/15 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
              <div className="bg-[#0E0E12]/95 px-6 py-5">
                <p className="text-xs font-medium tracking-wider text-neutral-400 uppercase">
                  Tournament Status
                </p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-wide text-amber-400">
                  {TOURNAMENT_CONFIG.registrationStatus}
                </p>
                <p className="mt-1 text-sm text-neutral-400">
                  Verified team registrations open nationwide
                </p>
              </div>

              <div className="bg-[#0E0E12]/95 px-6 py-5">
                <p className="text-xs font-medium tracking-wider text-neutral-400 uppercase">
                  Total Prize Pool
                </p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-wide text-amber-300 tabular-nums">
                  ৳1,00,000
                </p>
                <p className="mt-1 text-sm text-neutral-400">
                  Official championship prize pool across top squads
                </p>
              </div>

              <div className="bg-[#0E0E12]/95 px-6 py-5">
                <p className="text-xs font-medium tracking-wider text-neutral-400 uppercase">
                  Entry Requirement
                </p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-wide text-orange-400">
                  {TOURNAMENT_CONFIG.entryFeeLabel}
                </p>
                <p className="mt-1 text-sm text-neutral-400">
                  Zero entry fee for every participating squad
                </p>
              </div>

              <div className="bg-[#0E0E12]/95 px-6 py-5">
                <p className="text-xs font-medium tracking-wider text-neutral-400 uppercase">
                  Roster Format
                </p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-wide text-red-500">
                  {TOURNAMENT_CONFIG.squadSizeLabel}
                </p>
                <p className="mt-1 text-sm text-neutral-400">
                  4 mandatory players and 2 optional substitutes
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Tournament Format & Squad Showcase (2-Column Balanced Split) */}
      <section id="format" className="border-b border-white/10 bg-[#0B0B0E] py-16 sm:py-24">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-[0.2em] text-orange-400 uppercase">
                  Championship Standards
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Built for Competitive Discipline and Fair Brackets
                </h2>
              </div>

              <div className="space-y-4 text-base leading-relaxed text-neutral-300">
                <p>
                  Our tournament will be organized through a structured competitive system with
                  dedicated management, verified team registrations, official match schedules, player
                  information verification, and organized tournament operations. Every participating
                  squad will have the opportunity to compete in a fair and competitive environment.
                </p>
                <p>
                  With a total prize pool of{' '}
                  <span className="font-semibold text-amber-400 tabular-nums">৳1,00,000</span> and
                  zero entry fee, this tournament aims to bring together passionate Free Fire players
                  from every corner of Bangladesh. Prepare your squad, complete your registration,
                  and get ready to compete for championship glory.
                </p>
              </div>

              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                <div className="flex items-start gap-4 py-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <h3 className="text-base font-semibold text-white">Verified Squad Rosters</h3>
                    <p className="mt-1 text-sm text-neutral-400">
                      Each squad registers verified player profiles and UIDs alongside a designated
                      team leader for match coordination.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 py-4">
                  <Users className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      All 8 Divisions and 64 Districts
                    </h3>
                    <p className="mt-1 text-sm text-neutral-400">
                      Represent your exact local region with automatic division-to-district pairing
                      during registration.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 py-4">
                  <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      ৳1,00,000 Prize Pool · Zero Entry Fee
                    </h3>
                    <p className="mt-1 text-sm text-neutral-400">
                      No registration fee is charged. Bring your strongest lineup and compete for
                      championship glory.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-red-950/40 via-neutral-900 to-amber-950/30">
                {!squadImgFailed ? (
                  <img
                    src={TOURNAMENT_CONFIG.assets.squadShowcase}
                    alt="Six-player competitive esports squad competing on stage"
                    referrerPolicy="no-referrer"
                    onError={() => setSquadImgFailed(true)}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
                    <Users className="h-12 w-12 text-amber-400" />
                    <p className="mt-3 font-display text-2xl font-bold text-white">SQUAD OF 6</p>
                    <p className="mt-1 text-sm text-neutral-400">GAMING SOBUJ 2M Competitive Roster</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Three-Step Registration Process */}
      <section id="process" className="border-b border-white/10 bg-[#08080A] py-16 sm:py-24">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold tracking-[0.2em] text-amber-400 uppercase">
                How To Enter
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                Three-Step Registration Process
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-6 py-3 text-sm font-bold text-white transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>TEAM REGISTRATION</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#101015] p-7">
              <p className="font-mono text-sm font-semibold text-red-500 tabular-nums">01</p>
              <h3 className="mt-4 font-display text-2xl font-bold tracking-wide text-white">
                Team &amp; Leader Profile
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                Enter your team name, upload your team logo, provide your team leader&apos;s name
                and phone number, and select your division and district.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#101015] p-7">
              <p className="font-mono text-sm font-semibold text-orange-400 tabular-nums">02</p>
              <h3 className="mt-4 font-display text-2xl font-bold tracking-wide text-white">
                Squad of 6 Roster
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                Register all six active players with their official in-game names and unique player
                UIDs so match referees can verify every slot.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#101015] p-7">
              <p className="font-mono text-sm font-semibold text-amber-400 tabular-nums">03</p>
              <h3 className="mt-4 font-display text-2xl font-bold tracking-wide text-white">
                Review &amp; Confirm
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                Inspect your complete squad sheet, confirm accuracy, and submit directly into the
                official GAMING SOBUJ 2M tournament database.
              </p>
            </div>
          </div>

          {/* Registration Guide Video Option */}
          <div className="mt-12 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-orange-400 uppercase">
                  Video Guide
                </p>
                <h3 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                  How to Register Your Team
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-neutral-400">
                Watch the quick walkthrough before filling out your squad roster
              </p>
            </div>
            <TutorialVideoPlayer video={tutorialVideo} />
          </div>
        </div>
      </section>

      {/* 4. Official Discord Server Join Section */}
      <section id="discord" className="border-b border-white/10 bg-[#0D0B0C] py-16 sm:py-24">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#190B0B] via-[#120D0B] to-[#0B0B0E] p-8 sm:p-12 lg:p-16">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-semibold tracking-[0.2em] text-amber-400 uppercase">
                  Official Tournament Hub
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Join the GAMING SOBUJ 2M Discord Server
                </h2>
                <p className="text-base leading-relaxed text-neutral-300">
                  All tournament updates, match schedules, announcements, and important information
                  will be shared through our official platforms. Every team leader should join our
                  Discord server immediately after registering.
                </p>
              </div>

              <div className="shrink-0">
                <a
                  href={TOURNAMENT_CONFIG.discordInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-3 rounded-lg bg-gradient-to-r from-amber-500 via-orange-600 to-red-600 px-8 py-4 text-base font-bold tracking-wide text-white shadow-lg shadow-orange-950/50 transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap shrink-0"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-6 w-6 fill-current"
                  >
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
                  </svg>
                  <span>JOIN DISCORD SERVER</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Quiet Footer */}
      <footer className="bg-[#08080A] py-10">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-xl font-bold tracking-wider text-white">
              {TOURNAMENT_CONFIG.brandName}
            </p>
            <p className="mt-1 text-xs font-medium text-neutral-400">
              Organized by GAMING SOBUJ 2M – Bangladesh Esports Community.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-neutral-400">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Team Registration
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/match')}
              className="hover:text-amber-300 transition-colors cursor-pointer"
            >
              Match Claim
            </button>
            <a
              href={TOURNAMENT_CONFIG.discordInviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Discord Server
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              Admin Panel
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
