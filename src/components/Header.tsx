import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AuthSessionUser } from '../types/heliworld';

interface HeaderProps {
  projectName: string;
  currentUser: AuthSessionUser | null;
  onOpenAdmin: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  projectName,
  currentUser,
  onOpenAdmin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: '#about', label: 'О проекте' },
    { href: '#donate', label: 'Донат' },
    { href: '#rules', label: 'Правила' },
    { href: '#support', label: 'Поддержка' },
  ];

  const actionLabel = !currentUser
    ? 'Вход / Регистрация'
    : currentUser.isOwner || currentUser.hasAdminAccess
      ? 'Админ-панель'
      : `${currentUser.username} · Игрок`;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur-md transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#09090B]/90">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#top"
          className="flex items-center gap-3 whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--season-accent)]"
        >
          <img
            src="/assets/aistudio/HeliWorld_a5a01692.png"
            alt="Логотип HeliWorld"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded border border-zinc-300 bg-black object-cover dark:border-white/15"
          />
          <span className="font-display-ui text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
            {projectName}
          </span>
        </a>

        {/* Zone 2: 4 single-line navigation links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 py-1 transition-colors duration-150 hover:text-zinc-950 hover:underline hover:underline-offset-8 decoration-zinc-400 dark:hover:text-white dark:decoration-white/30"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hidden sm:inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-zinc-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--season-accent)] dark:border-white/15 dark:bg-white/[0.06] dark:hover:bg-white dark:hover:text-black"
          >
            {actionLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 md:hidden hover:bg-zinc-100 hover:text-zinc-950 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="border-t border-zinc-200 bg-white px-6 py-4 md:hidden dark:border-white/[0.08] dark:bg-[#09090B]">
          <nav className="flex flex-col space-y-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-zinc-950 dark:hover:text-white"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin();
              }}
              className="mt-2 inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
            >
              {actionLabel}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
