import { create } from 'zustand';
import type { Catalog } from '../types/index.ts';

type CatalogSession = {
  load: (signal: AbortSignal) => Promise<Catalog>;
  isCurrent: () => boolean;
};

type CatalogState = {
  owner: number | null;
  data?: Catalog;
  error?: Error;
  loading: boolean;
  refresh: () => void;
  begin: (owner: number, deps: CatalogSession) => () => void;
};

export function createCatalogStore() {
  let active: { deps: CatalogSession; controller?: AbortController } | undefined;

  return create<CatalogState>((set, get) => ({
    owner: null,
    loading: true,
    refresh: () => {
      const session = active;
      if (!session?.deps.isCurrent()) return;
      session.controller?.abort();
      const controller = new AbortController();
      session.controller = controller;
      const current = () =>
        active === session && !controller.signal.aborted && session.deps.isCurrent();
      set({ error: undefined, loading: true });
      void session.deps.load(controller.signal).then(
        (data) => {
          if (current()) set({ data, error: undefined, loading: false });
        },
        (error: Error) => {
          if (current()) set({ data: undefined, error, loading: false });
        },
      );
    },
    begin: (owner, deps) => {
      active?.controller?.abort();
      const session: NonNullable<typeof active> = { deps };
      active = session;
      set({ owner, data: undefined, error: undefined, loading: true });
      get().refresh();
      return () => {
        session.controller?.abort();
        if (active !== session) return;
        active = undefined;
        set({ owner: null, data: undefined, error: undefined, loading: true });
      };
    },
  }));
}

export const useAppCatalog = createCatalogStore();
