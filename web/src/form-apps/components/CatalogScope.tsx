import { type PropsWithChildren, useLayoutEffect } from 'react';
import { useWorkspace } from '@/store';
import { loadCatalog } from '../services';
import { useAppCatalog } from '../store';

export function AppCatalogScope({ owner, children }: PropsWithChildren<{ owner: number }>) {
  const currentOwner = useAppCatalog((state) => state.owner);

  useLayoutEffect(() => {
    const cleanup = useAppCatalog.getState().begin(owner, {
      load: loadCatalog,
      isCurrent: () => useWorkspace.getState().user?.id === owner,
    });
    const refresh = useAppCatalog.getState().refresh;
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      cleanup();
    };
  }, [owner]);

  return currentOwner === owner ? children : null;
}
