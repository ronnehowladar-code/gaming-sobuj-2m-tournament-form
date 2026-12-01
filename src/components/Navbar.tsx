import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { TOURNAMENT_CONFIG } from '../config/tournament';

export type AppRoute = '/' | '/register' | '/match' | '/admin';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (route: AppRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(route, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08080A]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0 transition-colors hover:text-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-sm"
        >
          {TOURNAMENT_CONFIG.brandName}
        </a>

        {/* Zone 2: Concise Single-Line Nav Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-300"
        >
          <a
            href="/#overview"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/', 'overview');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white border-b-2 ${
              currentRoute === '/' ? 'border-transparent hover:border-orange-500' : 'border-transparent'
            }`}
          >
            Overview
          </a>
          <a
            href="/#format"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/', 'format');
            }}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent transition-colors hover:text-white hover:border-orange-500"
          >
            Format
          </a>
          <a
            href="/match"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/match');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === '/match'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent hover:text-white hover:border-orange-500'
            }`}
          >
            Match Claim
          </a>
          <a
            href={TOURNAMENT_CONFIG.discordInviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent transition-colors hover:text-white hover:border-orange-500"
          >
            Discord
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/admin');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === '/admin'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent hover:text-white hover:border-orange-500'
            }`}
          >
            Admin
          </a>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLinkClick('/register')}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Team Registration
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-md border border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0D0D11] px-4 py-4 space-y-2">
          <a
            href="/#overview"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/', 'overview');
            }}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-neutral-200 hover:bg-white/5"
          >
            Overview
          </a>
          <a
            href="/#format"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/', 'format');
            }}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-neutral-200 hover:bg-white/5"
          >
            Format
          </a>
          <a
            href="/#process"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/', 'process');
            }}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-neutral-200 hover:bg-white/5"
          >
            Process
          </a>
          <a
            href="/match"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/match');
            }}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-neutral-200 hover:bg-white/5"
          >
            Private Match Claim
          </a>
          <a
            href={TOURNAMENT_CONFIG.discordInviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileOpen(false)}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-neutral-200 hover:bg-white/5"
          >
            Discord
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('/admin');
            }}
            className="block rounded-md px-3 py-2.5 text-sm font-medium text-amber-400 hover:bg-white/5"
          >
            Admin Panel
          </a>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleLinkClick('/register')}
              className="w-full rounded-md bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-5 py-3 text-sm font-semibold text-white cursor-pointer"
            >
              Team Registration
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
