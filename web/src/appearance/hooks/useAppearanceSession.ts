import { useLayoutEffect } from 'react';
import { isMock } from '@/services/client';
import { useWorkspace } from '@/stores/workspace';
import { defaultAppearance } from '../constants/presets';
import { getAppearance, putAppearance } from '../services/appearance';
import { useAppearanceStore } from '../store';
import { cacheAppearance, readCachedAppearance } from '../utils/cache';

const mode = isMock ? 'mock' : 'api';

export function useAppearanceSession(owner: number | null) {
  useLayoutEffect(() => {
    const start = useAppearanceStore.getState().start;
    const isCurrentOwner = () => (useWorkspace.getState().user?.id ?? null) === owner;
    if (owner === null) return start({ owner, initial: defaultAppearance, isCurrentOwner });

    return start({
      owner,
      initial: readCachedAppearance(mode, owner) ?? defaultAppearance,
      isCurrentOwner,
      read: (signal) => getAppearance(owner, signal),
      persist: (value, signal) => putAppearance(owner, value, signal),
      cache: (value) => {
        if (!isMock) cacheAppearance(mode, owner, value);
      },
    });
  }, [owner]);
}
