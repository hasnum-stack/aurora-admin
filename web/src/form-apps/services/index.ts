import { request } from '@/services/client';
import type {
  AppDraft,
  AppGrant,
  Catalog,
  FormApp,
  FormRow,
  MenuNode,
  RowPage,
  RowQuery,
  Values,
} from '../types';

export const loadCatalog = (signal: AbortSignal) =>
  request<Catalog>('apps', { signal, cache: 'no-store' });
export const createApp = (draft: AppDraft) =>
  request<FormApp>('apps', { method: 'POST', json: draft });
export const saveDraft = (app: FormApp, draft: AppDraft) =>
  request<FormApp>(`apps/${app.id}`, { method: 'PUT', json: { ...draft, revision: app.revision } });
export const publishApp = (app: FormApp) =>
  request<FormApp>(`apps/${app.id}/publish`, { method: 'POST', json: { revision: app.revision } });
export const updateGrants = (app: FormApp, grants: AppGrant[]) =>
  request<FormApp>(`apps/${app.id}/grants`, {
    method: 'PUT',
    json: { revision: app.revision, grants },
  });
export const updateMenu = (menu: MenuNode[], menuRevision: number) =>
  request<Catalog>('app-menu', { method: 'PUT', json: { menu, menuRevision } });
export const getRows = (id: number, query: RowQuery, signal: AbortSignal) =>
  request<RowPage>(`apps/${id}/records`, { query, signal, cache: 'no-store' });
export const saveRow = (id: number, version: number, values: Values, row?: FormRow) =>
  request<FormRow>(`apps/${id}/records${row ? `/${row.id}` : ''}`, {
    method: row ? 'PUT' : 'POST',
    json: { version, revision: row?.revision, values },
  });
