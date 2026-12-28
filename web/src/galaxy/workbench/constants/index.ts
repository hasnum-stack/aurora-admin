import {
  AppstoreOutlined,
  AuditOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  SettingOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { can, type User } from '@/store';

const shortcuts = [
  {
    key: 'list',
    label: '项目管理',
    detail: '查看项目进度',
    icon: FolderOpenOutlined,
    permission: 'menu.projects',
    color: 'var(--primary)',
  },
  {
    key: 'apps',
    label: '应用中心',
    detail: '管理业务表单',
    icon: AppstoreOutlined,
    color: '#0d9488',
  },
  {
    key: 'team',
    label: '团队成员',
    detail: '查看组织成员',
    icon: TeamOutlined,
    permission: 'menu.team',
    color: '#805bdd',
  },
  {
    key: 'dashboard',
    label: '运营概览',
    detail: '查看业务指标',
    icon: DashboardOutlined,
    permission: 'menu.dashboard',
    color: '#c58328',
  },
  {
    key: 'activity',
    label: '动态记录',
    detail: '查看工作动态',
    icon: AuditOutlined,
    permission: 'menu.activity',
    color: 'var(--primary)',
  },
  {
    key: 'audit',
    label: '操作审计',
    detail: '查看审计日志',
    icon: FileSearchOutlined,
    permission: 'audit.read',
    color: '#0d9488',
  },
  {
    key: 'settings',
    label: '系统设置',
    detail: '管理系统配置',
    icon: SettingOutlined,
    permission: 'menu.settings',
    color: '#805bdd',
  },
];
export const defaultShortcuts = ['list', 'apps', 'team', 'dashboard'];
export const availableShortcuts = (user: User) =>
  shortcuts.filter((item) => !item.permission || can(user, item.permission));
