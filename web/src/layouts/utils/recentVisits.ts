// On-device navigation history intentionally retains only permitted static route
// names and paths. No records, query parameters or sensitive field values.
export type RecentVisit = { path: string; label: string; visitedAt: string };
export type HistoryMode = 'mock' | 'api';
const key = (mode: HistoryMode, userId: number) => `aurora-recent-visits-v1:${mode}:${userId}`;
export function readRecentVisits(mode: HistoryMode, userId: number): RecentVisit[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key(mode, userId)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (item): item is RecentVisit =>
          item &&
          typeof item.path === 'string' &&
          /^\/[a-z-]+(?:\/[a-z-]+)*$/.test(item.path) &&
          typeof item.label === 'string' &&
          typeof item.visitedAt === 'string' &&
          Number.isFinite(Date.parse(item.visitedAt)),
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}
export function recordRecentVisit(mode: HistoryMode, userId: number, path: string, label: string) {
  if (
    !/^\/[a-z-]+(?:\/[a-z-]+)*$/.test(path) ||
    ['/workbench', '/personal-center', '/login'].includes(path)
  )
    return;
  try {
    const next = [
      { path, label, visitedAt: new Date().toISOString() },
      ...readRecentVisits(mode, userId).filter((item) => item.path !== path),
    ].slice(0, 20);
    localStorage.setItem(key(mode, userId), JSON.stringify(next));
  } catch {
    // Restricted browsers can navigate normally without history.
  }
}
