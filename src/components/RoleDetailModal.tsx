import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { DonateRole } from '../types/heliworld';
import { RichMarkdown } from './RichMarkdown';

interface RoleDetailModalProps {
  role: DonateRole | null;
  serverIp: string;
  onClose: () => void;
  onGoSupport: (roleName: string) => void;
}

export const RoleDetailModal: React.FC<RoleDetailModalProps> = ({
  role,
  serverIp,
  onClose,
  onGoSupport,
}) => {
  useEffect(() => {
    if (!role) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [role, onClose]);

  return (
    <AnimatePresence>
      {role && (
        <motion.div
          key="role-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm dark:bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-modal-title"
          onClick={onClose}
        >
          <motion.div
            key="role-modal-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-white/15 dark:bg-[#111114]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-white/10">
              <div>
                <div className="mb-1.5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span
                    className="inline-block h-2 w-2 rounded-sm"
                    style={{ backgroundColor: role.accentColor }}
                    aria-hidden="true"
                  />
                  <span>{role.tag}</span>
                  <span aria-hidden="true">·</span>
                  <span>{role.duration}</span>
                </div>
                <h3
                  id="role-modal-title"
                  className="font-display-ui text-2xl font-bold tracking-tight text-zinc-950 dark:text-white"
                >
                  {role.name}
                </h3>
              </div>

              <div className="flex items-center gap-4">
                <span className="font-mono-ui text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                  {role.price}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть окно"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mb-6 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              {role.summary}
            </p>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 dark:border-white/[0.08] dark:bg-[#09090B]">
              <RichMarkdown content={role.contentMarkdown} />
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-white/10">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Сервер:{' '}
                <span className="font-mono-ui text-zinc-900 dark:text-zinc-200">{serverIp}</span>
              </div>
              <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  Закрыть
                </button>
                <button
                  type="button"
                  onClick={() => onGoSupport(role.name)}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                >
                  Оформить через поддержку
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
