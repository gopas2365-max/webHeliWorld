import type { SeasonalTheme } from '../types/heliworld';

export interface SeasonalThemeMeta {
  id: SeasonalTheme;
  name: string;
  description: string;
  badgeText: string;
  accentDark: string;
  accentLight: string;
  heroGlowDark: string;
  heroGlowLight: string;
  particleDescription: string;
}

export const SEASONAL_THEMES: Record<SeasonalTheme, SeasonalThemeMeta> = {
  default: {
    id: 'default',
    name: 'Обычный',
    description: 'Строгая базовая палитра под фирменный стиль HW.',
    badgeText: 'Классический стиль',
    accentDark: '#D4A853',
    accentLight: '#9A6B16',
    heroGlowDark: 'rgba(212, 168, 83, 0.08)',
    heroGlowLight: 'rgba(180, 130, 36, 0.08)',
    particleDescription: 'Без частиц',
  },
  newyear: {
    id: 'newyear',
    name: 'Новогодний',
    description: 'Зимние акценты ледяного оттенка и лёгкий снегопад.',
    badgeText: 'Зимний сезон',
    accentDark: '#38BDF8',
    accentLight: '#0369A1',
    heroGlowDark: 'rgba(56, 189, 248, 0.14)',
    heroGlowLight: 'rgba(2, 132, 199, 0.10)',
    particleDescription: 'Плавный снегопад',
  },
  halloween: {
    id: 'halloween',
    name: 'Хэллоуинский',
    description: 'Мистическая оранжево-огненная палитра с парящими искрами.',
    badgeText: 'Тёмное торжество',
    accentDark: '#FB923C',
    accentLight: '#C2410C',
    heroGlowDark: 'rgba(249, 115, 22, 0.16)',
    heroGlowLight: 'rgba(234, 88, 12, 0.10)',
    particleDescription: 'Парящие угольки',
  },
  summer: {
    id: 'summer',
    name: 'Лето',
    description: 'Тёплое солнечное свечение и лёгкие золотистые блики.',
    badgeText: 'Летнее обновление',
    accentDark: '#FBBF24',
    accentLight: '#B45309',
    heroGlowDark: 'rgba(251, 191, 36, 0.14)',
    heroGlowLight: 'rgba(217, 119, 6, 0.10)',
    particleDescription: 'Солнечные искры',
  },
  spring: {
    id: 'spring',
    name: 'Весна',
    description: 'Свежие оттенки весеннего цветения и кружащиеся лепестки.',
    badgeText: 'Весеннее пробуждение',
    accentDark: '#F472B6',
    accentLight: '#BE185D',
    heroGlowDark: 'rgba(244, 114, 182, 0.14)',
    heroGlowLight: 'rgba(219, 39, 119, 0.09)',
    particleDescription: 'Падающие лепестки',
  },
  autumn: {
    id: 'autumn',
    name: 'Осень',
    description: 'Тёплая медно-янтарная гамма и осенний листопад.',
    badgeText: 'Осенняя кампания',
    accentDark: '#F97316',
    accentLight: '#9A3412',
    heroGlowDark: 'rgba(234, 88, 12, 0.14)',
    heroGlowLight: 'rgba(194, 65, 12, 0.09)',
    particleDescription: 'Осенние листья',
  },
};

export const SEASONAL_THEME_LIST: SeasonalThemeMeta[] = [
  SEASONAL_THEMES.default,
  SEASONAL_THEMES.newyear,
  SEASONAL_THEMES.halloween,
  SEASONAL_THEMES.summer,
  SEASONAL_THEMES.spring,
  SEASONAL_THEMES.autumn,
];
