import { request } from '@/services/client';
import type { AuditPage, AuditQuery } from '../../../audit/types';

export const getAuditLogs = (query: AuditQuery, signal: AbortSignal) =>
  request<AuditPage>('audit-logs', { query, signal, cache: 'no-store' });
