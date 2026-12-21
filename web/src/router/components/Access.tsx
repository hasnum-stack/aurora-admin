import { Result } from 'antd';
import { Link, Navigate, Outlet } from 'react-router';
import { can, useWorkspace } from '@/store';
import { navigation } from '../navigation';
import type { Navigation } from '../types';
import { firstPage, visibleNavigation } from '../utils/navigation';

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

export function MenuAccess({ permission }: { permission: string }) {
  const allowed = useWorkspace((s) => can(s.user, permission));
  return allowed ? <Outlet /> : <AccessDenied />;
}

export function Landing({
  items = navigation,
  parent = '',
}: {
  items?: Navigation[];
  parent?: string;
}) {
  const user = useWorkspace((s) => s.user);
  const path = firstPage(visibleNavigation(items, user), parent);
  return path ? <Navigate to={path} replace /> : <AccessDenied />;
}
