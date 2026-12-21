import { request } from '@/services/client';
import type { Member } from '../types';
export const getTeam = () => request<Member[]>('team');
