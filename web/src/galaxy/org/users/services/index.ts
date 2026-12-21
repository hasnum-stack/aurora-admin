import { request } from '@/services/client';
import type { OrgUser, UserInput } from '../../../../organization/types';

export const getUsers = () => request<OrgUser[]>('users');
export function saveUser(input: UserInput, id?: number) {
  return request<OrgUser>(id ? `users/${id}` : 'users', {
    method: id ? 'PUT' : 'POST',
    json: input,
  });
}
