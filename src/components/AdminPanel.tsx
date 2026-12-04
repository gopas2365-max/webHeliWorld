import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  History,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Plus,
  Save,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { SEASONAL_THEME_LIST } from '../lib/themes';
import type {
  AdminDashboardData,
  AdminPermission,
  AuditCategory,
  DonateRole,
  RuleCategory,
  SeasonalTheme,
  SeasonItem,
  ServerStatusMode,
  SiteColorScheme,
  SupportLinkItem,
  TicketStatus,
} from '../types/heliworld';
import { TicketChatThread } from './TicketChatThread';
import { VisualMarkdownEditor } from './VisualMarkdownEditor';

interface AdminPanelProps {
  token: string;
  onExitToSite: () => void;
  onLoggedOut: () => void;
  onPublicDataChanged: (resetVisitorScheme?: boolean) => void;
}

type AdminTab =
  | 'status'
  | 'appearance'
  | 'seasons'
  | 'roles'
  | 'content'
  | 'tickets'
  | 'users'
  | 'audit'
  | 'security';

const ADMIN_PERMISSION_LIST: Array<{ id: AdminPermission; label: string; desc: string }> = [
  { id: 'status', label: 'Статус и ссылки', desc: 'Режим сервера, IP, версия и ссылки поддержки' },
  { id: 'appearance', label: 'Темы и оформление', desc: 'Светлая/тёмная схема и сезонные темы' },
  { id: 'seasons', label: 'Сезоны', desc: 'Переключение и редактирование сезонов' },
  { id: 'roles', label: 'Роли и донат', desc: 'Привилегии, цены и описания ролей' },
  { id: 'content', label: 'Правила и О проекте', desc: 'Визуальный редактор правил и описания' },
  { id: 'tickets', label: 'Обращения', desc: 'Чат с игроками, закрепление и статусы' },
  { id: 'audit', label: 'Журнал аудита', desc: 'Просмотр логов безопасности' },
];

const USER_ROLE_PRESETS: Array<{
  roleLabel: string;
  hasAdminAccess: boolean;
  permissions: AdminPermission[];
}> = [
  { roleLabel: 'Игрок', hasAdminAccess: false, permissions: [] },
  { roleLabel: 'Хелпер', hasAdminAccess: true, permissions: ['tickets'] },
  { roleLabel: 'Модератор', hasAdminAccess: true, permissions: ['tickets', 'content', 'status'] },
  {
    roleLabel: 'Администратор',
    hasAdminAccess: true,
    permissions: ['status', 'appearance', 'seasons', 'roles', 'content', 'tickets', 'audit'],
  },
];

const STATUS_PRESETS: Array<{
  mode: ServerStatusMode;
  title: string;
  defaultLabel: string;
  defaultColor: string;
  defaultReason: string;
}> = [
  {
    mode: 'online',
    title: 'Онлайн',
    defaultLabel: 'Сервер онлайн',
    defaultColor: '#22C55E',
    defaultReason: 'Основные миры и политические узлы работают в штатном режиме.',
  },
  {
    mode: 'maintenance',
    title: 'Тех-работы',
    defaultLabel: 'Тех-работы',
    defaultColor: '#F59E0B',
    defaultReason: 'Идёт обновление политической системы и настройка плагинов.',
  },
  {
    mode: 'offline',
    title: 'Оффлайн',
    defaultLabel: 'Оффлайн',
    defaultColor: '#EF4444',
    defaultReason: 'Сервер временно остановлен администрацией.',
  },
  {
    mode: 'custom',
    title: 'Своя причина',
    defaultLabel: 'Особый статус',
    defaultColor: '#D4A853',
    defaultReason: 'Укажите собственную причину и выберите цвет индикатора.',
  },
];

const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  status: 'Статус',
  season: 'Сезоны',
  roles: 'Донат',
  rules: 'Правила',
  about: 'О проекте',
  settings: 'Настройки',
  appearance: 'Оформление',
  support: 'Поддержка',
  security: 'Безопасность',
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  token,
  onExitToSite,
  onLoggedOut,
  onPublicDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('status');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Status & Settings draft
  const [statusMode, setStatusMode] = useState<ServerStatusMode>('online');
  const [statusLabel, setStatusLabel] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [statusColor, setStatusColor] = useState('#22C55E');

  const [ip, setIp] = useState('');
  const [version, setVersion] = useState('');
  const [tagline, setTagline] = useState('');
  const [supportLinks, setSupportLinks] = useState<SupportLinkItem[]>([]);

  // Appearance draft
  const [colorScheme, setColorScheme] = useState<SiteColorScheme>('dark');
  const [seasonalTheme, setSeasonalTheme] = useState<SeasonalTheme>('default');
  const [enableParticles, setEnableParticles] = useState(true);

  // Season draft
  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonLoadingText, setSeasonLoadingText] = useState('Загрузка сезона. . .');
  const [activeSeasonId, setActiveSeasonId] = useState<string>('');
  const [seasons, setSeasons] = useState<SeasonItem[]>([]);

  // Roles draft
  const [roles, setRoles] = useState<DonateRole[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');

  // Content (Rules + About) draft
  const [contentMode, setContentMode] = useState<'rules' | 'about'>('rules');
  const [rules, setRules] = useState<RuleCategory[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [aboutMarkdown, setAboutMarkdown] = useState('');

  // Support tickets filter & thread selection
  const [ticketFilter, setTicketFilter] = useState<'all' | TicketStatus>('all');
  const [ticketNoteDrafts, setTicketNoteDrafts] = useState<Record<string, string>>({});
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);

  // Audit filter
  const [auditCategory, setAuditCategory] = useState<'all' | AuditCategory>('all');
  const [auditSearch, setAuditSearch] = useState('');

  // Team & Access management (Owner only)
  const [userSearch, setUserSearch] = useState('');
  const [userDrafts, setUserDrafts] = useState<
    Record<string, { roleLabel: string; hasAdminAccess: boolean; permissions: AdminPermission[] }>
  >({});
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Security password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token],
  );

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders });
      if (res.status === 401 || res.status === 403) {
        onLoggedOut();
        return;
      }
      const data = (await res.json()) as AdminDashboardData;
      setDashboard(data);

      // Hydrate drafts
      setStatusMode(data.siteConfig.serverStatus.mode);
      setStatusLabel(data.siteConfig.serverStatus.label);
      setStatusReason(data.siteConfig.serverStatus.reason);
      setStatusColor(data.siteConfig.serverStatus.color);

      setIp(data.siteConfig.ip);
      setVersion(data.siteConfig.version);
      setTagline(data.siteConfig.tagline);
      setSupportLinks(data.siteConfig.supportLinks || []);

      setColorScheme(data.siteConfig.colorScheme || 'dark');
      setSeasonalTheme(data.siteConfig.seasonalTheme || 'default');
      setEnableParticles(
        typeof data.siteConfig.enableParticles === 'boolean'
          ? data.siteConfig.enableParticles
          : true,
      );

      setSeasonLoading(data.siteConfig.season.isLoading);
      setSeasonLoadingText(data.siteConfig.season.loadingText);
      setActiveSeasonId(data.siteConfig.season.activeSeasonId || '');
      setSeasons(data.siteConfig.season.seasons);

      setRoles(data.roles);
      setSelectedRoleId((prev) =>
        data.roles.some((r) => r.id === prev) ? prev : data.roles[0]?.id || '',
      );

      setRules(data.rules);
      setSelectedRuleId((prev) =>
        data.rules.some((r) => r.id === prev) ? prev : data.rules[0]?.id || '',
      );

      setAboutMarkdown(data.aboutMarkdown);

      const notes: Record<string, string> = {};
      data.tickets.forEach((t) => {
        notes[t.id] = t.adminNote || '';
      });
      setTicketNoteDrafts(notes);
      setExpandedTicketId((prev) =>
        prev && data.tickets.some((t) => t.id === prev) ? prev : data.tickets[0]?.id || null,
      );

      const nextUserDrafts: Record<
        string,
        { roleLabel: string; hasAdminAccess: boolean; permissions: AdminPermission[] }
      > = {};
      (data.users || []).forEach((u) => {
        nextUserDrafts[u.id] = {
          roleLabel: u.roleLabel,
          hasAdminAccess: u.hasAdminAccess,
          permissions: u.permissions || [],
        };
      });
      setUserDrafts(nextUserDrafts);

      // Ensure activeTab is permitted for currentUser
      const tabPermMap: Record<AdminTab, AdminPermission | 'owner'> = {
        status: 'status',
        appearance: 'appearance',
        seasons: 'seasons',
        roles: 'roles',
        content: 'content',
        tickets: 'tickets',
        users: 'owner',
        audit: 'audit',
        security: 'owner',
      };
      const isAllowed = (tab: AdminTab) => {
        if (data.currentUser.isOwner) return true;
        const req = tabPermMap[tab];
        return req !== 'owner' && data.currentUser.permissions.includes(req);
      };
      setActiveTab((prev) => {
        if (isAllowed(prev)) return prev;
        const firstAllowed = (Object.keys(tabPermMap) as AdminTab[]).find(isAllowed);
        return firstAllowed || 'tickets';
      });
    } catch {
      showToast('err', 'Ошибка при загрузке данных админ-панели.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (activeTab !== 'tickets') return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/admin/dashboard', { headers: authHeaders });
        if (res.status === 401) {
          onLoggedOut();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as AdminDashboardData;
        setDashboard((prev) =>
          prev ? { ...prev, tickets: data.tickets, auditLogs: data.auditLogs } : data,
        );
        setTicketNoteDrafts((prev) => {
          const next = { ...prev };
          data.tickets.forEach((t) => {
            if (typeof next[t.id] !== 'string') {
              next[t.id] = t.adminNote || '';
            }
          });
          return next;
        });
      } catch {
        // Ignore transient polling failures
      }
    }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders });
    } catch {
      // Ignore network errors on logout
    }
    onLoggedOut();
  };

  const handleStatusPresetClick = (preset: (typeof STATUS_PRESETS)[number]) => {
    setStatusMode(preset.mode);
    setStatusLabel(preset.defaultLabel);
    setStatusColor(preset.defaultColor);
    if (!statusReason || STATUS_PRESETS.some((p) => p.defaultReason === statusReason)) {
      setStatusReason(preset.defaultReason);
    }
  };

  const saveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/status', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          mode: statusMode,
          label: statusLabel,
          reason: statusReason,
          color: statusColor,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось обновить статус');
        return;
      }
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              siteConfig: { ...prev.siteConfig, serverStatus: json.serverStatus },
              auditLogs: json.auditLogs,
            }
          : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Статус сервера сохранён и зафиксирован в журнале.');
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          ip,
          version,
          tagline,
          discordUrl: dashboard?.siteConfig.discordUrl || '',
          telegramUrl: dashboard?.siteConfig.telegramUrl || '',
          vkUrl: dashboard?.siteConfig.vkUrl || '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сохранить настройки');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, siteConfig: json.siteConfig, auditLogs: json.auditLogs } : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Параметры подключения обновлены.');
    } finally {
      setSaving(false);
    }
  };

  const addSupportLink = () => {
    setSupportLinks((prev) => [
      ...prev,
      {
        id: `link-${Date.now()}`,
        label: 'Новый канал поддержки',
        url: 'https://discord.com',
        description: 'Краткое описание канала связи',
      },
    ]);
  };

  const updateSupportLink = (index: number, patch: Partial<SupportLinkItem>) => {
    setSupportLinks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const moveSupportLink = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= supportLinks.length) return;
    const next = [...supportLinks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSupportLinks(next);
  };

  const deleteSupportLink = (id: string) => {
    setSupportLinks((prev) => prev.filter((item) => item.id !== id));
  };

  const saveSupportLinks = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/support-links', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ supportLinks }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сохранить ссылки поддержки');
        return;
      }
      setSupportLinks(json.siteConfig.supportLinks);
      setDashboard((prev) =>
        prev ? { ...prev, siteConfig: json.siteConfig, auditLogs: json.auditLogs } : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Ссылки поддержки сохранены и обновлены на сайте.');
    } finally {
      setSaving(false);
    }
  };

  const saveAppearance = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/appearance', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          colorScheme,
          seasonalTheme,
          enableParticles,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось применить оформление');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, siteConfig: json.siteConfig, auditLogs: json.auditLogs } : prev,
      );
      onPublicDataChanged(true);
      showToast('ok', 'Тема и цветовая схема применены для всех пользователей.');
    } finally {
      setSaving(false);
    }
  };

  const saveSeasons = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/season', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          isLoading: seasonLoading,
          loadingText: seasonLoadingText,
          activeSeasonId,
          seasons,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Ошибка сохранения сезонов');
        return;
      }
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              siteConfig: { ...prev.siteConfig, season: json.season },
              auditLogs: json.auditLogs,
            }
          : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Настройки сезонов обновлены.');
    } finally {
      setSaving(false);
    }
  };

  const addSeason = () => {
    const nextNum = seasons.length > 0 ? Math.max(...seasons.map((s) => s.number)) + 1 : 1;
    const newSeason: SeasonItem = {
      id: `season-${Date.now()}`,
      number: nextNum,
      title: `Сезон ${nextNum}`,
      subtitle: 'Новый политический цикл',
      startDate: 'Скоро',
      status: 'planned',
      description: 'Описание ключевых событий и особенностей сезона.',
    };
    setSeasons([...seasons, newSeason]);
    if (!activeSeasonId) setActiveSeasonId(newSeason.id);
  };

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId],
  );

  const updateSelectedRole = (patch: Partial<DonateRole>) => {
    setRoles((prev) => prev.map((r) => (r.id === selectedRoleId ? { ...r, ...patch } : r)));
  };

  const addRole = () => {
    const newRole: DonateRole = {
      id: `role-${Date.now()}`,
      name: 'Новая привилегия',
      tag: 'Статус',
      price: '299 ₽',
      duration: 'На сезон',
      accentColor: '#D4A853',
      summary: 'Краткое описание возможностей роли.',
      contentMarkdown: '### Возможности роли\n\n- Уникальный тег в чате\n- Дополнительные команды',
      order: roles.length + 1,
      featured: false,
    };
    setRoles([...roles, newRole]);
    setSelectedRoleId(newRole.id);
  };

  const deleteRole = (id: string) => {
    const next = roles.filter((r) => r.id !== id).map((r, i) => ({ ...r, order: i + 1 }));
    setRoles(next);
    if (selectedRoleId === id) {
      setSelectedRoleId(next[0]?.id || '');
    }
  };

  const moveRole = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= roles.length) return;
    const copy = [...roles];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setRoles(copy.map((r, i) => ({ ...r, order: i + 1 })));
  };

  const saveRoles = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          roles,
          auditSummary: selectedRole
            ? `Сохранены донат-роли (редактировалась роль «${selectedRole.name}»)`
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сохранить роли');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, roles: json.roles, auditLogs: json.auditLogs } : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Донат-роли сохранены и опубликованы.');
    } finally {
      setSaving(false);
    }
  };

  const selectedRule = useMemo(
    () => rules.find((r) => r.id === selectedRuleId) || null,
    [rules, selectedRuleId],
  );

  const updateSelectedRule = (patch: Partial<RuleCategory>) => {
    setRules((prev) => prev.map((r) => (r.id === selectedRuleId ? { ...r, ...patch } : r)));
  };

  const addRuleCategory = () => {
    const num = String(rules.length + 1).padStart(2, '0');
    const newCat: RuleCategory = {
      id: `rules-${Date.now()}`,
      title: `${num}. Новый раздел правил`,
      subtitle: 'Пояснение к разделу',
      order: rules.length + 1,
      contentMarkdown: '### Положения раздела\n\n1. Первый пункт правил.',
    };
    setRules([...rules, newCat]);
    setSelectedRuleId(newCat.id);
  };

  const deleteRuleCategory = (id: string) => {
    const next = rules.filter((r) => r.id !== id).map((r, i) => ({ ...r, order: i + 1 }));
    setRules(next);
    if (selectedRuleId === id) {
      setSelectedRuleId(next[0]?.id || '');
    }
  };

  const saveRules = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/rules', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          rules,
          auditSummary: selectedRule
            ? `Обновлены правила проекта (раздел «${selectedRule.title}»)`
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сохранить правила');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, rules: json.rules, auditLogs: json.auditLogs } : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Правила сервера успешно обновлены.');
    } finally {
      setSaving(false);
    }
  };

  const saveAbout = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/about', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ aboutMarkdown }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сохранить раздел «О проекте»');
        return;
      }
      setDashboard((prev) =>
        prev
          ? { ...prev, aboutMarkdown: json.aboutMarkdown, auditLogs: json.auditLogs }
          : prev,
      );
      onPublicDataChanged();
      showToast('ok', 'Раздел «О проекте» обновлён.');
    } finally {
      setSaving(false);
    }
  };

  const updateTicketStatus = async (ticketId: string, status: TicketStatus) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status,
          adminNote: ticketNoteDrafts[ticketId] || '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Ошибка обновления тикета');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, tickets: json.tickets, auditLogs: json.auditLogs } : prev,
      );
      showToast('ok', `Статус обращения ${ticketId} обновлён.`);
    } finally {
      setSaving(false);
    }
  };

  const sendAdminTicketMessage = async (ticketId: string, text: string) => {
    const res = await fetch(`/api/admin/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось отправить ответ');
    }
    setDashboard((prev) =>
      prev ? { ...prev, tickets: json.tickets, auditLogs: json.auditLogs } : prev,
    );
  };

  const editAdminTicketMessage = async (ticketId: string, msgId: string, nextText: string) => {
    const res = await fetch(
      `/api/admin/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ text: nextText }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось отредактировать сообщение');
    }
    setDashboard((prev) =>
      prev ? { ...prev, tickets: json.tickets, auditLogs: json.auditLogs } : prev,
    );
  };

  const toggleAdminTicketPin = async (ticketId: string, msgId: string, nextPinned: boolean) => {
    const res = await fetch(
      `/api/admin/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ pinned: nextPinned }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось обновить закрепление');
    }
    setDashboard((prev) =>
      prev ? { ...prev, tickets: json.tickets, auditLogs: json.auditLogs } : prev,
    );
  };

  const deleteAdminTicketMessage = async (ticketId: string, msgId: string) => {
    const res = await fetch(
      `/api/admin/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(msgId)}`,
      {
        method: 'DELETE',
        headers: authHeaders,
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Не удалось удалить сообщение');
    }
    setDashboard((prev) =>
      prev ? { ...prev, tickets: json.tickets, auditLogs: json.auditLogs } : prev,
    );
  };

  const changeOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('err', 'Новый пароль и подтверждение не совпадают.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/security/password', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось сменить ключ доступа');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDashboard((prev) => (prev ? { ...prev, auditLogs: json.auditLogs } : prev));
      showToast('ok', 'Ключ доступа владельца обновлён.');
    } finally {
      setSaving(false);
    }
  };

  const saveUserAccess = async (userId: string) => {
    const draft = userDrafts[userId];
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(draft),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось обновить права пользователя');
        return;
      }
      setDashboard((prev) =>
        prev ? { ...prev, users: json.users, auditLogs: json.auditLogs } : prev,
      );
      showToast('ok', `Роль и доступ для «${json.user.username}» сохранены.`);
    } finally {
      setSaving(false);
    }
  };

  const deleteUserAccount = async (userId: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Не удалось удалить пользователя');
        return;
      }
      setConfirmDeleteUserId(null);
      setDashboard((prev) =>
        prev ? { ...prev, users: json.users, auditLogs: json.auditLogs } : prev,
      );
      showToast('ok', 'Аккаунт удалён.');
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!dashboard?.users) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return dashboard.users;
    return dashboard.users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.roleLabel.toLowerCase().includes(q),
    );
  }, [dashboard?.users, userSearch]);

  const filteredTickets = useMemo(() => {
    if (!dashboard) return [];
    if (ticketFilter === 'all') return dashboard.tickets;
    return dashboard.tickets.filter((t) => t.status === ticketFilter);
  }, [dashboard, ticketFilter]);

  const filteredAuditLogs = useMemo(() => {
    if (!dashboard) return [];
    const q = auditSearch.trim().toLowerCase();
    return dashboard.auditLogs.filter((entry) => {
      if (auditCategory !== 'all' && entry.category !== auditCategory) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        (entry.details || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard, auditCategory, auditSearch]);

  const allNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    req: AdminPermission | 'owner';
  }> = [
    { id: 'status', label: 'Статус и ссылки', icon: <Activity className="h-4 w-4" />, req: 'status' },
    { id: 'appearance', label: 'Темы и оформление', icon: <Palette className="h-4 w-4" />, req: 'appearance' },
    { id: 'seasons', label: 'Сезоны', icon: <CalendarClock className="h-4 w-4" />, req: 'seasons' },
    { id: 'roles', label: 'Роли и донат', icon: <Crown className="h-4 w-4" />, req: 'roles' },
    { id: 'content', label: 'Правила и О проекте', icon: <BookOpen className="h-4 w-4" />, req: 'content' },
    { id: 'tickets', label: 'Обращения', icon: <MessageSquare className="h-4 w-4" />, req: 'tickets' },
    { id: 'users', label: 'Команда и доступ', icon: <Users className="h-4 w-4" />, req: 'owner' },
    { id: 'audit', label: 'Журнал аудита', icon: <History className="h-4 w-4" />, req: 'audit' },
    { id: 'security', label: 'Безопасность', icon: <Lock className="h-4 w-4" />, req: 'owner' },
  ];

  const navItems = allNavItems.filter((item) => {
    if (!dashboard?.currentUser) return true;
    if (dashboard.currentUser.isOwner) return true;
    return item.req !== 'owner' && dashboard.currentUser.permissions.includes(item.req);
  });

  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || 'Управление';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 flex flex-col lg:flex-row dark:bg-[#09090B] dark:text-white">
      {/* Sidebar */}
      <aside className="w-full lg:w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200 bg-white flex flex-col justify-between dark:border-white/[0.08] dark:bg-[#0D0D10]">
        <div>
          <div className="flex h-16 items-center gap-3 border-b border-zinc-200 px-5 dark:border-white/[0.08]">
            <img
              src="/assets/aistudio/HeliWorld_a5a01692.png"
              alt="HW"
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded border border-zinc-300 bg-black object-cover dark:border-white/15"
            />
            <div>
              <div className="font-display-ui text-sm font-bold text-zinc-950 dark:text-white">
                HeliWorld
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {dashboard?.currentUser?.roleLabel || 'Админ'}: {dashboard?.adminUsername || '—'}
              </div>
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto p-3">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.id === 'tickets' &&
                    dashboard &&
                    dashboard.tickets.filter((t) => t.status === 'open').length > 0 && (
                      <span className="ml-auto font-mono-ui text-[11px] tabular-nums opacity-80">
                        {dashboard.tickets.filter((t) => t.status === 'open').length}
                      </span>
                    )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 border-t border-zinc-200 p-3 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onExitToSite}
            className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Вернуться на сайт</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Завершить сессию</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="flex h-16 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-6 dark:border-white/[0.08] dark:bg-[#09090B]">
          <div className="flex items-center gap-2 text-xs text-zinc-500 truncate dark:text-zinc-400">
            <span>HeliWorld</span>
            <span>/</span>
            <span>Админ-панель</span>
            <span>/</span>
            <span className="font-medium text-zinc-950 dark:text-white">{activeNavTitle}</span>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={onExitToSite}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-700 dark:border-white/10 dark:text-zinc-200"
            >
              На сайт
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-600 dark:text-red-300"
            >
              Выйти
            </button>
          </div>
        </header>

        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-6 mt-4"
          >
            <div
              className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
                toast.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {toast.type === 'ok' ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
          </motion.div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {loading || !dashboard ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100 dark:border-white/10 dark:bg-[#111114]" />
              <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100 dark:border-white/10 dark:bg-[#111114]" />
            </div>
          ) : (
            <>
              {/* TAB 1: STATUS, SETTINGS & SUPPORT LINKS */}
              {activeTab === 'status' && (
                <div className="space-y-8 max-w-5xl">
                  <form
                    onSubmit={saveStatus}
                    className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]"
                  >
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                      <div>
                        <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                          Статус сервера
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Ручное переключение состояния сервера на главной странице.
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-white/10 dark:bg-[#09090B]">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: statusColor }}
                        />
                        <span className="text-xs font-semibold" style={{ color: statusColor }}>
                          {statusLabel || 'Без заголовка'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
                      {STATUS_PRESETS.map((preset) => {
                        const selected = statusMode === preset.mode;
                        return (
                          <button
                            key={preset.mode}
                            type="button"
                            onClick={() => handleStatusPresetClick(preset)}
                            className={`rounded-lg border p-3.5 text-left transition-colors ${
                              selected
                                ? 'border-zinc-950 bg-zinc-100 dark:border-white/40 dark:bg-white/[0.08]'
                                : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#09090B] dark:hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{ backgroundColor: preset.defaultColor }}
                              />
                              <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                                {preset.title}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Отображаемый статус
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={statusLabel}
                          onChange={(e) => setStatusLabel(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Цвет статуса (HEX)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(statusColor) ? statusColor : '#D4A853'}
                            onChange={(e) => setStatusColor(e.target.value.toUpperCase())}
                            className="h-9 w-11 cursor-pointer rounded border border-zinc-200 bg-zinc-50 dark:border-white/15 dark:bg-[#09090B]"
                          />
                          <input
                            type="text"
                            value={statusColor}
                            onChange={(e) => setStatusColor(e.target.value)}
                            maxLength={7}
                            className="font-mono-ui w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Причина или пояснение для игроков
                        </label>
                        <input
                          type="text"
                          maxLength={280}
                          value={statusReason}
                          onChange={(e) => setStatusReason(e.target.value)}
                          placeholder="Например: Технические работы по обновлению дипломатического плагина до 18:00 МСК"
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Сохранить статус</span>
                      </button>
                    </div>
                  </form>

                  {/* Support Links Customizer */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                      <div>
                        <h2 className="font-display-ui flex items-center gap-2 text-lg font-bold text-zinc-950 dark:text-white">
                          <Link2 className="h-4 w-4 text-[var(--season-accent-fg)]" />
                          <span>Настройка ссылок поддержки</span>
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Добавляйте, переименовывайте и упорядочивайте ссылки в разделе «Поддержка» (Discord, Telegram, ВКонтакте, сайт оплаты и др.).
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={addSupportLink}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Добавить ссылку</span>
                        </button>
                        <button
                          type="button"
                          onClick={saveSupportLinks}
                          disabled={saving}
                          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Сохранить ссылки</span>
                        </button>
                      </div>
                    </div>

                    {supportLinks.length === 0 ? (
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-6 text-center text-xs text-zinc-500 dark:border-white/[0.08] dark:bg-[#09090B] dark:text-zinc-400">
                        Список ссылок пуст. Нажмите «Добавить ссылку», чтобы добавить канал связи.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {supportLinks.map((link, idx) => (
                          <div
                            key={link.id}
                            className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-12 dark:border-white/[0.08] dark:bg-[#09090B]"
                          >
                            <div className="sm:col-span-3">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Название кнопки
                              </label>
                              <input
                                type="text"
                                maxLength={60}
                                value={link.label}
                                onChange={(e) =>
                                  updateSupportLink(idx, { label: e.target.value })
                                }
                                placeholder="Например, Discord"
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                URL-адрес (https://...)
                              </label>
                              <input
                                type="url"
                                maxLength={300}
                                value={link.url}
                                onChange={(e) =>
                                  updateSupportLink(idx, { url: e.target.value })
                                }
                                placeholder="https://discord.gg/..."
                                className="font-mono-ui w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Описание
                              </label>
                              <input
                                type="text"
                                maxLength={160}
                                value={link.description}
                                onChange={(e) =>
                                  updateSupportLink(idx, { description: e.target.value })
                                }
                                placeholder="Быстрая связь с модерацией"
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="flex items-end justify-end gap-1 sm:col-span-2">
                              <button
                                type="button"
                                onClick={() => moveSupportLink(idx, -1)}
                                disabled={idx === 0}
                                title="Выше"
                                className="rounded border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/10"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveSupportLink(idx, 1)}
                                disabled={idx === supportLinks.length - 1}
                                title="Ниже"
                                className="rounded border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/10"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSupportLink(link.id)}
                                title="Удалить ссылку"
                                className="rounded border border-red-500/20 p-2 text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Connection Settings */}
                  <form
                    onSubmit={saveSettings}
                    className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]"
                  >
                    <div className="mb-5 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                      <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                        Параметры подключения
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        IP-адрес, поддерживаемые версии и описание на первом экране.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          IP-адрес сервера
                        </label>
                        <input
                          type="text"
                          required
                          value={ip}
                          onChange={(e) => setIp(e.target.value)}
                          className="font-mono-ui w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Версия Minecraft
                        </label>
                        <input
                          type="text"
                          required
                          value={version}
                          onChange={(e) => setVersion(e.target.value)}
                          className="font-mono-ui w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Описание проекта на первом экране
                        </label>
                        <input
                          type="text"
                          value={tagline}
                          onChange={(e) => setTagline(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Сохранить подключение</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 2: GLOBAL APPEARANCE & SEASONAL THEMES */}
              {activeTab === 'appearance' && (
                <div className="space-y-6 max-w-5xl">
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                      <div>
                        <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                          Глобальные темы и цветовая схема
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Выбранная тема и цвет сайта применяются сразу для всех посетителей проекта.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={saveAppearance}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Применить для всех</span>
                      </button>
                    </div>

                    {/* Light vs Dark Scheme */}
                    <div className="mb-8">
                      <div className="mb-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Базовая палитра сайта (Белый / Чёрный)
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setColorScheme('dark')}
                          className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                            colorScheme === 'dark'
                              ? 'border-[var(--season-accent)] bg-zinc-900 text-white'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#09090B] dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#09090B] text-white">
                              <Moon className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="font-display-ui text-sm font-bold">
                                Чёрная (Тёмная) тема
                              </div>
                              <div className="text-xs opacity-75">
                                Строгий тёмный минимализм под логотип HW
                              </div>
                            </div>
                          </div>
                          {colorScheme === 'dark' && (
                            <Check className="h-4 w-4 text-[var(--season-accent)]" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setColorScheme('light')}
                          className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                            colorScheme === 'light'
                              ? 'border-[var(--season-accent)] bg-white text-zinc-950 shadow-sm'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#09090B] dark:text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-900">
                              <Sun className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="font-display-ui text-sm font-bold">
                                Белая (Светлая) тема
                              </div>
                              <div className="text-xs opacity-75">
                                Чистый светлый editorial-режим с высоким контрастом
                              </div>
                            </div>
                          </div>
                          {colorScheme === 'light' && (
                            <Check className="h-4 w-4 text-[var(--season-accent-fg)]" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 6 Seasonal Themes */}
                    <div className="mb-6">
                      <div className="mb-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Сезонная или праздничная тема оформления
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {SEASONAL_THEME_LIST.map((theme) => {
                          const isSelected = seasonalTheme === theme.id;
                          const accent =
                            colorScheme === 'dark' ? theme.accentDark : theme.accentLight;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => setSeasonalTheme(theme.id)}
                              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                isSelected
                                  ? 'border-zinc-950 bg-zinc-100 dark:border-white dark:bg-white/[0.08]'
                                  : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#09090B] dark:hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-2 font-display-ui text-sm font-bold text-zinc-950 dark:text-white">
                                    <span
                                      className="h-3 w-3 rounded-sm"
                                      style={{ backgroundColor: accent }}
                                    />
                                    {theme.name}
                                  </span>
                                  {isSelected && (
                                    <Check className="h-4 w-4 text-zinc-950 dark:text-white" />
                                  )}
                                </div>
                                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                                  {theme.description}
                                </p>
                              </div>

                              <div className="mt-4 border-t border-zinc-200 pt-2.5 text-[11px] text-zinc-500 dark:border-white/[0.08]">
                                Эффект: {theme.particleDescription}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Particles Toggle */}
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#09090B]">
                      <label className="flex items-center justify-between gap-4 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <Sparkles className="h-4 w-4 text-[var(--season-accent-fg)]" />
                          <div>
                            <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                              Анимация сезонных частиц на фоне
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              Снег для Нового года, угольки для Хэллоуина, лепестки для весны и листья для осени.
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={enableParticles}
                          onChange={(e) => setEnableParticles(e.target.checked)}
                          className="h-4 w-4 accent-[var(--season-accent)]"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SEASONS */}
              {activeTab === 'seasons' && (
                <div className="space-y-6 max-w-5xl">
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-white/[0.08]">
                      <div>
                        <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                          Управление сезонами
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Переключайте активный сезон или включите режим ожидания с текстом загрузки.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={saveSeasons}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Сохранить сезоны</span>
                      </button>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#09090B]">
                        <label className="flex items-center justify-between gap-3 cursor-pointer">
                          <div>
                            <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                              Режим «Загрузка сезона»
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              Пока включено, на сайте выводится текст загрузки вместо активного сезона.
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={seasonLoading}
                            onChange={(e) => setSeasonLoading(e.target.checked)}
                            className="h-4 w-4 accent-[var(--season-accent)]"
                          />
                        </label>

                        <div className="mt-3">
                          <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                            Текст состояния загрузки
                          </label>
                          <input
                            type="text"
                            value={seasonLoadingText}
                            onChange={(e) => setSeasonLoadingText(e.target.value)}
                            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#111114] dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#09090B]">
                        <label className="mb-1.5 block text-sm font-semibold text-zinc-950 dark:text-white">
                          Текущий выбранный сезон
                        </label>
                        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
                          Отображается на сайте сразу после выключения режима загрузки.
                        </p>
                        <select
                          value={activeSeasonId}
                          onChange={(e) => setActiveSeasonId(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#111114] dark:text-white"
                        >
                          {seasons.map((s) => (
                            <option key={s.id} value={s.id}>
                              #{s.number} — {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="font-display-ui text-base font-semibold text-zinc-950 dark:text-white">
                        Список сезонов ({seasons.length})
                      </h3>
                      <button
                        type="button"
                        onClick={addSeason}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Добавить сезон</span>
                      </button>
                    </div>

                    <div className="space-y-4">
                      {seasons.map((item, idx) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 space-y-3 dark:border-white/[0.08] dark:bg-[#09090B]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-ui text-xs text-[var(--season-accent-fg)] tabular-nums">
                              Сезон #{item.number}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSeasons(seasons.filter((s) => s.id !== item.id))
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-500 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Удалить</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <div>
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Номер
                              </label>
                              <input
                                type="number"
                                value={item.number}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = { ...item, number: Number(e.target.value) };
                                  setSeasons(next);
                                }}
                                className="font-mono-ui w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Название сезона
                              </label>
                              <input
                                type="text"
                                value={item.title}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = { ...item, title: e.target.value };
                                  setSeasons(next);
                                }}
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Статус
                              </label>
                              <select
                                value={item.status}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = {
                                    ...item,
                                    status: e.target.value as SeasonItem['status'],
                                  };
                                  setSeasons(next);
                                }}
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              >
                                <option value="planned">Запланирован</option>
                                <option value="active">Активен</option>
                                <option value="archived">Завершён</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Подзаголовок
                              </label>
                              <input
                                type="text"
                                value={item.subtitle}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = { ...item, subtitle: e.target.value };
                                  setSeasons(next);
                                }}
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Дата старта / период
                              </label>
                              <input
                                type="text"
                                value={item.startDate}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = { ...item, startDate: e.target.value };
                                  setSeasons(next);
                                }}
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                                Описание сезона
                              </label>
                              <textarea
                                rows={2}
                                value={item.description}
                                onChange={(e) => {
                                  const next = [...seasons];
                                  next[idx] = { ...item, description: e.target.value };
                                  setSeasons(next);
                                }}
                                className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#111114] dark:text-white"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ROLES VISUAL EDITOR */}
              {activeTab === 'roles' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                        Визуальный редактор донат-ролей
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Настраивайте цвет, шрифты, жирный текст и Markdown с предпросмотром в реальном времени.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={addRole}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Новая роль</span>
                      </button>
                      <button
                        type="button"
                        onClick={saveRoles}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Сохранить все роли</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    <div className="space-y-2 xl:col-span-3">
                      {roles.map((role, idx) => {
                        const active = role.id === selectedRoleId;
                        return (
                          <div
                            key={role.id}
                            className={`rounded-xl border p-3.5 transition-colors ${
                              active
                                ? 'border-zinc-900 bg-zinc-100 dark:border-white/30 dark:bg-[#16161A]'
                                : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#111114] dark:hover:border-white/15'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedRoleId(role.id)}
                              className="w-full text-left"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 font-display-ui text-sm font-semibold text-zinc-950 dark:text-white">
                                  <span
                                    className="h-2.5 w-2.5 rounded-sm"
                                    style={{ backgroundColor: role.accentColor }}
                                  />
                                  {role.name}
                                </span>
                                <span className="font-mono-ui text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {role.price}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] text-zinc-500">{role.tag}</div>
                            </button>

                            <div className="mt-3 flex items-center justify-end gap-1 border-t border-zinc-200 pt-2 dark:border-white/5">
                              <button
                                type="button"
                                onClick={() => moveRole(idx, -1)}
                                disabled={idx === 0}
                                title="Выше"
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveRole(idx, 1)}
                                disabled={idx === roles.length - 1}
                                title="Ниже"
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteRole(role.id)}
                                title="Удалить"
                                className="rounded p-1 text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-4 xl:col-span-9">
                      {selectedRole ? (
                        <>
                          <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-6 dark:border-white/[0.08] dark:bg-[#111114]">
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Название
                              </label>
                              <input
                                type="text"
                                value={selectedRole.name}
                                onChange={(e) => updateSelectedRole({ name: e.target.value })}
                                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Метка / ранг
                              </label>
                              <input
                                type="text"
                                value={selectedRole.tag}
                                onChange={(e) => updateSelectedRole({ tag: e.target.value })}
                                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Цена
                              </label>
                              <input
                                type="text"
                                value={selectedRole.price}
                                onChange={(e) => updateSelectedRole({ price: e.target.value })}
                                className="font-mono-ui w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Срок
                              </label>
                              <input
                                type="text"
                                value={selectedRole.duration}
                                onChange={(e) => updateSelectedRole({ duration: e.target.value })}
                                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                              />
                            </div>

                            <div className="sm:col-span-4">
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Краткое описание на карточке
                              </label>
                              <input
                                type="text"
                                value={selectedRole.summary}
                                onChange={(e) => updateSelectedRole({ summary: e.target.value })}
                                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                Цвет акцента
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  value={selectedRole.accentColor}
                                  onChange={(e) =>
                                    updateSelectedRole({ accentColor: e.target.value.toUpperCase() })
                                  }
                                  className="h-9 w-10 cursor-pointer rounded border border-zinc-200 bg-zinc-50 dark:border-white/15 dark:bg-[#09090B]"
                                />
                                <input
                                  type="text"
                                  value={selectedRole.accentColor}
                                  onChange={(e) =>
                                    updateSelectedRole({ accentColor: e.target.value })
                                  }
                                  className="font-mono-ui w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2 text-xs text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="flex items-end pb-2">
                              <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer dark:text-zinc-300">
                                <input
                                  type="checkbox"
                                  checked={selectedRole.featured}
                                  onChange={(e) =>
                                    updateSelectedRole({ featured: e.target.checked })
                                  }
                                  className="h-4 w-4 accent-[var(--season-accent)]"
                                />
                                <span>Выделить рамкой</span>
                              </label>
                            </div>
                          </div>

                          <VisualMarkdownEditor
                            label="Полное описание привилегий"
                            value={selectedRole.contentMarkdown}
                            onChange={(next) => updateSelectedRole({ contentMarkdown: next })}
                            previewHeader={
                              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-white/10 dark:bg-[#111114]">
                                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                                  <span className="flex items-center gap-2">
                                    <span
                                      className="h-2.5 w-2.5 rounded-sm"
                                      style={{ backgroundColor: selectedRole.accentColor }}
                                    />
                                    <span>{selectedRole.tag}</span>
                                    <span>·</span>
                                    <span>{selectedRole.duration}</span>
                                  </span>
                                  <span className="font-mono-ui text-base font-bold text-zinc-950 dark:text-white">
                                    {selectedRole.price}
                                  </span>
                                </div>
                                <div className="font-display-ui mt-1 text-lg font-bold text-zinc-950 dark:text-white">
                                  {selectedRole.name}
                                </div>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                  {selectedRole.summary}
                                </p>
                              </div>
                            }
                          />
                        </>
                      ) : (
                        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
                          Выберите роль слева или создайте новую.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: RULES & ABOUT VISUAL EDITOR */}
              {activeTab === 'content' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-white/10 dark:bg-[#111114]">
                      <button
                        type="button"
                        onClick={() => setContentMode('rules')}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          contentMode === 'rules'
                            ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                            : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                        }`}
                      >
                        Правила сервера
                      </button>
                      <button
                        type="button"
                        onClick={() => setContentMode('about')}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          contentMode === 'about'
                            ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                            : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                        }`}
                      >
                        Раздел «О проекте»
                      </button>
                    </div>

                    {contentMode === 'rules' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={addRuleCategory}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Новый раздел</span>
                        </button>
                        <button
                          type="button"
                          onClick={saveRules}
                          disabled={saving}
                          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Сохранить правила</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={saveAbout}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Сохранить «О проекте»</span>
                      </button>
                    )}
                  </div>

                  {contentMode === 'rules' ? (
                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                      <div className="space-y-2 xl:col-span-3">
                        {rules.map((cat) => {
                          const active = cat.id === selectedRuleId;
                          return (
                            <div
                              key={cat.id}
                              className={`rounded-xl border p-3.5 transition-colors ${
                                active
                                  ? 'border-zinc-900 bg-zinc-100 dark:border-white/30 dark:bg-[#16161A]'
                                  : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#111114] dark:hover:border-white/15'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedRuleId(cat.id)}
                                className="w-full text-left"
                              >
                                <div className="font-display-ui text-sm font-semibold text-zinc-950 dark:text-white">
                                  {cat.title}
                                </div>
                                <div className="mt-1 text-[11px] text-zinc-500">
                                  {cat.subtitle || 'Без подзаголовка'}
                                </div>
                              </button>
                              <div className="mt-2 flex justify-end border-t border-zinc-200 pt-2 dark:border-white/5">
                                <button
                                  type="button"
                                  onClick={() => deleteRuleCategory(cat.id)}
                                  className="inline-flex items-center gap-1 text-[11px] text-red-500 hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Удалить</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-4 xl:col-span-9">
                        {selectedRule ? (
                          <>
                            <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 dark:border-white/[0.08] dark:bg-[#111114]">
                              <div>
                                <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                  Название раздела правил
                                </label>
                                <input
                                  type="text"
                                  value={selectedRule.title}
                                  onChange={(e) =>
                                    updateSelectedRule({ title: e.target.value })
                                  }
                                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                                  Краткий подзаголовок
                                </label>
                                <input
                                  type="text"
                                  value={selectedRule.subtitle}
                                  onChange={(e) =>
                                    updateSelectedRule({ subtitle: e.target.value })
                                  }
                                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                                />
                              </div>
                            </div>

                            <VisualMarkdownEditor
                              label="Редактор правил"
                              value={selectedRule.contentMarkdown}
                              onChange={(next) => updateSelectedRule({ contentMarkdown: next })}
                              minHeightClass="min-h-[380px]"
                              previewHeader={
                                <div className="border-b border-zinc-200 pb-3 dark:border-white/10">
                                  <div className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                                    {selectedRule.title}
                                  </div>
                                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                    {selectedRule.subtitle}
                                  </div>
                                </div>
                              }
                            />
                          </>
                        ) : (
                          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
                            Выберите раздел слева или добавьте новый.
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <VisualMarkdownEditor
                      label="Редактор раздела «О проекте»"
                      value={aboutMarkdown}
                      onChange={setAboutMarkdown}
                      minHeightClass="min-h-[420px]"
                    />
                  )}
                </div>
              )}

              {/* TAB 6: SUPPORT TICKETS */}
              {activeTab === 'tickets' && (
                <div className="space-y-5 max-w-5xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                        Обращения в поддержку ({dashboard.tickets.length})
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Заявки, отправленные игроками через форму на сайте. Ссылки поддержки настраиваются во вкладке «Статус и ссылки».
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-white/10 dark:bg-[#111114]">
                      {(
                        [
                          { id: 'all', label: 'Все' },
                          { id: 'open', label: 'Открытые' },
                          { id: 'in_progress', label: 'В работе' },
                          { id: 'closed', label: 'Закрытые' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTicketFilter(tab.id)}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            ticketFilter === tab.id
                              ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                              : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredTickets.length === 0 ? (
                    <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
                      Обращений с выбранным статусом пока нет.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredTickets.map((ticket) => {
                        const isExpanded = expandedTicketId === ticket.id;
                        const messageList = ticket.messages || [];
                        return (
                          <div
                            key={ticket.id}
                            className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#111114]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-white/[0.08]">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                                <span className="font-mono-ui font-semibold text-[var(--season-accent-fg)]">
                                  {ticket.id}
                                </span>
                                <span>·</span>
                                <span className="font-semibold text-zinc-950 dark:text-white">
                                  {ticket.nickname}
                                </span>
                                <span>·</span>
                                <span>{ticket.contact}</span>
                                <span>·</span>
                                <span>{ticket.category}</span>
                                {ticket.accessCode && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono-ui text-zinc-600 dark:text-zinc-300">
                                      Код: {ticket.accessCode}
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="font-mono-ui text-xs text-zinc-500 tabular-nums">
                                  {new Date(ticket.createdAt).toLocaleString('ru-RU')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTicketId((prev) =>
                                      prev === ticket.id ? null : ticket.id,
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-[#18181D] dark:text-zinc-200 dark:hover:bg-white/10"
                                >
                                  <MessageSquare className="h-3.5 w-3.5 text-[var(--season-accent-fg)]" />
                                  <span>Переписка ({messageList.length})</span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {!isExpanded && (
                              <p className="mt-3 text-sm leading-relaxed text-zinc-700 whitespace-pre-wrap dark:text-zinc-200">
                                {messageList[messageList.length - 1]?.text || ticket.message}
                              </p>
                            )}

                            {isExpanded && (
                              <div className="mt-4">
                                <TicketChatThread
                                  messages={messageList}
                                  viewerRole="admin"
                                  busy={saving}
                                  onSendMessage={(text) => sendAdminTicketMessage(ticket.id, text)}
                                  onEditMessage={(msgId, nextText) =>
                                    editAdminTicketMessage(ticket.id, msgId, nextText)
                                  }
                                  onTogglePin={(msgId, nextPinned) =>
                                    toggleAdminTicketPin(ticket.id, msgId, nextPinned)
                                  }
                                  onDeleteMessage={(msgId) =>
                                    deleteAdminTicketMessage(ticket.id, msgId)
                                  }
                                />
                              </div>
                            )}

                            <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
                              <input
                                type="text"
                                value={ticketNoteDrafts[ticket.id] ?? ''}
                                onChange={(e) =>
                                  setTicketNoteDrafts((prev) => ({
                                    ...prev,
                                    [ticket.id]: e.target.value,
                                  }))
                                }
                                placeholder="Комментарий администратора..."
                                className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
                              />

                              <div className="flex items-center gap-2">
                                {(['open', 'in_progress', 'closed'] as const).map((st) => {
                                  const labels: Record<TicketStatus, string> = {
                                    open: 'Открыт',
                                    in_progress: 'В работе',
                                    closed: 'Закрыт',
                                  };
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={saving}
                                      onClick={() => updateTicketStatus(ticket.id, st)}
                                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                        ticket.status === st
                                          ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                                          : 'border border-zinc-200 text-zinc-600 hover:text-zinc-950 dark:border-white/10 dark:text-zinc-400 dark:hover:text-white'
                                      }`}
                                    >
                                      {labels[st]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: USERS & ROLE ACCESS (OWNER ONLY) */}
              {activeTab === 'users' && dashboard.currentUser?.isOwner && (
                <div className="space-y-5 max-w-5xl">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                        Зарегистрированные аккаунты ({dashboard.users.length})
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        По умолчанию новые пользователи регистрируются как обычные игроки без доступа к панели. Выдайте роль и отметьте нужные разделы.
                      </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                      <input
                        type="search"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Поиск по логину или роли..."
                        className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#111114] dark:text-white dark:placeholder:text-zinc-500"
                      />
                    </div>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-400">
                      {dashboard.users.length === 0
                        ? 'Пока никто не зарегистрировался. Будущие администраторы могут создать аккаунт через кнопку «Вход / Регистрация» на сайте.'
                        : 'Аккаунты по вашему запросу не найдены.'}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredUsers.map((user) => {
                        const draft = userDrafts[user.id] || {
                          roleLabel: user.roleLabel,
                          hasAdminAccess: user.hasAdminAccess,
                          permissions: user.permissions || [],
                        };

                        const updateDraft = (
                          patch: Partial<{
                            roleLabel: string;
                            hasAdminAccess: boolean;
                            permissions: AdminPermission[];
                          }>,
                        ) => {
                          setUserDrafts((prev) => ({
                            ...prev,
                            [user.id]: { ...draft, ...patch },
                          }));
                        };

                        const togglePerm = (perm: AdminPermission) => {
                          const exists = draft.permissions.includes(perm);
                          const nextPerms = exists
                            ? draft.permissions.filter((p) => p !== perm)
                            : [...draft.permissions, perm];
                          updateDraft({ permissions: nextPerms });
                        };

                        return (
                          <div
                            key={user.id}
                            className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#111114]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-white/[0.08]">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-sm font-bold text-zinc-950 dark:text-white">
                                  {user.username}
                                </span>
                                <span className="text-zinc-400">·</span>
                                <span
                                  className={`font-semibold ${
                                    user.hasAdminAccess
                                      ? 'text-[var(--season-accent-fg)]'
                                      : 'text-zinc-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {user.roleLabel}
                                </span>
                                <span className="text-zinc-400">·</span>
                                <span className="text-zinc-500 dark:text-zinc-400">
                                  {user.hasAdminAccess ? 'Доступ в панель открыт' : 'Обычный игрок'}
                                </span>
                              </div>

                              <div className="font-mono-ui text-[11px] text-zinc-500 tabular-nums">
                                Создан: {new Date(user.createdAt).toLocaleDateString('ru-RU')}
                                {user.lastLoginAt
                                  ? ` · Вход: ${new Date(user.lastLoginAt).toLocaleString('ru-RU')}`
                                  : ''}
                              </div>
                            </div>

                            {/* Quick Role Presets */}
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                              <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">
                                Шаблон роли:
                              </span>
                              {USER_ROLE_PRESETS.map((preset) => (
                                <button
                                  key={preset.roleLabel}
                                  type="button"
                                  onClick={() =>
                                    updateDraft({
                                      roleLabel: preset.roleLabel,
                                      hasAdminAccess: preset.hasAdminAccess,
                                      permissions: [...preset.permissions],
                                    })
                                  }
                                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    draft.roleLabel === preset.roleLabel &&
                                    draft.hasAdminAccess === preset.hasAdminAccess
                                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-black'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:bg-white/10'
                                  }`}
                                >
                                  {preset.roleLabel}
                                </button>
                              ))}
                            </div>

                            {/* Role title + Admin Access toggle */}
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div>
                                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                  Название роли
                                </label>
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={draft.roleLabel}
                                  onChange={(e) => updateDraft({ roleLabel: e.target.value })}
                                  placeholder="Например: Модератор"
                                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                                />
                              </div>

                              <div className="flex items-end">
                                <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-white/10 dark:bg-[#09090B]">
                                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                    Доступ в админ-панель
                                  </span>
                                  <input
                                    type="checkbox"
                                    checked={draft.hasAdminAccess}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      updateDraft({
                                        hasAdminAccess: checked,
                                        roleLabel:
                                          checked && draft.roleLabel === 'Игрок'
                                            ? 'Администратор'
                                            : !checked
                                              ? 'Игрок'
                                              : draft.roleLabel,
                                        permissions: checked ? draft.permissions : [],
                                      });
                                    }}
                                    className="h-4 w-4 accent-[var(--season-accent)]"
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Granular section permissions */}
                            {draft.hasAdminAccess && (
                              <div className="mt-4">
                                <div className="mb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                  Разрешённые разделы панели:
                                </div>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                  {ADMIN_PERMISSION_LIST.map((perm) => {
                                    const active = draft.permissions.includes(perm.id);
                                    return (
                                      <label
                                        key={perm.id}
                                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                                          active
                                            ? 'border-[var(--season-accent)] bg-zinc-50 dark:bg-[#16161C]'
                                            : 'border-zinc-200 bg-white dark:border-white/10 dark:bg-[#09090B]'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={active}
                                          onChange={() => togglePerm(perm.id)}
                                          className="mt-0.5 h-3.5 w-3.5 accent-[var(--season-accent)]"
                                        />
                                        <div>
                                          <div className="font-semibold text-zinc-950 dark:text-white">
                                            {perm.label}
                                          </div>
                                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                            {perm.desc}
                                          </div>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Actions */}
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
                              <div>
                                {confirmDeleteUserId === user.id ? (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => deleteUserAccount(user.id)}
                                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                                    >
                                      Подтвердить удаление
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-white/10 dark:text-zinc-300"
                                    >
                                      Отмена
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(user.id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-300"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Удалить аккаунт</span>
                                  </button>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => saveUserAccess(user.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                              >
                                <Save className="h-3.5 w-3.5" />
                                <span>Сохранить права</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7: IMMUTABLE AUDIT LOG */}
              {activeTab === 'audit' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                        Журнал аудита безопасности ({filteredAuditLogs.length})
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Фиксирует все входы и изменения, внесённые через админ-панель. Записи защищены от удаления.
                      </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                      <input
                        type="search"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Поиск по событиям..."
                        className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-3 pl-9 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#111114] dark:text-white dark:placeholder:text-zinc-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 w-fit dark:border-white/10 dark:bg-[#111114]">
                    <button
                      type="button"
                      onClick={() => setAuditCategory('all')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        auditCategory === 'all'
                          ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                          : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      Все события
                    </button>
                    {(Object.keys(AUDIT_CATEGORY_LABELS) as AuditCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setAuditCategory(cat)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          auditCategory === cat
                            ? 'bg-zinc-950 text-white font-semibold dark:bg-white dark:text-black'
                            : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                        }`}
                      >
                        {AUDIT_CATEGORY_LABELS[cat]}
                      </button>
                    ))}
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-[#111114]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-white/[0.08] dark:bg-[#16161A] dark:text-zinc-400">
                          <th className="px-4 py-3 font-medium">Время</th>
                          <th className="px-4 py-3 font-medium">Субъект</th>
                          <th className="px-4 py-3 font-medium">Раздел</th>
                          <th className="px-4 py-3 font-medium">Действие и детали</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                        {filteredAuditLogs.map((entry) => (
                          <tr
                            key={entry.id}
                            className="hover:bg-zinc-50 dark:hover:bg-white/[0.02]"
                          >
                            <td className="font-mono-ui whitespace-nowrap px-4 py-3 text-zinc-500 tabular-nums align-top dark:text-zinc-400">
                              {new Date(entry.timestamp).toLocaleString('ru-RU')}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-zinc-950 align-top dark:text-white">
                              {entry.actor}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-[var(--season-accent-fg)] align-top">
                              {AUDIT_CATEGORY_LABELS[entry.category] || entry.category}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="font-medium text-zinc-950 dark:text-white">
                                {entry.action}
                              </div>
                              <div className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                                {entry.summary}
                              </div>
                              {entry.details && (
                                <div className="mt-1 font-mono-ui text-[11px] text-zinc-500">
                                  {entry.details}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 8: SECURITY */}
              {activeTab === 'security' && dashboard.currentUser?.isOwner && (
                <div className="max-w-xl space-y-6">
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-[#111114]">
                    <h2 className="font-display-ui text-lg font-bold text-zinc-950 dark:text-white">
                      Безопасность учётной записи
                    </h2>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Владелец:{' '}
                      <strong className="text-zinc-950 dark:text-white">
                        {dashboard.adminUsername}
                      </strong>
                      . Сессионный токен хранится только в оперативной памяти браузера и проверяется сервером.
                    </p>

                    <form onSubmit={changeOwnerPassword} className="mt-6 space-y-4">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Текущий ключ доступа
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Новый ключ доступа (от 6 символов)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Подтверждение нового ключа
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                        />
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={saving}
                          className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                        >
                          Обновить ключ доступа
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
