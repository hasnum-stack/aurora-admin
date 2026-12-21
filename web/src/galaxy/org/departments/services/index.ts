import { request } from '@/services/client';
import type { Department, DepartmentInput } from '../../../../organization/types';

export const getDepartments = () => request<Department[]>('departments');
export function saveDepartment(input: DepartmentInput, id?: number) {
  return request<Department>(id ? `departments/${id}` : 'departments', {
    method: id ? 'PUT' : 'POST',
    json: input,
  });
}
export function deleteDepartment(id: number) {
  return request<void>(`departments/${id}`, { method: 'DELETE' });
}
