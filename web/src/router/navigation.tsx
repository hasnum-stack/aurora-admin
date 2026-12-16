import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  PartitionOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { lazy } from 'react';
import { can, type User } from '@/stores/workspace';

export type Navigation = {
  path: string;
  label: string;
  icon?: ReactNode;
  page?: ReactNode;
  children?: Navigation[];
  permission?: string;
};

const Dashboard = lazy(() => import('@/galaxy/dashboard'));
const List = lazy(() => import('@/galaxy/list'));
const Team = lazy(() => import('@/galaxy/team'));
const Activity = lazy(() => import('@/galaxy/activity'));
const AppCenter = lazy(() => import('@/galaxy/apps'));
const Audit = lazy(() => import('@/galaxy/audit'));
const Settings = lazy(() => import('@/galaxy/settings'));
const Departments = lazy(() => import('@/galaxy/org/departments'));
const Roles = lazy(() => import('@/galaxy/org/roles'));
const Users = lazy(() => import('@/galaxy/org/users'));
const Reports = lazy(() => import('@/galaxy/nested-demo/reports'));

export const navigation: Navigation[] = [
  {
    path: 'dashboard',
    permission: 'menu.dashboard',
    label: '运营概览',
    icon: <DashboardOutlined />,
    page: <Dashboard />,
  },
  {
    path: 'list',
    permission: 'menu.projects',
    label: '项目管理',
    icon: <FolderOpenOutlined />,
    page: <List />,
  },
  {
    path: 'team',
    permission: 'menu.team',
    label: '团队成员',
    icon: <TeamOutlined />,
    page: <Team />,
  },
  {
    path: 'activity',
    permission: 'menu.activity',
    label: '动态记录',
    icon: <AuditOutlined />,
    page: <Activity />,
  },
  {
    path: 'demo',
    permission: 'menu.reports',
    label: '多级路由',
    icon: <PartitionOutlined />,
    children: [
      {
        path: 'reports',
        label: '项目报表',
        children: [
          { path: 'delivery', label: '交付进度', page: <Reports mode="delivery" /> },
          { path: 'capacity', label: '团队分布', page: <Reports mode="capacity" /> },
        ],
      },
    ],
  },
  {
    path: 'org',
    label: '组织权限',
    icon: <ApartmentOutlined />,
    children: [
      {
        path: 'departments',
        label: '部门管理',
        icon: <ApartmentOutlined />,
        permission: 'menu.departments',
        page: <Departments />,
      },
      {
        path: 'roles',
        label: '角色管理',
        icon: <SafetyCertificateOutlined />,
        permission: 'menu.roles',
        page: <Roles />,
      },
      {
        path: 'users',
        label: '用户管理',
        icon: <UserOutlined />,
        permission: 'menu.users',
        page: <Users />,
      },
    ],
  },
  {
    path: 'audit',
    permission: 'audit.read',
    label: '操作审计',
    icon: <FileSearchOutlined />,
    page: <Audit />,
  },
  {
    path: 'settings',
    label: '系统设置',
    icon: <SettingOutlined />,
    page: <Settings />,
    permission: 'menu.settings',
  },
  {
    path: 'apps',
    label: '应用中心',
    icon: <AppstoreOutlined />,
    page: <AppCenter />,
  },
];

export function visibleNavigation(nodes: Navigation[], user: User | null): Navigation[] {
  return nodes.flatMap((node) => {
    if (node.permission && !can(user, node.permission)) return [];
    if (!node.children) return [node];
    const children = visibleNavigation(node.children, user);
    return children.length ? [{ ...node, children }] : [];
  });
}

export function firstPage(nodes: Navigation[], parent = ''): string | undefined {
  for (const node of nodes) {
    const path = `${parent}/${node.path}`;
    const page = node.children ? firstPage(node.children, path) : path;
    if (page) return page;
  }
}

// Returning after login is useful only if this account can actually open that page.
export function isVisiblePage(nodes: Navigation[], path: string, parent = ''): boolean {
  return nodes.some((node) => {
    const current = `${parent}/${node.path}`;
    return node.children ? isVisiblePage(node.children, path, current) : current === path;
  });
}
