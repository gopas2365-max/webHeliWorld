import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthSessionUser } from '../types/heliworld';

interface AdminLoginModalProps {
  open: boolean;
  currentUser: AuthSessionUser | null;
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthSessionUser) => void;
  onRefreshRights: () => Promise<AuthSessionUser | null>;
  onLogout: () => Promise<void>;
  onEnterAdminPanel: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  currentUser,
  onClose,
  onAuthenticated,
  onRefreshRights,
  onLogout,
  onEnterAdminPanel,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoMsg(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Доступ отклонён');
        return;
      }
      setPassword('');
      onAuthenticated(json.token, json.user as AuthSessionUser);
    } catch {
      setError('Не удалось связаться с сервером авторизации.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (password !== confirmPassword) {
      setError('Пароль и подтверждение не совпадают.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Не удалось создать аккаунт');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setInfoMsg(
        'Аккаунт создан! Сейчас ваша роль — обычный игрок. Права администратора выдаёт владелец.',
      );
      onAuthenticated(json.token, json.user as AuthSessionUser);
    } catch {
      setError('Не удалось связаться с сервером регистрации.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    setInfoMsg(null);
    try {
      const updated = await onRefreshRights();
      if (updated && (updated.isOwner || updated.hasAdminAccess)) {
        setInfoMsg(`Выдана роль «${updated.roleLabel}»! Доступ к админ-панели открыт.`);
      } else if (updated) {
        setInfoMsg('Права проверены: пока активна базовая роль «Игрок».');
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="admin-login-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm dark:bg-black/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-title"
          onClick={onClose}
        >
          <motion.div
            key="admin-login-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-white/15 dark:bg-[#111114]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 dark:border-white/15 dark:bg-[#09090B]">
                  {currentUser ? (
                    <UserCheck className="h-5 w-5 text-[var(--season-accent-fg)]" />
                  ) : authTab === 'register' ? (
                    <UserPlus className="h-5 w-5 text-[var(--season-accent-fg)]" />
                  ) : (
                    <KeyRound className="h-5 w-5 text-[var(--season-accent-fg)]" />
                  )}
                </div>
                <div>
                  <h2
                    id="admin-login-title"
                    className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white"
                  >
                    {currentUser
                      ? `Аккаунт: ${currentUser.username}`
                      : authTab === 'register'
                        ? 'Регистрация аккаунта'
                        : 'Вход в аккаунт'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {currentUser
                      ? `Текущая роль: ${currentUser.roleLabel}`
                      : authTab === 'register'
                        ? 'После регистрации назначается роль обычного игрока'
                        : 'Для владельца, администраторов и игроков'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть окно"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {currentUser ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-white/10 dark:bg-[#09090B]">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-2.5 dark:border-white/10">
                    <span className="text-zinc-500 dark:text-zinc-400">Статус доступа</span>
                    <span
                      className={`font-semibold ${
                        currentUser.isOwner || currentUser.hasAdminAccess
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-950 dark:text-white'
                      }`}
                    >
                      {currentUser.isOwner
                        ? 'Владелец проекта'
                        : currentUser.hasAdminAccess
                          ? `Администратор · ${currentUser.roleLabel}`
                          : 'Обычный игрок'}
                    </span>
                  </div>

                  <p className="mt-3 leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {currentUser.isOwner || currentUser.hasAdminAccess
                      ? 'Вам выдан доступ к панели управления HeliWorld в соответствии с назначенными правами.'
                      : 'Вы вошли как обычный игрок. Чтобы получить роль модератора или администратора, сообщите свой логин владельцу сервера — он выдаст нужные права.'}
                  </p>
                </div>

                {infoMsg && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Проверить права</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLogout()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-300"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Выйти</span>
                    </button>

                    {(currentUser.isOwner || currentUser.hasAdminAccess) && (
                      <button
                        type="button"
                        onClick={onEnterAdminPanel}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>Админ-панель</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Login / Register Mode Switcher */}
                <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setError(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      authTab === 'login'
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-black'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    Вход
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setError(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      authTab === 'register'
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-black'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    Регистрация
                  </button>
                </div>

                {authTab === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Логин (или никнейм)
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Введите логин"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Пароль / ключ доступа
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Введите пароль"
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pr-10 pl-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        Отмена
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        {loading ? 'Проверка...' : 'Войти'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Логин / игровой ник (3–32 симв., латиница/цифры)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={32}
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Например, Alex_Heli"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Пароль (от 6 символов)
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Придумайте пароль"
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pr-10 pl-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Повторите пароль
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Повторите пароль"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      При регистрации вы получаете статус обычного игрока. Роль администратора и доступ к разделам панели выдаёт владелец.
                    </p>

                    {error && (
                      <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        Отмена
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        {loading ? 'Создание...' : 'Зарегистрироваться'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
