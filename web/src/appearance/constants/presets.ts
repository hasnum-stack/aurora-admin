import type { Appearance, BackgroundId } from '../types/index.ts';

export const appearancePresets = {
  aurora: { label: '极光蓝', colorPrimary: '#3E63EC' },
  ocean: { label: '深海青', colorPrimary: '#0D9488' },
  forest: { label: '森林绿', colorPrimary: '#2E7D52' },
  nebula: { label: '星云紫', colorPrimary: '#7856D8' },
  amber: { label: '琥珀橙', colorPrimary: '#C76A18' },
} as const;

export const backgroundIds = Object.keys(appearancePresets) as BackgroundId[];

export const defaultAppearance: Appearance = {
  themeBackgroundId: 'aurora',
  backgroundOpacity: 0.12,
  theme: { colorPrimary: appearancePresets.aurora.colorPrimary },
};
