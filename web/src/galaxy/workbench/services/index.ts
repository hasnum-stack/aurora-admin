import { request } from '@/services/client';
import type { Todo, TodoInput, WorkActivity, WorkbenchData } from '../types';

export const getWorkbench = (signal?: AbortSignal) =>
  request<WorkbenchData>('workbench', { signal });
export const saveTodo = (input: TodoInput, id?: number) =>
  request<Todo>(id ? `workbench/todos/${id}` : 'workbench/todos', {
    method: id ? 'PUT' : 'POST',
    json: input,
  });
export const removeTodo = (id: number) =>
  request<void>(`workbench/todos/${id}`, { method: 'DELETE' });
export const saveShortcuts = (shortcuts: string[]) =>
  request<{ shortcuts: string[] }>('workbench/shortcuts', { method: 'PUT', json: { shortcuts } });
export const getWorkActivity = () => request<WorkActivity[]>('activity');
