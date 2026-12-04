/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminPanel } from './components/AdminPanel';
import { Header } from './components/Header';
import { PublicPortal } from './components/PublicPortal';
import { SeasonalBackdrop } from './components/SeasonalBackdrop';
import type { AuthSessionUser, PublicSiteData, SiteColorScheme } from './types/heliworld';

export default function App() {
  const [publicData, setPublicData] = useState<PublicSiteData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Visitor local light/dark override (resets if admin updates global appearance)
  const [visitorColorOverride, setVisitorColorOverride] = useState<SiteColorScheme | null>(null);

  // Session token & user profile held strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const fetchPublicData = useCallback(async (resetVisitorScheme = false) => {
    try {
      const res = await fetch('/api/public');
      if (!res.ok) {
        throw new Error('Ошибка ответа сервера');
      }
      const data = (await res.json()) as PublicSiteData;
      setPublicData(data);
      if (resetVisitorScheme) {
        setVisitorColorOverride(null);
      }
      setLoadError(null);
    } catch {
      setLoadError('Не удалось загрузить данные сервера HeliWorld.');
    }
  }, []);

  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  const effectiveColorScheme: SiteColorScheme =
    visitorColorOverride || publicData?.siteConfig.colorScheme || 'dark';
  const activeSeasonalTheme = publicData?.siteConfig.seasonalTheme || 'default';
  const particlesEnabled = publicData?.siteConfig.enableParticles ?? true;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', effectiveColorScheme === 'dark');
    root.setAttribute('data-season', activeSeasonalTheme);
  }, [effectiveColorScheme, activeSeasonalTheme]);

  const refreshSessionUser = useCallback(async (): Promise<AuthSessionUser | null> => {
    if (!adminToken) return null;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthUser(null);
        setViewMode('public');
        return null;
      }
      if (!res.ok) return authUser;
      const json = await res.json();
      const updated = json.user as AuthSessionUser;
      setAuthUser(updated);
      if (!updated.isOwner && !updated.hasAdminAccess && viewMode === 'admin') {
        setViewMode('public');
      }
      return updated;
    } catch {
      return authUser;
    }
  }, [adminToken, authUser, viewMode]);

  const handleOpenAdmin = () => {
    if (adminToken && authUser && (authUser.isOwner || authUser.hasAdminAccess)) {
      setViewMode('admin');
    } else {
      if (adminToken) {
        void refreshSessionUser();
      }
      setLoginModalOpen(true);
    }
  };

  const handleAuthenticated = (token: string, user: AuthSessionUser) => {
    setAdminToken(token);
    setAuthUser(user);
    if (user.isOwner || user.hasAdminAccess) {
      setLoginModalOpen(false);
      setViewMode('admin');
    } else {
      setViewMode('public');
    }
  };

  const handleLoggedOut = useCallback(async () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setAuthUser(null);
    setViewMode('public');
    setLoginModalOpen(false);
    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
  }, [adminToken]);

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-6 text-center text-zinc-950 dark:bg-[#09090B] dark:text-white">
        <img
          src="/assets/aistudio/HeliWorld_a5a01692.png"
          alt="HeliWorld"
          className="mb-4 h-14 w-14 rounded-lg border border-zinc-300 bg-black dark:border-white/15"
        />
        <h1 className="font-display-ui text-xl font-bold">{loadError}</h1>
        <button
          type="button"
          onClick={() => fetchPublicData()}
          className="mt-4 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          Повторить загрузку
        </button>
      </div>
    );
  }

  if (!publicData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] text-zinc-500 dark:bg-[#09090B] dark:text-zinc-400">
        <div className="flex flex-col items-center gap-4">
          <img
            src="/assets/aistudio/HeliWorld_a5a01692.png"
            alt="HeliWorld"
            className="h-12 w-12 rounded-lg border border-zinc-300 bg-black dark:border-white/15"
          />
          <span className="text-sm">Загрузка HeliWorld...</span>
        </div>
      </div>
    );
  }

  const canEnterAdmin = Boolean(adminToken && authUser && (authUser.isOwner || authUser.hasAdminAccess));

  return (
    <MotionConfig reducedMotion="user">
      <SeasonalBackdrop
        theme={activeSeasonalTheme}
        colorScheme={effectiveColorScheme}
        enabled={particlesEnabled && viewMode === 'public'}
      />

      {viewMode === 'admin' && canEnterAdmin && adminToken ? (
        <AdminPanel
          token={adminToken}
          onExitToSite={() => setViewMode('public')}
          onLoggedOut={() => {
            setAdminToken(null);
            setAuthUser(null);
            setViewMode('public');
          }}
          onPublicDataChanged={fetchPublicData}
        />
      ) : (
        <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 transition-colors duration-200 dark:bg-[#09090B] dark:text-[#FAFAFA]">
          <Header
            projectName={publicData.siteConfig.projectName}
            currentUser={authUser}
            onOpenAdmin={handleOpenAdmin}
          />

          <PublicPortal
            data={publicData}
            currentUser={authUser}
            activeColorScheme={effectiveColorScheme}
            onToggleColorScheme={setVisitorColorOverride}
            onOpenAdmin={handleOpenAdmin}
          />

          <AdminLoginModal
            open={loginModalOpen}
            currentUser={authUser}
            onClose={() => setLoginModalOpen(false)}
            onAuthenticated={handleAuthenticated}
            onRefreshRights={refreshSessionUser}
            onLogout={handleLoggedOut}
            onEnterAdminPanel={() => {
              setLoginModalOpen(false);
              setViewMode('admin');
            }}
          />
        </div>
      )}
    </MotionConfig>
  );
}
