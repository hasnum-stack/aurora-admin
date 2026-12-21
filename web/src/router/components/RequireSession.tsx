import { Button, Result } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AppearanceRoot } from '@/appearance';
import { Loading } from '@/components/Loading';
import { AppCatalogScope } from '@/form-apps/components/CatalogScope';
import WorkspaceLayout from '@/layouts';
import { isMock } from '@/services/client';
import { getSession } from '@/services/session';
import { observeSession } from '@/services/session-events';
import { useWorkspace } from '@/store';
import { HttpError } from '@/utils/request';

export function RequireSession() {
  const user = useWorkspace((s) => s.user);
  const { pathname, search } = useLocation();
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(isMock ? 'ready' : 'loading');
  const retry = useRef<(() => void) | null>(null);
  // Cookie is shared between tabs; sessionStorage is not. Never render a real workspace on stale identity.
  useEffect(() => {
    let alive = true;
    if (isMock) {
      const initial = useWorkspace.getState().user;
      // Refresh the demo permission catalog when opening a saved mock session.
      if (initial)
        void getSession()
          .then((session) => {
            if (alive && useWorkspace.getState().user === initial)
              useWorkspace.getState().setUser(session);
          })
          .catch(() => undefined);
      return () => {
        alive = false;
      };
    }
    let verified = false;
    let lostIdentity = false;
    let latest = 0;
    const check = async (blocking: boolean) => {
      if (lostIdentity) return;
      const id = ++latest;
      if (blocking) setPhase('loading');
      try {
        const session = await getSession();
        if (!alive || id !== latest) return;
        const previous = useWorkspace.getState().user;
        lostIdentity = !!previous && previous.id !== session.id;
        useWorkspace.getState().setUser(lostIdentity ? null : session);
        verified = true;
        setPhase('ready');
      } catch (err) {
        if (!alive || id !== latest) return;
        if (err instanceof HttpError && err.status === 401) {
          lostIdentity = true;
          useWorkspace.getState().setUser(null);
          setPhase('ready');
          return;
        }
        if (blocking || !verified) setPhase('error');
      }
    };
    retry.current = () => {
      void check(true);
    };
    retry.current();
    const stop = observeSession((blocking) => {
      void check(blocking);
    });
    return () => {
      alive = false;
      retry.current = null;
      stop();
    };
  }, []);
  if (phase === 'loading') return <Loading />;
  if (phase === 'error')
    return (
      <Result
        status="error"
        title="无法确认登录状态"
        extra={
          <Button type="primary" onClick={() => retry.current?.()}>
            重试
          </Button>
        }
      />
    );
  return user ? (
    <AppearanceRoot owner={user.id}>
      <AppCatalogScope key={user.id} owner={user.id}>
        <WorkspaceLayout />
      </AppCatalogScope>
    </AppearanceRoot>
  ) : (
    <Navigate to="/login" state={{ from: pathname + search }} replace />
  );
}
