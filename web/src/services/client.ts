import { mockFetch } from '@/mocks';
import { useWorkspace } from '@/stores/workspace';
import { createRequest, type Transport } from '@/utils/request';
import { announceSessionMismatch } from './session-events';

// Set PUBLIC_API_BASE to an absolute API URL or a same-origin path (e.g. /api).
const api = import.meta.env.PUBLIC_API_BASE;
export const isMock = !api;
const apiRoot = api ? new URL(api, window.location.href) : undefined;
const authPath = apiRoot?.pathname.replace(/\/+$/, '');
const fetchAPI: Transport = async (req) => {
  const path = new URL(req.url).pathname;
  const discover = path === `${authPath}/login` || path === `${authPath}/session`;
  const headers = new Headers(req.headers);
  const actor = useWorkspace.getState().user;
  if (!discover) headers.set('X-Aurora-Actor', String(actor?.id ?? 0));
  const response = await fetch(discover ? req : new Request(req, { headers }));
  if (response.headers.get('X-Aurora-Session-Changed') === '1') announceSessionMismatch();
  // The private demo session expires (or the Go server has restarted).
  if (!discover && response.status === 401 && useWorkspace.getState().user === actor)
    useWorkspace.getState().setUser(null);
  return response;
};
export const request = apiRoot
  ? createRequest(apiRoot.href, fetchAPI)
  : createRequest('https://aurora.invalid/api/', mockFetch);
