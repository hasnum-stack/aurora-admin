import { Result } from 'antd';
import { lazy, Suspense } from 'react';
import { createHashRouter, Link } from 'react-router';
import { AppearanceRoot } from '@/appearance';
import { Loading } from '@/components/Loading';
import { Landing } from './components/Access';
import { RequireSession } from './components/RequireSession';
import { RouteError } from './components/RouteError';
import { navigation } from './navigation';
import { makeRoutes } from './utils/routes';

const PersonalCenter = lazy(() => import('@/galaxy/personal-center'));
const AppRecords = lazy(() => import('@/galaxy/app-center/records'));
const AppDesigner = lazy(() => import('@/galaxy/app-center/designer'));
const Login = lazy(() => import('@/galaxy/login'));

export const router = createHashRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        path: 'login',
        element: (
          <AppearanceRoot owner={null}>
            <Suspense fallback={<Loading />}>
              <Login />
            </Suspense>
          </AppearanceRoot>
        ),
      },
      {
        path: '/',
        element: <RequireSession />,
        children: [
          { index: true, element: <Landing /> },
          ...makeRoutes(navigation),
          { path: 'personal-center', handle: '个人中心', element: <PersonalCenter /> },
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
