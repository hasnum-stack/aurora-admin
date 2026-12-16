import { type Appearance, sameAppearance } from './model.ts';

export type SaveState = 'idle' | 'saving' | 'failed';

type Options = {
  signal: AbortSignal;
  persist: (value: Appearance) => Promise<Appearance>;
  onSaved: (value: Appearance) => void;
  onState: (state: SaveState) => void;
};

// Allow at most one PUT in flight. During it, remember only the latest completed choice.
export function createAppearanceWriter(options: Options) {
  let queued: Appearance | undefined;
  let confirmed: Appearance | undefined;
  let running = false;

  async function flush() {
    if (running || options.signal.aborted) return;
    running = true;
    while (queued && !options.signal.aborted) {
      const value = queued;
      queued = undefined;
      if (confirmed && sameAppearance(value, confirmed)) {
        options.onState('idle');
        continue;
      }
      options.onState('saving');
      try {
        confirmed = await options.persist(value);
        if (options.signal.aborted) break;
        options.onSaved(confirmed);
        if (!queued) options.onState('idle');
      } catch {
        if (options.signal.aborted) break;
        // A timeout may have happened after the server took the write. Re-send explicitly on retry.
        confirmed = undefined;
        if (!queued) options.onState('failed');
      }
    }
    running = false;
  }

  return {
    submit(value: Appearance) {
      if (options.signal.aborted) return;
      queued = value;
      void flush();
    },
    confirm(value: Appearance) {
      confirmed = value;
    },
  };
}
