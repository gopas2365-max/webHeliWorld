export type ServerStatusMode = 'online' | 'maintenance' | 'offline' | 'custom';

export type SiteColorScheme = 'dark' | 'light';

export type SeasonalTheme =
  | 'default'
  | 'newyear'
  | 'halloween'
  | 'summer'
  | 'spring'
  | 'autumn';

export interface SupportLinkItem {
  id: string;
  label: string;
  url: string;
  description: string;
}

export interface ServerStatusConfig {
  mode: ServerStatusMode;
  label: string;
  reason: string;
  color: string;
  updatedAt: string;
}

export interface SeasonItem {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  startDate: string;
  status: 'planned' | 'active' | 'archived';
  description: string;
}

export interface SeasonConfig {
  isLoading: boolean;
  loadingText: string;
  activeSeasonId: string | null;
  seasons: SeasonItem[];
}

export interface DonateRole {
  id: string;
  name: string;
  tag: string;
  price: string;
  duration: string;
  accentColor: string;
  summary: string;
  contentMarkdown: string;
  order: number;
  featured: boolean;
}

export interface RuleCategory {
  id: string;
  title: string;
  subtitle: string;
  contentMarkdown: string;
  order: number;
}

export type TicketStatus = 'open' | 'in_progress' | 'closed';

export interface TicketMessage {
  id: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
  editedAt?: string;
  pinned?: boolean;
}

export interface SupportTicket {
  id: string;
  accessCode: string;
  nickname: string;
  contact: string;
  category: string;
  message: string;
  messages: TicketMessage[];
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  adminNote: string;
}

export type AuditCategory =
  | 'status'
  | 'season'
  | 'roles'
  | 'rules'
  | 'about'
  | 'settings'
  | 'appearance'
  | 'support'
  | 'security';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  category: AuditCategory;
  action: string;
  summary: string;
  details?: string;
}

export interface SiteConfig {
  projectName: string;
  ip: string;
  version: string;
  tagline: string;
  colorScheme: SiteColorScheme;
  seasonalTheme: SeasonalTheme;
  enableParticles: boolean;
  supportLinks: SupportLinkItem[];
  discordUrl: string;
  telegramUrl: string;
  vkUrl: string;
  serverStatus: ServerStatusConfig;
  season: SeasonConfig;
}

export type AdminPermission =
  | 'status'
  | 'appearance'
  | 'seasons'
  | 'roles'
  | 'content'
  | 'tickets'
  | 'audit';

export interface AuthSessionUser {
  id: string;
  username: string;
  isOwner: boolean;
  roleLabel: string;
  hasAdminAccess: boolean;
  permissions: AdminPermission[];
}

export interface UserAccountSummary extends AuthSessionUser {
  createdAt: string;
  lastLoginAt?: string;
}

export interface PublicSiteData {
  siteConfig: SiteConfig;
  aboutMarkdown: string;
  roles: DonateRole[];
  rules: RuleCategory[];
}

export interface AdminDashboardData extends PublicSiteData {
  tickets: SupportTicket[];
  auditLogs: AuditLogEntry[];
  adminUsername: string;
  currentUser: AuthSessionUser;
  users: UserAccountSummary[];
}
