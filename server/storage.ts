import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AuditCategory, AuditLogEntry, PublicSiteData } from '../src/types/heliworld.ts';
import { createInitialDatabase, type PersistedDatabase } from './defaultState.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'heliworld-db.json');

let cachedDb: PersistedDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function loadDatabase(): Promise<PersistedDatabase> {
  if (cachedDb) {
    return cachedDb;
  }

  await ensureDataDir();

  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedDatabase;
    const defaults = createInitialDatabase();

    if (!parsed.siteConfig.colorScheme) {
      parsed.siteConfig.colorScheme = defaults.siteConfig.colorScheme;
    }
    if (!parsed.siteConfig.seasonalTheme) {
      parsed.siteConfig.seasonalTheme = defaults.siteConfig.seasonalTheme;
    }
    if (typeof parsed.siteConfig.enableParticles !== 'boolean') {
      parsed.siteConfig.enableParticles = true;
    }
    if (!Array.isArray(parsed.siteConfig.supportLinks)) {
      const migrated = [];
      if (parsed.siteConfig.discordUrl) {
        migrated.push({
          id: 'link-discord',
          label: 'Discord',
          url: parsed.siteConfig.discordUrl,
          description: 'Официальный Discord проекта',
        });
      }
      if (parsed.siteConfig.telegramUrl) {
        migrated.push({
          id: 'link-telegram',
          label: 'Telegram',
          url: parsed.siteConfig.telegramUrl,
          description: 'Новости и связь с администрацией',
        });
      }
      if (parsed.siteConfig.vkUrl) {
        migrated.push({
          id: 'link-vk',
          label: 'ВКонтакте',
          url: parsed.siteConfig.vkUrl,
          description: 'Официальная группа проекта',
        });
      }
      parsed.siteConfig.supportLinks =
        migrated.length > 0 ? migrated : defaults.siteConfig.supportLinks;
    }

    if (Array.isArray(parsed.tickets)) {
      parsed.tickets = parsed.tickets.map((t) => {
        const accessCode =
          typeof t.accessCode === 'string' && t.accessCode
            ? t.accessCode
            : crypto.randomBytes(3).toString('hex').toUpperCase();
        const messages =
          Array.isArray(t.messages) && t.messages.length > 0
            ? t.messages
            : [
                {
                  id: `msg-${crypto.randomUUID().slice(0, 8)}`,
                  senderRole: 'user' as const,
                  senderName: t.nickname,
                  text: t.message,
                  createdAt: t.createdAt,
                  pinned: false,
                },
              ];
        return {
          ...t,
          accessCode,
          messages,
        };
      });
    }

    if (!Array.isArray(parsed.users)) {
      parsed.users = [];
    }

    cachedDb = parsed;
    return parsed;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      console.error('Failed to read database file, reinitializing:', err);
    }
    const initial = createInitialDatabase();
    cachedDb = initial;
    await persistDatabase(initial);
    return initial;
  }
}

export function persistDatabase(db: PersistedDatabase): Promise<void> {
  cachedDb = db;
  writeQueue = writeQueue.then(async () => {
    await ensureDataDir();
    const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmpPath, DB_PATH);
  });
  return writeQueue;
}

export function appendAuditLog(
  db: PersistedDatabase,
  entry: {
    actor: string;
    category: AuditCategory;
    action: string;
    summary: string;
    details?: string;
  },
): AuditLogEntry {
  const logEntry: AuditLogEntry = {
    id: `audit-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    actor: entry.actor,
    category: entry.category,
    action: entry.action,
    summary: entry.summary,
    details: entry.details,
  };

  db.auditLogs = [logEntry, ...db.auditLogs].slice(0, 1000);
  return logEntry;
}

export function toPublicData(db: PersistedDatabase): PublicSiteData {
  return {
    siteConfig: db.siteConfig,
    aboutMarkdown: db.aboutMarkdown,
    roles: [...db.roles].sort((a, b) => a.order - b.order),
    rules: [...db.rules].sort((a, b) => a.order - b.order),
  };
}
