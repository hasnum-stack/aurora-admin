import { request } from '@/services/client';

type Activity = { name: string; action: string; color: string; time: string };
export const getActivity = () => request<Activity[]>('activity');
