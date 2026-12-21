import { request } from '@/services/client';
import { useWorkspace } from '@/stores/workspace';
import type { Appearance } from '../types';
import { parseAppearance } from '../utils/appearance';

async function transfer(owner: number, signal: AbortSignal, value?: Appearance) {
  signal.throwIfAborted();
  if (useWorkspace.getState().user?.id !== owner)
    throw new DOMException('用户已切换', 'AbortError');
  const payload = await request<unknown>('appearance', {
    method: value ? 'PUT' : 'GET',
    signal,
    cache: 'no-store',
    json: value,
  });
  const appearance = parseAppearance(payload);
  if (!appearance) throw new Error('外观接口返回了无效配置');
  return appearance;
}

export const getAppearance = (owner: number, signal: AbortSignal) => transfer(owner, signal);
export const putAppearance = (owner: number, value: Appearance, signal: AbortSignal) =>
  transfer(owner, signal, value);
