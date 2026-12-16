import { request } from '@/services/client';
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
export const getTeam = () => request<Member[]>('team');
