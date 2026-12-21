import type { statuses } from '../constants/index.ts';

export type Status = (typeof statuses)[number];
export type Project = {
  id: string;
  code: string;
  color: string;
  name: string;
  owner: string;
  ownerId: number;
  departmentId: number;
  team: string;
  status: Status;
  progress: number;
  deadline: string;
};
export type ProjectInput = Omit<Project, 'id' | 'code' | 'color'>;
export type ProjectQuery = { q?: string; status?: Status; team?: string; departmentId?: number };
