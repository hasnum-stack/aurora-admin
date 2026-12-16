import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';
import { loadCatalog } from './service';
import type { Catalog } from './types';

type CatalogState = {
  data?: Catalog;
  error?: Error;
  loading: boolean;
};
const CatalogContext = createContext<(CatalogState & { refresh: () => void }) | null>(null);

export function AppCatalogProvider({ children }: PropsWithChildren) {
  const [query, setQuery] = useState(0);
  const [state, setState] = useState<CatalogState>({ loading: true });

  // biome-ignore lint/correctness/useExhaustiveDependencies: query deliberately invalidates the server catalog.
  useEffect(() => {
    const controller = new AbortController();
    setState((prev) => ({ ...prev, error: undefined, loading: true }));
    void loadCatalog(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data, loading: false });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setState({ error, loading: false });
      },
    );
    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    const refresh = () => setQuery((prev) => prev + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  return (
    <CatalogContext.Provider value={{ ...state, refresh: () => setQuery((prev) => prev + 1) }}>
      {children}
    </CatalogContext.Provider>
  );
}

export function useAppCatalog() {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('应用目录未初始化');
  return context;
}
