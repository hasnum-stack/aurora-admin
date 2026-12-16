import { request } from '@/services/client';
export type TrendPoint = { date: string; created: number; completed: number };
export const getTrend = (days: number) => request<TrendPoint[]>('trend', { query: { days } });
