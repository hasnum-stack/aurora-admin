import { create } from 'zustand';
import { defaultAppearance } from '../constants/presets.ts';
import type { Appearance, BackgroundId, SaveState, SyncState } from '../types/index.ts';
import { createAppearance, sameAppearance } from '../utils/appearance.ts';
import { createAppearanceWriter } from '../utils/writer.ts';

type SessionOptions = {
  initial: Appearance;
  isCurrentOwner: () => boolean;
} & (
  | { owner: null }
  | {
      owner: number;
      read: (signal: AbortSignal) => Promise<Appearance>;
      persist: (value: Appearance, signal: AbortSignal) => Promise<Appearance>;
      cache: (value: Appearance) => void;
    }
);

type Session = {
  abort: () => void;
  active: () => boolean;
  submit?: (value: Appearance) => void;
  read?: () => void;
};

type State = {
  owner: number | null | undefined;
  appearance: Appearance;
  state: SaveState;
  sync: SyncState;
  signedIn: boolean;
  start: (options: SessionOptions) => () => void;
  select: (id: BackgroundId) => void;
  previewOpacity: (percent: number) => void;
  commitOpacity: (percent: number) => void;
  retry: () => void;
};

const initialState = {
  owner: undefined,
  appearance: defaultAppearance,
  state: 'idle',
  sync: 'loading',
  signedIn: false,
} as const;

export function createAppearanceStore() {
  let session: Session | undefined;

  return create<State>((set, get) => {
    function preview(value: Appearance) {
      if (!sameAppearance(value, get().appearance)) set({ appearance: value });
    }

    function changeOpacity(percent: number, commit: boolean) {
      if (!session?.active() || get().sync !== 'ready') return;
      const active = session;
      const next = createAppearance(get().appearance.themeBackgroundId, percent / 100);
      preview(next);
      if (commit && active.active()) active.submit?.(next);
    }

    return {
      ...initialState,
      start(options) {
        const { owner, initial, isCurrentOwner } = options;
        session?.abort();
        const scope = new AbortController();
        const { signal } = scope;
        const next: Session = {
          abort: () => scope.abort(),
          active: () => session === next && !signal.aborted && isCurrentOwner(),
        };
        session = next;
        set({
          owner,
          appearance: initial,
          state: 'idle',
          sync: owner === null ? 'ready' : 'loading',
          signedIn: owner !== null,
        });

        if (options.owner !== null) {
          const { read, persist, cache } = options;
          const writer = createAppearanceWriter({
            signal,
            persist: (value) => persist(value, signal),
            onSaved: (value) => {
              if (next.active()) cache(value);
            },
            onState: (state) => {
              if (next.active()) set({ state });
            },
          });
          next.submit = writer.submit;
          next.read = () => {
            if (!next.active()) return;
            set({ sync: 'loading' });
            void read(signal)
              .then((appearance) => {
                if (!next.active()) return;
                writer.confirm(appearance);
                cache(appearance);
                set({ appearance, sync: 'ready' });
              })
              .catch(() => {
                if (next.active()) set({ sync: 'failed' });
              });
          };
          next.read();
        }

        return () => {
          next.abort();
          if (session !== next) return;
          session = undefined;
          set(initialState);
        };
      },
      select(id) {
        if (!session?.active() || get().sync !== 'ready') return;
        const active = session;
        const current = get().appearance;
        if (current.themeBackgroundId === id) return;
        const next = createAppearance(id, current.backgroundOpacity);
        preview(next);
        if (active.active()) active.submit?.(next);
      },
      previewOpacity: (percent) => changeOpacity(percent, false),
      commitOpacity: (percent) => changeOpacity(percent, true),
      retry() {
        if (!session?.active()) return;
        const { appearance, state, sync } = get();
        if (state === 'failed') session.submit?.(appearance);
        else if (sync === 'failed') session.read?.();
      },
    };
  });
}

export const useAppearanceStore = createAppearanceStore();
