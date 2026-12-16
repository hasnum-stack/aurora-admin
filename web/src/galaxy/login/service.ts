import { isMock, request } from '@/services/client';
import { announceSessionChange } from '@/services/session-events';
import type { Role, User } from '@/stores/workspace';

export type Credentials = { username: string; password: string };
export async function login(input: Role | Credentials) {
  const session = await request<User>('login', {
    method: 'POST',
    json: typeof input === 'string' ? { role: input } : input,
  });
  if (!isMock) announceSessionChange();
  return session;
}
export const getSession = () => request<User>('session');
export async function logout() {
  await request<void>('logout', { method: 'POST' });
  if (!isMock) announceSessionChange();
}
