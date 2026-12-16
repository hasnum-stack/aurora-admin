import { request } from '@/services/client';
import type { OrgRole, Permission, RoleInput } from '../types';

export const getRoles = () => request<OrgRole[]>('roles');
export function saveRole(input: RoleInput, id?: number) {
  return request<OrgRole>(id ? `roles/${id}` : 'roles', {
    method: id ? 'PUT' : 'POST',
    json: input,
  });
}
export const getPermissions = () => request<Permission[]>('permissions');
export const deleteRole = (id: number) => request<void>(`roles/${id}`, { method: 'DELETE' });
