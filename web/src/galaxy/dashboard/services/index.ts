import { request } from '@/services/client';
import type { TrendPoint } from '../types';
export const getTrend = (days: number) => request<TrendPoint[]>('trend', { query: { days } });
