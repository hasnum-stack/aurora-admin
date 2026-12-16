import { mockFetch } from '@/mocks';
import { createRequest } from '@/utils/request';

// Set PUBLIC_API_BASE to an absolute API URL or a same-origin path (e.g. /api).
const api = import.meta.env.PUBLIC_API_BASE;
export const isMock = !api;
export const request = api
  ? createRequest(new URL(api, window.location.href).href)
  : createRequest('https://aurora.invalid/api/', mockFetch);
