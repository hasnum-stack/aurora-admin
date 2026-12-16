import { diffSnapshots } from '@/galaxy/audit/diff';
import type { AuditAction, AuditLog, AuditPage, Snapshot } from '@/galaxy/audit/types';
import type { Project } from '@/galaxy/list/types';

const key = 'aurora-mock-audit-v1';
const admin = { actorId: 7, actorName: '演示管理员' };

function seed(): AuditLog[] {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const current = now.getTime();
  const todayAt = (part: number) => new Date(midnight + (current - midnight) * part).toISOString();
  const earlierAt = (days: number) => new Date(current - days * 86_400_000).toISOString();
  const roles = {
    name: '交付主管',
    grants: [{ code: 'projects.read', scope: 'department_tree', departmentIds: [] }],
  };
  const ongoing = { name: '示例客户门户', status: '进行中', progress: 45, owner: '演示成员' };
  const notable: AuditLog[] = [
    {
      ...admin,
      id: 35,
      module: 'roles',
      action: 'update',
      targetType: 'role',
      targetId: '3',
      targetName: '交付主管',
      occurredAt: todayAt(0.9),
      result: 'success',
      message: '调整项目查看范围并授予审计权限',
      before: roles,
      after: {
        ...roles,
        grants: [
          { code: 'projects.read', scope: 'all', departmentIds: [] },
          { code: 'audit.read', scope: 'all', departmentIds: [] },
        ],
      },
    },
    {
      ...admin,
      id: 34,
      module: 'projects',
      action: 'update',
      targetType: 'project',
      targetId: 'demo-1',
      targetName: '示例客户门户',
      occurredAt: todayAt(0.65),
      result: 'success',
      message: '更新项目完成进度',
      before: ongoing,
      after: { ...ongoing, progress: 70 },
    },
    {
      ...admin,
      id: 33,
      module: 'departments',
      action: 'delete',
      targetType: 'department',
      targetId: '2',
      targetName: '前端研发',
      occurredAt: todayAt(0.4),
      result: 'failure',
      message: '部门仍有成员，未删除',
      before: null,
      after: null,
    },
    {
      ...admin,
      id: 32,
      module: 'users',
      action: 'disable',
      targetType: 'user',
      targetId: '12',
      targetName: '演示成员',
      occurredAt: todayAt(0.2),
      result: 'success',
      message: '停用演示成员账号',
      before: { name: '演示成员', enabled: true },
      after: { name: '演示成员', enabled: false },
    },
  ];
  const historical: AuditLog[] = Array.from({ length: 31 }, (_, i) => {
    const name = ['集成验证', '自助报表', '流程引擎', '运营看板'][i % 4];
    const creating = i % 3 === 0;
    return {
      ...admin,
      id: 31 - i,
      module: 'projects',
      action: creating ? 'create' : 'update',
      targetType: 'project',
      targetId: `sample-${i + 1}`,
      targetName: `示例${name}`,
      occurredAt: earlierAt(1 + Math.floor(i / 3)),
      result: 'success',
      message: creating ? '创建示例项目' : '更新项目进度',
      before: creating ? null : { progress: 30 },
      after: creating
        ? { name: `示例${name}`, status: '待启动', progress: 0 }
        : { progress: 40 + i },
    };
  });
  return [...notable, ...historical];
}

function read() {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(raw) ? (raw as AuditLog[]) : memory;
  } catch {
    return memory;
  }
}

let memory = seed();

function snapshot(project?: Project): Snapshot | null {
  if (!project) return null;
  const { name, code, ownerId, owner, departmentId, team, status, progress, deadline } = project;
  return { name, code, ownerId, owner, departmentId, team, status, progress, deadline };
}

export function appendProjectAudit(action: AuditAction, before?: Project, after?: Project) {
  const target = after ?? before;
  if (!target) return;
  const logs = read();
  const newLog: AuditLog = {
    ...admin,
    id: Math.max(0, ...logs.map(({ id }) => id)) + 1,
    module: 'projects',
    action,
    targetType: 'project',
    targetId: target.id,
    targetName: target.name,
    result: 'success',
    message: `${action === 'create' ? '创建' : action === 'delete' ? '删除' : '更新'}项目记录`,
    occurredAt: new Date().toISOString(),
    before: snapshot(before),
    after: snapshot(after),
  };
  memory = [newLog, ...logs].slice(0, 300);
  try {
    localStorage.setItem(key, JSON.stringify(memory));
  } catch {
    // Private browsing still supports the in-memory example.
  }
}

export function queryMockAudit(params: URLSearchParams): AuditPage {
  const keyword = params.get('keyword')?.trim().toLowerCase();
  const from = Date.parse(params.get('from') ?? '');
  const to = Date.parse(params.get('to') ?? '');
  const midnight = Date.parse(params.get('todayStart') ?? '');
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(params.get('pageSize')) || 20)));
  const all = read();
  const today = all.filter((item) => {
    const time = Date.parse(item.occurredAt);
    return time >= midnight && time <= Date.now();
  });
  const rows = all
    .filter((item) => {
      const time = Date.parse(item.occurredAt);
      return (
        (!keyword ||
          [item.actorName, item.targetName, item.targetId].some((value) =>
            value.toLowerCase().includes(keyword),
          )) &&
        (Number.isNaN(from) || time >= from) &&
        (Number.isNaN(to) || time < to) &&
        (['module', 'action', 'result'] as const).every(
          (k) => !params.has(k) || item[k] === params.get(k),
        )
      );
    })
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id - a.id);
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
    page,
    pageSize,
    stats: {
      today: today.length,
      failed: today.filter(({ result }) => result === 'failure').length,
      permissionChanges: today.filter((log) => {
        if (log.result !== 'success' || (log.module !== 'roles' && log.module !== 'users'))
          return false;
        const { permissionChanges, roleChanges } = diffSnapshots(log.before, log.after);
        return permissionChanges.length > 0 || roleChanges.length > 0;
      }).length,
    },
  };
}
