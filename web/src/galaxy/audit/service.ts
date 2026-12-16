import { request } from '@/services/client';
import type { AuditPage, AuditQuery } from './types';

export const getAuditLogs = (query: AuditQuery, signal: AbortSignal) =>
  request<AuditPage>('audit-logs', { query, signal, cache: 'no-store' });
