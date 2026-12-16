import dayjs from 'dayjs';
import type { Project, ProjectInput } from '@/galaxy/list/types';
import { useWorkspace } from '@/stores/workspace';
import type { Transport } from '@/utils/request';
import { activity, initialProjects, people } from './data';

const storageKey = 'aurora-projects-v1';
function load(): Project[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const items: unknown = JSON.parse(saved);
      if (Array.isArray(items)) return items;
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
    return Response.json({ role, name: role === 'admin' ? 'Hasnum' : '访客' });
  }
  if (path === 'logout' && method === 'POST') return noContent();
  const user = useWorkspace.getState().user;
  if (!user) return error('请先登录', 401);
  if (method === 'GET') {
    if (path === 'team') return Response.json(people);
    if (path === 'activity') return Response.json(activity);
    if (path === 'trend') return Response.json(trend(Number(searchParams.get('days'))));
    if (path === 'projects') {
      const q = searchParams.get('q')?.trim().toLowerCase();
      const status = searchParams.get('status');
      const team = searchParams.get('team');
      return Response.json(
        projects.filter(
          (p) =>
            (!status || p.status === status) &&
            (!team || p.team === team) &&
            (!q ||
              [p.name, p.owner, p.team, p.code].some((value) => value.toLowerCase().includes(q))),
        ),
      );
    }
  }
  if (user.role !== 'admin') return error('访客仅可查看数据', 403);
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
    return Response.json(project, { status: 201 });
  }
  if (path.startsWith('projects/')) {
    const id = decodeURIComponent(path.slice('projects/'.length));
    const project = projects.find((p) => p.id === id);
    if (!project) return error('项目不存在', 404);
    if (method === 'DELETE') {
      save(projects.filter((p) => p.id !== id));
      return noContent();
    }
    if (method === 'PUT') {
      const input: ProjectInput = await req.json();
      const updated = { ...project, ...input };
      save(projects.map((p) => (p.id === id ? updated : p)));
      return Response.json(updated);
    }
  }
  return error('未匹配的模拟接口', 404);
};
