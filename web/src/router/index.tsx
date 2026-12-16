import { Button, Result } from 'antd';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  createHashRouter,
  Link,
  Navigate,
  Outlet,
  type RouteObject,
  useLocation,
} from 'react-router';
import { AppearanceProvider } from '@/appearance/AppearanceProvider';
import { Loading } from '@/components/Shared';
import { AppCatalogProvider } from '@/galaxy/apps/CatalogProvider';
import { getSession } from '@/galaxy/login/service';
import WorkspaceLayout from '@/layouts';
import { isMock } from '@/services/client';
import { observeSession } from '@/services/session-events';
import { can, useWorkspace } from '@/stores/workspace';
import { HttpError } from '@/utils/request';
import { firstPage, type Navigation, navigation, visibleNavigation } from './navigation';

const AppRecords = lazy(() => import('@/galaxy/apps/Records'));
const AppDesigner = lazy(() => import('@/galaxy/apps/Designer'));
const Login = lazy(() => import('@/galaxy/login'));

function RequireSession() {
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
    <AppearanceProvider owner={user.id}>
      <AppCatalogProvider key={user.id}>
        <WorkspaceLayout />
      </AppCatalogProvider>
    </AppearanceProvider>
  ) : (
    <Navigate to="/login" state={{ from: pathname + search }} replace />
  );
}

function AccessDenied() {
  return (
    <Result
      status="403"
      title="没有访问权限"
      subTitle="当前角色没有此菜单权限。"
      extra={<Link to="/">返回工作空间</Link>}
    />
  );
}

function MenuAccess({ permission }: { permission: string }) {
  const allowed = useWorkspace((s) => can(s.user, permission));
  return allowed ? <Outlet /> : <AccessDenied />;
}

function Landing({ items = navigation, parent = '' }: { items?: Navigation[]; parent?: string }) {
  const user = useWorkspace((s) => s.user);
  const path = firstPage(visibleNavigation(items, user), parent);
  return path ? <Navigate to={path} replace /> : <AccessDenied />;
}

function makeRoutes(items: Navigation[], parent = ''): RouteObject[] {
  return items.map(({ path, label, page, children, permission }) => {
    const current = `${parent}/${path}`;
    const route: RouteObject = { path, handle: label };
    if (children?.length) {
      route.children = [
        { index: true, element: <Landing items={children} parent={current} /> },
        ...makeRoutes(children, current),
      ];
      if (permission) route.element = <MenuAccess permission={permission} />;
    } else if (permission) {
      route.element = <MenuAccess permission={permission} />;
      route.children = [{ index: true, element: page }];
    } else route.element = page;
    return route;
  });
}
function RouteError() {
  return (
    <Result
      status="error"
      title="页面加载失败"
      subTitle="请检查网络，或刷新后重试。"
      extra={
        <Button type="primary" onClick={() => window.location.reload()}>
          刷新页面
        </Button>
      }
    />
  );
}

export const router = createHashRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        path: 'login',
        element: (
          <AppearanceProvider owner={null}>
            <Suspense fallback={<Loading />}>
              <Login />
            </Suspense>
          </AppearanceProvider>
        ),
      },
      {
        path: '/',
        element: <RequireSession />,
        children: [
          { index: true, element: <Landing /> },
          ...makeRoutes(navigation),
          { path: 'apps/:appId', element: <AppRecords /> },
          { path: 'apps/:appId/design', element: <AppDesigner /> },
          {
            path: '*',
            handle: '未找到页面',
            element: (
              <Result status="404" title="页面不存在" extra={<Link to="/">返回工作空间</Link>} />
            ),
          },
        ],
      },
    ],
  },
]);
