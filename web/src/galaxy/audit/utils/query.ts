import dayjs from 'dayjs';
import type { AuditFilters, AuditQuery } from '../../../audit/types/index.ts';

export function createAuditQuery(
  filters: AuditFilters,
  page: number,
  pageSize: number,
  now = dayjs(),
): AuditQuery {
  const [from, to] = filters.range ?? [];
  return {
    keyword: filters.keyword?.trim() || undefined,
    module: filters.module,
    action: filters.action,
    result: filters.result,
    from: from?.startOf('day').toISOString(),
    to: to?.startOf('day').add(1, 'day').toISOString(),
    todayStart: now.startOf('day').toISOString(),
    page,
    pageSize,
  };
}
