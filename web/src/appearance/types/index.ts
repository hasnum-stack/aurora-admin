import type { appearancePresets } from '../constants/presets.ts';

export type BackgroundId = keyof typeof appearancePresets;

export type Appearance = {
  themeBackgroundId: BackgroundId;
  backgroundOpacity: number;
  theme: { colorPrimary: string };
};

export type SaveState = 'idle' | 'saving' | 'failed';
export type SyncState = 'loading' | 'ready' | 'failed';
