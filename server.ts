import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import type {
  AdminPermission,
  AuthSessionUser,
  DonateRole,
  RuleCategory,
  SeasonalTheme,
  SeasonItem,
  ServerStatusMode,
  SiteColorScheme,
  SupportLinkItem,
  SupportTicket,
  TicketMessage,
  TicketStatus,
  UserAccountSummary,
} from './src/types/heliworld.ts';
import type { StoredUserAccount } from './server/defaultState.ts';
import { appendAuditLog, loadDatabase, persistDatabase, toPublicData } from './server/storage.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();

const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'status',
  'appearance',
  'seasons',
  'roles',
  'content',
  'tickets',
  'audit',
];

const PERMISSION_LABELS: Record<AdminPermission, string> = {
  status: 'Статус и ссылки',
  appearance: 'Темы и оформление',
  seasons: 'Сезоны',
  roles: 'Роли и донат',
  content: 'Правила и О проекте',
  tickets: 'Обращения и поддержка',
  audit: 'Журнал аудита',
};

interface TokenPayload {
  userId: string;
  username: string;
  jti: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  adminUser?: string;
  authUser?: AuthSessionUser;
  tokenJti?: string;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyScryptPassword(password: string, salt: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(userId: string, username: string): { token: string; expiresAt: string } {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload: TokenPayload = {
    userId,
    username,
    jti: crypto.randomUUID(),
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, signature] = parts;
  if (!encoded || !signature) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!timingSafeStringEqual(signature, expectedSig)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.userId || !payload.username || !payload.jti || typeof payload.exp !== 'number') {
      return null;
    }
    if (Date.now() > payload.exp || revokedTokens.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function toUserSummary(user: StoredUserAccount): UserAccountSummary {
  return {
    id: user.id,
    username: user.username,
    isOwner: false,
    roleLabel: user.roleLabel || (user.hasAdminAccess ? 'Администратор' : 'Игрок'),
    hasAdminAccess: Boolean(user.hasAdminAccess),
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

async function resolveSessionUser(payload: TokenPayload): Promise<AuthSessionUser | null> {
  const db = await loadDatabase();
  if (payload.userId === 'owner') {
    const ownerUsername = process.env.ADMIN_USERNAME?.trim() || db.adminAuth.username;
    return {
      id: 'owner',
      username: ownerUsername,
      isOwner: true,
      roleLabel: 'Владелец',
      hasAdminAccess: true,
      permissions: [...ALL_ADMIN_PERMISSIONS],
    };
  }
  const found = db.users.find((u) => u.id === payload.userId);
  if (!found) {
    return null;
  }
  return {
    id: found.id,
    username: found.username,
    isOwner: false,
    roleLabel: found.roleLabel || (found.hasAdminAccess ? 'Администратор' : 'Игрок'),
    hasAdminAccess: Boolean(found.hasAdminAccess),
    permissions: Array.isArray(found.permissions) ? found.permissions : [],
  };
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Сессия истекла или недействительна' });
    return;
  }
  const authUser = await resolveSessionUser(payload);
  if (!authUser) {
    res.status(401).json({ error: 'Учётная запись не найдена или удалена' });
    return;
  }
  req.authUser = authUser;
  req.adminUser = authUser.isOwner
    ? authUser.username
    : `${authUser.username} (${authUser.roleLabel})`;
  req.tokenJti = payload.jti;
  next();
}

function requireAdminAccess(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  void requireAuth(req, res, () => {
    if (!req.authUser?.isOwner && !req.authUser?.hasAdminAccess) {
      res.status(403).json({
        error: 'Вы авторизованы как обычный игрок. Доступ к панели выдаёт владелец.',
      });
      return;
    }
    next();
  });
}

function requirePermission(perm: AdminPermission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAdminAccess(req, res, () => {
      if (req.authUser?.isOwner || req.authUser?.permissions.includes(perm)) {
        next();
        return;
      }
      res.status(403).json({
        error: `Недостаточно прав для раздела «${PERMISSION_LABELS[perm]}»`,
      });
    });
  };
}

function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAdminAccess(req, res, () => {
    if (!req.authUser?.isOwner) {
      res.status(403).json({
        error: 'Это действие доступно только владельцу сервера',
      });
      return;
    }
    next();
  });
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function startServer(): Promise<void> {
  await loadDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Public site data
  app.get('/api/public', async (_req: Request, res: Response) => {
    try {
      const db = await loadDatabase();
      res.json(toPublicData(db));
    } catch (err) {
      console.error('GET /api/public failed:', err);
      res.status(500).json({ error: 'Не удалось загрузить данные сервера' });
    }
  });

  // Public support ticket submission
  app.post('/api/support', async (req: Request, res: Response) => {
    try {
      const nickname = sanitizeText(req.body?.nickname, 32);
      const contact = sanitizeText(req.body?.contact, 64);
      const category = sanitizeText(req.body?.category, 64) || 'Общий вопрос';
      const message = sanitizeText(req.body?.message, 2000);

      if (nickname.length < 2 || contact.length < 2 || message.length < 2) {
        res.status(400).json({
          error: 'Заполните никнейм, контакт и текст обращения (минимум 2 символа).',
        });
        return;
      }

      const db = await loadDatabase();
      const now = new Date().toISOString();
      const accessCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      const firstMsg: TicketMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        senderRole: 'user',
        senderName: nickname,
        text: message,
        createdAt: now,
        pinned: false,
      };

      const ticket: SupportTicket = {
        id: `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        accessCode,
        nickname,
        contact,
        category,
        message,
        messages: [firstMsg],
        status: 'open',
        createdAt: now,
        updatedAt: now,
        adminNote: '',
      };

      db.tickets = [ticket, ...db.tickets].slice(0, 500);
      appendAuditLog(db, {
        actor: `Игрок: ${nickname}`,
        category: 'support',
        action: 'Новое обращение в поддержку',
        summary: `Создан тикет ${ticket.id} в категории «${category}»`,
        details: `Контакт: ${contact}`,
      });

      await persistDatabase(db);
      res.status(201).json({
        ok: true,
        ticketId: ticket.id,
        accessCode: ticket.accessCode,
        ticket,
      });
    } catch (err) {
      console.error('POST /api/support failed:', err);
      res.status(500).json({ error: 'Ошибка при отправке обращения' });
    }
  });

  // Sender: Get ticket correspondence by ID + accessCode
  app.get('/api/support/tickets/:id', async (req: Request, res: Response) => {
    try {
      const ticketId = sanitizeText(req.params.id, 64).toUpperCase();
      const rawCode =
        (typeof req.headers['x-ticket-code'] === 'string'
          ? req.headers['x-ticket-code']
          : typeof req.query.code === 'string'
            ? req.query.code
            : '') || '';
      const code = rawCode.trim().toUpperCase();

      if (!ticketId || !code) {
        res.status(400).json({ error: 'Укажите номер тикета и код доступа' });
        return;
      }

      const db = await loadDatabase();
      const ticket = db.tickets.find((t) => t.id.toUpperCase() === ticketId);
      if (!ticket || !timingSafeStringEqual(code, ticket.accessCode.toUpperCase())) {
        res.status(404).json({ error: 'Тикет не найден или неверный код доступа' });
        return;
      }

      res.json({ ticket });
    } catch (err) {
      console.error('GET /api/support/tickets/:id failed:', err);
      res.status(500).json({ error: 'Не удалось загрузить переписку' });
    }
  });

  // Sender: Send message to ticket thread
  app.post('/api/support/tickets/:id/messages', async (req: Request, res: Response) => {
    try {
      const ticketId = sanitizeText(req.params.id, 64).toUpperCase();
      const rawCode =
        (typeof req.headers['x-ticket-code'] === 'string'
          ? req.headers['x-ticket-code']
          : req.body?.accessCode) || '';
      const code = String(rawCode).trim().toUpperCase();
      const text = sanitizeText(req.body?.text, 2000);

      if (!text) {
        res.status(400).json({ error: 'Введите текст сообщения' });
        return;
      }

      const db = await loadDatabase();
      const ticket = db.tickets.find((t) => t.id.toUpperCase() === ticketId);
      if (!ticket || !code || !timingSafeStringEqual(code, ticket.accessCode.toUpperCase())) {
        res.status(403).json({ error: 'Неверный код доступа к обращению' });
        return;
      }

      const now = new Date().toISOString();
      const newMsg: TicketMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        senderRole: 'user',
        senderName: ticket.nickname,
        text,
        createdAt: now,
        pinned: false,
      };

      ticket.messages = [...(ticket.messages || []), newMsg];
      ticket.updatedAt = now;
      if (ticket.status === 'closed') {
        ticket.status = 'open';
      }

      appendAuditLog(db, {
        actor: `Игрок: ${ticket.nickname}`,
        category: 'support',
        action: 'Сообщение в тикете',
        summary: `Игрок отправил сообщение в тикет ${ticket.id}`,
      });

      await persistDatabase(db);
      res.status(201).json({ ticket });
    } catch (err) {
      console.error('POST /api/support/tickets/:id/messages failed:', err);
      res.status(500).json({ error: 'Не удалось отправить сообщение' });
    }
  });

  // Sender: Edit own message or toggle pin in ticket thread
  app.patch('/api/support/tickets/:id/messages/:msgId', async (req: Request, res: Response) => {
    try {
      const ticketId = sanitizeText(req.params.id, 64).toUpperCase();
      const msgId = sanitizeText(req.params.msgId, 64);
      const rawCode =
        (typeof req.headers['x-ticket-code'] === 'string'
          ? req.headers['x-ticket-code']
          : req.body?.accessCode) || '';
      const code = String(rawCode).trim().toUpperCase();

      const db = await loadDatabase();
      const ticket = db.tickets.find((t) => t.id.toUpperCase() === ticketId);
      if (!ticket || !code || !timingSafeStringEqual(code, ticket.accessCode.toUpperCase())) {
        res.status(403).json({ error: 'Неверный код доступа к обращению' });
        return;
      }

      const msg = (ticket.messages || []).find((m) => m.id === msgId);
      if (!msg) {
        res.status(404).json({ error: 'Сообщение не найдено' });
        return;
      }

      if (typeof req.body?.pinned === 'boolean') {
        msg.pinned = req.body.pinned;
      }

      if (typeof req.body?.text === 'string') {
        if (msg.senderRole !== 'user') {
          res.status(403).json({ error: 'Можно редактировать только свои сообщения' });
          return;
        }
        const nextText = sanitizeText(req.body.text, 2000);
        if (!nextText) {
          res.status(400).json({ error: 'Текст сообщения не может быть пустым' });
          return;
        }
        msg.text = nextText;
        msg.editedAt = new Date().toISOString();
      }

      ticket.updatedAt = new Date().toISOString();
      await persistDatabase(db);
      res.json({ ticket });
    } catch (err) {
      console.error('PATCH /api/support/tickets/:id/messages/:msgId failed:', err);
      res.status(500).json({ error: 'Не удалось обновить сообщение' });
    }
  });

  // Sender: Delete own message
  app.delete('/api/support/tickets/:id/messages/:msgId', async (req: Request, res: Response) => {
    try {
      const ticketId = sanitizeText(req.params.id, 64).toUpperCase();
      const msgId = sanitizeText(req.params.msgId, 64);
      const rawCode =
        (typeof req.headers['x-ticket-code'] === 'string'
          ? req.headers['x-ticket-code']
          : req.body?.accessCode) || '';
      const code = String(rawCode).trim().toUpperCase();

      const db = await loadDatabase();
      const ticket = db.tickets.find((t) => t.id.toUpperCase() === ticketId);
      if (!ticket || !code || !timingSafeStringEqual(code, ticket.accessCode.toUpperCase())) {
        res.status(403).json({ error: 'Неверный код доступа к обращению' });
        return;
      }

      const msg = (ticket.messages || []).find((m) => m.id === msgId);
      if (!msg) {
        res.status(404).json({ error: 'Сообщение не найдено' });
        return;
      }
      if (msg.senderRole !== 'user') {
        res.status(403).json({ error: 'Можно удалять только свои сообщения' });
        return;
      }

      ticket.messages = ticket.messages.filter((m) => m.id !== msgId);
      ticket.updatedAt = new Date().toISOString();
      await persistDatabase(db);
      res.json({ ticket });
    } catch (err) {
      console.error('DELETE /api/support/tickets/:id/messages/:msgId failed:', err);
      res.status(500).json({ error: 'Не удалось удалить сообщение' });
    }
  });

  // Player / Future Staff Registration (defaults to regular player with zero admin permissions)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const username = sanitizeText(req.body?.username, 32);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
        res.status(400).json({
          error:
            'Логин должен содержать от 3 до 32 символов (латинские буквы, цифры, _, -, .).',
        });
        return;
      }

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Пароль должен содержать от 6 до 128 символов' });
        return;
      }

      const db = await loadDatabase();
      const envUsername = process.env.ADMIN_USERNAME?.trim();
      const lowerName = username.toLowerCase();

      if (
        lowerName === db.adminAuth.username.toLowerCase() ||
        (envUsername && lowerName === envUsername.toLowerCase()) ||
        db.users.some((u) => u.username.toLowerCase() === lowerName)
      ) {
        res.status(409).json({ error: 'Аккаунт с таким логином уже существует' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
      const now = new Date().toISOString();

      const newUser: StoredUserAccount = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        username,
        passwordSalt: salt,
        passwordHash,
        roleLabel: 'Игрок',
        hasAdminAccess: false,
        permissions: [],
        createdAt: now,
        lastLoginAt: now,
      };

      db.users = [newUser, ...db.users].slice(0, 1000);
      appendAuditLog(db, {
        actor: `Игрок: ${username}`,
        category: 'security',
        action: 'Регистрация аккаунта',
        summary: `Зарегистрирован новый аккаунт «${username}» (статус: Обычный игрок)`,
      });

      await persistDatabase(db);

      const { token, expiresAt } = signToken(newUser.id, newUser.username);
      const user: AuthSessionUser = {
        id: newUser.id,
        username: newUser.username,
        isOwner: false,
        roleLabel: newUser.roleLabel,
        hasAdminAccess: false,
        permissions: [],
      };

      res.status(201).json({ token, username: user.username, user, expiresAt });
    } catch (err) {
      console.error('POST /api/auth/register failed:', err);
      res.status(500).json({ error: 'Ошибка сервера при регистрации' });
    }
  });

  // Account login (Owner OR registered player/staff)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const username = sanitizeText(req.body?.username, 64);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Введите логин и пароль' });
        return;
      }

      const db = await loadDatabase();
      const envUsername = process.env.ADMIN_USERNAME?.trim();
      const envPassword = process.env.ADMIN_PASSWORD;

      let ownerAuthenticated = false;
      let ownerUsername = db.adminAuth.username;

      if (envUsername && envPassword) {
        ownerUsername = envUsername;
        const userOk = timingSafeStringEqual(username, envUsername);
        const passOk = timingSafeStringEqual(password, envPassword);
        ownerAuthenticated = userOk && passOk;
      } else {
        const userOk = timingSafeStringEqual(username, db.adminAuth.username);
        const passOk = verifyScryptPassword(
          password,
          db.adminAuth.passwordSalt,
          db.adminAuth.passwordHash,
        );
        ownerAuthenticated = userOk && passOk;
      }

      if (ownerAuthenticated) {
        const { token, expiresAt } = signToken('owner', ownerUsername);
        const user: AuthSessionUser = {
          id: 'owner',
          username: ownerUsername,
          isOwner: true,
          roleLabel: 'Владелец',
          hasAdminAccess: true,
          permissions: [...ALL_ADMIN_PERMISSIONS],
        };

        appendAuditLog(db, {
          actor: ownerUsername,
          category: 'security',
          action: 'Вход в админ-панель',
          summary: `Владелец ${ownerUsername} успешно вошёл в панель управления`,
          details: `Сессия активна до ${new Date(expiresAt).toLocaleString('ru-RU')}`,
        });
        await persistDatabase(db);

        res.json({ token, username: ownerUsername, user, expiresAt });
        return;
      }

      const matchedUser = db.users.find(
        (u) => u.username.toLowerCase() === username.toLowerCase(),
      );

      if (
        !matchedUser ||
        !verifyScryptPassword(password, matchedUser.passwordSalt, matchedUser.passwordHash)
      ) {
        appendAuditLog(db, {
          actor: username || 'Неизвестный',
          category: 'security',
          action: 'Неудачная попытка входа',
          summary: `Отклонён вход для логина «${username}»`,
          details: `IP запроса: ${req.ip || 'не определён'}`,
        });
        await persistDatabase(db);
        res.status(401).json({ error: 'Неверный логин или пароль' });
        return;
      }

      matchedUser.lastLoginAt = new Date().toISOString();
      const { token, expiresAt } = signToken(matchedUser.id, matchedUser.username);
      const user: AuthSessionUser = {
        id: matchedUser.id,
        username: matchedUser.username,
        isOwner: false,
        roleLabel: matchedUser.roleLabel || (matchedUser.hasAdminAccess ? 'Администратор' : 'Игрок'),
        hasAdminAccess: Boolean(matchedUser.hasAdminAccess),
        permissions: Array.isArray(matchedUser.permissions) ? matchedUser.permissions : [],
      };

      appendAuditLog(db, {
        actor: user.hasAdminAccess ? `${user.username} (${user.roleLabel})` : `Игрок: ${user.username}`,
        category: 'security',
        action: user.hasAdminAccess ? 'Вход администратора' : 'Вход игрока',
        summary: user.hasAdminAccess
          ? `${user.roleLabel} ${user.username} вошёл в систему`
          : `Игрок ${user.username} вошёл в аккаунт`,
        details: `Сессия активна до ${new Date(expiresAt).toLocaleString('ru-RU')}`,
      });
      await persistDatabase(db);

      res.json({ token, username: user.username, user, expiresAt });
    } catch (err) {
      console.error('POST /api/auth/login failed:', err);
      res.status(500).json({ error: 'Ошибка сервера при проверке доступа' });
    }
  });

  app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.tokenJti) {
        revokedTokens.add(req.tokenJti);
      }
      const db = await loadDatabase();
      appendAuditLog(db, {
        actor: req.adminUser || 'Пользователь',
        category: 'security',
        action: 'Выход из аккаунта',
        summary: `Сессия пользователя ${req.authUser?.username || req.adminUser} завершена`,
      });
      await persistDatabase(db);
      res.json({ ok: true });
    } catch (err) {
      console.error('POST /api/auth/logout failed:', err);
      res.status(500).json({ error: 'Ошибка при завершении сессии' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      username: req.authUser?.username || req.adminUser,
      user: req.authUser,
    });
  });

  // Admin Dashboard Data (scoped by granted permissions)
  app.get(
    '/api/admin/dashboard',
    requireAdminAccess,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const db = await loadDatabase();
        const authUser = req.authUser!;
        const canTickets = authUser.isOwner || authUser.permissions.includes('tickets');
        const canAudit = authUser.isOwner || authUser.permissions.includes('audit');

        res.json({
          ...toPublicData(db),
          tickets: canTickets ? db.tickets : [],
          auditLogs: canAudit ? db.auditLogs : [],
          adminUsername: authUser.username,
          currentUser: authUser,
          users: authUser.isOwner ? db.users.map(toUserSummary) : [],
        });
      } catch (err) {
        console.error('GET /api/admin/dashboard failed:', err);
        res.status(500).json({ error: 'Не удалось загрузить админ-данные' });
      }
    },
  );

  // Update Server Status
  app.put(
    '/api/admin/status',
    requirePermission('status'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const mode = req.body?.mode as ServerStatusMode;
      const validModes: ServerStatusMode[] = ['online', 'maintenance', 'offline', 'custom'];
      if (!validModes.includes(mode)) {
        res.status(400).json({ error: 'Недопустимый режим статуса сервера' });
        return;
      }

      const defaultLabels: Record<ServerStatusMode, string> = {
        online: 'Сервер онлайн',
        maintenance: 'Тех-работы',
        offline: 'Оффлайн',
        custom: 'Особый статус',
      };
      const defaultColors: Record<ServerStatusMode, string> = {
        online: '#22C55E',
        maintenance: '#F59E0B',
        offline: '#EF4444',
        custom: '#D4A853',
      };

      const label = sanitizeText(req.body?.label, 60) || defaultLabels[mode];
      const reason = sanitizeText(req.body?.reason, 280);
      const color = isValidHexColor(req.body?.color)
        ? req.body.color.trim().toUpperCase()
        : defaultColors[mode];

      const db = await loadDatabase();
      const prev = db.siteConfig.serverStatus;
      db.siteConfig.serverStatus = {
        mode,
        label,
        reason,
        color,
        updatedAt: new Date().toISOString(),
      };

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'status',
        action: 'Изменение статуса сервера',
        summary: `Статус обновлён: «${label}» (${color})`,
        details: `Было: «${prev.label}» (${prev.mode}, ${prev.color}) → Стало: «${label}» (${mode}, ${color})${reason ? ` · Причина: ${reason}` : ''}`,
      });

      await persistDatabase(db);
      res.json({ serverStatus: db.siteConfig.serverStatus, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/status failed:', err);
      res.status(500).json({ error: 'Не удалось обновить статус сервера' });
    }
  });

  // Update Site Settings (IP, Version, Tagline, Socials)
  app.put(
    '/api/admin/settings',
    requirePermission('status'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ip = sanitizeText(req.body?.ip, 80);
      const version = sanitizeText(req.body?.version, 60);
      const tagline = sanitizeText(req.body?.tagline, 240);
      const discordUrl = sanitizeText(req.body?.discordUrl, 200);
      const telegramUrl = sanitizeText(req.body?.telegramUrl, 200);
      const vkUrl = sanitizeText(req.body?.vkUrl, 200);

      if (!ip || !version) {
        res.status(400).json({ error: 'IP-адрес и версия не могут быть пустыми' });
        return;
      }
      if (!isValidHttpUrl(discordUrl) || !isValidHttpUrl(telegramUrl) || !isValidHttpUrl(vkUrl)) {
        res.status(400).json({ error: 'Ссылки должны начинаться с http:// или https://' });
        return;
      }

      const db = await loadDatabase();
      const prevIp = db.siteConfig.ip;
      const prevVer = db.siteConfig.version;

      db.siteConfig.ip = ip;
      db.siteConfig.version = version;
      db.siteConfig.tagline = tagline || db.siteConfig.tagline;
      db.siteConfig.discordUrl = discordUrl;
      db.siteConfig.telegramUrl = telegramUrl;
      db.siteConfig.vkUrl = vkUrl;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'settings',
        action: 'Обновление параметров подключения',
        summary: `Обновлены настройки проекта (${ip} · ${version})`,
        details: `IP: ${prevIp} → ${ip} · Версия: ${prevVer} → ${version}`,
      });

      await persistDatabase(db);
      res.json({ siteConfig: db.siteConfig, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/settings failed:', err);
      res.status(500).json({ error: 'Не удалось сохранить настройки проекта' });
    }
  });

  // Update Global Appearance (Light/Dark & Seasonal Themes)
  app.put(
    '/api/admin/appearance',
    requirePermission('appearance'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const colorScheme = req.body?.colorScheme as SiteColorScheme;
      const seasonalTheme = req.body?.seasonalTheme as SeasonalTheme;
      const enableParticles = Boolean(req.body?.enableParticles);

      const validSchemes: SiteColorScheme[] = ['dark', 'light'];
      const validThemes: SeasonalTheme[] = [
        'default',
        'newyear',
        'halloween',
        'summer',
        'spring',
        'autumn',
      ];

      if (!validSchemes.includes(colorScheme)) {
        res.status(400).json({ error: 'Недопустимая базовая схема (dark/light)' });
        return;
      }
      if (!validThemes.includes(seasonalTheme)) {
        res.status(400).json({ error: 'Недопустимая сезонная тема' });
        return;
      }

      const schemeLabels: Record<SiteColorScheme, string> = {
        dark: 'Чёрная (Тёмная)',
        light: 'Белая (Светлая)',
      };
      const themeLabels: Record<SeasonalTheme, string> = {
        default: 'Обычный',
        newyear: 'Новогодний',
        halloween: 'Хэллоуинский',
        summer: 'Лето',
        spring: 'Весна',
        autumn: 'Осень',
      };

      const db = await loadDatabase();
      const prevScheme = db.siteConfig.colorScheme;
      const prevTheme = db.siteConfig.seasonalTheme;

      db.siteConfig.colorScheme = colorScheme;
      db.siteConfig.seasonalTheme = seasonalTheme;
      db.siteConfig.enableParticles = enableParticles;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'appearance',
        action: 'Смена глобальной темы сайта',
        summary: `Оформление для всех: ${themeLabels[seasonalTheme]} · ${schemeLabels[colorScheme]}`,
        details: `Палитра: ${schemeLabels[prevScheme]} → ${schemeLabels[colorScheme]} · Тема: ${themeLabels[prevTheme]} → ${themeLabels[seasonalTheme]} · Эффекты: ${enableParticles ? 'вкл' : 'выкл'}`,
      });

      await persistDatabase(db);
      res.json({ siteConfig: db.siteConfig, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/appearance failed:', err);
      res.status(500).json({ error: 'Не удалось обновить тему оформления' });
    }
  });

  // Update Support Links
  app.put(
    '/api/admin/support-links',
    requirePermission('status'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawLinks = Array.isArray(req.body?.supportLinks) ? req.body.supportLinks : null;
      if (!rawLinks) {
        res.status(400).json({ error: 'Ожидается массив ссылок поддержки' });
        return;
      }

      const cleanedLinks: SupportLinkItem[] = [];
      for (let i = 0; i < Math.min(rawLinks.length, 20); i++) {
        const item = rawLinks[i] as Partial<SupportLinkItem>;
        const label = sanitizeText(item.label, 60);
        const url = sanitizeText(item.url, 300);
        const description = sanitizeText(item.description, 160);

        if (!label || !url || !isValidHttpUrl(url)) {
          res.status(400).json({
            error: `Некорректная ссылка «${label || `#${i + 1}`}»: укажите название и URL с http:// или https://`,
          });
          return;
        }

        cleanedLinks.push({
          id: sanitizeText(item.id, 64) || `link-${crypto.randomUUID().slice(0, 8)}`,
          label,
          url,
          description,
        });
      }

      const db = await loadDatabase();
      const prevCount = db.siteConfig.supportLinks.length;
      db.siteConfig.supportLinks = cleanedLinks;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'support',
        action: 'Настройка ссылок поддержки',
        summary: `Обновлён список ссылок поддержки (${cleanedLinks.length} шт.)`,
        details: `Количество: ${prevCount} → ${cleanedLinks.length} · Ссылки: ${cleanedLinks.map((l) => l.label).join(', ') || 'нет'}`,
      });

      await persistDatabase(db);
      res.json({ siteConfig: db.siteConfig, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/support-links failed:', err);
      res.status(500).json({ error: 'Не удалось сохранить ссылки поддержки' });
    }
  });

  // Update Season Config
  app.put(
    '/api/admin/season',
    requirePermission('seasons'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const isLoading = Boolean(req.body?.isLoading);
      const loadingText = sanitizeText(req.body?.loadingText, 120) || 'Загрузка сезона. . .';
      const activeSeasonId =
        typeof req.body?.activeSeasonId === 'string' ? req.body.activeSeasonId.trim() : null;
      const rawSeasons = Array.isArray(req.body?.seasons) ? req.body.seasons : [];

      const seasons: SeasonItem[] = rawSeasons.slice(0, 30).map((item: Partial<SeasonItem>, idx: number) => ({
        id: sanitizeText(item.id, 64) || `season-${idx + 1}`,
        number: Number.isFinite(Number(item.number)) ? Number(item.number) : idx + 1,
        title: sanitizeText(item.title, 100) || `Сезон ${idx + 1}`,
        subtitle: sanitizeText(item.subtitle, 160),
        startDate: sanitizeText(item.startDate, 40) || 'Уточняется',
        status:
          item.status === 'active' || item.status === 'archived' || item.status === 'planned'
            ? item.status
            : 'planned',
        description: sanitizeText(item.description, 1000),
      }));

      const db = await loadDatabase();
      const prevSeason = db.siteConfig.season;
      const selectedSeason = seasons.find((s) => s.id === activeSeasonId);

      db.siteConfig.season = {
        isLoading,
        loadingText,
        activeSeasonId: selectedSeason ? selectedSeason.id : seasons[0]?.id ?? null,
        seasons,
      };

      const prevStateLabel = prevSeason.isLoading
        ? prevSeason.loadingText
        : prevSeason.seasons.find((s) => s.id === prevSeason.activeSeasonId)?.title || 'Не выбран';
      const nextStateLabel = isLoading
        ? loadingText
        : selectedSeason?.title || 'Не выбран';

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'season',
        action: 'Управление сезонами',
        summary: isLoading
          ? `Включён экран загрузки сезона: «${loadingText}»`
          : `Установлен активный сезон: «${nextStateLabel}»`,
        details: `Было: ${prevStateLabel} → Стало: ${nextStateLabel} · Всего сезонов: ${seasons.length}`,
      });

      await persistDatabase(db);
      res.json({ season: db.siteConfig.season, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/season failed:', err);
      res.status(500).json({ error: 'Не удалось обновить параметры сезона' });
    }
  });

  // Update About Project Markdown
  app.put(
    '/api/admin/about',
    requirePermission('content'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const aboutMarkdown = typeof req.body?.aboutMarkdown === 'string'
        ? req.body.aboutMarkdown.slice(0, 15000)
        : '';

      if (!aboutMarkdown.trim()) {
        res.status(400).json({ error: 'Текст раздела «О проекте» не может быть пустым' });
        return;
      }

      const db = await loadDatabase();
      const prevLen = db.aboutMarkdown.length;
      db.aboutMarkdown = aboutMarkdown;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'about',
        action: 'Редактирование раздела «О проекте»',
        summary: 'Обновлено описание политического проекта и его механик',
        details: `Размер текста: ${prevLen} → ${aboutMarkdown.length} симв.`,
      });

      await persistDatabase(db);
      res.json({ aboutMarkdown: db.aboutMarkdown, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/about failed:', err);
      res.status(500).json({ error: 'Не удалось сохранить раздел «О проекте»' });
    }
  });

  // Update Roles / Donate Tiers
  app.put(
    '/api/admin/roles',
    requirePermission('roles'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawRoles = Array.isArray(req.body?.roles) ? req.body.roles : null;
      if (!rawRoles) {
        res.status(400).json({ error: 'Ожидается массив ролей' });
        return;
      }

      const actionSummary = sanitizeText(req.body?.auditSummary, 180);

      const roles: DonateRole[] = rawRoles.slice(0, 30).map((role: Partial<DonateRole>, idx: number) => ({
        id: sanitizeText(role.id, 64) || `role-${crypto.randomUUID().slice(0, 8)}`,
        name: sanitizeText(role.name, 60) || 'Новая роль',
        tag: sanitizeText(role.tag, 60) || 'Привилегия',
        price: sanitizeText(role.price, 32) || '0 ₽',
        duration: sanitizeText(role.duration, 40) || 'На сезон',
        accentColor: isValidHexColor(role.accentColor)
          ? role.accentColor.trim().toUpperCase()
          : '#D4A853',
        summary: sanitizeText(role.summary, 240),
        contentMarkdown:
          typeof role.contentMarkdown === 'string' ? role.contentMarkdown.slice(0, 10000) : '',
        order: Number.isFinite(Number(role.order)) ? Number(role.order) : idx + 1,
        featured: Boolean(role.featured),
      }));

      const db = await loadDatabase();
      const prevCount = db.roles.length;
      db.roles = roles;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'roles',
        action: 'Обновление донат-ролей',
        summary: actionSummary || `Обновлён список привилегий (${roles.length} ролей)`,
        details: `Количество ролей: ${prevCount} → ${roles.length} · Роли: ${roles.map((r) => r.name).join(', ')}`,
      });

      await persistDatabase(db);
      res.json({ roles: db.roles, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/roles failed:', err);
      res.status(500).json({ error: 'Не удалось сохранить донат-роли' });
    }
  });

  // Update Rules Categories
  app.put(
    '/api/admin/rules',
    requirePermission('content'),
    async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawRules = Array.isArray(req.body?.rules) ? req.body.rules : null;
      if (!rawRules) {
        res.status(400).json({ error: 'Ожидается массив категорий правил' });
        return;
      }

      const actionSummary = sanitizeText(req.body?.auditSummary, 180);

      const rules: RuleCategory[] = rawRules
        .slice(0, 30)
        .map((cat: Partial<RuleCategory>, idx: number) => ({
          id: sanitizeText(cat.id, 64) || `rules-${crypto.randomUUID().slice(0, 8)}`,
          title: sanitizeText(cat.title, 80) || `Раздел ${idx + 1}`,
          subtitle: sanitizeText(cat.subtitle, 160),
          contentMarkdown:
            typeof cat.contentMarkdown === 'string' ? cat.contentMarkdown.slice(0, 15000) : '',
          order: Number.isFinite(Number(cat.order)) ? Number(cat.order) : idx + 1,
        }));

      const db = await loadDatabase();
      const prevCount = db.rules.length;
      db.rules = rules;

      appendAuditLog(db, {
        actor: req.adminUser || 'Владелец',
        category: 'rules',
        action: 'Обновление правил проекта',
        summary: actionSummary || `Обновлены разделы правил (${rules.length} категорий)`,
        details: `Категорий: ${prevCount} → ${rules.length} · Разделы: ${rules.map((r) => r.title).join(', ')}`,
      });

      await persistDatabase(db);
      res.json({ rules: db.rules, auditLogs: db.auditLogs });
    } catch (err) {
      console.error('PUT /api/admin/rules failed:', err);
      res.status(500).json({ error: 'Не удалось сохранить правила' });
    }
  });

  // Update Support Ticket Status
  app.patch(
    '/api/admin/tickets/:id',
    requirePermission('tickets'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ticketId = sanitizeText(req.params.id, 64);
        const status = req.body?.status as TicketStatus;
        const adminNote = sanitizeText(req.body?.adminNote, 500);

        if (!['open', 'in_progress', 'closed'].includes(status)) {
          res.status(400).json({ error: 'Недопустимый статус тикета' });
          return;
        }

        const db = await loadDatabase();
        const ticket = db.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          res.status(404).json({ error: 'Обращение не найдено' });
          return;
        }

        const prevStatus = ticket.status;
        ticket.status = status;
        ticket.adminNote = adminNote;
        ticket.updatedAt = new Date().toISOString();

        const statusLabels: Record<TicketStatus, string> = {
          open: 'Открыт',
          in_progress: 'В работе',
          closed: 'Закрыт',
        };

        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'support',
          action: 'Обработка обращения',
          summary: `Тикет ${ticket.id} (${ticket.nickname}): статус «${statusLabels[status]}»`,
          details: `Было: ${statusLabels[prevStatus]} → Стало: ${statusLabels[status]}${adminNote ? ` · Заметка: ${adminNote}` : ''}`,
        });

        await persistDatabase(db);
        res.json({ ticket, tickets: db.tickets, auditLogs: db.auditLogs });
      } catch (err) {
        console.error('PATCH /api/admin/tickets/:id failed:', err);
        res.status(500).json({ error: 'Не удалось обновить тикет' });
      }
    },
  );

  // Admin: Send reply message in ticket
  app.post(
    '/api/admin/tickets/:id/messages',
    requirePermission('tickets'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ticketId = sanitizeText(req.params.id, 64);
        const text = sanitizeText(req.body?.text, 2000);
        if (!text) {
          res.status(400).json({ error: 'Введите текст ответа' });
          return;
        }

        const db = await loadDatabase();
        const ticket = db.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          res.status(404).json({ error: 'Обращение не найдено' });
          return;
        }

        const now = new Date().toISOString();
        const newMsg: TicketMessage = {
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          senderRole: 'admin',
          senderName: `Администрация (${req.adminUser || 'Владелец'})`,
          text,
          createdAt: now,
          pinned: false,
        };

        ticket.messages = [...(ticket.messages || []), newMsg];
        ticket.updatedAt = now;
        if (ticket.status === 'open') {
          ticket.status = 'in_progress';
        }

        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'support',
          action: 'Ответ в обращении',
          summary: `Отправлен ответ игроку ${ticket.nickname} в тикете ${ticket.id}`,
          details: text.slice(0, 140),
        });

        await persistDatabase(db);
        res.status(201).json({ ticket, tickets: db.tickets, auditLogs: db.auditLogs });
      } catch (err) {
        console.error('POST /api/admin/tickets/:id/messages failed:', err);
        res.status(500).json({ error: 'Не удалось отправить ответ' });
      }
    },
  );

  // Admin: Edit or pin/unpin any message in ticket
  app.patch(
    '/api/admin/tickets/:id/messages/:msgId',
    requirePermission('tickets'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ticketId = sanitizeText(req.params.id, 64);
        const msgId = sanitizeText(req.params.msgId, 64);

        const db = await loadDatabase();
        const ticket = db.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          res.status(404).json({ error: 'Обращение не найдено' });
          return;
        }

        const msg = (ticket.messages || []).find((m) => m.id === msgId);
        if (!msg) {
          res.status(404).json({ error: 'Сообщение не найдено' });
          return;
        }

        const changes: string[] = [];
        if (typeof req.body?.pinned === 'boolean') {
          msg.pinned = req.body.pinned;
          changes.push(req.body.pinned ? 'закреплено' : 'откреплено');
        }
        if (typeof req.body?.text === 'string') {
          const nextText = sanitizeText(req.body.text, 2000);
          if (!nextText) {
            res.status(400).json({ error: 'Текст сообщения не может быть пустым' });
            return;
          }
          msg.text = nextText;
          msg.editedAt = new Date().toISOString();
          changes.push('отредактировано');
        }

        ticket.updatedAt = new Date().toISOString();
        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'support',
          action: 'Модерация сообщения в тикете',
          summary: `Сообщение в тикете ${ticket.id} (${changes.join(', ') || 'обновлено'})`,
        });

        await persistDatabase(db);
        res.json({ ticket, tickets: db.tickets, auditLogs: db.auditLogs });
      } catch (err) {
        console.error('PATCH /api/admin/tickets/:id/messages/:msgId failed:', err);
        res.status(500).json({ error: 'Не удалось обновить сообщение' });
      }
    },
  );

  // Admin: Delete any message in ticket
  app.delete(
    '/api/admin/tickets/:id/messages/:msgId',
    requirePermission('tickets'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const ticketId = sanitizeText(req.params.id, 64);
        const msgId = sanitizeText(req.params.msgId, 64);

        const db = await loadDatabase();
        const ticket = db.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          res.status(404).json({ error: 'Обращение не найдено' });
          return;
        }

        const msg = (ticket.messages || []).find((m) => m.id === msgId);
        if (!msg) {
          res.status(404).json({ error: 'Сообщение не найдено' });
          return;
        }

        ticket.messages = ticket.messages.filter((m) => m.id !== msgId);
        ticket.updatedAt = new Date().toISOString();

        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'support',
          action: 'Удаление сообщения в тикете',
          summary: `Удалено сообщение от «${msg.senderName}» в тикете ${ticket.id}`,
        });

        await persistDatabase(db);
        res.json({ ticket, tickets: db.tickets, auditLogs: db.auditLogs });
      } catch (err) {
        console.error('DELETE /api/admin/tickets/:id/messages/:msgId failed:', err);
        res.status(500).json({ error: 'Не удалось удалить сообщение' });
      }
    },
  );

  // Owner-only: List registered accounts
  app.get('/api/admin/users', requireOwner, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const db = await loadDatabase();
      res.json({ users: db.users.map(toUserSummary) });
    } catch (err) {
      console.error('GET /api/admin/users failed:', err);
      res.status(500).json({ error: 'Не удалось загрузить список пользователей' });
    }
  });

  // Owner-only: Grant/revoke role, admin panel access, and section permissions
  app.patch(
    '/api/admin/users/:id',
    requireOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const userId = sanitizeText(req.params.id, 64);
        const db = await loadDatabase();
        const user = db.users.find((u) => u.id === userId);
        if (!user) {
          res.status(404).json({ error: 'Пользователь не найден' });
          return;
        }

        const hasAdminAccess = Boolean(req.body?.hasAdminAccess);
        const rawPerms = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
        const cleanPermissions = rawPerms.filter((p: unknown): p is AdminPermission =>
          ALL_ADMIN_PERMISSIONS.includes(p as AdminPermission),
        );
        const uniquePermissions = Array.from(new Set<AdminPermission>(cleanPermissions));
        const roleLabel =
          sanitizeText(req.body?.roleLabel, 40) ||
          (hasAdminAccess ? 'Администратор' : 'Игрок');

        const prevRole = user.roleLabel;
        const prevAccess = user.hasAdminAccess;

        user.hasAdminAccess = hasAdminAccess;
        user.roleLabel = roleLabel;
        user.permissions = hasAdminAccess ? uniquePermissions : [];

        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'security',
          action: 'Управление ролью пользователя',
          summary: `${user.username}: ${prevRole} (${prevAccess ? 'админ' : 'игрок'}) → ${user.roleLabel} (${user.hasAdminAccess ? 'админ-доступ выдан' : 'обычный игрок'})`,
          details: user.hasAdminAccess
            ? `Права: ${user.permissions.map((p) => PERMISSION_LABELS[p]).join(', ') || 'базовый просмотр'}`
            : 'Доступ к админ-панели отозван',
        });

        await persistDatabase(db);
        res.json({
          user: toUserSummary(user),
          users: db.users.map(toUserSummary),
          auditLogs: db.auditLogs,
        });
      } catch (err) {
        console.error('PATCH /api/admin/users/:id failed:', err);
        res.status(500).json({ error: 'Не удалось обновить права пользователя' });
      }
    },
  );

  // Owner-only: Delete registered user account
  app.delete(
    '/api/admin/users/:id',
    requireOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const userId = sanitizeText(req.params.id, 64);
        const db = await loadDatabase();
        const target = db.users.find((u) => u.id === userId);
        if (!target) {
          res.status(404).json({ error: 'Пользователь не найден' });
          return;
        }

        db.users = db.users.filter((u) => u.id !== userId);
        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'security',
          action: 'Удаление аккаунта',
          summary: `Удалена учётная запись «${target.username}» (${target.roleLabel})`,
        });

        await persistDatabase(db);
        res.json({ users: db.users.map(toUserSummary), auditLogs: db.auditLogs });
      } catch (err) {
        console.error('DELETE /api/admin/users/:id failed:', err);
        res.status(500).json({ error: 'Не удалось удалить пользователя' });
      }
    },
  );

  // Change Owner Password (Owner-only)
  app.post(
    '/api/admin/security/password',
    requireOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (process.env.ADMIN_PASSWORD) {
          res.status(400).json({
            error: 'Пароль переопределён через переменную окружения ADMIN_PASSWORD.',
          });
          return;
        }
        const currentPassword =
          typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
        const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

        if (newPassword.length < 6) {
          res.status(400).json({ error: 'Новый ключ доступа должен содержать минимум 6 символов' });
          return;
        }

        const db = await loadDatabase();
        const currentOk = verifyScryptPassword(
          currentPassword,
          db.adminAuth.passwordSalt,
          db.adminAuth.passwordHash,
        );

        if (!currentOk) {
          appendAuditLog(db, {
            actor: req.adminUser || 'Владелец',
            category: 'security',
            action: 'Ошибка смены ключа доступа',
            summary: 'Отклонена попытка смены пароля: неверный текущий ключ',
          });
          await persistDatabase(db);
          res.status(401).json({ error: 'Текущий ключ доступа указан неверно' });
          return;
        }

        const newSalt = crypto.randomBytes(16).toString('hex');
        const newHash = crypto.scryptSync(newPassword, newSalt, 64).toString('hex');
        db.adminAuth.passwordSalt = newSalt;
        db.adminAuth.passwordHash = newHash;

        appendAuditLog(db, {
          actor: req.adminUser || 'Владелец',
          category: 'security',
          action: 'Смена ключа доступа',
          summary: 'Владелец обновил ключ доступа в админ-панель',
        });

        await persistDatabase(db);
        res.json({ ok: true, auditLogs: db.auditLogs });
      } catch (err) {
        console.error('POST /api/admin/security/password failed:', err);
        res.status(500).json({ error: 'Не удалось обновить ключ доступа' });
      }
    },
  );

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HeliWorld server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
