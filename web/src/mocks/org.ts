import type { Department, OrgRole, OrgUser, Permission } from '@/galaxy/org/types';
import type { Role, User } from '@/stores/workspace';

export const mockDepartments: Department[] = [
  { id: 1, parentId: null, name: 'AURORA 工作空间', position: 0 },
  { id: 2, parentId: 1, name: '前端研发', position: 1 },
  { id: 3, parentId: 1, name: '产品设计', position: 2 },
  { id: 4, parentId: 1, name: '数据平台', position: 3 },
  { id: 5, parentId: 1, name: '业务研发', position: 4 },
];

export const mockPermissions: Permission[] = [
  {
    code: 'menu.dashboard',
    title: '运营概览',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.projects',
    title: '项目管理',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.team',
    title: '团队成员',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.activity',
    title: '动态记录',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.reports',
    title: '多级路由',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.settings',
    title: '系统设置',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.departments',
    title: '部门管理',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.roles',
    title: '角色管理',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'menu.users',
    title: '用户管理',
    category: 'menu',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'projects.read',
    title: '查看项目与统计',
    category: 'action',
    scoped: true,
    adminOnly: false,
  },
  {
    code: 'projects.create',
    title: '新建项目',
    category: 'action',
    scoped: true,
    adminOnly: false,
  },
  {
    code: 'projects.update',
    title: '编辑项目',
    category: 'action',
    scoped: true,
    adminOnly: false,
  },
  {
    code: 'projects.delete',
    title: '删除项目',
    category: 'action',
    scoped: true,
    adminOnly: false,
  },
  {
    code: 'projects.export',
    title: '导出项目',
    category: 'action',
    scoped: true,
    adminOnly: false,
  },
  {
    code: 'team.read',
    title: '读取团队成员',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'activity.read',
    title: '查看项目动态',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'audit.read',
    title: '查看全企业操作审计',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'departments.read',
    title: '读取部门',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'departments.create',
    title: '新建部门',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'departments.update',
    title: '编辑与排序部门',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'departments.delete',
    title: '删除部门',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'roles.read',
    title: '读取角色及权限',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'roles.create',
    title: '新建角色',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'roles.update',
    title: '编辑角色权限',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'roles.delete',
    title: '删除角色',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'users.read',
    title: '读取用户',
    category: 'action',
    scoped: false,
    adminOnly: false,
  },
  {
    code: 'users.create',
    title: '新建用户',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
  {
    code: 'users.update',
    title: '编辑用户和分配角色',
    category: 'action',
    scoped: false,
    adminOnly: true,
  },
];

const viewerCodes = [
  'menu.dashboard',
  'menu.projects',
  'menu.team',
  'menu.activity',
  'menu.reports',
  'projects.read',
  'team.read',
  'activity.read',
];

export function mockPrincipal(role: Role): User {
  const admin = role === 'admin';
  return {
    id: admin ? 7 : 8,
    name: admin ? 'Hasnum' : '访客',
    username: role,
    permissions: admin
      ? mockPermissions.filter((p) => !p.adminOnly).map((p) => p.code)
      : viewerCodes,
    securityAdmin: admin,
  };
}
export const mockRoles: OrgRole[] = [
  {
    id: 1,
    name: '系统管理员',
    note: '管理项目及查看组织示例',
    protected: true,
    grants: mockPrincipal('admin').permissions.map((code) => ({
      code,
      scope: 'all',
      departmentIds: [],
    })),
  },
  {
    id: 2,
    name: '演示访客',
    note: '只能查看数据',
    protected: true,
    grants: viewerCodes.map((code) => ({ code, scope: 'all', departmentIds: [] })),
  },
];
export const mockUsers: OrgUser[] = [
  {
    id: 7,
    username: 'admin',
    name: '演示管理员',
    departmentId: 1,
    enabled: true,
    hasPassword: false,
    roleIds: [1],
  },
  {
    id: 8,
    username: 'viewer',
    name: '演示访客',
    departmentId: 1,
    enabled: true,
    hasPassword: false,
    roleIds: [2],
  },
  {
    id: 1,
    username: 'member-1',
    name: '林晓',
    departmentId: 2,
    enabled: true,
    hasPassword: false,
    roleIds: [],
  },
];
