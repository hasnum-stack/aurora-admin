import { request } from '@/services/client';
import type { LoginRecord, PasswordInput, Profile, ProfileInput } from '../types';

export const readProfile = (signal?: AbortSignal) => request<Profile>('profile', { signal });

export const saveProfile = (input: ProfileInput, signal?: AbortSignal) =>
  request<Profile>('profile', { method: 'PUT', json: input, signal });

export const saveNotificationPreference = (notifications: boolean, signal?: AbortSignal) =>
  request<Profile>('profile/notifications', { method: 'PUT', json: { notifications }, signal });

export const readLoginHistory = (signal?: AbortSignal) =>
  request<LoginRecord[]>('profile/login-history', { signal });

export const changePassword = (input: PasswordInput, signal?: AbortSignal) =>
  request<void>('profile/password', { method: 'PUT', json: input, signal });
