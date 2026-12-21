import type { Dayjs } from 'dayjs';

import type { actionLabels, moduleLabels, resultLabels } from '../constants/index.ts';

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
