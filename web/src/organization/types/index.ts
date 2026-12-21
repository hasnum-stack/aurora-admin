export type Department = { id: number; parentId: number | null; name: string; position: number };
export type DepartmentInput = Omit<Department, 'id'>;
export type Permission = {
  code: string;
  title: string;
  category: 'menu' | 'action';
  scoped: boolean;
  adminOnly: boolean;
};

import type { scopes } from '../constants/index.ts';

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

export type Member = {
  id: number;
  departmentId: number;
  name: string;
  role: string;
  team: string;
  color: string;
  email: string;
  status: string;
};
