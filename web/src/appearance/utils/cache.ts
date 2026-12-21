import type { Appearance } from '../types/index.ts';
import { parseAppearance } from './appearance.ts';

type Mode = 'mock' | 'api';

function key(mode: Mode, userId: number) {
  return `aurora-appearance-v1:${mode}:${userId}`;
}

export function readCachedAppearance(mode: Mode, userId: number) {
  try {
    return parseAppearance(JSON.parse(localStorage.getItem(key(mode, userId)) ?? 'null'));
  } catch {
    return null;
  }
}

export function cacheAppearance(mode: Mode, userId: number, value: Appearance) {
  try {
    localStorage.setItem(key(mode, userId), JSON.stringify(value));
  } catch {
    // Browser storage is optional; the live app and API still work.
  }
}
