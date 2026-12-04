import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageSquare,
  Moon,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sun,
} from 'lucide-react';
import { SEASONAL_THEMES } from '../lib/themes';
import type {
  AuthSessionUser,
  DonateRole,
  PublicSiteData,
  SiteColorScheme,
  SupportTicket,
} from '../types/heliworld';
import { RichMarkdown } from './RichMarkdown';
import { RoleDetailModal } from './RoleDetailModal';
import { TicketChatThread } from './TicketChatThread';

interface PublicPortalProps {
  data: PublicSiteData;
  currentUser: AuthSessionUser | null;
  activeColorScheme: SiteColorScheme;
  onToggleColorScheme: (next: SiteColorScheme) => void;
  onOpenAdmin: () => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const PublicPortal: React.FC<PublicPortalProps> = ({
  data,
  currentUser,
  activeColorScheme,
  onToggleColorScheme,
  onOpenAdmin,
}) => {
  const { siteConfig, aboutMarkdown, roles, rules } = data;
  const { serverStatus, season } = siteConfig;
  const themeMeta = SEASONAL_THEMES[siteConfig.seasonalTheme] || SEASONAL_THEMES.default;

  const [copiedIp, setCopiedIp] = useState(false);
  const [selectedRole, setSelectedRole] = useState<DonateRole | null>(null);
  const [activeRuleId, setActiveRuleId] = useState<string>(rules[0]?.id || '');
  const [ruleSearch, setRuleSearch] = useState('');
  const [showSeasonsModal, setShowSeasonsModal] = useState(false);

  // Support ticket form & correspondence state
  const [supportTab, setSupportTab] = useState<'new' | 'chat'>('new');
  const [nickname, setNickname] = useState(currentUser?.username || '');
  const [contact, setContact] = useState('');
  const [ticketCategory, setTicketCategory] = useState('Общий вопрос');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (currentUser?.username && !nickname.trim()) {
      setNickname(currentUser.username);
    }
  }, [currentUser?.username, nickname]);
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);

  // Active ticket correspondence
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [sessionTickets, setSessionTickets] = useState<
    Array<{ id: string; accessCode: string; nickname: string }>
  >([]);
  const [lookupId, setLookupId] = useState('');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copiedTicketCreds, setCopiedTicketCreds] = useState(false);

  const activeSeason = useMemo(() => {
    if (season.isLoading) return null;
    return season.seasons.find((s) => s.id === season.activeSeasonId) || season.seasons[0] || null;
  }, [season]);

  const filteredRules = useMemo(() => {
    const query = ruleSearch.trim().toLowerCase();
    if (!query) return rules;
    return rules.filter(
      (cat) =>
        cat.title.toLowerCase().includes(query) ||
        cat.subtitle.toLowerCase().includes(query) ||
        cat.contentMarkdown.toLowerCase().includes(query),
    );
  }, [rules, ruleSearch]);

  const currentRuleCategory = useMemo(() => {
    const found = filteredRules.find((r) => r.id === activeRuleId);
    return found || filteredRules[0] || null;
  }, [filteredRules, activeRuleId]);

  // Poll active ticket every 4 seconds when viewing chat
  useEffect(() => {
    if (supportTab !== 'chat' || !activeTicket) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/support/tickets/${encodeURIComponent(activeTicket.id)}`, {
          headers: { 'x-ticket-code': activeTicket.accessCode },
        });
        if (res.ok) {
          const json = await res.json();
          if (json.ticket) {
            setActiveTicket(json.ticket);
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [supportTab, activeTicket?.id, activeTicket?.accessCode]);

  const handleCopyIp = async () => {
    try {
      await navigator.clipboard.writeText(siteConfig.ip);
      setCopiedIp(true);
      setTimeout(() => setCopiedIp(false), 2000);
    } catch {
      setCopiedIp(false);
    }
  };

  const handleSupportRedirect = (roleName: string) => {
    setSelectedRole(null);
    setSupportTab('new');
    setTicketCategory('Покупка доната');
    setMessage(`Здравствуйте! Хочу уточнить оформление привилегии «${roleName}».`);
    document.getElementById('support')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketError(null);

    if (nickname.trim().length < 2) {
      setTicketError('Укажите ваш игровой никнейм (от 2 символов).');
      return;
    }
    if (contact.trim().length < 2) {
      setTicketError('Укажите контакт для обратной связи (Discord или Telegram).');
      return;
    }
    if (message.trim().length < 2) {
      setTicketError('Введите текст обращения (от 2 символов).');
      return;
    }

    setTicketSubmitting(true);
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: nickname.trim(),
          contact: contact.trim(),
          category: ticketCategory,
          message: message.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTicketError(json.error || 'Не удалось отправить обращение.');
        return;
      }

      const createdTicket = json.ticket as SupportTicket;
      setActiveTicket(createdTicket);
      setSessionTickets((prev) => [
        {
          id: createdTicket.id,
          accessCode: createdTicket.accessCode,
          nickname: createdTicket.nickname,
        },
        ...prev.filter((t) => t.id !== createdTicket.id),
      ]);
      setLookupId(createdTicket.id);
      setLookupCode(createdTicket.accessCode);
      setSupportTab('chat');
      setMessage('');
    } catch {
      setTicketError('Ошибка соединения с сервером. Попробуйте позже.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleLookupTicket = async (
    targetId = lookupId.trim(),
    targetCode = lookupCode.trim(),
  ) => {
    setLookupError(null);
    if (!targetId || !targetCode) {
      setLookupError('Введите номер тикета и код доступа.');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/support/tickets/${encodeURIComponent(targetId)}`, {
        headers: { 'x-ticket-code': targetCode },
      });
      const json = await res.json();
      if (!res.ok || !json.ticket) {
        setLookupError(json.error || 'Тикет не найден или неверный код.');
        return;
      }
      const loaded = json.ticket as SupportTicket;
      setActiveTicket(loaded);
      setSessionTickets((prev) => [
        { id: loaded.id, accessCode: loaded.accessCode, nickname: loaded.nickname },
        ...prev.filter((t) => t.id !== loaded.id),
      ]);
    } catch {
      setLookupError('Не удалось загрузить переписку.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSenderSend = async (text: string) => {
    if (!activeTicket) return;
    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(activeTicket.id)}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-ticket-code': activeTicket.accessCode,
        },
        body: JSON.stringify({ text }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось отправить сообщение');
    }
    setActiveTicket(json.ticket);
  };

  const handleSenderEdit = async (msgId: string, nextText: string) => {
    if (!activeTicket) return;
    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(activeTicket.id)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-ticket-code': activeTicket.accessCode,
        },
        body: JSON.stringify({ text: nextText }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось отредактировать сообщение');
    }
    setActiveTicket(json.ticket);
  };

  const handleSenderPin = async (msgId: string, nextPinned: boolean) => {
    if (!activeTicket) return;
    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(activeTicket.id)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-ticket-code': activeTicket.accessCode,
        },
        body: JSON.stringify({ pinned: nextPinned }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось обновить закрепление');
    }
    setActiveTicket(json.ticket);
  };

  const handleSenderDelete = async (msgId: string) => {
    if (!activeTicket) return;
    const res = await fetch(
      `/api/support/tickets/${encodeURIComponent(activeTicket.id)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'DELETE',
        headers: { 'x-ticket-code': activeTicket.accessCode },
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось удалить сообщение');
    }
    setActiveTicket(json.ticket);
  };

  const copyTicketCredentials = async () => {
    if (!activeTicket) return;
    try {
      await navigator.clipboard.writeText(
        `Тикет: ${activeTicket.id} | Код доступа: ${activeTicket.accessCode}`,
      );
      setCopiedTicketCreds(true);
      setTimeout(() => setCopiedTicketCreds(false), 2000);
    } catch {
      setCopiedTicketCreds(false);
    }
  };

  const heroGlow =
    activeColorScheme === 'dark' ? themeMeta.heroGlowDark : themeMeta.heroGlowLight;

  const supportLinks = siteConfig.supportLinks || [];

  return (
    <main id="top" className="relative z-20">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-zinc-200 dark:border-white/[0.08]">
        <div className="absolute inset-0">
          <img
            src="/src/assets/images/hero_citadel_1796371895333.jpg"
            alt="Цитадель политического мира HeliWorld"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-20 dark:opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/85 via-white/90 to-[#FAFAFA] dark:from-[#09090B]/70 dark:via-[#09090B]/80 dark:to-[#09090B]" />
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              background: `radial-gradient(ellipse 75% 55% at 50% 0%, ${heroGlow}, transparent 70%)`,
            }}
          />
        </div>

        <div className="relative mx-auto max-w-[1200px] px-6 pt-12 pb-16 sm:pt-20 sm:pb-20">
          {/* Sub-hero utility strip: Seasonal Theme label + Light/Dark toggle */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-4 dark:border-white/[0.08]"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
              <span>Политический Minecraft-проект</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-ui text-zinc-900 tabular-nums dark:text-zinc-200">
                Версия {siteConfig.version}
              </span>
              {siteConfig.seasonalTheme !== 'default' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--season-accent-fg)]">
                    {themeMeta.name}: {themeMeta.badgeText}
                  </span>
                </>
              )}
            </div>

            {/* Light / Dark Mode Switcher (Visitor toggle) */}
            <div
              role="group"
              aria-label="Переключение цветовой темы сайта"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white/90 p-1 dark:border-white/10 dark:bg-[#111114]/90"
            >
              <button
                type="button"
                onClick={() => onToggleColorScheme('light')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                  activeColorScheme === 'light'
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Белый</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleColorScheme('dark')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                  activeColorScheme === 'dark'
                    ? 'bg-white text-black'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Чёрный</span>
              </button>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 items-end gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="lg:col-span-8"
            >
              <h1 className="font-display-ui text-4xl font-extrabold tracking-tight text-zinc-950 sm:text-6xl [text-wrap:balance] dark:text-white">
                {siteConfig.projectName}: мир государств, союзов и влияния
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-300">
                {siteConfig.tagline}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  type="button"
                  onClick={handleCopyIp}
                  className="inline-flex items-center gap-3 rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--season-accent)] dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                >
                  <span className="font-mono-ui">{siteConfig.ip}</span>
                  {copiedIp ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 dark:text-emerald-700">
                      <Check className="h-4 w-4" />
                      Скопировано
                    </span>
                  ) : (
                    <Copy className="h-4 w-4 opacity-75" />
                  )}
                </motion.button>

                <motion.a
                  whileHover={{ x: 2 }}
                  transition={{ duration: 0.15 }}
                  href="#about"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white/80 px-5 py-3 text-sm font-medium text-zinc-900 transition-colors duration-150 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/10"
                >
                  <span>Узнать о механиках</span>
                  <ChevronRight className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                </motion.a>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT }}
              className="hidden lg:flex lg:col-span-4 lg:justify-end"
            >
              <motion.div
                whileHover={{ scale: 1.03, rotate: 0.5 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="flex h-44 w-44 items-center justify-center rounded-2xl border border-zinc-300 bg-black p-5 shadow-lg dark:border-white/15 dark:shadow-none"
              >
                <img
                  src="/assets/aistudio/HeliWorld_a5a01692.png"
                  alt="Монограмма HeliWorld"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </motion.div>
            </motion.div>
          </div>

          {/* 3-Column Server Telemetry & Season Control Strip */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.14, ease: EASE_OUT }}
            className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 md:grid-cols-3 dark:border-white/[0.08] dark:bg-white/[0.08]"
          >
            {/* Block 1: Connection */}
            <div className="bg-white/95 p-6 transition-colors hover:bg-zinc-50 dark:bg-[#111114]/95 dark:hover:bg-[#151519]">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Адрес подключения
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="font-mono-ui text-lg font-semibold text-zinc-950 dark:text-white">
                  {siteConfig.ip}
                </span>
                <button
                  type="button"
                  onClick={handleCopyIp}
                  className="rounded border border-zinc-200 px-2.5 py-1 text-xs text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 whitespace-nowrap shrink-0 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {copiedIp ? 'Готово' : 'Копировать'}
                </button>
              </div>
              <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                Поддерживаемые клиенты:{' '}
                <span className="font-mono-ui text-zinc-800 dark:text-zinc-200">
                  {siteConfig.version}
                </span>
              </div>
            </div>

            {/* Block 2: Server Status */}
            <div className="bg-white/95 p-6 transition-colors hover:bg-zinc-50 dark:bg-[#111114]/95 dark:hover:bg-[#151519]">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Статус сервера
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: serverStatus.color }}
                />
                <span
                  className="font-display-ui text-lg font-semibold"
                  style={{ color: serverStatus.color }}
                >
                  {serverStatus.label}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {serverStatus.reason || 'Обновляется администрацией проекта.'}
              </p>
            </div>

            {/* Block 3: Season System */}
            <div className="bg-white/95 p-6 transition-colors hover:bg-zinc-50 dark:bg-[#111114]/95 dark:hover:bg-[#151519]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Сезон проекта
                </span>
                {season.seasons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSeasonsModal((prev) => !prev)}
                    className="text-xs font-medium text-[var(--season-accent-fg)] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    {showSeasonsModal ? 'Скрыть список' : `Все сезоны (${season.seasons.length})`}
                  </button>
                )}
              </div>

              {season.isLoading ? (
                <div className="mt-2">
                  <div className="font-display-ui text-lg font-semibold text-zinc-950 dark:text-white">
                    {season.loadingText || 'Загрузка сезона. . .'}
                  </div>
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    Идёт подготовка политической карты и конфигурации мира.
                  </p>
                </div>
              ) : activeSeason ? (
                <div className="mt-2">
                  <div className="font-display-ui text-lg font-semibold text-zinc-950 dark:text-white">
                    {activeSeason.title}
                  </div>
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {activeSeason.subtitle || activeSeason.description}
                  </p>
                </div>
              ) : (
                <div className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                  Сезон не выбран
                </div>
              )}
            </div>
          </motion.div>

          {/* Expandable Seasons Directory */}
          <AnimatePresence>
            {showSeasonsModal && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="mt-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]"
              >
                <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-white/[0.08]">
                  <h2 className="font-display-ui text-base font-semibold text-zinc-950 dark:text-white">
                    Реестр сезонов HeliWorld
                  </h2>
                  <span className="text-xs text-zinc-500">
                    {season.isLoading ? season.loadingText : 'Активный цикл опубликован'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {season.seasons.map((item) => {
                    const isCurrent = !season.isLoading && item.id === season.activeSeasonId;
                    const statusLabel =
                      item.status === 'active'
                        ? 'Активен'
                        : item.status === 'archived'
                          ? 'Завершён'
                          : 'Запланирован';
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-4 transition-colors ${
                          isCurrent
                            ? 'border-[var(--season-accent)] bg-[var(--season-tint)]'
                            : 'border-zinc-200 bg-zinc-50 dark:border-white/[0.08] dark:bg-[#09090B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-mono-ui tabular-nums">
                            Сезон #{String(item.number).padStart(2, '0')}
                          </span>
                          <span>
                            {statusLabel} · {item.startDate}
                          </span>
                        </div>
                        <div className="mt-1.5 font-display-ui text-base font-semibold text-zinc-950 dark:text-white">
                          {item.title}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {item.description || item.subtitle}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* SECTION 01: ABOUT */}
      <section
        id="about"
        className="border-b border-zinc-200 bg-zinc-50/60 py-20 dark:border-white/[0.08] dark:bg-transparent"
      >
        <div className="mx-auto max-w-[1200px] px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <div className="text-xs font-semibold text-[var(--season-accent-fg)]">
                01. О проекте
              </div>
              <h2 className="font-display-ui mt-1 text-3xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] dark:text-white">
                Устройство политического мира
              </h2>
            </div>
            <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              Дипломатия, законы и экономика формируются участниками в реальном времени.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, ease: EASE_OUT }}
              className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#111114]"
            >
              <RichMarkdown content={aboutMarkdown} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: 0.08, ease: EASE_OUT }}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#111114]"
            >
              <div className="relative h-64 lg:h-full min-h-[260px] bg-[#0D0D10]">
                <img
                  src="/src/assets/images/about_council_hall_1796371896096.jpg"
                  alt="Зал дипломатических переговоров HeliWorld"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6">
                  <div className="text-xs font-medium text-zinc-300">Текущий этап</div>
                  <div className="font-display-ui mt-1 text-xl font-bold text-white">
                    {season.isLoading
                      ? season.loadingText
                      : activeSeason?.title || 'Подготовка к открытию'}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    IP для входа:{' '}
                    <span className="font-mono-ui text-white">{siteConfig.ip}</span> · Версия{' '}
                    <span className="font-mono-ui text-white">{siteConfig.version}</span>
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 02: DONATE / ROLES */}
      <section
        id="donate"
        className="border-b border-zinc-200 py-20 dark:border-white/[0.08]"
      >
        <div className="mx-auto max-w-[1200px] px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <div className="text-xs font-semibold text-[var(--season-accent-fg)]">
                02. Донат и привилегии
              </div>
              <h2 className="font-display-ui mt-1 text-3xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] dark:text-white">
                Роли и поддержка сервера
              </h2>
            </div>
            <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              Косметические и дипломатические статусы, помогающие развитию проекта без нарушения баланса.
            </p>
          </motion.div>

          {roles.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-10 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
              Привилегии ещё не добавлены. Настройте список ролей в админ-панели.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {roles.map((role, idx) => (
                <motion.article
                  key={role.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.3, delay: idx * 0.05, ease: EASE_OUT }}
                  whileHover={{ y: -3 }}
                  className={`flex flex-col justify-between rounded-xl border bg-white p-6 transition-colors duration-150 hover:border-zinc-400 dark:bg-[#111114] dark:hover:border-white/25 ${
                    role.featured
                      ? 'border-[var(--season-accent)]'
                      : 'border-zinc-200 dark:border-white/[0.08]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="inline-block h-2 w-2 rounded-sm"
                          style={{ backgroundColor: role.accentColor }}
                        />
                        <span>{role.tag}</span>
                      </span>
                      <span>{role.duration}</span>
                    </div>

                    <h3 className="font-display-ui mt-3 text-xl font-bold text-zinc-950 dark:text-white">
                      {role.name}
                    </h3>

                    <div className="font-mono-ui mt-2 text-2xl font-bold text-zinc-950 tabular-nums dark:text-white">
                      {role.price}
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {role.summary}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setSelectedRole(role)}
                      className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors duration-150 ${
                        role.featured
                          ? 'bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200'
                          : 'border border-zinc-300 bg-zinc-50 text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/10'
                      }`}
                    >
                      Подробнее о роли
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 03: RULES */}
      <section
        id="rules"
        className="border-b border-zinc-200 bg-zinc-50/60 py-20 dark:border-white/[0.08] dark:bg-transparent"
      >
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-xs font-semibold text-[var(--season-accent-fg)]">
                03. Правила
              </div>
              <h2 className="font-display-ui mt-1 text-3xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] dark:text-white">
                Свод законов HeliWorld
              </h2>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
              <input
                type="search"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                placeholder="Поиск по правилам..."
                className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#111114] dark:text-white dark:placeholder:text-zinc-500"
              />
            </div>
          </div>

          {filteredRules.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
              По запросу «{ruleSearch}» разделы правил не найдены.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-4">
                {filteredRules.map((cat) => {
                  const isActive = currentRuleCategory?.id === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveRuleId(cat.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-all duration-150 ${
                        isActive
                          ? 'border-[var(--season-accent)] bg-white text-zinc-950 shadow-sm dark:bg-[#16161A] dark:text-white dark:shadow-none'
                          : 'border-zinc-200 bg-white/70 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400 dark:hover:border-white/15 dark:hover:text-zinc-200'
                      }`}
                    >
                      <div className="font-display-ui text-sm font-semibold text-zinc-950 dark:text-white">
                        {cat.title}
                      </div>
                      {cat.subtitle && (
                        <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          {cat.subtitle}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-8 dark:border-white/[0.08] dark:bg-[#111114]">
                <AnimatePresence mode="wait">
                  {currentRuleCategory && (
                    <motion.div
                      key={currentRuleCategory.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                    >
                      <div className="mb-6 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                        <h3 className="font-display-ui text-xl font-bold text-zinc-950 dark:text-white">
                          {currentRuleCategory.title}
                        </h3>
                        {currentRuleCategory.subtitle && (
                          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                            {currentRuleCategory.subtitle}
                          </p>
                        )}
                      </div>
                      <RichMarkdown content={currentRuleCategory.contentMarkdown} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 04: SUPPORT */}
      <section id="support" className="py-20">
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="mb-10">
            <div className="text-xs font-semibold text-[var(--season-accent-fg)]">
              04. Поддержка
            </div>
            <h2 className="font-display-ui mt-1 text-3xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] dark:text-white">
              Обращения и связь с администрацией
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#111114]">
              <div>
                <h3 className="font-display-ui text-lg font-semibold text-zinc-950 dark:text-white">
                  Когда стоит написать в поддержку
                </h3>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  <li>· Вопросы по оформлению донат-статусов и активации ролей</li>
                  <li>· Спорные дипломатические ситуации и жалобы на нарушения</li>
                  <li>· Технические проблемы со входом на адрес {siteConfig.ip}</li>
                  <li>· Предложения по развитию политических механик сезона</li>
                </ul>
              </div>

              <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-white/[0.08]">
                <div className="mb-3 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Официальные каналы и ссылки поддержки
                </div>
                {supportLinks.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Ссылки поддержки настраиваются владельцем в админ-панели.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {supportLinks.map((link) => (
                      <motion.a
                        key={link.id}
                        whileHover={{ x: 2 }}
                        transition={{ duration: 0.15 }}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 transition-colors hover:border-zinc-400 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:hover:border-white/25 dark:hover:bg-white/[0.04]"
                      >
                        <div>
                          <div className="text-xs font-semibold text-zinc-950 dark:text-white">
                            {link.label}
                          </div>
                          {link.description && (
                            <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {link.description}
                            </div>
                          )}
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      </motion.a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#111114]">
              {/* Mode Switcher: New Ticket vs Two-Way Chat */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  <button
                    type="button"
                    onClick={() => setSupportTab('new')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      supportTab === 'new'
                        ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    Новое обращение
                  </button>
                  <button
                    type="button"
                    onClick={() => setSupportTab('chat')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      supportTab === 'chat'
                        ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Переписка с поддержкой</span>
                    {activeTicket && (
                      <span className="font-mono-ui opacity-75">({activeTicket.messages.length})</span>
                    )}
                  </button>
                </div>

                {supportTab === 'chat' && activeTicket && (
                  <button
                    type="button"
                    onClick={() => handleLookupTicket(activeTicket.id, activeTicket.accessCode)}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Обновить чат</span>
                  </button>
                )}
              </div>

              {supportTab === 'new' ? (
                <form onSubmit={handleSubmitTicket}>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Игровой никнейм
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={32}
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        placeholder="Например, Steve_Diplomat"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Контакт (Discord или Telegram)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={64}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="@username"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Категория обращения
                    </label>
                    <select
                      value={ticketCategory}
                      onChange={(e) => setTicketCategory(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                    >
                      <option value="Общий вопрос">Общий вопрос</option>
                      <option value="Покупка доната">Покупка доната</option>
                      <option value="Дипломатия и жалобы">Дипломатия и жалобы</option>
                      <option value="Техническая проблема">Техническая проблема</option>
                    </select>
                  </div>

                  <div className="mt-4">
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Первое сообщение в переписку
                    </label>
                    <textarea
                      required
                      rows={4}
                      maxLength={2000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Опишите ваш вопрос — сразу после отправки откроется живой чат с администрацией..."
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                    />
                  </div>

                  {ticketError && (
                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{ticketError}</span>
                    </div>
                  )}

                  <div className="mt-5 flex justify-end">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="submit"
                      disabled={ticketSubmitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{ticketSubmitting ? 'Отправка...' : 'Создать и открыть чат'}</span>
                    </motion.button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Quick Switcher for session tickets */}
                  {sessionTickets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Ваши обращения:
                      </span>
                      {sessionTickets.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => handleLookupTicket(st.id, st.accessCode)}
                          className={`rounded-md border px-2.5 py-1 font-mono-ui text-xs transition-colors ${
                            activeTicket?.id === st.id
                              ? 'border-[var(--season-accent)] bg-[var(--season-tint)] text-zinc-950 dark:text-white'
                              : 'border-zinc-200 text-zinc-600 hover:border-zinc-400 dark:border-white/10 dark:text-zinc-300'
                          }`}
                        >
                          {st.id}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Lookup by Ticket ID & Access Code */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={lookupId}
                      onChange={(e) => setLookupId(e.target.value)}
                      placeholder="Номер тикета (TKT-...)"
                      className="font-mono-ui rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 sm:col-span-5 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                    />
                    <input
                      type="text"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value)}
                      placeholder="Код доступа"
                      className="font-mono-ui rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 sm:col-span-4 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={lookupLoading}
                      onClick={() => handleLookupTicket()}
                      className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 sm:col-span-3 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                    >
                      {lookupLoading ? 'Поиск...' : 'Открыть чат'}
                    </button>
                  </div>

                  {lookupError && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{lookupError}</span>
                    </div>
                  )}

                  {activeTicket ? (
                    <div className="space-y-3">
                      {/* Active Ticket Info Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs dark:border-white/[0.08] dark:bg-[#09090B]">
                        <div className="flex flex-wrap items-center gap-2 text-zinc-600 dark:text-zinc-300">
                          <span className="font-mono-ui font-semibold text-zinc-950 dark:text-white">
                            {activeTicket.id}
                          </span>
                          <span>·</span>
                          <span>
                            Код:{' '}
                            <strong className="font-mono-ui text-[var(--season-accent-fg)]">
                              {activeTicket.accessCode}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>
                            Статус:{' '}
                            <strong className="text-zinc-950 dark:text-white">
                              {activeTicket.status === 'open'
                                ? 'Открыт'
                                : activeTicket.status === 'in_progress'
                                  ? 'В работе'
                                  : 'Закрыт'}
                            </strong>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={copyTicketCredentials}
                          className="inline-flex items-center gap-1.5 text-xs text-[var(--season-accent-fg)] hover:underline"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{copiedTicketCreds ? 'Скопировано' : 'Сохранить код'}</span>
                        </button>
                      </div>

                      <TicketChatThread
                        messages={activeTicket.messages || []}
                        viewerRole="user"
                        onSendMessage={handleSenderSend}
                        onEditMessage={handleSenderEdit}
                        onTogglePin={handleSenderPin}
                        onDeleteMessage={handleSenderDelete}
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center text-xs text-zinc-500 dark:border-white/[0.08] dark:bg-[#09090B] dark:text-zinc-400">
                      Введите номер тикета и код доступа, чтобы продолжить переписку с администрацией, или создайте новое обращение во вкладке слева.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="border-t border-zinc-200 bg-zinc-50 py-10 dark:border-white/[0.08] dark:bg-[#09090B]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/HeliWorld_a5a01692.png"
              alt="HW"
              referrerPolicy="no-referrer"
              className="h-6 w-6 rounded border border-zinc-300 bg-black object-cover dark:border-white/15"
            />
            <span className="font-display-ui text-sm font-semibold text-zinc-950 dark:text-white">
              {siteConfig.projectName}
            </span>
            <span className="text-xs text-zinc-500">
              · {siteConfig.ip} · {siteConfig.version}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-600 dark:text-zinc-400">
            <a href="#about" className="hover:text-zinc-950 dark:hover:text-white">
              О проекте
            </a>
            <a href="#donate" className="hover:text-zinc-950 dark:hover:text-white">
              Донат
            </a>
            <a href="#rules" className="hover:text-zinc-950 dark:hover:text-white">
              Правила
            </a>
            <a href="#support" className="hover:text-zinc-950 dark:hover:text-white">
              Поддержка
            </a>
            <button
              type="button"
              onClick={() =>
                onToggleColorScheme(activeColorScheme === 'dark' ? 'light' : 'dark')
              }
              className="inline-flex items-center gap-1.5 text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              {activeColorScheme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Белый режим</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Чёрный режим</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>
                {!currentUser
                  ? 'Вход / Регистрация'
                  : currentUser.isOwner || currentUser.hasAdminAccess
                    ? 'Админ-панель'
                    : `Аккаунт: ${currentUser.username}`}
              </span>
            </button>
          </div>
        </div>
      </footer>

      <RoleDetailModal
        role={selectedRole}
        serverIp={siteConfig.ip}
        onClose={() => setSelectedRole(null)}
        onGoSupport={handleSupportRedirect}
      />
    </main>
  );
};
