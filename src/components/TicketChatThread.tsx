import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Pencil, Pin, PinOff, Send, Trash2, X } from 'lucide-react';
import type { TicketMessage } from '../types/heliworld';

interface TicketChatThreadProps {
  messages: TicketMessage[];
  viewerRole: 'user' | 'admin';
  busy?: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onEditMessage: (msgId: string, nextText: string) => Promise<void>;
  onTogglePin: (msgId: string, nextPinned: boolean) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
}

export const TicketChatThread: React.FC<TicketChatThreadProps> = ({
  messages,
  viewerRole,
  busy = false,
  onSendMessage,
  onEditMessage,
  onTogglePin,
  onDeleteMessage,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const pinnedMessages = messages.filter((m) => m.pinned);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending || busy) return;
    setLocalError(null);
    setSending(true);
    try {
      await onSendMessage(trimmed);
      setDraft('');
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (msgId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setLocalError('Текст сообщения не может быть пустым');
      return;
    }
    setLocalError(null);
    setSending(true);
    try {
      await onEditMessage(msgId, trimmed);
      setEditingId(null);
      setEditDraft('');
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Ошибка редактирования');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId: string) => {
    setLocalError(null);
    setSending(true);
    try {
      await onDeleteMessage(msgId);
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Ошибка удаления');
    } finally {
      setSending(false);
    }
  };

  const handlePin = async (msgId: string, nextPinned: boolean) => {
    setLocalError(null);
    try {
      await onTogglePin(msgId, nextPinned);
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Не удалось обновить закрепление');
    }
  };

  const scrollToMsg = (msgId: string) => {
    msgRefs.current[msgId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-zinc-50 dark:border-white/[0.08] dark:bg-[#09090B]">
      {/* Pinned Messages Banner */}
      {pinnedMessages.length > 0 && (
        <div className="border-b border-zinc-200 bg-white/90 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#131317]">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--season-accent-fg)]">
            <Pin className="h-3 w-3" />
            <span>Закреплённые сообщения ({pinnedMessages.length})</span>
          </div>
          <div className="space-y-1.5">
            {pinnedMessages.map((pm) => (
              <div
                key={`pin-${pm.id}`}
                className="flex items-center justify-between gap-3 text-xs text-zinc-700 dark:text-zinc-300"
              >
                <button
                  type="button"
                  onClick={() => scrollToMsg(pm.id)}
                  className="truncate text-left hover:underline"
                >
                  <span className="font-semibold text-zinc-950 dark:text-white">
                    {pm.senderName}:
                  </span>{' '}
                  {pm.text}
                </button>
                <button
                  type="button"
                  onClick={() => handlePin(pm.id, false)}
                  title="Открепить"
                  className="shrink-0 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Messages List */}
      <div className="max-h-[420px] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500">
            Сообщений пока нет. Напишите первое сообщение ниже.
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.senderRole === viewerRole;
            const canModify = viewerRole === 'admin' || msg.senderRole === 'user';
            const isEditing = editingId === msg.id;

            return (
              <motion.div
                key={msg.id}
                ref={(el) => {
                  msgRefs.current[msg.id] = el;
                }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`w-full max-w-[88%] rounded-xl border p-3.5 ${
                    msg.senderRole === 'admin'
                      ? 'border-[var(--season-accent)]/40 bg-white dark:bg-[#15151A]'
                      : 'border-zinc-200 bg-white dark:border-white/10 dark:bg-[#111114]'
                  }`}
                >
                  {/* Message Header */}
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-semibold ${
                          msg.senderRole === 'admin'
                            ? 'text-[var(--season-accent-fg)]'
                            : 'text-zinc-950 dark:text-white'
                        }`}
                      >
                        {msg.senderName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-ui tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString('ru-RU', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {msg.editedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="italic">ред.</span>
                        </>
                      )}
                      {msg.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--season-accent-fg)]">
                            Закреплено
                          </span>
                        </>
                      )}
                    </div>

                    {/* Message Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePin(msg.id, !msg.pinned)}
                        title={msg.pinned ? 'Открепить сообщение' : 'Закрепить сообщение'}
                        className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        {msg.pinned ? (
                          <PinOff className="h-3.5 w-3.5 text-[var(--season-accent-fg)]" />
                        ) : (
                          <Pin className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {canModify && !isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditDraft(msg.text);
                            setConfirmDeleteId(null);
                          }}
                          title="Редактировать сообщение"
                          className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {canModify && confirmDeleteId !== msg.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(msg.id)}
                          title="Удалить сообщение"
                          className="rounded p-1 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {canModify && confirmDeleteId === msg.id && (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-red-500"
                          >
                            Удалить
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-zinc-300 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:border-white/15 dark:text-zinc-300"
                          >
                            Нет
                          </button>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Message Body or Inline Editor */}
                  {isEditing ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/15 dark:bg-[#09090B] dark:text-white"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft('');
                          }}
                          className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => handleSaveEdit(msg.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                        >
                          <Check className="h-3 w-3" />
                          <span>Сохранить</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed text-zinc-800 whitespace-pre-wrap break-words dark:text-zinc-200">
                      {msg.text}
                    </p>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {localError && (
        <div className="mx-4 mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {localError}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-end gap-2 border-t border-zinc-200 bg-white p-3 dark:border-white/[0.08] dark:bg-[#111114]"
      >
        <textarea
          rows={2}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Написать сообщение... (Enter — отправить, Shift+Enter — новая строка)"
          className="flex-1 resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-[var(--season-accent)] focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white dark:placeholder:text-zinc-600"
        />
        <button
          type="submit"
          disabled={sending || busy || !draft.trim()}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap shrink-0 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{sending ? 'Отправка...' : 'Отправить'}</span>
        </button>
      </form>
    </div>
  );
};
