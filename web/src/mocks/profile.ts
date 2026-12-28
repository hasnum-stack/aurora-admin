import type { LoginRecord, Profile, ProfileInput } from '@/galaxy/personal-center/types';
import { type User, useWorkspace } from '@/store';

type StoredProfile = ProfileInput & { notifications: boolean };
const profiles = new Map<number, StoredProfile>();
const logins = new Map<number, LoginRecord[]>();

function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* in-memory session remains usable */
  }
}

function storedProfile(user: User): StoredProfile {
  const initial: StoredProfile = {
    name: user.name,
    phone: '',
    email: '',
    bio: '',
    avatar: '',
    notifications: true,
  };
  const value = profiles.get(user.id) ?? readLocal(`aurora-profile-v1:${user.id}`, initial);
  return {
    name: typeof value.name === 'string' ? value.name : initial.name,
    email: typeof value.email === 'string' ? value.email : '',
    phone: typeof value.phone === 'string' ? value.phone : '',
    bio: typeof value.bio === 'string' ? value.bio : '',
    avatar:
      typeof value.avatar === 'string' &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value.avatar) &&
      value.avatar.length <= 12000
        ? value.avatar
        : '',
    notifications: typeof value.notifications === 'boolean' ? value.notifications : true,
  };
}

export function withMockProfile(user: User): User {
  const { name, avatar, notifications } = storedProfile(user);
  return { ...user, name, avatar, notifications };
}

function fullProfile(user: User): Profile {
  return {
    ...storedProfile(user),
    username: user.username,
    department: 'AURORA 工作空间',
    jobTitle: '演示账号',
    roleNames: [user.securityAdmin ? '系统管理员' : '演示访客'],
    joinedAt: null,
  };
}

function history(user: User): LoginRecord[] {
  const cached = logins.get(user.id);
  if (cached) return cached;
  const value = readLocal<unknown>(`aurora-login-history-v1:${user.id}`, []);
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is LoginRecord =>
        !!item &&
        typeof item === 'object' &&
        Number.isSafeInteger(item.id) &&
        item.id > 0 &&
        typeof item.loggedAt === 'string' &&
        Number.isFinite(Date.parse(item.loggedAt)) &&
        typeof item.userAgent === 'string',
    )
    .slice(0, 50);
}

export function recordMockLogin(user: User) {
  const rows = history(user);
  const next = [
    {
      id: (rows[0]?.id ?? 0) + 1,
      loggedAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
    },
    ...rows,
  ].slice(0, 50);
  logins.set(user.id, next);
  writeLocal(`aurora-login-history-v1:${user.id}`, next);
}

const error = (message: string, status: number) => Response.json({ message }, { status });

function parseProfile(value: unknown): ProfileInput | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !['name', 'email', 'phone', 'bio', 'avatar'].includes(key)))
    return;
  const { name, email, phone, bio, avatar } = input;
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof phone !== 'string' ||
    typeof bio !== 'string' ||
    typeof avatar !== 'string'
  )
    return;
  if ([name, email, phone, bio].some((s) => /[\p{Cc}]/u.test(s.trim()))) return;
  if (
    ![...name.trim()].length ||
    [...name.trim()].length > 60 ||
    [...phone.trim()].length > 32 ||
    [...bio.trim()].length > 200 ||
    new TextEncoder().encode(email.trim()).length > 254 ||
    (email.trim() && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim())) ||
    avatar.length > 12000 ||
    (avatar && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatar))
  )
    return;
  return {
    name: name.trim(),
    email: email.trim(),
    phone: phone.trim(),
    bio: bio.trim(),
    avatar,
  };
}

export async function mockProfile(
  req: Request,
  path: string,
  user: User,
): Promise<Response | undefined> {
  if (path === 'profile' && req.method === 'GET') return Response.json(fullProfile(user));
  if (path === 'profile' && req.method === 'PUT') {
    const input = parseProfile(await req.json().catch(() => null));
    if (!input) return error('请检查个人信息', 400);
    req.signal.throwIfAborted();
    if (useWorkspace.getState().user?.id !== user.id) return error('用户已切换', 401);
    const next = { ...storedProfile(user), ...input };
    profiles.set(user.id, next);
    writeLocal(`aurora-profile-v1:${user.id}`, next);
    return Response.json(fullProfile(user));
  }
  if (path === 'profile/notifications' && req.method === 'PUT') {
    const value = await req.json().catch(() => null);
    if (
      !value ||
      typeof value !== 'object' ||
      Object.keys(value).length !== 1 ||
      typeof value.notifications !== 'boolean'
    )
      return error('通知偏好无效', 400);
    req.signal.throwIfAborted();
    if (useWorkspace.getState().user?.id !== user.id) return error('用户已切换', 401);
    const next = { ...storedProfile(user), notifications: value.notifications };
    profiles.set(user.id, next);
    writeLocal(`aurora-profile-v1:${user.id}`, next);
    return Response.json(fullProfile(user));
  }
  if (path === 'profile/login-history' && req.method === 'GET') return Response.json(history(user));
  if (path === 'profile/password' && req.method === 'PUT')
    return error('演示模式不支持修改真实密码', 400);
  if (path === 'profile' || path.startsWith('profile/')) return error('未找到个人中心接口', 404);
}
