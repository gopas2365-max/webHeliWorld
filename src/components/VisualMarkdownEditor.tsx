import React, { useRef, useState } from 'react';
import {
  Bold,
  Code,
  Columns2,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  PenLine,
  Quote,
  Type,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';

interface VisualMarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  label?: string;
  placeholder?: string;
  minHeightClass?: string;
  previewHeader?: React.ReactNode;
}

const PRESET_COLORS = [
  { name: 'Платина', hex: '#FFFFFF' },
  { name: 'Золото', hex: '#D4A853' },
  { name: 'Нефрит', hex: '#34D399' },
  { name: 'Небо', hex: '#38BDF8' },
  { name: 'Аметист', hex: '#C084FC' },
  { name: 'Коралл', hex: '#FB7185' },
  { name: 'Серебро', hex: '#A1A1AA' },
];

const FONT_OPTIONS = [
  { id: 'sans', label: 'Основной (Plex Sans)' },
  { id: 'display', label: 'Акцентный (Oswald)' },
  { id: 'serif', label: 'Дипломатический (Cormorant)' },
  { id: 'mono', label: 'Моноширинный (JetBrains)' },
] as const;

const SIZE_OPTIONS = [
  { id: 'sm', label: 'Мелкий' },
  { id: 'lg', label: 'Крупный' },
  { id: 'xl', label: 'Заголовочный' },
] as const;

export const VisualMarkdownEditor: React.FC<VisualMarkdownEditorProps> = ({
  value,
  onChange,
  label = 'Содержимое',
  placeholder = 'Введите текст с поддержкой Markdown, цветов и шрифтов...',
  minHeightClass = 'min-h-[340px]',
  previewHeader,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [customColor, setCustomColor] = useState('#D4A853');
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showFontMenu, setShowFontMenu] = useState(false);

  const applyWrap = (before: string, after: string, fallbackText = 'текст') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallbackText}${after}`);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallbackText;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const applyLinePrefix = (prefix: string, fallbackText = 'Пункт') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value.endsWith('\n') || !value ? '' : '\n'}${prefix}${fallbackText}`);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);

    if (selected) {
      const transformed = selected
        .split('\n')
        .map((line) => `${prefix}${line}`)
        .join('\n');
      const next = value.slice(0, start) + transformed + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start, start + transformed.length);
      });
    } else {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + prefix.length, start + prefix.length);
      });
    }
  };

  const applyColor = (hex: string) => {
    applyWrap(`[color=${hex}]`, '[/color]', 'цветной текст');
    setShowColorMenu(false);
  };

  const applyFont = (fontId: string) => {
    applyWrap(`[font=${fontId}]`, '[/font]', 'стилизованный текст');
    setShowFontMenu(false);
  };

  const applySize = (sizeId: string) => {
    applyWrap(`[size=${sizeId}]`, '[/size]', 'текст');
    setShowFontMenu(false);
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#111114] overflow-hidden">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#16161A] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-2 text-xs font-medium text-zinc-400">{label}</span>

          <button
            type="button"
            onClick={() => applyWrap('**', '**', 'жирный текст')}
            title="Жирный (**текст**)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyWrap('*', '*', 'курсив')}
            title="Курсив (*текст*)"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyLinePrefix('## ', 'Заголовок раздела')}
            title="Заголовок H2"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyLinePrefix('### ', 'Подзаголовок')}
            title="Подзаголовок H3"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Heading3 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-white/10" aria-hidden="true" />

          <button
            type="button"
            onClick={() => applyLinePrefix('- ', 'Элемент списка')}
            title="Маркированный список"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyLinePrefix('1. ', 'Пункт правила')}
            title="Нумерованный список"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyLinePrefix('> ', 'Важная заметка')}
            title="Цитата / примечание"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyWrap('`', '`', '/команда')}
            title="Команда / код"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Code className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyWrap('[', '](https://heliworld.mcsh.gg)', 'ссылка')}
            title="Ссылка"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Link2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyWrap('\n---\n', '', '')}
            title="Разделитель"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-white/10" aria-hidden="true" />

          {/* Color Picker Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowColorMenu((prev) => !prev);
                setShowFontMenu(false);
              }}
              className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              <Palette className="h-3.5 w-3.5 text-[#D4A853]" />
              <span>Цвет</span>
            </button>

            {showColorMenu && (
              <div className="absolute left-0 top-10 z-30 w-60 rounded-lg border border-white/15 bg-[#18181D] p-3 shadow-xl">
                <p className="mb-2 text-xs font-medium text-zinc-400">Палитра оттенков</p>
                <div className="grid grid-cols-7 gap-1.5 mb-3">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => applyColor(c.hex)}
                      title={c.name}
                      className="h-6 w-6 rounded border border-white/20 transition-transform hover:scale-110"
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2 border-t border-white/10 pt-2.5">
                  <input
                    type="color"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    aria-label="Свой цвет текста"
                    className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => applyColor(customColor)}
                    className="flex-1 rounded bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                  >
                    Применить {customColor.toUpperCase()}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Font & Size Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowFontMenu((prev) => !prev);
                setShowColorMenu(false);
              }}
              className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              <Type className="h-3.5 w-3.5 text-zinc-300" />
              <span>Шрифт</span>
            </button>

            {showFontMenu && (
              <div className="absolute left-0 top-10 z-30 w-60 rounded-lg border border-white/15 bg-[#18181D] p-2 shadow-xl">
                <p className="px-2 py-1 text-xs font-medium text-zinc-400">Гарнитура</p>
                <div className="space-y-1">
                  {FONT_OPTIONS.map((font) => (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => applyFont(font.id)}
                      className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-zinc-200 transition-colors hover:bg-white/10"
                    >
                      <span>{font.label}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 border-t border-white/10 px-2 pt-2 pb-1 text-xs font-medium text-zinc-400">
                  Размер фрагмента
                </p>
                <div className="flex gap-1 px-1 pb-1">
                  {SIZE_OPTIONS.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => applySize(sz.id)}
                      className="flex-1 rounded bg-white/[0.06] px-2 py-1 text-xs text-zinc-200 transition-colors hover:bg-white/15"
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-[#09090B] p-1">
          <button
            type="button"
            onClick={() => setViewMode('edit')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'edit' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>Код</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'split' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Раздельно</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'preview' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Предпросмотр</span>
          </button>
        </div>
      </div>

      {/* Editor & Live Preview Area */}
      <div
        className={`grid ${
          viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10' : 'grid-cols-1'
        }`}
      >
        {viewMode !== 'preview' && (
          <div className="flex flex-col bg-[#0D0D10]">
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              spellCheck={false}
              className={`w-full flex-1 resize-y bg-transparent p-4 font-mono-ui text-[13px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:outline-none ${minHeightClass}`}
            />
            <div className="flex items-center justify-between border-t border-white/5 px-4 py-2 text-[11px] text-zinc-500">
              <span>Поддерживаются **жирный**, [color=#HEX]...[/color], [font=serif|display|mono]...[/font]</span>
              <span className="font-mono-ui tabular-nums">{value.length} симв.</span>
            </div>
          </div>
        )}

        {viewMode !== 'edit' && (
          <div className={`bg-white dark:bg-[#09090B] p-5 overflow-y-auto ${minHeightClass}`}>
            <div className="mb-3 flex items-center justify-between border-b border-zinc-200 dark:border-white/5 pb-2">
              <span className="text-xs font-medium text-zinc-500">Предпросмотр в реальном времени</span>
              <span className="text-xs text-zinc-400 dark:text-zinc-600">HeliWorld Live Render</span>
            </div>
            {previewHeader && <div className="mb-4">{previewHeader}</div>}
            {value.trim() ? (
              <RichMarkdown content={value} />
            ) : (
              <p className="text-sm text-zinc-500">
                Начните вводить текст слева, чтобы увидеть итоговое оформление.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
