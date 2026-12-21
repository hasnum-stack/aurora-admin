import { appearancePresets } from '../constants/presets.ts';
import type { Appearance, BackgroundId } from '../types/index.ts';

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
