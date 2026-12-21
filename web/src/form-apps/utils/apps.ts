import type { FormApp } from '../types/index.ts';

export const appPath = (id: number) => `/apps/${id}`;
export const canWrite = (app: FormApp) => app.access !== 'read';
