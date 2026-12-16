import { request } from '@/services/client';
export type Member = {
  name: string;
  role: string;
  team: string;
  color: string;
  email: string;
  status: string;
};
export const getTeam = () => request<Member[]>('team');
