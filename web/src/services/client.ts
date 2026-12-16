import { mockFetch } from '@/mocks';
import { useWorkspace } from '@/stores/workspace';
import { createRequest, type Transport } from '@/utils/request';

// Set PUBLIC_API_BASE to an absolute API URL or a same-origin path (e.g. /api).
const api = import.meta.env.PUBLIC_API_BASE;
export const isMock = !api;
const fetchAPI: Transport = async (req) => {
  const response = await fetch(req);
  // The private demo session expires (or the Go server has restarted).
  if (response.status === 401) useWorkspace.getState().setUser(null);
  return response;
};
export const request = api
  ? createRequest(new URL(api, window.location.href).href, fetchAPI)
  : createRequest('https://aurora.invalid/api/', mockFetch);
