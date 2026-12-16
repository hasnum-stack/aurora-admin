import {
  AuditOutlined,
  DashboardOutlined,
  FolderOpenOutlined,
  PartitionOutlined,
  SettingOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { lazy } from 'react';

export type Navigation = {
  path: string;
  label: string;
  icon?: ReactNode;
  page?: ReactNode;
  children?: Navigation[];
  adminOnly?: boolean;
};

const Dashboard = lazy(() => import('@/galaxy/dashboard'));
const List = lazy(() => import('@/galaxy/list'));
const Team = lazy(() => import('@/galaxy/team'));
const Activity = lazy(() => import('@/galaxy/activity'));
const Settings = lazy(() => import('@/galaxy/settings'));
const Reports = lazy(() => import('@/galaxy/nested-demo/reports'));

export const navigation: Navigation[] = [
  { path: 'dashboard', label: '运营概览', icon: <DashboardOutlined />, page: <Dashboard /> },
  { path: 'list', label: '项目管理', icon: <FolderOpenOutlined />, page: <List /> },
  { path: 'team', label: '团队成员', icon: <TeamOutlined />, page: <Team /> },
  { path: 'activity', label: '动态记录', icon: <AuditOutlined />, page: <Activity /> },
  {
    path: 'demo',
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
    path: 'settings',
    label: '系统设置',
    icon: <SettingOutlined />,
    page: <Settings />,
    adminOnly: true,
  },
];
