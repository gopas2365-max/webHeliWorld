import React from 'react';

interface RichMarkdownProps {
  content: string;
  className?: string;
}

const SAFE_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const FONT_CLASS_MAP: Record<string, string> = {
  sans: 'font-editor-sans',
  serif: 'font-editor-serif text-[1.08em]',
  display: 'font-editor-display tracking-wide',
  mono: 'font-editor-mono text-[0.92em]',
};

const SIZE_CLASS_MAP: Record<string, string> = {
  sm: 'text-xs',
  base: 'text-sm',
  lg: 'text-lg',
  xl: 'text-xl',
};

function sanitizeSafeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseInline(text: string, keyPrefix = 'in'): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let idx = 0;

  const tokenRegex =
    /(\[color=(#[0-9a-fA-F]{3,8})\]([\s\S]*?)\[\/color\]|\[font=(sans|serif|display|mono)\]([\s\S]*?)\[\/font\]|\[size=(sm|base|lg|xl)\]([\s\S]*?)\[\/size\]|\*\*([^\n*]+?)\*\*|\*([^\n*]+?)\*|~~([^\n~]+?)~~|`([^`\n]+?)`|\[([^\]]+)\]\(([^)]+)\))/g;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > cursor) {
      nodes.push(text.slice(cursor, match.index));
    }

    const key = `${keyPrefix}-${idx++}`;

    if (match[2] && match[3] !== undefined) {
      const color = SAFE_COLOR_RE.test(match[2]) ? match[2] : 'currentColor';
      nodes.push(
        <span key={key} style={{ color }}>
          {parseInline(match[3], key)}
        </span>,
      );
    } else if (match[4] && match[5] !== undefined) {
      const fontCls = FONT_CLASS_MAP[match[4]] || FONT_CLASS_MAP.sans;
      nodes.push(
        <span key={key} className={fontCls}>
          {parseInline(match[5], key)}
        </span>,
      );
    } else if (match[6] && match[7] !== undefined) {
      const sizeCls = SIZE_CLASS_MAP[match[6]] || SIZE_CLASS_MAP.base;
      nodes.push(
        <span key={key} className={sizeCls}>
          {parseInline(match[7], key)}
        </span>,
      );
    } else if (match[8] !== undefined) {
      nodes.push(
        <strong key={key} className="font-semibold text-zinc-950 dark:text-white">
          {parseInline(match[8], key)}
        </strong>,
      );
    } else if (match[9] !== undefined) {
      nodes.push(
        <em key={key} className="italic text-zinc-800 dark:text-zinc-200">
          {parseInline(match[9], key)}
        </em>,
      );
    } else if (match[10] !== undefined) {
      nodes.push(
        <del key={key} className="line-through text-zinc-400 dark:text-zinc-500">
          {parseInline(match[10], key)}
        </del>,
      );
    } else if (match[11] !== undefined) {
      nodes.push(
        <code
          key={key}
          className="font-mono-ui rounded bg-zinc-200/80 dark:bg-white/[0.08] px-1.5 py-0.5 text-[0.88em] text-[var(--season-accent-fg)]"
        >
          {match[11]}
        </code>,
      );
    } else if (match[12] !== undefined && match[13] !== undefined) {
      const safeUrl = sanitizeSafeUrl(match[13]);
      if (safeUrl) {
        nodes.push(
          <a
            key={key}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--season-accent-fg)] underline underline-offset-4 transition-opacity hover:opacity-80"
          >
            {parseInline(match[12], key)}
          </a>,
        );
      } else {
        nodes.push(match[12]);
      }
    }

    cursor = tokenRegex.lastIndex;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

export const RichMarkdown: React.FC<RichMarkdownProps> = ({ content, className = '' }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(
        <hr key={`b-${blockKey++}`} className="my-5 border-zinc-200 dark:border-white/10" />,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h3
          key={`b-${blockKey++}`}
          className="font-display-ui mt-5 mb-2.5 text-lg font-semibold tracking-tight text-zinc-950 dark:text-white first:mt-0"
        >
          {parseInline(trimmed.slice(4), `h3-${blockKey}`)}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h2
          key={`b-${blockKey++}`}
          className="font-display-ui mt-6 mb-3 text-xl font-bold tracking-tight text-zinc-950 dark:text-white first:mt-0"
        >
          {parseInline(trimmed.slice(3), `h2-${blockKey}`)}
        </h2>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push(
        <h1
          key={`b-${blockKey++}`}
          className="font-display-ui mt-6 mb-3 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white first:mt-0"
        >
          {parseInline(trimmed.slice(2), `h1-${blockKey}`)}
        </h1>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`b-${blockKey++}`}
          className="my-4 rounded-lg border border-zinc-200 bg-zinc-100/70 px-5 py-3.5 text-sm leading-relaxed text-zinc-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-200"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx} className={qIdx > 0 ? 'mt-2' : ''}>
              {parseInline(qLine, `q-${blockKey}-${qIdx}`)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`b-${blockKey++}`}
          className="my-3 space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
        >
          {items.map((item, itemIdx) => (
            <li key={itemIdx} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-500"
              />
              <span>{parseInline(item, `ul-${blockKey}-${itemIdx}`)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`b-${blockKey++}`}
          className="my-3 space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
        >
          {items.map((item, itemIdx) => (
            <li key={itemIdx} className="flex items-start gap-3">
              <span className="font-mono-ui mt-0.5 min-w-[1.25rem] text-xs font-medium text-[var(--season-accent-fg)] tabular-nums">
                {String(itemIdx + 1).padStart(2, '0')}.
              </span>
              <span>{parseInline(item, `ol-${blockKey}-${itemIdx}`)}</span>
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|>\s|[-*]\s|\d+\.\s|---+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p
        key={`b-${blockKey++}`}
        className="my-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 first:mt-0 last:mb-0"
      >
        {parseInline(paraLines.join(' '), `p-${blockKey}`)}
      </p>,
    );
  }

  return <div className={`space-y-1 ${className}`}>{blocks}</div>;
};
