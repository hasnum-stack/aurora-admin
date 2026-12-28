import dayjs from 'dayjs';
import { defaultAppearance } from '@/appearance/constants/presets';
import type { Appearance } from '@/appearance/types';
import { parseAppearance } from '@/appearance/utils/appearance';
import { cacheAppearance, readCachedAppearance } from '@/appearance/utils/cache';
import type { Project, ProjectInput } from '@/projects/types';
import { can, useWorkspace } from '@/store';
import type { Transport } from '@/utils/request';
import { mockApps } from './apps';
import { appendProjectAudit, queryMockAudit } from './audit';
import { activity, initialProjects, people } from './data';
import { mockDepartments, mockPermissions, mockPrincipal, mockRoles, mockUsers } from './org';
import { mockProfile, recordMockLogin, withMockProfile } from './profile';
import { mockWorkbench } from './workbench';

const storageKey = 'aurora-projects-v1';
const appearances = new Map<number, Appearance>();
function load(): Project[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const items: unknown = JSON.parse(saved);
      if (Array.isArray(items))
        return (items as Project[]).map((p) => ({
          ...p,
          ownerId: p.ownerId ?? people.find((m) => m.name === p.owner)?.id ?? 1,
          departmentId: p.departmentId ?? mockDepartments.find((d) => d.name === p.team)?.id ?? 1,
        }));
    }
  } catch {
    // In restricted browsers keep the demo usable without local storage.
  }
  return initialProjects;
}
let projects = load();
function save(next: Project[]) {
  projects = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // The in-memory data remains available for this visit.
  }
}

const noContent = () => new Response(null, { status: 204 });
const error = (message: string, status: number) => Response.json({ message }, { status });

function trend(days: number) {
  const values = days === 7 ? [36, 54, 46, 73, 60, 91, 79] : [22, 35, 46, 41, 65, 76, 93];
  const done = days === 7 ? [19, 29, 26, 42, 34, 55, 49] : [12, 28, 32, 26, 47, 51, 60];
  return values.map((created, i) => ({
    date: dayjs()
      .subtract(Math.round(((6 - i) * (days - 1)) / 6), 'day')
      .format('MM/DD'),
    created,
    completed: done[i],
  }));
}

// A Request → Response adapter, not a global fetch patch or production authorization.
export const mockFetch: Transport = async (req) => {
  const { pathname, searchParams } = new URL(req.url);
  const path = pathname.slice('/api/'.length);
  const method = req.method;
  if (path === 'login' && method === 'POST') {
    const { role } = await req.json();
    if (role !== 'admin' && role !== 'viewer') return error('请选择演示身份', 400);
    const user = withMockProfile(mockPrincipal(role));
    recordMockLogin(user);
    return Response.json(user);
  }
  if (path === 'logout' && method === 'POST') return noContent();
  const user = useWorkspace.getState().user;
  if (!user) return error('请先登录', 401);
  const personal = await mockProfile(req, path, user);
  if (personal) return personal;
  const workspace = await mockWorkbench(req, path, user);
  if (workspace) return workspace;
  if (path === 'app-menu' || path === 'apps' || path.startsWith('apps/')) {
    return (await mockApps(req, path, user)) ?? error('未匹配的应用接口', 404);
  }
  if (path === 'appearance') {
    if (method === 'GET')
      return Response.json(
        readCachedAppearance('mock', user.id) ?? appearances.get(user.id) ?? defaultAppearance,
      );
    if (method === 'PUT') {
      const value = parseAppearance(await req.json().catch(() => null));
      if (!value) return error('预设背景或浓度无效', 400);
      req.signal.throwIfAborted();
      if (useWorkspace.getState().user?.id !== user.id) return error('用户已切换', 401);
      appearances.set(user.id, value);
      cacheAppearance('mock', user.id, value);
      return Response.json(value);
    }
  }
  if (method === 'GET') {
    if (path === 'session')
      return Response.json(withMockProfile(mockPrincipal(user.securityAdmin ? 'admin' : 'viewer')));
    if (path === 'audit-logs')
      return can(mockPrincipal(user.securityAdmin ? 'admin' : 'viewer'), 'audit.read')
        ? Response.json(queryMockAudit(searchParams))
        : error('没有查看操作审计的权限', 403);
    if (path === 'departments' && can(user, 'departments.read'))
      return Response.json(mockDepartments);
    if (path === 'roles' && can(user, 'roles.read')) return Response.json(mockRoles);
    if (path === 'users' && can(user, 'users.read')) return Response.json(mockUsers);
    if (path === 'permissions' && can(user, 'roles.read')) return Response.json(mockPermissions);
    if (path === 'projects/options' && can(user, 'projects.read'))
      return Response.json({ members: people, departments: mockDepartments });
    if (path === 'team' && can(user, 'team.read')) return Response.json(people);
    if (path === 'activity' && can(user, 'activity.read')) return Response.json(activity);
    if (path === 'trend' && can(user, 'projects.read'))
      return Response.json(trend(Number(searchParams.get('days'))));
    if (
      (path === 'projects' && can(user, 'projects.read')) ||
      (path === 'projects/export' && can(user, 'projects.export'))
    ) {
      const q = searchParams.get('q')?.trim().toLowerCase();
      const status = searchParams.get('status');
      const team = searchParams.get('team');
      const departmentId = Number(searchParams.get('departmentId'));
      return Response.json(
        projects.filter(
          (p) =>
            (!status || p.status === status) &&
            (!team || p.team === team) &&
            (!departmentId || p.departmentId === departmentId) &&
            (!q ||
              [p.name, p.owner, p.team, p.code].some((value) => value.toLowerCase().includes(q))),
        ),
      );
    }
  }
  if (!user.securityAdmin) return error('访客仅可查看数据', 403);
  if (path === 'projects/reset' && method === 'POST') {
    save(initialProjects);
    return noContent();
  }
  if (path === 'projects' && method === 'POST') {
    const input: ProjectInput = await req.json();
    const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(3)).join('-');
    const project = {
      ...input,
      id,
      code: `PRJ-${dayjs().year()}-${id.slice(0, 6).toUpperCase()}`,
      color: '#416bfa',
    };
    save([project, ...projects]);
    appendProjectAudit('create', undefined, project);
    return Response.json(project, { status: 201 });
  }
  if (path.startsWith('projects/')) {
    const id = decodeURIComponent(path.slice('projects/'.length));
    const project = projects.find((p) => p.id === id);
    if (!project) return error('项目不存在', 404);
    if (method === 'DELETE') {
      save(projects.filter((p) => p.id !== id));
      appendProjectAudit('delete', project);
      return noContent();
    }
    if (method === 'PUT') {
      const input: ProjectInput = await req.json();
      const updated = { ...project, ...input };
      save(projects.map((p) => (p.id === id ? updated : p)));
      appendProjectAudit('update', project, updated);
      return Response.json(updated);
    }
  }
  return error('未匹配的模拟接口', 404);
};
