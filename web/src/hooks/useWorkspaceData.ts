import { useRequest } from 'ahooks';
import { getProjectOptions, getProjects } from '@/galaxy/list/service';
import type { ProjectQuery } from '@/galaxy/list/types';

export function useWorkspaceData({ q, status, team, departmentId }: ProjectQuery = {}) {
  const projects = useRequest(() => getProjects({ q, status, team, departmentId }), {
    refreshDeps: [q, status, team, departmentId],
  });
  const options = useRequest(getProjectOptions);
  return {
    projects: projects.data ?? [],
    members: options.data?.members ?? [],
    departments: options.data?.departments ?? [],
    loading: projects.loading || options.loading,
    error: projects.error || options.error,
    refresh: projects.refresh,
    retry() {
      projects.refresh();
      options.refresh();
    },
  };
}
