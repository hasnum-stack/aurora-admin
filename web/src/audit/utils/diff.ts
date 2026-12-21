import type { Snapshot } from '../types/index.ts';

export const fieldLabels: Record<string, string> = {
  name: '名称',
  code: '编号',
  ownerId: '负责人 ID',
  owner: '负责人',
  departmentId: '所属部门 ID',
  team: '所属部门',
  status: '项目状态',
  progress: '完成进度',
  deadline: '截止日期',
  parentId: '上级部门 ID',
  position: '排序',
  enabled: '账号状态',
  roleIds: '分配角色',
  grants: '授权详情',
  version: '表单版本',
  revision: '修订号',
  fieldCount: '字段数',
  readRoleIds: '只读角色 ID',
  writeRoleIds: '填写角色 ID',
  nodeCount: '菜单节点数',
  appId: '应用 ID',
};

const permissionTitles: Record<string, string> = {
  'audit.read': '查看全企业操作审计',
  'menu.dashboard': '运营概览',
  'menu.projects': '项目管理',
  'menu.team': '团队成员',
  'menu.activity': '动态记录',
  'menu.reports': '多级路由',
  'menu.departments': '部门管理',
  'menu.roles': '角色管理',
  'menu.users': '用户管理',
  'menu.settings': '系统设置',
  'projects.read': '查看项目与统计',
  'projects.create': '新建项目',
  'projects.update': '编辑项目',
  'projects.delete': '删除项目',
  'projects.export': '导出项目',
  'team.read': '读取团队成员',
  'activity.read': '查看项目动态',
  'departments.read': '读取部门',
  'departments.create': '新建部门',
  'departments.update': '编辑与排序部门',
  'departments.delete': '删除部门',
  'roles.read': '读取角色及权限',
  'roles.create': '新建角色',
  'roles.update': '编辑角色权限',
  'roles.delete': '删除角色',
  'users.read': '读取用户',
  'users.create': '新建用户',
  'users.update': '编辑用户和分配角色',
};

const scopeLabels = {
  all: '全部数据',
  department_tree: '本部门及下级',
  department: '本部门',
  own: '本人记录',
  custom: '指定部门',
};

export function labelFor<T extends string>(labels: Record<T, string>, value: string) {
  return Object.hasOwn(labels, value) ? labels[value as T] : value || '未知';
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function jsonEqual(before: unknown, after: unknown): boolean {
  if (Object.is(before, after)) return true;
  if (Array.isArray(before) && Array.isArray(after))
    return before.length === after.length && before.every((value, i) => jsonEqual(value, after[i]));
  if (object(before) && object(after)) {
    const keys = Object.keys(before);
    return (
      keys.length === Object.keys(after).length &&
      keys.every((key) => Object.hasOwn(after, key) && jsonEqual(before[key], after[key]))
    );
  }
  return false;
}

function members(value: unknown): string[] | null {
  return value == null
    ? []
    : Array.isArray(value) &&
        value.every((x: unknown) => typeof x === 'number' || typeof x === 'string')
      ? Array.from(new Set(value.map(String))).sort()
      : null;
}

function grants(value: unknown): Map<string, string> | null {
  if (value == null) return new Map();
  if (!Array.isArray(value)) return null;
  const items = new Map<string, string>();
  for (const item of value as unknown[]) {
    if (!object(item) || typeof item.code !== 'string') return null;
    const ids = members(item.departmentIds);
    const scope = typeof item.scope === 'string' ? labelFor(scopeLabels, item.scope) : '';
    items.set(
      item.code,
      scope && ids?.length ? `${scope} · ${ids.map((x) => `#${x}`).join('、')}` : scope,
    );
  }
  return items;
}

export type SetChange = {
  name: string;
  code?: string;
  before?: string;
  after?: string;
  kind: 'added' | 'removed' | 'changed';
};

function compareGrants(before: unknown, after: unknown) {
  const a = grants(before);
  const b = grants(after);
  if (!a || !b) return null;
  return [...new Set([...a.keys(), ...b.keys()])].flatMap((code): SetChange[] => {
    const before = a.get(code);
    const after = b.get(code);
    if (before === after) return [];
    const kind = before === undefined ? 'added' : after === undefined ? 'removed' : 'changed';
    return [{ code, before, after, kind, name: labelFor(permissionTitles, code) }];
  });
}

function compareRoles(before: unknown, after: unknown) {
  const a = members(before);
  const b = members(after);
  if (!a || !b) return null;
  return [...new Set([...a, ...b])].flatMap((id): SetChange[] => {
    if (a.includes(id) === b.includes(id)) return [];
    return [{ name: `角色 #${id}`, kind: b.includes(id) ? 'added' : 'removed' }];
  });
}

export function diffSnapshots(before: Snapshot | null, after: Snapshot | null) {
  const a = before ?? {};
  const b = after ?? {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const permissionChanges = compareGrants(a.grants, b.grants);
  const roleChanges = compareRoles(a.roleIds, b.roleIds);
  const fields = keys.flatMap((key) => {
    if (key === 'grants' && permissionChanges !== null) return [];
    if (key === 'roleIds' && roleChanges !== null) return [];
    if (before && after && jsonEqual(a[key], b[key])) return [];
    return [{ key, label: labelFor(fieldLabels, key), before: a[key], after: b[key] }];
  });
  return {
    fields,
    permissionChanges: permissionChanges ?? [],
    roleChanges: roleChanges ?? [],
  };
}

export function displayValue(key: string, value: unknown): string {
  if (value == null || value === '') return '—';
  if (key === 'enabled' && typeof value === 'boolean') return value ? '启用' : '停用';
  if (key === 'progress' && typeof value === 'number') return `${value}%`;
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
