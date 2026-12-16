import { useRequest } from 'ahooks';
import { getProjects } from '@/galaxy/list/service';
import type { ProjectQuery } from '@/galaxy/list/types';
import { getTeam } from '@/galaxy/team/service';

export function useWorkspaceData({ q, status, team }: ProjectQuery = {}) {
  const projects = useRequest(() => getProjects({ q, status, team }), {
    refreshDeps: [q, status, team],
  });
  const members = useRequest(getTeam);
  return {
    projects: projects.data ?? [],
    members: members.data ?? [],
    loading: projects.loading || members.loading,
    error: projects.error || members.error,
    refresh: projects.refresh,
    retry() {
      projects.refresh();
      members.refresh();
    },
  };
}
