export type Department = { id: number; parentId: number | null; name: string; position: number };
export type DepartmentInput = Omit<Department, 'id'>;
export type Permission = {
  code: string;
  title: string;
  category: 'menu' | 'action';
  scoped: boolean;
  adminOnly: boolean;
};
export const scopes = {
  all: '全部数据',
  department_tree: '本部门及下属',
  department: '仅本部门',
  own: '仅本人记录',
  custom: '指定部门',
} as const;
export type Scope = keyof typeof scopes;
export type Grant = { code: string; scope: Scope; departmentIds: number[] };
export type OrgRole = {
  id: number;
  name: string;
  note: string;
  protected: boolean;
  grants: Grant[];
};
export type RoleInput = Pick<OrgRole, 'name' | 'note' | 'grants'>;
export type OrgUser = {
  id: number;
  username: string;
  name: string;
  departmentId: number;
  enabled: boolean;
  hasPassword: boolean;
  roleIds: number[];
};
export type UserInput = Omit<OrgUser, 'id' | 'hasPassword'> & { password?: string };
