import type { Dayjs } from 'dayjs';

export const moduleLabels = {
  projects: '项目管理',
  departments: '部门管理',
  users: '用户管理',
  roles: '角色管理',
  apps: '应用管理',
  app_menu: '应用菜单',
  app_records: '表单数据',
} as const;

export const actionLabels = {
  create: '新建',
  update: '修改',
  delete: '删除',
  disable: '停用',
  enable: '启用',
  publish: '发布',
  grant: '授权',
} as const;

export const resultLabels = { success: '成功', failure: '失败' } as const;

export type AuditModule = keyof typeof moduleLabels;
export type AuditAction = keyof typeof actionLabels;
export type AuditResult = keyof typeof resultLabels;
export type Snapshot = Record<string, unknown>;
export type AuditFilters = {
  keyword?: string;
  module?: AuditModule;
  action?: AuditAction;
  result?: AuditResult;
  range?: [Dayjs | null, Dayjs | null] | null;
};

export type AuditQuery = Omit<AuditFilters, 'range'> & {
  from?: string;
  to?: string;
  todayStart: string;
  page: number;
  pageSize: number;
};

export type AuditLog = {
  id: number;
  actorId: number | null;
  actorName: string;
  module: string;
  action: string;
  targetType: string;
  targetId: string;
  targetName: string;
  result: string;
  occurredAt: string;
  before: Snapshot | null;
  after: Snapshot | null;
  message: string;
};

export type AuditStats = {
  today: number;
  failed: number;
  permissionChanges: number;
};

export type AuditPage = {
  items: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  stats: AuditStats;
};
