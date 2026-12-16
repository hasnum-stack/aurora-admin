export const appearancePresets = {
  aurora: { label: '极光蓝', colorPrimary: '#3E63EC' },
  ocean: { label: '深海青', colorPrimary: '#0D9488' },
  forest: { label: '森林绿', colorPrimary: '#2E7D52' },
  nebula: { label: '星云紫', colorPrimary: '#7856D8' },
  amber: { label: '琥珀橙', colorPrimary: '#C76A18' },
} as const;

export type BackgroundId = keyof typeof appearancePresets;

export type Appearance = {
  themeBackgroundId: BackgroundId;
  backgroundOpacity: number;
  theme: { colorPrimary: string };
};

export const backgroundIds = Object.keys(appearancePresets) as BackgroundId[];

export function createAppearance(
  themeBackgroundId: BackgroundId,
  backgroundOpacity: number,
): Appearance {
  return {
    themeBackgroundId,
    backgroundOpacity,
    theme: { colorPrimary: appearancePresets[themeBackgroundId].colorPrimary },
  };
}

export const defaultAppearance = createAppearance('aurora', 0.12);

export function parseAppearance(value: unknown): Appearance | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('themeBackgroundId' in value) ||
    !('backgroundOpacity' in value) ||
    !('theme' in value)
  )
    return null;
  const id = value.themeBackgroundId;
  const opacity = value.backgroundOpacity;
  if (typeof id !== 'string' || !Object.hasOwn(appearancePresets, id)) return null;
  const canonical = appearancePresets[id as BackgroundId].colorPrimary;
  if (
    typeof opacity !== 'number' ||
    !Number.isFinite(opacity) ||
    opacity < 0 ||
    opacity > 0.3 ||
    !value.theme ||
    typeof value.theme !== 'object' ||
    !('colorPrimary' in value.theme) ||
    typeof value.theme.colorPrimary !== 'string' ||
    value.theme.colorPrimary.toUpperCase() !== canonical
  )
    return null;
  return createAppearance(id as BackgroundId, opacity);
}

export function sameAppearance(a: Appearance, b: Appearance) {
  return a.themeBackgroundId === b.themeBackgroundId && a.backgroundOpacity === b.backgroundOpacity;
}
