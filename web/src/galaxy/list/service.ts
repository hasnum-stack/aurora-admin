import type { Department } from '@/galaxy/org/types';
import type { Member } from '@/galaxy/team/service';
import { request } from '@/services/client';
import type { Project, ProjectInput, ProjectQuery } from './types';

export function getProjects(query: ProjectQuery = {}) {
  return request<Project[]>('projects', { query });
}
export function saveProject(input: ProjectInput, id?: string) {
  return request<Project>(id ? `projects/${encodeURIComponent(id)}` : 'projects', {
    method: id ? 'PUT' : 'POST',
    json: input,
  });
}
export function removeProject(id: string) {
  return request<void>(`projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export function resetProjects() {
  return request<void>('projects/reset', { method: 'POST' });
}

export const getProjectOptions = () =>
  request<{ members: Member[]; departments: Department[] }>('projects/options');
export const getExportProjects = (query: ProjectQuery) =>
  request<Project[]>('projects/export', { query });
