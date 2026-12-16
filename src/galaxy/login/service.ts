import { request } from '@/services/client';
import type { Role, User } from '@/stores/workspace';

export const login = (role: Role) => request<User>('login', { method: 'POST', json: { role } });
export const logout = () => request<void>('logout', { method: 'POST' });
