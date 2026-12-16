import { Button, Result } from 'antd';
import { lazy, Suspense } from 'react';
import {
  createHashRouter,
  Link,
  Navigate,
  Outlet,
  type RouteObject,
  useLocation,
} from 'react-router';
import { Loading } from '@/components/Shared';
import WorkspaceLayout from '@/layouts';
import { useWorkspace } from '@/stores/workspace';
import { type Navigation, navigation } from './navigation';

const Login = lazy(() => import('@/galaxy/login'));

function RequireSession() {
  const user = useWorkspace((s) => s.user);
  const { pathname, search } = useLocation();
  return user ? (
    <WorkspaceLayout />
  ) : (
    <Navigate to="/login" state={{ from: pathname + search }} replace />
  );
}

function AdminOnly() {
  const admin = useWorkspace((s) => s.user?.role === 'admin');
  return admin ? (
    <Outlet />
  ) : (
    <Result
      status="403"
      title="没有访问权限"
      subTitle="请切换到管理员身份。"
      extra={<Link to="/dashboard">返回概览</Link>}
    />
  );
}

function makeRoutes(items: Navigation[]): RouteObject[] {
  return items.map(({ path, label, page, children, adminOnly }) => {
    const route: RouteObject = { path, handle: label };
    if (children?.length) {
      route.children = [
        { index: true, element: <Navigate to={children[0].path} replace /> },
        ...makeRoutes(children),
      ];
    } else if (adminOnly) {
      route.element = <AdminOnly />;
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
          <Suspense fallback={<Loading />}>
            <Login />
          </Suspense>
        ),
      },
      {
        path: '/',
        element: <RequireSession />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          ...makeRoutes(navigation),
          {
            path: '*',
            handle: '未找到页面',
            element: (
              <Result
                status="404"
                title="页面不存在"
                extra={<Link to="/dashboard">返回概览</Link>}
              />
            ),
          },
        ],
      },
    ],
  },
]);
